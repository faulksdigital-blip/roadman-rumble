'use strict';
// Mail delivery is opt-in at deployment. Unconfirmed addresses and challenges
// live only in this process. Restarts invalidate all pending codes.
const {randomBytes,createHash,timingSafeEqual}=require('node:crypto');
const normal=s=>typeof s==='string'?s.trim().toLowerCase():'';
const valid=s=>s.length<=254&&/^[a-z0-9][a-z0-9._%+-]{0,63}@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/.test(s)&&!s.includes('..')&&!s.includes('.@');
const digest=s=>createHash('sha256').update(s).digest();
const anonymous={message:'If this address is linked, a code will arrive shortly.'};
function transport(){
  const key=process.env.RESEND_API_KEY,from=process.env.RR_EMAIL_FROM;
  if(!key||!valid(normal(from)))return null;
  return async({to,subject,text})=>{
    const res=await fetch('https://api.resend.com/emails',{method:'POST',redirect:'error',
      headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},
      body:JSON.stringify({from:'Roadman Rumble <'+normal(from)+'>',to:[to],subject,text}),
      signal:AbortSignal.timeout(8000)});
    if(!res.ok)throw Error('Mail delivery failed');
    await res.body?.cancel()
  }
}
function mailService(db,helpers,deliver){
  db.exec(`
    CREATE TABLE IF NOT EXISTS contacts(
      player INTEGER PRIMARY KEY REFERENCES players(id) ON DELETE CASCADE,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE, verified INTEGER NOT NULL,
      subscribed INTEGER NOT NULL DEFAULT 0, changed INTEGER NOT NULL,
      leaveKey TEXT NOT NULL UNIQUE
    ) STRICT;
    CREATE TABLE IF NOT EXISTS consent_events(
      id INTEGER PRIMARY KEY, player INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
      at INTEGER NOT NULL, choice INTEGER NOT NULL, source TEXT NOT NULL, wording TEXT NOT NULL
    ) STRICT;
  `);
  const {allowed,identify,client,hash,newPassword,existingPassword,token,transaction,runHash,end}=helpers;
  const challenges=new Map(), pepper=randomBytes(32).toString('hex');
  const contact=db.prepare('SELECT * FROM contacts WHERE player=?');
  const byAddress=db.prepare('SELECT id,name,hash,salt FROM players JOIN contacts ON player=id WHERE email=? AND verified>0');
  const taken=db.prepare('SELECT 1 FROM contacts WHERE email=?');
  const byId=db.prepare('SELECT hash,salt FROM players WHERE id=?');
  const audit=db.prepare('INSERT INTO consent_events(player,at,choice,source,wording) VALUES(?,?,?,?,?)');
  function notify(letter){
    return Promise.resolve().then(()=>deliver(letter)).then(()=>true,()=>{
      console.warn('Transactional mail delivery unavailable');return false
    })
  }
  function status(id){
    const info=contact.get(id);
    return {enabled:!!deliver,email:info?.email||'',subscribed:!!info?.subscribed}
  }
  function clear(id){
    for(const k of ['reset','verify'])challenges.delete(k+id)
  }
  function subscribe(id,yes,source){
    const now=Date.now();
    transaction(()=>{
      const result=db.prepare('UPDATE contacts SET subscribed=?,changed=? WHERE player=? AND subscribed<>?').run(+yes,now,id,+yes);
      if(result.changes)audit.run(id,now,+yes,source,'rr-game-news-v1')
    })
  }
  function issue(kind,email,user){
    const now=Date.now(),key=kind+user.id;
    for(const [k,q] of challenges)if(q.until<=now)challenges.delete(k);
    if(challenges.size>=1024||!allowed('mail:'+kind+':'+email,1)||!allowed('outgoing',60))return false;
    const previous=challenges.get(key);
    const code=randomBytes(6).toString('hex').toUpperCase();
    const q={email,stamp:user.hash,proof:digest(pepper+key+code),tries:5,until:now+900000};
    // Preserve a usable code while the provider accepts a resend. Never
    // resurrect a consumed code, extend its lifetime or refill its tries.
    if(previous?.email===email&&previous.stamp===user.hash)q.previous=previous;
    challenges.set(key,q);
    const action=kind==='reset'?'reset your password':'verify your email';
    notify({to:email,subject:kind==='reset'?'Reset your Roadman Rumble password':'Verify your Roadman Rumble email',
      text:'Enter '+code+' in Roadman Rumble to '+action+'. The code expires in 15 minutes. Never share it. If you did not request this, ignore this email.'})
      .then(ok=>{
        const prior=q.previous;
        delete q.previous;
        if(ok||challenges.get(key)!==q)return;
        if(prior&&prior.until>Date.now()&&prior.tries>0)challenges.set(key,prior);
        else challenges.delete(key)
      });
    return true
  }
  function consume(kind,user,email,code){
    if(!user)return false;
    const key=kind+user.id,q=challenges.get(key);
    if(!q||q.email!==email||q.stamp!==user.hash||q.until<=Date.now())return false;
    if(--q.tries<=0)challenges.delete(key);
    const proof=digest(pepper+key+normal(code).toUpperCase());
    if(!timingSafeEqual(q.proof,proof)){
      const prior=q.previous;
      if(!prior||prior.until<=Date.now()||prior.tries--<=0||!timingSafeEqual(prior.proof,proof))return false
    }
    challenges.delete(key);
    return true
  }
  function start(id,email){
    if(!deliver||!valid(email))return false;
    if(!taken.get(email))issue('verify',email,{id,...byId.get(id)});
    return true
  }
  const routes=new Set(['contact','verify','recover','reset','subscribe','leave']);
  async function handle(req,route,data,send,fail,claimOwner,recoverOwner){
    const email=normal(data.email),self=identify(req),ip=client(req);
    if(!allowed('mail-ip:'+ip,24))return fail(429,'Try again in a minute.');
    if(route==='leave'){
      const row=typeof data.key==='string'&&db.prepare('SELECT player FROM contacts WHERE leaveKey=?').get(data.key);
      if(!row)return fail(400,'Expired unsubscribe link. Change your preferences in Account.');
      subscribe(row.player,false,'unsubscribe');
      return send(200,{ok:true})
    }
    if(route==='subscribe'){
      if(!self)return fail(401,'Sign in again.');
      if(!contact.get(self.id)||typeof data.enabled!=='boolean')return fail(400,'Verify an email first.');
      subscribe(self.id,data.enabled,'account');
      return send(200,status(self.id))
    }
    if(!deliver)return fail(503,'Email delivery is not configured on this server.');
    if(!valid(email))return fail(400,'Enter a valid email address.');
    const bad=()=>fail(400,'Invalid or expired code. Request a new one.');
    function recipient(){
      const verified=byAddress.get(email);
      if(verified||!recoverOwner||taken.get(email))return verified;
      const legacy=recoverOwner(email);
      if(legacy)return {...legacy,legacy:true}
    }
    if(route==='recover'){
      if(!allowed('recover-ip:'+ip,6))return fail(429,'Try again in a minute.');
      const person=recipient();
      if(person)issue('reset',email,person);
      return send(200,anonymous)
    }
    if(route==='reset'){
      if(!newPassword(data.password))return fail(400,'Use a password of 8–128 characters.');
      const person=recipient();
      const salt=randomBytes(16).toString('hex');
      // Reserve capacity before consuming the code. Consume synchronously
      // inside the slot so concurrent attempts cannot start a second hash.
      let derived,admitted=false;
      try{
        derived=await runHash(()=>{
          admitted=true;
          if(!consume('reset',person,email,data.code))return null;
          return hash(data.password,salt)
        })
      }catch(error){
        if(!admitted)return fail(503,'Server busy. Try the same code again shortly.');
        throw error
      }
      if(!derived)return bad();
      const rows=transaction(()=>{
        const current=recipient();
        if(current?.id!==person.id||current.legacy!==person.legacy)return null;
        const changed=db.prepare('UPDATE players SET hash=?,salt=? WHERE id=? AND hash=?').run(derived.toString('hex'),salt,person.id,person.hash);
        if(!changed.changes)return null;
        if(person.legacy){
          // Only a successful, single-use inbox proof can link the address.
          // A failed claim rolls back the password update too.
          const now=Date.now();
          db.prepare('INSERT INTO contacts(player,email,verified,changed,leaveKey) VALUES(?,?,?,?,?)')
            .run(person.id,email,now,now,randomBytes(24).toString('hex'));
          if(!claimOwner?.(person.id,true))throw Error('Owner binding unavailable')
        }
        return db.prepare('DELETE FROM sessions WHERE player=? RETURNING token').all(person.id)
      });
      if(!rows)return bad();
      clear(person.id);
      for(const row of rows)end(row.token);
      notify({to:email,subject:'Roadman Rumble password changed',text:'Your password was reset and all devices were signed out. If this was unexpected, recover your account immediately.'});
      return send(200,{ok:true})
    }
    if(!self)return fail(401,'Sign in again.');
    const id=self.id,person={id,...byId.get(id)};
    if(route==='contact'){
      if(!allowed('link:'+id,5))return fail(429,'Try again in a minute.');
      const p=data.password;
      if(!existingPassword(p))return fail(400,'Enter your current password.');
      const key=await runHash(()=>hash(p,person.salt));
      if(!timingSafeEqual(key,Buffer.from(person.hash,'hex'))||identify(req)?.id!==id||person.hash!==byId.get(id)?.hash)
        return fail(401,'Check your password and sign-in.');
      if(!start(id,email))return fail(400,'Unable to link this address. Check it or wait a minute.');
      return send(200,{...status(id),pending:email})
    }
    if(!consume('verify',person,email,data.code)||taken.get(email))return bad();
    const prior=contact.get(id),now=Date.now();
    const removed=transaction(()=>{
      if(prior?.subscribed)audit.run(id,now,0,'address-change','rr-game-news-v1');
      db.prepare('INSERT INTO contacts(player,email,verified,changed,leaveKey) VALUES(?,?,?,?,?) ON CONFLICT(player) DO UPDATE SET email=excluded.email, verified=excluded.verified, subscribed=0,changed=excluded.changed,leaveKey=excluded.leaveKey')
        .run(id,email,now,now,randomBytes(24).toString('hex'));
      claimOwner?.(id,true);
      return db.prepare('DELETE FROM sessions WHERE player=? AND token<>? RETURNING token').all(id,token(req).key)
    });
    clear(id);for(const row of removed)end(row.token);
    if(prior)notify({to:prior.email,subject:'Roadman Rumble email changed',text:'Your account email has been changed. Game news to this address has been stopped.'});
    return send(200,status(id))
  }
  return {routes,handle,status,clear,start,enabled:!!deliver,login:s=>byAddress.get(normal(s))}
}
module.exports={mailService,transport,valid,normal};
