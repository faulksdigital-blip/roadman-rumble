'use strict';
const createMatch=require('./delivery-engine');
let currentBuild;
const {WebSocketServer,WebSocket}=require('ws');
const {randomBytes,createHash}=require('crypto');
const fs=require('fs'),path=require('path');

function roomsForDelivery(server,endpoint,classic,makeGame=createMatch,accounts=null){
  const wss=new WebSocketServer({noServer:true,maxPayload:4096,perMessageDeflate:{
    serverNoContextTakeover:true,clientNoContextTakeover:true,threshold:1024,
    zlibDeflateOptions:{level:1,memLevel:5}
  }});
  // Only a reviewed game origin may open a guest socket. Never forward a
  // website session or let portal guests enter web or invitation rooms.
  const jamOrigins=new Set((process.env.RR_OPENGAME_ORIGINS||'').split(',').map(s=>s.trim())
    .filter(s=>/^https:\/\/[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.opengame\.gg$/.test(s)));
  const rooms=new Map();
  const send=(ws,data)=>{
    if(ws.readyState===WebSocket.OPEN)ws.send(typeof data==='string'?data:JSON.stringify(data))
  };
  function broadcast(r,data,skip=null){
    const json=JSON.stringify(data);
    for(const ws of r.seats)if(ws&&ws!==skip){
      if(ws.bufferedAmount>1500000){ws.terminate();continue}

      send(ws,json)
    }
  }
  // The lobby captain may start the round. Only the server can advance it.
  const STEP=1000/60;
  function stopRound(r){
    clearTimeout(r.pump);r.game=null;r.reserved.fill(null)
  }
  function dropRoom(r){
    cancelStart(r);stopRound(r);rooms.delete(r.code)
  }
  function publish(r){
    const frame=r.game.snapshot();
    // Final frames are always sent on the ordered socket. Attach the
    // winning path once. The rest of the countdown carries only the clock.
    if(r.game.m.replay){frame.replay=r.game.m.replay;r.game.m.replay=null}
    frame.hz=r.hz;frame.ms=+r.cost.toFixed(2);
    const base=JSON.stringify(frame).slice(0,-1);
    for(const s of r.seats)if(s&&s.readyState===WebSocket.OPEN){
      if(s.bufferedAmount>350000){s.terminate();continue}
      if(s.bufferedAmount>24000&&!frame.end)continue;
      send(s,base+',"you":'+JSON.stringify(r.game.personal(s.seat))+'}')
    }
  }
  // A seat may have been controlled by a bot or another player. Track just
  // the increments earned between a human taking control and disconnecting.
  function track(ws,r,prior){
    // A public seat can already have a bot's stats. The HUD, local PB,
    // SDK and signed-in career must credit the same human-only intervals.
    const a=r.game.players[ws.seat];
    const stats=ws.stats=prior||{id:ws.player?.id,kos:0,downs:0,records:0,catches:0};
    a.best=stats.best||0;a.assists=stats.assists||0;
    ws.base={kos:a.kills,downs:a.deaths,records:a.banked,catches:a.catches};
    return [a.kills-stats.kos,a.deaths-stats.downs,a.banked-stats.records,a.catches-stats.catches]
  }
  function collect(ws,r){
    if(!ws.stats||!ws.base)return;
    const a=r.game.players[ws.seat],stats=ws.stats;
    stats.kos+=Math.max(0,a.kills-ws.base.kos);
    stats.downs+=Math.max(0,a.deaths-ws.base.downs);
    stats.assists=a.assists;stats.best=a.best;
    stats.records+=Math.max(0,a.banked-ws.base.records);
    stats.catches+=Math.max(0,a.catches-ws.base.catches);
    ws.base=null;
    stats.win=+(r.game.m.winner===a.team);
    return stats
  }
  function record(r){
    if(!accounts||r.jam)return;
    const results=r.seats.filter(Boolean).map(ws=>collect(ws,r)).filter(stats=>stats?.id!=null);
    try{accounts.finish(results,!r.inviteOnly&&!r.variant)}
    catch(error){console.error('Career write failed',error.code)}
  }
  function startGame(r){
    r.game=makeGame(r.level,r.venue,r.variant);
    r.hz=60;r.cost=0;
    let next=performance.now()+STEP,start=next-STEP,count=0,total=0,frames=0;
    function run(){
      const now=performance.now();
      // If a whole party loses its connection, don't let eight bots decide
      // the result. Public play and rooms with even one human keep moving.
      if(r.party&&!r.done&&!r.seats.some(Boolean)){
        start=now;next=now+STEP;count=total=frames=0;
        r.pump=setTimeout(run,100);
        return
      }
      try{
        let steps=0;
        while(next<=now&&steps<6){
          r.game.step();next+=STEP;steps++
        }
        if(next<=now)next=now+STEP;
        count+=steps;frames+=steps;total+=performance.now()-now;
        if(now-start>=1000){
          r.hz=Math.round(1000*count/(now-start));r.cost=total/count;
          start=now;count=total=0
        }
        if(r.game.m.closed&&!r.done){r.done=true;record(r)}
        const end=r.done&&r.game.m.cut<=0;
        if(frames>=3||end){publish(r);frames%=3}
        if(end){
          stopRound(r);
          if(r.party&&r.seats.some(Boolean))backToLobby(r);
          else{
            dropRoom(r);
            for(const s of r.seats)if(s){s.match=null;s.close()}
          }
          return
        }
        r.pump=setTimeout(run,Math.max(1,next-performance.now()))
      }catch(err){
        console.error('Delivery match stopped',err.stack);
        dropRoom(r);
        for(const s of r.seats)if(s){s.match=null;reject(s,'Match interrupted. Please rejoin.')}
      }
    }
    r.pump=setTimeout(run,STEP)
  }
  function startSeat(s,r,type,solo=false,resume=false,prior=null){
    s.token=randomBytes(24).toString('hex');
    r.game.occupy(s.seat,s.label,resume,solo);
    const offsets=track(s,r,prior);
    send(s,{t:type,offsets,code:r.code,host:r.host,id:s.seat,level:r.level,venue:r.venue,variant:r.variant,party:r.party,token:s.token})
  }
  function available(r,i){return !r.seats[i]&&!(r.reserved[i]?.until>Date.now())}
  function vacancy(r){return r.seats.some((_,i)=>available(r,i))}
  function resume(ws,o){
    const r=rooms.get(o.code);
    if(!r?.game||r.jam!==ws.jam||r.build!==o.build||typeof o.token!=='string'||!o.token)return reject(ws,'Match no longer available.');
    const i=r.seats.findIndex((s,i)=>s?.token===o.token||
      (!s&&r.reserved[i]?.token===o.token&&r.reserved[i].reclaimUntil>Date.now()));
    if(i<0)return reject(ws,'Reconnection expired.');
    const old=r.seats[i];
    const seat=old||r.reserved[i];
    if(ws.player?.id!==seat.player?.id)return reject(ws,'Sign in again before rejoining.');
    if(old)collect(old,r);
    ws.label=seat.label;
    if(old){old.match=null;old.terminate()}
    r.reserved[i]=null;r.seats[i]=ws;ws.seat=i;ws.match=r;
    if(!r.seats[r.host])r.host=i;
    startSeat(ws,r,'seat',false,!!old,seat.stats);roster(r)
  }
  function roster(r){
    broadcast(r,{t:'roster',host:r.host,code:r.code,names:r.seats.map(s=>s?s.label:null)})
  }
  server.on('upgrade',(req,socket,head)=>{
    const url=req.url.split('?')[0];
    if(classic&&url==='/ws')return classic.handleUpgrade(req,socket,head,ws=>classic.emit('connection',ws,req));
    if(url!==endpoint||wss.clients.size>=128){socket.destroy();return}
    const origin=req.headers.origin;
    req.jam=jamOrigins.has(origin);
    if(origin&&!req.jam&&origin!=='https://'+req.headers.host&&origin!=='http://'+req.headers.host){
      socket.destroy();return
    }
    wss.handleUpgrade(req,socket,head,ws=>wss.emit('connection',ws,req))
  });
  function seat(r,role){
    const pop=i=>r.seats.slice(i,i+4).filter(Boolean).length;
    const first=pop(0)<=pop(4)?0:4;
    if(available(r,first+role))return first+role;
    if(pop(0)===pop(4)&&available(r,4-first+role))return 4-first+role;
    const best=r.seats.findIndex((_,i)=>available(r,i)&&(i&4)===first);
    return best>=0?best:r.seats.findIndex((_,i)=>available(r,i))
  }
  function reject(ws,message){
    send(ws,{t:'error',message});
    ws.close()
  }
  function label(ws,name){
    if(ws.jam)return 'DJ '+(ws.seat+1);
    if(ws.player)return ws.player.name;
    const guest=nickname(name,ws.seat);
    return accounts?.taken(guest)?'DJ '+(ws.seat+1):guest
  }
  function nickname(name,slot){
    return (typeof name==='string'?name:'').replace(/[^\p{L}0-9 ._-]/gu,'').trim().slice(0,14)||'DJ '+(slot+1)
  }
  function cancelStart(r){
    clearInterval(r.timer);r.timer=null;r.count=0
  }
  function waiting(r){
    const info={t:'waiting',code:r.code,host:r.host,names:r.seats.map(s=>s?.label||null),
      ready:r.seats.map(s=>!!s?.ready),count:r.count,level:r.level,venue:r.venue,variant:r.variant};
    for(const ws of r.seats)if(ws)send(ws,{...info,id:ws.seat})
  }
  function backToLobby(r){
    r.done=false;r.waiting=true;
    r.venue=r.variant?(r.venue===1?2:1):(r.venue+1)%3;
    for(const s of r.seats)if(s)s.ready=false;
    waiting(r)
  }
  function allReady(r){return r.seats.every(s=>!s||s.ready&&s.readyState===WebSocket.OPEN)}
  function startRound(r){
    r.count=3;waiting(r);
    r.timer=setInterval(()=>{
      if(!allReady(r)){cancelStart(r);waiting(r);return}
      if(--r.count){waiting(r);return}
      cancelStart(r);r.waiting=false;
      startGame(r);
      // Keeping the same sockets reserves all eight seats atomically.
      for(const s of r.seats)if(s){
        s.ready=false;
        startSeat(s,r,'launch',s.seat<4&&r.seats.filter(Boolean).length===1)
      }
      roster(r)
    },1000);
    r.timer.unref()
  }
  function lobbyAction(ws,r,msg){
    switch(msg.t){
      case 'pitch':{
        if(ws.seat!==r.host||![0,1].includes(msg.variant)||![0,1,2].includes(msg.venue))return;
        if(msg.variant&&!msg.venue||r.venue===msg.venue&&r.variant===msg.variant)return;
        cancelStart(r);r.variant=msg.variant;r.venue=msg.venue;
        for(const s of r.seats)if(s)s.ready=false;
        break
      }
      case 'level':
        if(ws.seat!==r.host||![0,1,2].includes(msg.level)||msg.level===r.level)return;
        cancelStart(r);r.level=msg.level;
        for(const s of r.seats)if(s)s.ready=false;
        break;
      case 'pick':{
        const i=msg.id;
        if(!Number.isInteger(i)||i<0||i>7||r.seats[i]){waiting(r);return}
        cancelStart(r);
        if(ws.seat===r.host)r.host=i;
        r.seats[ws.seat]=null;ws.seat=i;r.seats[i]=ws;ws.ready=false;
        break
      }
      case 'name':
        ws.label=label(ws,msg.name);break;
      case 'ready':
        if(msg.value!==true)cancelStart(r);
        ws.ready=msg.value===true;break;
      case 'start':
        if(ws.seat===r.host&&!r.count&&allReady(r))startRound(r);
        return;
      default:return
    }
    waiting(r)
  }
  function enter(ws,msg){
    const pre=msg.t==='party',role=Number.isInteger(msg.role)&&msg.role>=0&&msg.role<4?msg.role:0;
    const code=typeof msg.code==='string'&&/^[0-9A-F]{8}$/.test(msg.code)?msg.code:'';
    const build=typeof msg.build==='string'?msg.build.slice(0,18):'';
    if(currentBuild&&build!==currentBuild)return reject(ws,'Refresh for the latest multiplayer build.');
    if(ws.jam&&(pre||msg.code||msg.variant))return reject(ws,'Quick play only.');
    if(msg.code&&!code)return reject(ws,'Check the eight-character code.');
    if(ws.player&&Array.from(rooms.values()).some(room=>room.seats.some(other=>other?.player?.id===ws.player.id)||
      room.reserved.some(seat=>seat?.until>Date.now()&&seat.player?.id===ws.player.id)))
      return reject(ws,'Already playing. Close the other match first.');
    const level=[0,1,2].includes(msg.level)?msg.level:1;
    const variant=+(msg.variant===1),venue=[1,2].includes(msg.venue)?msg.venue:variant;
    let r=code?rooms.get(code):pre?null:Array.from(rooms.values()).find(m=>m.jam===ws.jam&&!m.inviteOnly&&!m.done&&m.level===level&&m.variant===variant&&m.venue===venue&&m.build===build&&vacancy(m));
    if(pre&&code&&!r)return reject(ws,'Lobby closed or code not found.');
    if(r){
      if(r.jam!==ws.jam)return reject(ws,'Match unavailable.');
      if(r.done)return reject(ws,'Round ending. Try again shortly.');
      if(r.build!==build)return reject(ws,'Refresh to match the current version.');
      if(!vacancy(r))return reject(ws,'All eight places are taken.');
      if(pre&&!r.waiting){send(ws,{t:'running',code:r.code});ws.close();return}
      if(!pre&&r.waiting)return reject(ws,'Join the lobby first.');
      if(r.waiting)cancelStart(r)
    }else{
      if(rooms.size>=16)return reject(ws,'All match rooms are busy. Try again shortly.');
      let id=code||randomBytes(4).toString('hex').toUpperCase();
      while(rooms.has(id))id=randomBytes(4).toString('hex').toUpperCase();
      r={code:id,jam:ws.jam,inviteOnly:pre||!!code,party:pre,waiting:pre,count:0,level,venue,variant,
        reserved:Array(8).fill(null),seats:Array(8).fill(null),host:role,build};
      rooms.set(id,r)
    }
    // A fresh authenticated join supersedes this player's soft holds.
    // The guard above has already rejected an active or reserved seat.
    if(ws.player)for(const room of rooms.values()){
      for(let i=0;i<8;i++)if(room.reserved[i]?.player?.id===ws.player.id)room.reserved[i]=null
    }
    ws.seat=seat(r,role);r.reserved[ws.seat]=null;ws.match=r;ws.ready=false;
    if(r.host<0)r.host=ws.seat;
    ws.label=label(ws,msg.name);
    r.seats[ws.seat]=ws;
    if(pre){waiting(r);return}
    const fresh=!r.game;
    if(fresh)startGame(r);
    startSeat(ws,r,'seat',fresh);
    roster(r)
  }
  wss.on('connection',(ws,req)=>{
    ws.jam=req.jam;
    try{if(!ws.jam)ws.player=accounts?.identify(req)}catch{return reject(ws,'Could not load your profile. Try again.')}
    ws.lastSeen=ws.started=Date.now();ws.window=0;ws.count=0;
    ws.on('error',()=>ws.terminate());
    ws.on('pong',()=>{ws.lastSeen=Date.now();ws.rtt=Math.min(500,ws.lastSeen-ws.pingAt)});
    ws.on('message',(buf,binary)=>{
      if(binary||buf.length>4096)return;
      const now=Date.now();ws.lastSeen=now;
      if(now-ws.window>=1000){ws.window=now;ws.count=0}
      if(++ws.count>115)return;
      let o;try{o=JSON.parse(buf)}catch{return}
      if(!o||typeof o!=='object')return;
      const r=ws.match;
      if(!r){if(o.t==='resume')return resume(ws,o);if((o.t==='join'||o.t==='party')&&buf.length<600)enter(ws,o);return}
      if(o.t==='leave'){depart(true);ws.close();return}
      if(o.t==='ping'&&Number.isFinite(o.at)){send(ws,{t:'pong',at:o.at});return}
      if(r.waiting){if(ws.count<=25&&buf.length<600)lobbyAction(ws,r,o);return}
      if(o.t==='input')r.game?.input(ws.seat,o,ws.rtt)
    });
    ws.on('close',()=>depart(false));
    function depart(explicit){
      const r=ws.match;if(!r)return;
      ws.match=null;r.seats[ws.seat]=null;
      if(r.waiting)cancelStart(r);
      else if(r.game){
        const stats=collect(ws,r);
        if(!explicit){
          // Fifteen seconds exclusive. In an invite lobby a sleeping client
          // can still recover an unclaimed seat for a further minute.
          const until=Date.now()+15000;
          r.reserved[ws.seat]={token:ws.token,label:ws.label,player:ws.player,stats,until,
            reclaimUntil:until+(r.party?60000:0)}
        }
        r.game.vacate(ws.seat)
      }
      if(!r.seats.some(Boolean)&&!r.reserved.some(v=>v?.reclaimUntil>Date.now())){dropRoom(r);return}
      if(ws.seat===r.host)r.host=r.seats.findIndex(Boolean);
      if(r.waiting)waiting(r);else roster(r)
    }
  });
  // Ping at the protocol level so background tabs can still answer. Two
  // missed replies detect a lost connection before the client falls back.
  const timer=setInterval(()=>{
    const now=Date.now();
    for(const r of rooms.values())if(!r.seats.some(Boolean)&&!r.reserved.some(v=>v?.reclaimUntil>now))dropRoom(r);
    for(const s of wss.clients){
      if(now-s.lastSeen>4500||(!s.match&&now-s.started>12000)){s.terminate();continue}
      if(s.readyState===WebSocket.OPEN){s.pingAt=now;s.ping()}
    }
  },2000);
  timer.unref();server.on('close',()=>{clearInterval(timer);for(const r of rooms.values())dropRoom(r)});
}
function onlinePage(bytes,cache){
  const tag=createHash('sha256').update(bytes).digest('hex').slice(0,12);
  currentBuild=tag;
  let page=bytes.toString('utf8').replace('<body data-act=', '<body data-online="'+tag+'" data-act=');
  // Expand only named assets generated with the page. No URL is ever
  // interpolated into a filesystem path or forwarded to another service.
  if(cache)page=page.replace(/\/\*media:(rr-[a-f0-9]{16}\.(ogg|webp|bin))\*\/'([A-Za-z0-9+/=]+)'/g,(_,name,ext,data)=>{
    const type={ogg:'audio/ogg',webp:'image/webp',bin:'application/octet-stream'}[ext];
    cache('/assets/'+name,Buffer.from(data,'base64'),type);
    return "'assets/"+name+"'"
  });
  return Buffer.from(page)
}
module.exports={roomsForDelivery,onlinePage};

// A self-contained playtest server. Exposes only the game and referenced assets.
// The local launch uses a random URL prefix and binds exclusively to loopback.
if(require.main===module){
  const root=path.join(__dirname,'public'), prefix=process.env.RR_PATH||'';
  if(prefix&&!/^\/[a-zA-Z0-9_-]{12,64}$/.test(prefix))throw Error('Invalid playtest path');
  const mime={'.ogg':'audio/ogg','.webp':'image/webp','.woff2':'font/woff2','.js':'application/javascript','.txt':'text/plain'};
  const files=new Map();
  const cache=(p,data,type)=>{
    const zip=type==='text/html'||type==='application/javascript'||type==='application/octet-stream'?require('zlib').gzipSync(data,{level:5}):null;
    files.set(prefix+p,{data,type,zip})
  };
  const page=onlinePage(fs.readFileSync(path.join(root,'postcode.html')),cache);
  cache('/',page,'text/html');
  const text=page.toString('utf8');
  for(const f of fs.readdirSync(path.join(root,'assets'))){
    const type=mime[path.extname(f)];
    if(type&&(text.includes('assets/'+f)||f.endsWith('-LICENSE.txt')))cache('/assets/'+f,fs.readFileSync(path.join(root,'assets',f)),type)
  }
  const {accountsForServer,serveAccounts}=require('./accounts');
  const accounts=accountsForServer(prefix);
  const server=require('http').createServer((req,res)=>{
    const p=req.url.split('?')[0],f=files.get(p);
    if(p.startsWith(prefix+'/api/'))return serveAccounts(accounts,req,res,p.slice(prefix.length+5));
    if(p===prefix+'/healthz'){res.writeHead(200,{'Content-Type':'text/plain'});res.end('ok');return}
    if(!f||!['HEAD','GET'].includes(req.method)){res.writeHead(404);res.end();return}
    const zipped=f.zip&&/\bgzip\b/.test(req.headers['accept-encoding']||'');
    const b=zipped?f.zip:f.data;
    if(zipped)res.setHeader('Content-Encoding','gzip');
    res.writeHead(200,{'Content-Type':f.type+(f.type.startsWith('text/')?'; charset=utf-8':''),'Content-Length':b.length,
      'Cache-Control':f.type==='text/html'?'no-store':p.startsWith(prefix+'/assets/rr-')?'public,max-age=31536000,immutable':'private,max-age=7200','Vary':'Accept-Encoding',
      'Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow','X-Content-Type-Options':'nosniff'});
    res.end(req.method==='HEAD'?undefined:b)
  });
  // Allow a reverse proxy to retire pooled origin connections first.
  server.keepAliveTimeout=120000;
  roomsForDelivery(server,prefix+'/delivery-ws',null,createMatch,accounts);
  server.listen(Number(process.env.PORT)||3198,prefix?'127.0.0.1':'0.0.0.0',()=>console.log('Recorded Delivery listening on port '+server.address().port))
}
