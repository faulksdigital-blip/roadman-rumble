'use strict';
// One database for the single game server. No career or score writes from HTTP.
const {randomBytes,createHash,scrypt,timingSafeEqual}=require('node:crypto');
const derive=require('node:util').promisify(scrypt);
const path=require('node:path'),fs=require('node:fs');
const age=30*86400;
const digest=token=>createHash('sha256').update(token).digest('hex');
const hex=bytes=>randomBytes(bytes).toString('hex');

function openAccounts(filename,secure=!!process.env.RENDER){
  const {DatabaseSync}=require('node:sqlite');
  const db=new DatabaseSync(filename);
  db.exec(`
    PRAGMA journal_mode=WAL;
    PRAGMA foreign_keys=ON;
    PRAGMA busy_timeout=250;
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
  `);
  const session=db.prepare('SELECT player AS id,name FROM sessions JOIN players ON player=id WHERE token=? AND expires>?');
  const profile=db.prepare('SELECT name,matches,wins,kos,records,catches,best FROM players WHERE id=?');
  const lookup=db.prepare('SELECT id,salt,hash FROM players WHERE name=?');
  const register=db.prepare('INSERT OR IGNORE INTO players(name,salt,hash) VALUES(?,?,?)');
  const save=db.prepare(`UPDATE players SET matches=matches+1,wins=wins+?,kos=kos+?,
    records=records+?,catches=catches+?,best=max(best,?),
    publicMatches=publicMatches+?,publicWins=publicWins+?,publicKos=publicKos+?,
    publicRecords=publicRecords+? WHERE id=?`);
  const ranks=new Map();
  for(const [sort,col] of [['wins','publicWins'],['kos','publicKos'],['records','publicRecords']]){
    db.exec('CREATE INDEX IF NOT EXISTS rank_'+sort+' ON players('+col+' DESC,name) WHERE publicMatches>0');
    ranks.set(sort,db.prepare('SELECT name,'+col+' AS value FROM players WHERE publicMatches>0 ORDER BY '+col+' DESC,name LIMIT 10'))
  }
  const cookie=secure?'__Host-rr':'rr_local';
  function token(req){
    const value=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookie+'='));
    return value?digest(value.slice(cookie.length+1)):''
  }
  function identify(req){
    const key=token(req);
    return key?session.get(key,Date.now()):null
  }
  function set(res,value){
    res.setHeader('Set-Cookie',cookie+'='+value+'; HttpOnly; SameSite=Lax; Path=/; Max-Age='+(value?age:0)+(secure?'; Secure':''))
  }
  // Bound memory and CPU while the match simulation is running.
  const attempts=new Map();
  let working=0;
  function allowed(key,limit){
    const now=Date.now();
    if(attempts.size>2048){
      for(const [k,v] of attempts)if(v.until<=now)attempts.delete(k);
      if(attempts.size>2048&&!attempts.has(key))return false
    }
    const prev=attempts.get(key);
    if(!prev||prev.until<=now){attempts.set(key,{until:now+60000,count:1});return true}
    return ++prev.count<=limit
  }
  async function handle(req,res,route){
    res.setHeader('Content-Type','application/json');
    res.setHeader('Cache-Control','no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    const send=(code,obj)=>{res.statusCode=code;res.end(JSON.stringify(obj))};
    const fail=(code,error)=>send(code,{error});
    try{
      if(req.method==='GET'&&route==='me'){
        const player=identify(req);
        return send(200,{player:player?profile.get(player.id):null})
      }
      if(req.method==='GET'&&route==='leaders'){
        const sort=new URL(req.url,'http://localhost').searchParams.get('sort')||'wins';
        const list=ranks.get(sort);
        return list?send(200,{leaders:list.all()}):fail(400,'Unknown leaderboard.')
      }
      if(req.method!=='POST'||!['login','register','logout'].includes(route))return fail(404,'Unknown request.');
      if((!secure&&!/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(req.headers.host))||
        req.headers.origin!==(secure?'https://':'http://')+req.headers.host||
        req.headers['content-type']?.split(';')[0]!=='application/json')return fail(403,'Reload and try again.');
      const chunks=[];let length=0;
      for await(const chunk of req){
        if((length+=chunk.length)>1536)return fail(413,'Request too long.');
        chunks.push(chunk)
      }
      let data;
      try{data=JSON.parse(Buffer.concat(chunks).toString())}catch{return fail(400,'Invalid request.')}
      if(route==='logout'){
        db.prepare('DELETE FROM sessions WHERE token=?').run(token(req));
        set(res,'');return send(200,{player:null})
      }
      const {name,password}=data||{};
      if(typeof name!=='string'||!/^[A-Za-z0-9_]{3,14}$/.test(name))return fail(400,'Use 3–14 letters, numbers or underscores.');
      if(typeof password!=='string'||password.length<12||password.length>128)return fail(400,'Use a password of 12–128 characters.');
      const ip=secure?(req.headers['cf-connecting-ip']||req.socket.remoteAddress):req.socket.remoteAddress;
      if(!allowed('ip:'+ip,18)||!allowed('name:'+name.toLowerCase(),8))return fail(429,'Try again in a minute.');
      if(working>=2)return fail(503,'Server busy. Try again shortly.');
      const existing=lookup.get(name),create=route==='register';
      const salt=!create&&existing?existing.salt:hex(16);
      let key;
      working++;
      try{key=await derive(password,salt,64,{N:32768,r:8,p:3,maxmem:48*1024*1024})}finally{working--}
      let id;
      if(create){
        const record=register.run(name,salt,key.toString('hex'));
        if(!record.changes)return fail(409,'Name taken. Try another.');
        id=record.lastInsertRowid
      }else{
        if(!existing||!timingSafeEqual(Buffer.from(existing.hash,'hex'),key))return fail(401,'Check your name and password.');
        id=existing.id
      }
      const value=hex(32);
      db.prepare('DELETE FROM sessions WHERE expires<=? OR token=?').run(Date.now(),token(req));
      db.prepare('INSERT INTO sessions(token,player,expires) VALUES(?,?,?)').run(digest(value),id,Date.now()+age*1000);
      set(res,value);send(200,{player:profile.get(id)})
    }catch(err){
      console.error('Account request failed',err.code);
      if(!res.writableEnded)fail(503,'Account service unavailable.')
    }
  }
  function finish(results,ranked){
    if(!results.length)return;
    db.exec('BEGIN IMMEDIATE');
    try{
      for(const {id,win,kos,records,catches} of results){
        save.run(win,kos,records,catches,kos+3*records,+ranked,ranked?win:0,ranked?kos:0,ranked?records:0,id)
      }
      db.exec('COMMIT')
    }catch(error){db.exec('ROLLBACK');throw error}
  }
  return {handle,identify,finish,taken:name=>!!lookup.get(name),close:()=>db.close()}
}

function accountsForServer(prefix=''){
  const hosted=!!process.env.RENDER;
  // Never create an ephemeral production database when the mount is missing.
  const file=hosted?'/var/data/careers.sqlite':process.env.RR_DATABASE||
    (prefix?':memory:':path.join(__dirname,'.careers','careers.sqlite'));
  try{
    if(hosted&&!fs.readFileSync('/proc/self/mountinfo','utf8').includes(' /var/data '))throw Error('Missing persistent mount');
    if(!hosted&&file!==':memory:')fs.mkdirSync(path.dirname(file),{recursive:true,mode:0o700});
    const accounts=openAccounts(file,hosted);
    if(hosted)console.log('Career storage ready on persistent disk');
    return accounts
  }catch(err){
    console.error('Career storage unavailable. Guest play only.',err.message);
    return null
  }
}
function serveAccounts(accounts,req,res,route){
  if(accounts)return accounts.handle(req,res,route);
  res.writeHead(503,{'Content-Type':'application/json','Cache-Control':'no-store'});
  res.end(JSON.stringify({error:'Accounts unavailable. Try again later.'}))
}
module.exports={openAccounts,accountsForServer,serveAccounts};
