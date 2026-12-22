'use strict';
// HTTP owns account and session management. Only the match server calls finish().
const {randomBytes,createHash,scrypt,timingSafeEqual}=require('node:crypto');
const derive=require('node:util').promisify(scrypt);
const {mailService,transport,valid,normal}=require('./mail');
const {studioService}=require('./studio');
const path=require('node:path'),fs=require('node:fs'),{isIP}=require('node:net');
const age=30*86400;
const digest=value=>createHash('sha256').update(value).digest('hex');
const hex=bytes=>randomBytes(bytes).toString('hex');
const modes=['delivery','crossfade','knockout'];
const methods=new Set(['login','register','logout','password','logout-others','reset-stats','delete-account','admin-login','admin-logout']);
const local=/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

// Before changing an existing live schema, snapshot the committed database,
// including changes still in its WAL. Never overwrite an existing backup.
// A retry after interruption verifies the copy against the same source.
function beforeHistory(db,filename){
  if(filename===':memory:')return;
  const table=db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name=?");
  if(!table.get('players')||table.get('career_matches'))return;
  snapshot(db,filename+'.before-match-history.sqlite')
}

function beforeEmailAccounts(db,filename){
  if(filename===':memory:')return;
  const table=db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name=?");
  // The previous release already has match history. Older installations
  // have just been covered by beforeHistory, and new ones have no data.
  if(!table.get('players')||!table.get('career_matches')||table.get('contacts'))return;
  snapshot(db,filename+'.before-email-accounts.sqlite')
}

function snapshot(db,copy){
  const tables=schema=>db.prepare("SELECT name,sql FROM "+schema+
    ".sqlite_schema WHERE type='table' AND name NOT GLOB 'sqlite_*' ORDER BY name").all();
  const quote=name=>'"'+name.replaceAll('"','""')+'"';
  function verify(file){
    if(!fs.lstatSync(file).isFile())throw Error('Invalid career backup');
    db.prepare('ATTACH DATABASE ? AS snapshot').run(file);
    try{
      const check=db.prepare('PRAGMA snapshot.integrity_check').all();
      if(check.length!==1||check[0].integrity_check!=='ok'||db.prepare('PRAGMA snapshot.foreign_key_check').get())
        throw Error('Invalid career backup');
      // Compare both table definitions and rows. In particular, matching
      // player totals alone would miss a stale or truncated match history.
      const source=tables('main');
      if(JSON.stringify(source)!==JSON.stringify(tables('snapshot')))
        throw Error('Career backup schema differs from original');
      for(const entry of source){
        const name=quote(entry.name);
        // Preserve display-name case even for columns declared NOCASE.
        const columns=db.prepare('PRAGMA main.table_info('+name+')').all()
          .map(col=>quote(col.name)+' COLLATE BINARY').join(',');
        for(const [a,b] of [['main','snapshot'],['snapshot','main']]){
          if(db.prepare('SELECT '+columns+' FROM '+a+'.'+name+
            ' EXCEPT SELECT '+columns+' FROM '+b+'.'+name+' LIMIT 1').get())
            throw Error('Career backup differs from original');
        }
      }
    }finally{db.exec('DETACH DATABASE snapshot')}
  }
  if(fs.existsSync(copy)){verify(copy);return}
  const temp=copy+'.'+hex(8)+'.tmp';
  fs.closeSync(fs.openSync(temp,'wx',0o600));
  try{
    db.prepare('VACUUM INTO ?').run(temp);
    verify(temp);
    // Some Windows sandboxes and mounted disks do not support hard links.
    try{fs.linkSync(temp,copy)}
    catch(error){
      if(!['EPERM','EOPNOTSUPP','ENOSYS','ENOTSUP'].includes(error.code))throw error;
      fs.copyFileSync(temp,copy,fs.constants.COPYFILE_EXCL);
      const fd=fs.openSync(copy,'r+');
      try{fs.fsyncSync(fd)}finally{fs.closeSync(fd)}
      verify(copy)
    }
  }finally{fs.unlinkSync(temp)}
}

function migrate(db,filename){
  db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=250; PRAGMA synchronous=FULL;');
  beforeHistory(db,filename);
  beforeEmailAccounts(db,filename);
  db.exec(`
    PRAGMA journal_mode=WAL;
    BEGIN IMMEDIATE;
    CREATE TABLE IF NOT EXISTS players(
      id INTEGER PRIMARY KEY, name TEXT UNIQUE COLLATE NOCASE NOT NULL,
      salt TEXT NOT NULL, hash TEXT NOT NULL,
      matches INTEGER DEFAULT 0, wins INTEGER DEFAULT 0, kos INTEGER DEFAULT 0,
      records INTEGER DEFAULT 0, catches INTEGER DEFAULT 0, best INTEGER DEFAULT 0,
      publicMatches INTEGER DEFAULT 0, publicWins INTEGER DEFAULT 0,
      publicKos INTEGER DEFAULT 0, publicRecords INTEGER DEFAULT 0
    ) STRICT;
    CREATE TABLE IF NOT EXISTS sessions(
      token TEXT PRIMARY KEY, player INTEGER NOT NULL REFERENCES players(id), expires INTEGER NOT NULL
    ) STRICT;
    CREATE INDEX IF NOT EXISTS expiry ON sessions(expires);
    CREATE INDEX IF NOT EXISTS player_sessions ON sessions(player,expires);
    CREATE TABLE IF NOT EXISTS career_matches(
      id INTEGER PRIMARY KEY, player INTEGER NOT NULL REFERENCES players(id),
      matchKey TEXT, at INTEGER NOT NULL, mode TEXT NOT NULL, venue INTEGER, character INTEGER,
      ranked INTEGER NOT NULL, win INTEGER NOT NULL, draw INTEGER NOT NULL, kos INTEGER NOT NULL,
      downs INTEGER NOT NULL, assists INTEGER NOT NULL, records INTEGER NOT NULL, catches INTEGER NOT NULL,
      best INTEGER NOT NULL, points INTEGER NOT NULL, UNIQUE(player,matchKey)
    ) STRICT;
    CREATE INDEX IF NOT EXISTS career_recent ON career_matches(player,id DESC);
    CREATE INDEX IF NOT EXISTS rank_wins ON players(publicWins DESC,name) WHERE publicMatches>0;
    CREATE INDEX IF NOT EXISTS rank_kos ON players(publicKos DESC,name) WHERE publicMatches>0;
    CREATE INDEX IF NOT EXISTS rank_records ON players(publicRecords DESC,name) WHERE publicMatches>0;
    CREATE TABLE IF NOT EXISTS player_id_state(
      singleton INTEGER PRIMARY KEY CHECK(singleton=1), retired INTEGER NOT NULL
    ) STRICT;
    INSERT OR IGNORE INTO player_id_state VALUES(1,0);
    CREATE TABLE IF NOT EXISTS player_resets(
      player INTEGER PRIMARY KEY REFERENCES players(id) ON DELETE CASCADE, epoch INTEGER NOT NULL
    ) STRICT;
    COMMIT;
  `);
}

function openAccounts(filename,secure=!!process.env.RENDER,options={}){
  const sqlite=require('node:sqlite');
  const Database=sqlite.Database||sqlite.DatabaseSync;
  const db=new Database(filename);
  try{
    migrate(db,filename);
    return service(db,secure,options)
  }catch(error){db.close();throw error}
}

function service(db,secure,options){
  const session=db.prepare('SELECT player AS id,name,expires FROM sessions JOIN players ON player=id WHERE token=? AND expires>?');
  const profile=db.prepare('SELECT name,matches,wins,kos,records,catches,best FROM players WHERE id=?');
  const lookup=db.prepare('SELECT id,salt,hash FROM players WHERE name=?');
  // SQLite can recycle the highest rowid after deletion. Remember just the
  // high-water mark, so an old room can never identify a new account.
  const register=db.prepare(`INSERT OR IGNORE INTO players(id,name,salt,hash)
    SELECT max(retired,coalesce((SELECT max(id) FROM players),0))+1,?,?,?
    FROM player_id_state WHERE singleton=1`);
  const retire=db.prepare('UPDATE player_id_state SET retired=max(retired,?) WHERE singleton=1');
  const generation=db.prepare(`SELECT coalesce(epoch,0) AS epoch FROM players
    LEFT JOIN player_resets ON player=id WHERE id=?`);
  const careerEpoch=id=>generation.get(id)?.epoch;
  const bump=db.prepare(`INSERT INTO player_resets(player,epoch) VALUES(?,1)
    ON CONFLICT(player) DO UPDATE SET epoch=epoch+1`);
  const eraseHistory=db.prepare('DELETE FROM career_matches WHERE player=?');
  const resetTotals=db.prepare(`UPDATE players SET matches=0,wins=0,kos=0,records=0,catches=0,best=0,
    publicMatches=0,publicWins=0,publicKos=0,publicRecords=0 WHERE id=?`);
  const revokeAll=db.prepare('DELETE FROM sessions WHERE player=? RETURNING token');
  const erasePlayer=db.prepare('DELETE FROM players WHERE id=?');
  const change=db.prepare('UPDATE players SET salt=?,hash=? WHERE id=? AND hash=?');
  const addSession=db.prepare('INSERT INTO sessions(token,player,expires) VALUES(?,?,?)');
  const remove=db.prepare('DELETE FROM sessions WHERE token=?');
  const revoke=db.prepare('DELETE FROM sessions WHERE player=? AND token<>? RETURNING token');
  const purge=db.prepare('DELETE FROM sessions WHERE expires<=? RETURNING token');
  const save=db.prepare(`UPDATE players SET matches=matches+1,wins=wins+?,kos=kos+?,
    records=records+?,catches=catches+?,best=max(best,?),
    publicMatches=publicMatches+?,publicWins=publicWins+?,publicKos=publicKos+?,
    publicRecords=publicRecords+? WHERE id=?`);
  const record=db.prepare(`INSERT INTO career_matches
    (player,matchKey,at,mode,venue,character,ranked,win,draw,kos,downs,assists,records,catches,best,points)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(player,matchKey) DO NOTHING`);
  const recent=db.prepare(`SELECT at,mode,venue,character,ranked,win,draw,kos,downs,assists,
    records,catches,best,points FROM career_matches WHERE player=? ORDER BY id DESC LIMIT 20`);
  // Legacy counters still include the rounds from before this log existed.
  // Do not manufacture per-round results or missing old deaths and assists.
  const stats=db.prepare(`SELECT count(*) AS trackedMatches,coalesce(sum(downs),0) AS downs,
    coalesce(sum(assists),0) AS assists,coalesce(sum(points),0) AS points,coalesce(sum(draw),0) AS draws,
    coalesce(max(best) FILTER(WHERE mode<>'knockout'),0) AS longest,
    coalesce(max(best) FILTER(WHERE mode='knockout'),0) AS longestHold
    FROM career_matches WHERE player=?`);
  const rankedStats=db.prepare('SELECT publicMatches,publicWins FROM players WHERE id=?');
  const ranks=new Map();
  for(const [sort,col] of [['wins','publicWins'],['kos','publicKos'],['records','publicRecords']]){
    ranks.set(sort,db.prepare('SELECT name,'+col+' AS value FROM players WHERE publicMatches>0 ORDER BY '+col+' DESC,name LIMIT 10'))
  }
  function transaction(write){
    db.exec('BEGIN IMMEDIATE');
    try{
      const result=write();
      db.exec('COMMIT');
      return result
    }catch(error){db.exec('ROLLBACK');throw error}
  }
  const cookie=secure?'__Host-rr':'rr_local';
  const ownerCookie=secure?'__Host-rr-owner':'rr_local_owner';
  // Independent login and cookie namespace. Admin sessions are stored with
  // game sessions so credential changes, deletion and logout-others revoke both.
  function adminToken(req){
    const raw=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(ownerCookie+'='))?.slice(ownerCookie.length+1);
    return raw&&/^[a-f0-9]{64}$/.test(raw)?digest('owner:'+raw):''
  }
  function adminSession(req){
    const key=adminToken(req);
    return key?session.get(key,Date.now())?.id:null
  }
  function setAdmin(res,raw){
    res.setHeader('Set-Cookie',ownerCookie+'='+raw+'; HttpOnly; SameSite=Strict; Path=/'+(secure?'; Secure':'')+(raw?'':'; Max-Age=0'))
  }
  // Existing 64-hex sessions were issued with a 30-day cookie. Mark only
  // browser-session cookies, and hash the marker with the full random value.
  // Rotation can preserve that choice across restarts without a DB migration.
  function token(req){
    const value=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookie+'='));
    const raw=value?.slice(cookie.length+1);
    if(!raw||!/^(?:s\.)?[0-9a-f]{64}$/.test(raw))return {key:'',remember:false};
    return {key:digest(raw),remember:!raw.startsWith('s.')}
  }
  function set(res,value,remember){
    const expiry=!value?'; Max-Age=0':remember?'; Max-Age='+age:'';
    res.setHeader('Set-Cookie',cookie+'='+value+'; HttpOnly; SameSite=Lax; Path=/'+expiry+(secure?'; Secure':''))
  }
  // Keep cookie hashes off the public player and scoreboard objects.
  const identities=new WeakMap(),listeners=new Map();
  function identify(req){
    const {key}=token(req),row=key&&session.get(key,Date.now());
    if(!row)return null;
    const player={id:row.id,name:row.name};
    identities.set(player,{key,expires:row.expires});
    return player
  }
  function watch(player,disconnect){
    const auth=identities.get(player);
    if(!auth||!session.get(auth.key,Date.now())){disconnect();return ()=>{}}
    const list=listeners.get(auth.key)||new Set();
    list.add(disconnect);
    listeners.set(auth.key,list);
    // setTimeout cannot represent a full 30-day session on every runtime.
    let timer;
    function check(){
      const remaining=auth.expires-Date.now();
      if(remaining<=0){end(auth.key);return}
      timer=setTimeout(check,Math.min(remaining,86400000)).unref()
    }
    check();
    return ()=>{
      clearTimeout(timer);
      list.delete(disconnect);
      if(!list.size)listeners.delete(auth.key)
    }
  }
  function end(key){
    const list=listeners.get(key);
    listeners.delete(key);
    if(list)for(const disconnect of list){
      try{disconnect()}catch{ /* Transport already closed. */ }
    }
  }

  // Bound the work shared with the simulation, including unknown accounts.
  const attempts=new Map();
  let working=0;
  function allowed(key,limit){
    const now=Date.now();
    if(attempts.size>=2048){
      for(const [k,v] of attempts)if(v.until<=now)attempts.delete(k);
      if(attempts.size>=2048&&!attempts.has(key))return false
    }
    const prev=attempts.get(key);
    if(!prev||prev.until<=now){attempts.set(key,{until:now+60000,count:1});return true}
    return ++prev.count<=limit
  }
  function permitted(req){
    const {host,origin}=req.headers;
    return !!host&&(secure||local.test(host))&&origin===(secure?'https://':'http://')+host&&
      req.headers['content-type']?.split(';')[0].trim().toLowerCase()==='application/json'
  }
  function client(req){
    if(secure&&process.env.RENDER){
      const first=req.headers['x-forwarded-for']?.split(',')[0].trim();
      if(first&&isIP(first))return first
    }
    return req.socket.remoteAddress
  }
  // Keep old hashes usable. Count new passwords by code point without
  // trimming or normalising them. A code point can use two UTF-16 units.
  const hash=(password,salt)=>derive(password,salt,64,{N:32768,r:8,p:3,maxmem:48*1024*1024});
  const existingPassword=p=>typeof p==='string'&&p.length>=8&&p.length<=256&&p.isWellFormed()&&Array.from(p).length<=128;
  const newPassword=p=>existingPassword(p)&&Array.from(p).length>=8;
  async function runHash(fn){
    if(working>=2)throw Error('Busy');
    working++;
    try{return await fn()}finally{working--}
  }
  const mail=mailService(db,{allowed,identify,client,hash,newPassword,existingPassword,token,transaction,runHash,end},
    options.deliver===undefined?(secure?transport():null):options.deliver);
  const studio=studioService(db,{allowed,identify,client,transaction,secure,mail,options,adminSession});
  const resolveLogin=name=>name.includes('@')?mail.login(name):lookup.get(name);

  async function handle(req,res,route){
    res.setHeader('Content-Type','application/json');
    res.setHeader('Cache-Control','no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Cross-Origin-Resource-Policy','same-origin');
    const send=(code,obj)=>{res.statusCode=code;res.end(JSON.stringify(obj))};
    const fail=(code,error)=>send(code,{error});
    const expired=()=>fail(401,'Sign in again to continue.');
    try{
      if(req.method==='GET'&&studio.page(route,res))return;
      if(req.method==='GET'&&route==='channels')return send(200,studio.labels);
      if(req.method==='GET'&&route==='contact'){
        const player=identify(req);
        return player?send(200,mail.status(player.id)):expired()
      }
      if(req.method==='GET'&&route==='me'){
        const player=identify(req);
        return send(200,{player:player?profile.get(player.id):null,emailEnabled:mail.enabled})
      }
      if(req.method==='GET'&&route==='history'){
        const player=identify(req);
        if(!player)return expired();
        const {id}=player;
        return send(200,{stats:{...rankedStats.get(id),...stats.get(id)},
          matches:recent.all(id).map(row=>({...row,ranked:!!row.ranked,win:!!row.win,draw:!!row.draw}))})
      }
      if(req.method==='GET'&&route==='leaders'){
        const sort=new URL(req.url,'http://localhost').searchParams.get('sort')||'wins';
        const list=ranks.get(sort);
        return list?send(200,{leaders:list.all()}):fail(400,'Unknown leaderboard.')
      }
      if(req.method!=='POST'||!(methods.has(route)||mail.routes.has(route)||studio.routes.has(route)))return fail(404,'Unknown request.');
      if(!permitted(req))return fail(403,'Reload and try again.');
      const chunks=[];let length=0;
      // A password change carries two strings, each up to 128 escaped code points.
      const maxBody=route==='password'?3328:1536;
      if(Number(req.headers['content-length'])>maxBody)return fail(413,'Request too long.');
      for await(const chunk of req){
        if((length+=chunk.length)>maxBody)return fail(413,'Request too long.');
        chunks.push(chunk)
      }
      let data;
      try{data=JSON.parse(Buffer.concat(chunks).toString())}catch{return fail(400,'Invalid request.')}
      if(!data||typeof data!=='object'||Array.isArray(data))return fail(400,'Invalid request.');
      if(studio.routes.has(route))return await studio.handle(req,route,data,send,fail);
      if(mail.routes.has(route))return await mail.handle(req,route,data,send,fail,studio.ownsDashboard,studio.recovery);
      const dashboard=route==='admin-login';
      if(route==='admin-logout'){
        const previous=adminToken(req);
        if(previous)remove.run(previous);
        setAdmin(res,'');
        return send(200,{active:false})
      }
      const {key:current,remember:remembered}=dashboard?{key:adminToken(req)}:token(req);
      if(route==='logout'){
        if(current){remove.run(current);end(current)}
        set(res,'');return send(200,{player:null})
      }
      if(route==='delete-account'||route==='reset-stats'){
        const self=identify(req);
        if(!self)return expired();
        const {id,name}=self;
        if(!allowed('lifecycle-ip:'+client(req),12)||!allowed('lifecycle-player:'+id,5)){
          res.setHeader('Retry-After','60');
          return fail(429,'Try again in a minute.')
        }
        if(data.confirmName!==name)return fail(400,'Type your player name exactly as shown.');
        if(!existingPassword(data.password))return fail(400,'Enter your current password.');
        if(working>=2)return fail(503,'Server busy. Try again shortly.');
        const person=lookup.get(name),epoch=careerEpoch(id);
        if(person?.id!==id)return expired();
        const key=await runHash(()=>hash(data.password,person.salt));
        const stored=Buffer.from(person.hash,'hex');
        if(stored.length!==key.length||!timingSafeEqual(stored,key))return fail(401,'Check your current password.');
        const outcome=transaction(()=>{
          // Logout, password rotation or another destructive request may
          // have completed while scrypt was running. Recheck under the lock.
          const active=session.get(current,Date.now()),check=lookup.get(name);
          if(active?.id!==id||active.name!==name||check?.id!==id||
             check.hash!==person.hash||check.salt!==person.salt||careerEpoch(id)!==epoch)return null;
          eraseHistory.run(id);
          if(route==='reset-stats'){
            bump.run(id);
            resetTotals.run(id);
            return {player:profile.get(id)}
          }
          const revoked=revokeAll.all(id);
          retire.run(id);
          // Foreign keys remove contacts, consent records, analytics and
          // reset epochs. Disconnect clients only after a successful commit.
          erasePlayer.run(id);
          return {player:null,revoked}
        });
        if(!outcome)return expired();
        if(outcome.revoked){
          mail.clear(id);
          for(const row of outcome.revoked)end(row.token);
          set(res,'')
        }
        return send(200,{player:outcome.player})
      }
      const changing=route==='password',create=route==='register';
      const self=(changing||route==='logout-others')?identify(req):null;
      if(route==='logout-others'){
        if(!self)return expired();
        const rows=revoke.all(self.id,current);
        for(const {token:key} of rows)end(key);
        return send(200,{player:profile.get(self.id),revoked:rows.length})
      }
      if(changing&&!self)return expired();
      const name=dashboard?normal(data.email):changing?self.name:data.name;
      const password=changing?data.currentPassword:data.password;
      const denied=()=>fail(401,'Check your verified admin email and password.');
      if(dashboard&&(!valid(name)||!existingPassword(password)))return denied();
      if(typeof name!=='string'||(!/^[A-Za-z0-9_]{3,14}$/.test(name)&&(create||changing||!valid(normal(name)))))
        return fail(400,create?'Use 3–14 letters, numbers or underscores.':'Enter your player name or verified email.');
      const address=create?normal(data.email):'';
      if(address&&(!valid(address)||!mail.enabled))return fail(400,'Email unavailable. Check the address or leave it blank.');
      if((create&&!newPassword(password))||(changing&&!newPassword(data.newPassword)))
        return fail(400,'Use a password of 8–128 characters.');
      if(!existingPassword(password))return fail(400,'Enter your current password.');
      if(changing&&password===data.newPassword)return fail(400,'Choose a different password.');
      if(!allowed('ip:'+client(req),18)||!allowed('name:'+name.toLowerCase(),8)){
        res.setHeader('Retry-After','60');
        return fail(429,'Try again in a minute.')
      }
      if(working>=2)return fail(503,'Server busy. Try again shortly.');
      const existing=resolveLogin(name);
      let salt=create||!existing?hex(16):existing.salt,key;
      working++;
      try{
        key=await hash(password,salt);
        if(!create){
          const stored=existing?Buffer.from(existing.hash,'hex'):Buffer.alloc(64);
          if(stored.length!==key.length||!timingSafeEqual(stored,key)||!existing)
            return dashboard?denied():fail(401,changing?'Check your current password.':'Check your name and password.');
        }
        if(changing){salt=hex(16);key=await hash(data.newPassword,salt)}
      }finally{working--}
      const remember=changing?remembered:data.remember===true;
      const value=(remember||dashboard?'':'s.')+hex(32),now=Date.now(),removed=[];
      const id=transaction(()=>{
        let uid;
        if(create){
          const result=register.run(name,salt,key.toString('hex'));
          if(!result.changes)return null;
          uid=result.lastInsertRowid
        }else{
          uid=existing.id;
          // Do not reissue a login from credentials revoked during scrypt.
          const check=resolveLogin(name);
          if(check?.hash!==existing.hash||check.id!==uid)return null;
          if(dashboard&&!studio.ownsDashboard(uid,true))return null;
          if(changing){
            if(session.get(current,now)?.id!==uid)return null;
            if(!change.run(salt,key.toString('hex'),uid,existing.hash).changes)return null;
            removed.push(...revoke.all(uid,current))
          }
        }
        removed.push(...purge.all(now));
        if(current)remove.run(current);
        addSession.run(digest(dashboard?'owner:'+value:value),uid,now+(dashboard?8*3600:age)*1000);
        return uid
      });
      if(id===null)return dashboard?denied():create?fail(409,'Name taken. Try another.'):expired();
      if(changing)mail.clear(id);
      if(create&&req.headers.dnt!=='1'&&req.headers['sec-gpc']!=='1')studio.join(id,data.visit);
      const verifyEmail=!!address&&mail.start(id,address);
      if(current)end(current);
      for(const row of removed)end(row.token);
      if(dashboard){
        setAdmin(res,value);
        return send(200,{active:true})
      }
      set(res,value,remember);send(200,{player:profile.get(id),verifyEmail})
    }catch(err){
      console.error('Account request failed',err.code||'internal');
      if(!res.writableEnded)fail(503,'Account service unavailable.')
    }
  }

  function finish(results,ranked,context={}){
    if(!results.length)return;
    const mode=modes[context.variant??0];
    if(!mode)throw RangeError('Invalid match variant');
    const isPublic=!!ranked&&mode==='delivery',knockout=mode==='knockout';
    const at=Date.now(),key=context.matchKey??null;
    const value=n=>{
      if(!Number.isSafeInteger(n)||n<0)throw RangeError('Invalid match count');
      return n
    };
    transaction(()=>{
      for(const result of results){
        const {id,character=null}=result;
        // Rooms capture the epoch on first occupancy and preserve it on
        // reconnect. Skip stale seats without discarding the other scores.
        if(careerEpoch(id)!==(result.careerEpoch??0))continue;
        const win=+!!result.win,draw=+(!win&&!!result.draw);
        const kos=value(result.kos),downs=value(result.downs??0),assists=value(result.assists??0);
        const records=knockout?0:value(result.records),catches=knockout?0:value(result.catches);
        const points=knockout?value(result.points??result.records):3*records+(mode==='delivery'?kos:0);
        const best=value(Math.round(result.best??0));
        const insert=record.run(id,key,at,mode,context.venue??null,character,+isPublic,win,draw,kos,
          downs,assists,records,catches,best,points);
        if(insert.changes)save.run(win,kos,records,catches,points,+isPublic,isPublic?win:0,isPublic?kos:0,isPublic?records:0,id)
      }
    })
  }
  return {handle,identify,watch,finish,careerEpoch,taken:name=>!!lookup.get(name),close:()=>db.close()}
}

function accountsForServer(prefix=''){
  const hosted=!!process.env.RENDER;
  const file=hosted?'/var/data/careers.sqlite':process.env.RR_DATABASE||
    (prefix?':memory:':path.join(__dirname,'.careers','careers.sqlite'));
  try{
    if(hosted&&!fs.readFileSync('/proc/self/mountinfo','utf8').includes(' /var/data '))throw Error('Missing persistent mount');
    if(!hosted&&file!==':memory:')fs.mkdirSync(path.dirname(file),{recursive:true,mode:0o700});
    const accounts=openAccounts(file,hosted);
    if(hosted)console.log('Career storage ready on persistent disk');
    return accounts
  }catch(err){
    console.error('Career storage unavailable. Guest play only.',err.code||'storage');
    return null
  }
}
function serveAccounts(accounts,req,res,route){
  if(accounts)return accounts.handle(req,res,route);
  res.writeHead(503,{'Content-Type':'application/json','Cache-Control':'no-store'});
  res.end(JSON.stringify({error:'Accounts unavailable. Try again later.'}))
}
module.exports={openAccounts,accountsForServer,serveAccounts};
