'use strict';
// Same-origin measurement. No analytics cookies, IP log, user-agent log,
// raw referrer, search terms, e-mail addresses or persistent guest IDs.
const {randomBytes,timingSafeEqual,createHash}=require('node:crypto');
const digest=value=>createHash('sha256').update(value).digest();
const fs=require('node:fs'),path=require('node:path');
const DAY=86400000,ttl=30*60000;
const modes=['Delivery','Knockout','Crossfade','Sound Check','Time Trial','Free Run','Tutorial'];
const channels=['direct','invite','youtube','twitch','google','bing','instagram','discord','tiktok','reddit','facebook','twitter','opengame','other','newsletter'];
const word=x=>typeof x==='string'&&/^[a-z0-9_-]{1,40}$/i.test(x)?x.toLowerCase():'';
const creative=(process.env.RR_CAMPAIGNS||'launch,stream,clip,playtest,creator,alpha,beta').split(',').map(word).filter(Boolean).slice(0,100);
const choice=(x,allowed,other)=>allowed.includes(word(x))?word(x):other;
function schema(db){
  db.exec(`
    CREATE TABLE IF NOT EXISTS traffic(
      day INTEGER, source TEXT, campaign TEXT, engine TEXT, visits INTEGER DEFAULT 0,
      played INTEGER DEFAULT 0, signups INTEGER DEFAULT 0, seconds INTEGER DEFAULT 0,
      PRIMARY KEY(day,source,campaign,engine)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS activity(
      day INTEGER, mode TEXT, map INTEGER, member INTEGER, seconds INTEGER,
      PRIMARY KEY(day,mode,map,member)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS players_daily(
      day INTEGER, player INTEGER REFERENCES players(id) ON DELETE CASCADE, seconds INTEGER,
      PRIMARY KEY(day,player)
    ) STRICT;
    CREATE INDEX IF NOT EXISTS daily_player ON players_daily(player,day);
    CREATE TABLE IF NOT EXISTS player_totals(
      player INTEGER PRIMARY KEY REFERENCES players(id) ON DELETE CASCADE, joined INTEGER, firstPlay INTEGER,
      lastPlay INTEGER, seconds INTEGER DEFAULT 0
    ) STRICT;
    CREATE INDEX IF NOT EXISTS signup_day ON player_totals(joined);
    CREATE TABLE IF NOT EXISTS dashboard_owner(
      singleton INTEGER PRIMARY KEY CHECK(singleton=1),
      player INTEGER UNIQUE REFERENCES players(id) ON DELETE SET NULL,
      grantDigest TEXT NOT NULL
    ) STRICT;
  `)
}
function report(db,days,now=Date.now()){
  const today=Math.floor(now/DAY),from=today-days+1;
  const all=(sql,...a)=>db.prepare(sql).all(...a);
  const get=(sql,...a)=>db.prepare(sql).get(...a);
  const metrics='sum(visits) visits,sum(played) played,sum(signups) signups,sum(seconds) seconds';
  const reach=key=>all('SELECT '+key+', '+metrics+' FROM traffic WHERE day>=? GROUP BY '+key+' ORDER BY visits DESC',from);
  const active=get(`SELECT count(*) players,coalesce(sum(seconds),0) seconds,
    coalesce(sum(days>1),0) AS "returning",coalesce(sum(seconds>=1800),0) halfHour,
    coalesce(sum(seconds>=7200),0) twoHours FROM
    (SELECT player,count(*) days,sum(seconds) seconds FROM players_daily WHERE day>=? GROUP BY player)`,from);
  const players=get('SELECT count(*) total FROM players');
  const mail=get('SELECT count(*) verified,coalesce(sum(subscribed),0) subscribed FROM contacts');
  const gameplay=all('SELECT mode,map,member,sum(seconds) seconds FROM activity WHERE day>=? GROUP BY mode,map,member ORDER BY seconds DESC',from);
  const retention=[1,7,30].map(n=>({n,...get(`SELECT count(*) eligible,count(d.player) returned
    FROM player_totals t LEFT JOIN players_daily d ON t.player=d.player AND d.day=t.firstPlay+?
    WHERE t.firstPlay>=? AND t.firstPlay+?<?`,n,from,n,today)}));
  const matches=get('SELECT count(*) entries,count(DISTINCT matchKey) matches FROM career_matches WHERE at>=?',from*DAY);
  return {days,today,active,players,mail,gameplay,retention,matches,sources:reach('source'),campaigns:reach('campaign'),
    engines:reach('engine'),trend:reach('day'),daily:all('SELECT day,count(*) players FROM players_daily WHERE day>=? GROUP BY day',from)}
}
// An operator may nominate ONE existing, unlinked legacy account for the
// configured owner inbox. No player name from an HTTP request is trusted.
// Pin the original account and password generation at startup, including a
// missing match, so a restart cannot transfer a grant to a new registration.
function legacyOwnerRecovery(db,grant,request,transaction){
  if(!request)return;
  const spec=typeof request==='string'&&/^(\d{13}):([0-9a-f]{64})$/.exec(request);
  const deadline=Number(spec?.[1]),now=Date.now();
  if(!spec||deadline<=now||deadline>now+DAY)return;
  const fingerprint=s=>digest(s).toString('hex');
  const ticket=fingerprint(grant+':'+request);
  const pin=transaction(()=>{
    db.exec(`CREATE TABLE IF NOT EXISTS owner_recovery(
      ticket TEXT PRIMARY KEY, player INTEGER REFERENCES players(id) ON DELETE SET NULL,
      stamp TEXT, expires INTEGER NOT NULL
    ) STRICT`);
    db.prepare('DELETE FROM owner_recovery WHERE expires<=?').run(now);
    const current=db.prepare('SELECT player,stamp FROM owner_recovery WHERE ticket=?').get(ticket);
    if(current)return current;
    let player=null,stamp=null;
    if(!db.prepare('SELECT 1 FROM dashboard_owner').get()){
      for(const row of db.prepare('SELECT id,name,salt FROM players WHERE NOT EXISTS (SELECT 1 FROM contacts WHERE player=players.id)').iterate()){
        if(fingerprint(row.name.toLowerCase())!==spec[2])continue;
        player=row.id;stamp=fingerprint(row.salt);break
      }
    }
    db.prepare('INSERT INTO owner_recovery VALUES(?,?,?,?)').run(ticket,player,stamp,deadline);
    return {player,stamp}
  });
  const lookup=db.prepare(`SELECT id,hash,salt FROM players WHERE id=?
    AND NOT EXISTS (SELECT 1 FROM contacts WHERE player=players.id)
    AND NOT EXISTS (SELECT 1 FROM dashboard_owner)`);
  function candidate(){
    if(!pin.player||Date.now()>=deadline)return;
    const player=lookup.get(pin.player);
    if(player&&fingerprint(player.salt)===pin.stamp)return player
  }
  console.info('Owner recovery window: '+(candidate()?'ready':'unavailable'));
  return email=>fingerprint(email)===grant?candidate():undefined
}
function studioService(db,{allowed,identify,client,transaction,mail,options,adminSession}){
  schema(db);
  // Bind once to the player whose verified email matches the configured owner.
  // Keep ownership on the player through verified address changes. Deletion
  // leaves a vacant grant so registering the same address cannot reclaim it.
  const grant=options.ownerDigest??process.env.RR_ADMIN_EMAIL_SHA256;
  const enabled=typeof grant==='string'&&/^[0-9a-f]{64}$/.test(grant);
  const owner=db.prepare('SELECT player,grantDigest FROM dashboard_owner WHERE singleton=1');
  const contact=db.prepare('SELECT email FROM contacts WHERE player=? AND verified>0');
  const bind=db.prepare(`INSERT INTO dashboard_owner(singleton,player,grantDigest) VALUES(1,?,?)
    ON CONFLICT(singleton) DO UPDATE SET player=excluded.player,grantDigest=excluded.grantDigest
    WHERE grantDigest<>excluded.grantDigest`);
  function ownsDashboard(id,claim=false){
    if(!enabled||!id)return false;
    const address=contact.get(id)?.email;
    if(!address)return false;
    const pinned=owner.get();
    if(pinned?.grantDigest===grant)return pinned.player===id;
    if(!claim||digest(address.trim().toLowerCase()).toString('hex')!==grant)return false;
    return bind.run(id,grant).changes===1
  }
  if(enabled&&owner.get()?.grantDigest!==grant){
    let match;
    for(const row of db.prepare('SELECT player,email FROM contacts WHERE verified>0').iterate()){
      if(digest(row.email.trim().toLowerCase()).toString('hex')===grant){match=row.player;break}
    }
    if(match)ownsDashboard(match,true)
  }
  function ownerState(){
    if(!enabled)return 'disabled';
    const pin=owner.get();
    if(pin?.grantDigest!==grant)return 'awaiting-verification';
    return pin.player?'linked':'revoked'
  }
  const recovery=enabled&&mail.enabled?legacyOwnerRecovery(db,grant,
    options.ownerRecovery??process.env.RR_OWNER_RECOVERY,transaction):undefined;
  // Only the verifier needs to be deployed. An invalid verifier fails closed.
  const verifier=options.adminDigest??process.env.RR_INSIGHTS_SHA256;
  const key=options.adminKey??process.env.RR_INSIGHTS_KEY;
  const expected=verifier!==undefined?
    (/^[0-9a-f]{64}$/i.test(verifier)?Buffer.from(verifier,'hex'):null):
    (key?.length>=32?digest(key):null);
  const visits=new Map(),now=options.clock||Date.now;
  const traffic=db.prepare(`INSERT INTO traffic(day,source,campaign,engine,visits,played,signups,seconds) VALUES(?,?,?,?,?,?,?,?)
    ON CONFLICT(day,source,campaign,engine) DO UPDATE SET visits=visits+excluded.visits,played=played+excluded.played,
    signups=signups+excluded.signups,seconds=seconds+excluded.seconds`);
  const daily=db.prepare(`INSERT INTO players_daily VALUES(?,?,?) ON CONFLICT(day,player) DO UPDATE SET seconds=seconds+excluded.seconds`);
  const lifetime=db.prepare(`INSERT INTO player_totals(player,firstPlay,lastPlay,seconds) VALUES(?,?,?,?)
    ON CONFLICT(player) DO UPDATE SET firstPlay=coalesce(firstPlay,excluded.firstPlay),lastPlay=excluded.lastPlay,seconds=seconds+excluded.seconds`);
  const play=db.prepare(`INSERT INTO activity VALUES(?,?,?,?,?) ON CONFLICT(day,mode,map,member) DO UPDATE SET seconds=seconds+excluded.seconds`);
  const reg=db.prepare('INSERT OR IGNORE INTO player_totals(player,joined) VALUES(?,?)');
  let cleaned=-1;
  function clean(t,day){
    if(day!==cleaned){
      db.prepare('DELETE FROM players_daily WHERE day<?').run(day-89);
      for(const table of ['traffic','activity'])db.prepare('DELETE FROM '+table+' WHERE day<?').run(day-364);
      cleaned=day
    }
    for(const [k,v] of visits)if(t-v.last>ttl)visits.delete(k)
  }
  function join(id,key){
    const time=now(),day=Math.floor(time/DAY);
    try{
      const v=visits.get(key);
      if(!v||time-v.last>ttl)return;
      reg.run(id,day);
      traffic.run(day,...v.dim,0,0,1,0)
    }catch{console.warn('Signup measurement skipped')}
  }
  function page(route,res){
    if(!['studio','unsubscribe','privacy'].includes(route))return false;
    res.setHeader('Content-Type','text/html; charset=utf-8');
    res.setHeader('Content-Security-Policy',"default-src 'none'; img-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; script-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
    res.setHeader('X-Robots-Tag','noindex, nofollow');
    res.end(fs.readFileSync(path.join(__dirname,'studio.html')));return true
  }
  function handle(req,route,data,send,fail){
    const ip=client(req),t=now(),day=Math.floor(t/DAY);
    if(route==='admin-session')return send(200,{active:ownsDashboard(adminSession(req))});
    if(route==='insights'){
      if(!expected&&!enabled)return fail(503,'Owner access is not configured.');
      const auth=req.headers.authorization||'';
      const authorized=auth?expected&&auth.startsWith('Bearer ')&&timingSafeEqual(digest(auth.slice(7)),expected):
        ownsDashboard(adminSession(req));
      if(!authorized){
        if(!allowed('admin:'+ip,6))return fail(429,'Try again in a minute.');
        return fail(403,'Access denied.')
      }
      if(!allowed('reports',40))return fail(429,'Try again in a minute.');
      const days=[7,28,90].includes(data.days)?data.days:28;
      return send(200,{...report(db,days,t),ownerState:ownerState()})
    }
    if(req.headers.dnt==='1'||req.headers['sec-gpc']==='1')return send(200,{off:true});
    if(route==='visit'){
      if(!allowed('visits:'+ip,80))return fail(429,'Try again later.');
      clean(t,day);
      if(visits.size>=5000)return fail(503,'At capacity.');
      const dim=[choice(data.source,channels,'other'),choice(data.campaign,creative,'none'),choice(data.engine,['unreal','classic'],'unknown')];
      const key=randomBytes(16).toString('hex');
      visits.set(key,{dim,last:t,played:false,seq:0});
      traffic.run(day,...dim,1,0,0,0);
      return send(200,{visit:key})
    }
    const v=visits.get(data.visit);
    if(!v||t-v.last>ttl)return fail(410,'Visit expired.');
    if(!Number.isSafeInteger(data.seq)||data.seq<=v.seq)return send(200,{ok:true});
    if(!modes.includes(data.mode)||![0,1,2].includes(data.map)||!Number.isInteger(data.seconds)||data.seconds<1||data.seconds>30)
      return fail(400,'Bad sample.');
    const seconds=Math.min(data.seconds,Math.floor((t-v.last)/1000));
    if(seconds<1)return send(200,{ok:true});
    const id=identify(req)?.id;
    transaction(()=>{
      traffic.run(day,...v.dim,0,+!v.played,0,seconds);
      play.run(day,data.mode,data.map,+!!id,seconds);
      if(id){daily.run(day,id,seconds);lifetime.run(id,day,day,seconds)}
    });
    v.last=t;v.played=true;v.seq=data.seq;
    return send(200,{ok:true})
  }
  return {join,page,handle,ownsDashboard,recovery,labels:{channels,creative},routes:new Set(['visit','pulse','admin-session','insights'])}
}
module.exports={studioService,report};
