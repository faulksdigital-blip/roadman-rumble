'use strict';
// The server owns admission, seats and election. The elected browser runs a
// single copy of Recorded Delivery, including all unoccupied seats.
const {WebSocketServer,WebSocket}=require('ws');
const {randomBytes,createHash}=require('crypto');
const fs=require('fs'),path=require('path');

function roomsForDelivery(server,endpoint,classic){
  const wss=new WebSocketServer({noServer:true,maxPayload:98304,perMessageDeflate:false});
  const rooms=new Map();
  const send=(ws,data)=>{
    if(ws.readyState===WebSocket.OPEN)ws.send(typeof data==='string'?data:JSON.stringify(data))
  };
  function broadcast(r,data,skip=null){
    const json=JSON.stringify(data);
    for(const ws of r.seats)if(ws&&ws!==skip){
      if(ws.bufferedAmount>1500000){ws.terminate();continue}
      if(data.t==='frame'&&ws.bufferedAmount>140000)continue;
      send(ws,json)
    }
  }
  function roster(r){
    broadcast(r,{t:'roster',host:r.host,code:r.code,names:r.seats.map(s=>s?s.label:null)})
  }
  server.on('upgrade',(req,socket,head)=>{
    const url=req.url.split('?')[0];
    if(classic&&url==='/ws')return classic.handleUpgrade(req,socket,head,ws=>classic.emit('connection',ws,req));
    if(url!==endpoint||wss.clients.size>=128){socket.destroy();return}
    if(req.headers.origin){
      try{if(new URL(req.headers.origin).host!==req.headers.host){socket.destroy();return}}catch{socket.destroy();return}
    }
    wss.handleUpgrade(req,socket,head,ws=>wss.emit('connection',ws,req))
  });
  function seat(r,role){
    const pop=i=>r.seats.slice(i,i+4).filter(Boolean).length;
    const first=pop(0)<=pop(4)?0:4;
    if(!r.seats[first+role])return first+role;
    if(pop(0)===pop(4)&&!r.seats[4-first+role])return 4-first+role;
    return r.seats.findIndex((s,i)=>!s&&(i&4)===first)
  }
  function reject(ws,message){
    send(ws,{t:'error',message});
    ws.close()
  }
  function nickname(name,slot){
    return (typeof name==='string'?name:'').replace(/[^\p{L}0-9 ._-]/gu,'').trim().slice(0,14)||'DJ '+(slot+1)
  }
  function cancelStart(r){
    clearInterval(r.timer);r.timer=null;r.count=0
  }
  function waiting(r){
    const info={t:'waiting',code:r.code,host:r.host,names:r.seats.map(s=>s?.label||null),
      ready:r.seats.map(s=>!!s?.ready),count:r.count,level:r.level};
    for(const ws of r.seats)if(ws)send(ws,{...info,id:ws.seat})
  }
  function backToLobby(r){
    r.done=false;r.waiting=true;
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
      // Keeping the same sockets reserves all eight seats atomically.
      for(const s of r.seats)if(s){
        s.ready=false;
        send(s,{t:'launch',code:r.code,host:r.host,id:s.seat,level:r.level})
      }
      roster(r)
    },1000);
    r.timer.unref()
  }
  function lobbyAction(ws,r,msg){
    switch(msg.t){
      case 'pick':{
        const i=msg.id;
        if(!Number.isInteger(i)||i<0||i>7||r.seats[i]){waiting(r);return}
        cancelStart(r);
        if(ws.seat===r.host)r.host=i;
        r.seats[ws.seat]=null;ws.seat=i;r.seats[i]=ws;ws.ready=false;
        break
      }
      case 'name':
        ws.label=nickname(msg.name,ws.seat);break;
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
    if(msg.code&&!code)return reject(ws,'Check the eight-character code.');
    let r=code?rooms.get(code):pre?null:Array.from(rooms.values()).find(m=>!m.inviteOnly&&!m.done&&m.build===build&&m.seats.includes(null));
    if(pre&&code&&!r)return reject(ws,'Lobby closed or code not found.');
    if(r){
      if(r.done)return reject(ws,'Round ending. Try again shortly.');
      if(r.build!==build)return reject(ws,'Refresh to match the current version.');
      if(!r.seats.includes(null))return reject(ws,'All eight places are taken.');
      if(pre&&!r.waiting){send(ws,{t:'running',code:r.code});ws.close();return}
      if(!pre&&r.waiting)return reject(ws,'Join the lobby first.');
      if(r.waiting)cancelStart(r)
    }else{
      let id=code||randomBytes(4).toString('hex').toUpperCase();
      while(rooms.has(id))id=randomBytes(4).toString('hex').toUpperCase();
      r={code:id,inviteOnly:pre||!!code,party:pre,waiting:pre,count:0,level:[0,1,2].includes(msg.level)?msg.level:1,
        seats:Array(8).fill(null),host:role,build};
      rooms.set(id,r)
    }
    ws.seat=seat(r,role);ws.match=r;ws.ready=false;
    ws.label=nickname(msg.name,ws.seat);
    r.seats[ws.seat]=ws;
    if(pre){waiting(r);return}
    send(ws,{t:'seat',id:ws.seat,host:r.host,code:r.code,party:r.party});
    roster(r)
  }
  wss.on('connection',ws=>{
    ws.lastSeen=ws.started=Date.now();ws.window=0;ws.count=0;
    ws.on('error',()=>ws.terminate());
    ws.on('pong',()=>{ws.lastSeen=Date.now()});
    ws.on('message',(buf,binary)=>{
      if(binary||buf.length>4096&&ws.match?.host!==ws.seat)return;
      const now=Date.now();ws.lastSeen=now;
      if(now-ws.window>=1000){ws.window=now;ws.count=0}
      if(++ws.count>115)return;
      let o;try{o=JSON.parse(buf)}catch{return}
      if(!o||typeof o!=='object')return;
      const r=ws.match;
      if(!r){if((o.t==='join'||o.t==='party')&&buf.length<600)enter(ws,o);return}
      if(o.t==='leave'){depart();ws.close();return}
      if(r.waiting){if(ws.count<=25&&buf.length<600)lobbyAction(ws,r,o);return}
      if(ws.seat===r.host){
        if(o.t==='frame'&&Array.isArray(o.a)&&o.a.length===8){
          if(o.end)r.done=true;
          broadcast(r,{...o,from:ws.seat},ws);
          if(r.party&&o.end&&o.cut===0)backToLobby(r)
        }
      }else if(o.t==='input'&&Array.isArray(o.pos))send(r.seats[r.host],{...o,from:ws.seat})
    });
    // Release the seat before a reverse proxy finishes the closing handshake.
    ws.on('close',depart);
    function depart(){
      const r=ws.match;if(!r)return;
      ws.match=null;
      r.seats[ws.seat]=null;
      if(r.waiting)cancelStart(r);
      if(!r.seats.some(Boolean)){rooms.delete(r.code);return}
      if(r.waiting){
        if(ws.seat===r.host)r.host=r.seats.findIndex(Boolean);
        waiting(r);return
      }
      if(ws.seat===r.host){
        if(r.done&&r.party){
          r.host=r.seats.findIndex(Boolean);broadcast(r,{t:'over'});backToLobby(r);return
        }
        if(r.done){
          rooms.delete(r.code);
          for(const s of r.seats)if(s){s.match=null;send(s,{t:'over'});s.close()}
          return
        }
        r.host=r.seats.findIndex(Boolean)
      }
      roster(r)
    }
  });
  // Ping at the protocol level so background tabs can still answer. Two
  // missed replies detect a lost connection before the client falls back.
  const timer=setInterval(()=>{
    const now=Date.now();
    for(const s of wss.clients){
      if(now-s.lastSeen>4500||(!s.match&&now-s.started>12000)){s.terminate();continue}
      if(s.readyState===WebSocket.OPEN)s.ping()
    }
  },2000);
  timer.unref();server.on('close',()=>clearInterval(timer));
}
function onlinePage(bytes){
  const tag=createHash('sha256').update(bytes).digest('hex').slice(0,12);
  return Buffer.from(bytes.toString('utf8').replace('<body data-act=', '<body data-online="'+tag+'" data-act='))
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
    const zip=type==='text/html'||type==='application/javascript'?require('zlib').gzipSync(data,{level:5}):null;
    files.set(prefix+p,{data,type,zip})
  };
  const page=onlinePage(fs.readFileSync(path.join(root,'postcode.html')));
  cache('/',page,'text/html');
  const text=page.toString('utf8');
  for(const f of fs.readdirSync(path.join(root,'assets'))){
    const type=mime[path.extname(f)];
    if(type&&(text.includes('assets/'+f)||f.endsWith('-LICENSE.txt')))cache('/assets/'+f,fs.readFileSync(path.join(root,'assets',f)),type)
  }
  const server=require('http').createServer((req,res)=>{
    const p=req.url.split('?')[0],f=files.get(p);
    if(p===prefix+'/healthz'){res.writeHead(200,{'Content-Type':'text/plain'});res.end('ok');return}
    if(!f||!['HEAD','GET'].includes(req.method)){res.writeHead(404);res.end();return}
    const zipped=f.zip&&/\bgzip\b/.test(req.headers['accept-encoding']||'');
    const b=zipped?f.zip:f.data;
    if(zipped)res.setHeader('Content-Encoding','gzip');
    res.writeHead(200,{'Content-Type':f.type+(f.type.startsWith('text/')?'; charset=utf-8':''),'Content-Length':b.length,
      'Cache-Control':f.type==='text/html'?'no-store':'private,max-age=7200','Vary':'Accept-Encoding',
      'Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow','X-Content-Type-Options':'nosniff'});
    res.end(req.method==='HEAD'?undefined:b)
  });
  // Allow a reverse proxy to retire pooled origin connections first.
  server.keepAliveTimeout=120000;
  roomsForDelivery(server,prefix+'/delivery-ws');
  server.listen(Number(process.env.PORT)||3198,prefix?'127.0.0.1':'0.0.0.0',()=>console.log('Recorded Delivery listening on port '+server.address().port))
}