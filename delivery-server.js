'use strict';
const createMatch=require('./delivery-engine');
let currentBuild;
const {WebSocketServer,WebSocket}=require('ws');
const {randomBytes,randomInt,createHash}=require('crypto');
const fs=require('fs'),path=require('path');

const LIVE_LEVEL=2,RANDOM_VENUE=3;
function roomsForDelivery(server,endpoint,classic,makeGame=createMatch,accounts=null,fillMs=12000){
  // A new arrival may still need to read the kits. Extend only near the
  // deadline, by at most six seconds in total per search.
  const pickGrace=Math.min(6000,Math.floor(fillMs/2));
  const wss=new WebSocketServer({noServer:true,maxPayload:4096,perMessageDeflate:{
    serverNoContextTakeover:true,clientNoContextTakeover:true,threshold:1024,
    zlibDeflateOptions:{level:1,memLevel:5}
  }});
  // Only a reviewed game origin may open a guest socket. Never forward a
  // website session or let portal guests enter web or invitation rooms.
  const jamOrigins=new Set((process.env.RR_OPENGAME_ORIGINS||'').split(',').map(s=>s.trim())
    .filter(s=>/^https:\/\/[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.(?:opengame\.gg|opengamesandbox\.com)$/.test(s)));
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
  const streams=require('./stream-rooms')({rooms,send,reject,label,startGame,startSeat,roster,drawVenue,dropRoom,lineup,claim});
  // The lobby captain may start the round. Only the server can advance it.
  const STEP=1000/60;
  function stopRound(r){
    clearTimeout(r.pump);r.game=null;r.playing=null;r.reserved.fill(null)
  }
  function dropRoom(r){
    dismissPicks(r);cancelStart(r);stopRound(r);rooms.delete(r.code);streams.finish(r)
  }
  function publish(r){
    const frame=r.game.snapshot(),m=r.game.m;
    if(frame.end)frame.board=m.finalBoard;
    let withClips;
    frame.hz=r.hz;frame.ms=+r.cost.toFixed(2);
    const base=JSON.stringify(frame).slice(0,-1);
    for(const s of r.seats)if(s&&s.readyState===WebSocket.OPEN){
      if(s.bufferedAmount>350000){s.terminate();continue}
      if(s.bufferedAmount>24000&&!frame.end)continue;
      // Each socket gets both clips on its first two closed frames, then
      // every 600 ms and at zero. A reconnect starts its own sequence.
      let packet=base;
      if(frame.end&&(m.replay||m.finalDelivery)){
        const index=s.endFrames++;
        if(index<2||index%12===0||frame.cut<=0){
          withClips??=JSON.stringify({...frame,replay:m.replay,finalDelivery:m.finalDelivery}).slice(0,-1);
          packet=withClips
        }
      }
      send(s,packet+',"you":'+JSON.stringify(r.game.personal(s.seat))+'}')
    }
  }
  // A seat may have been controlled by a bot or another player. Track just
  // the increments earned between a human taking control and disconnecting.
  function track(ws,r,prior){
    // A public seat can already have a bot's stats. The HUD, local PB,
    // SDK and signed-in career must credit the same human-only intervals.
    const a=r.game.players[ws.seat];
    const stats=ws.stats=prior||{id:ws.player?.id,kos:0,downs:0,records:0,catches:0};
    if(r.variant!==2)a.best=stats.best||0;
    a.assists=stats.assists||0;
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
    // Freeze the eight occupants at the horn, before a disconnect during the
    // final replay can give someone else's result to a substitute. Share only
    // public names and match counts. Never forward account or session data.
    r.game.m.finalBoard=r.game.players.map((a,i)=>{
      const s=r.seats[i];
      // Knockout ranks by the live points on a seat, including when a
      // reconnecting player reclaims it. A new challenger starts on zero.
      const start=r.variant===2?null:s?.base||a.botStart;
      const count=(value,key)=>start?value-start[key]+(s?.stats?.[key]||0):value;
      return {name:a.name,peer:!!a.peer,character:r.playing[i],sniper:r.playing[i]>=8,kills:count(a.kills,'kos'),deaths:count(a.deaths,'downs'),
        best:r.variant===2?a.best:undefined,banked:count(a.banked,'records'),catches:count(a.catches,'catches'),assists:a.assists}
    });
    if(!accounts||r.jam||r.variant===2)return;
    const results=r.seats.filter(Boolean).map(ws=>collect(ws,r)).filter(stats=>stats?.id!=null);
    try{accounts.finish(results,!r.inviteOnly&&!r.variant)}
    catch(error){console.error('Career write failed',error.code)}
  }
  // Physical seats are network identities and spawn points. The original
  // eight characters own their seats. Each Sniper can use a spare seat.
  const characterSide=id=>id<8?id&4:(id-8)*4;
  function lineup(r){
    const characters=r.playing||r.seats.map((s,i)=>s?.character??i);
    return {characters,snipers:characters.map(id=>id>=8)}
  }
  function rules(r){
    return {level:LIVE_LEVEL,venue:r.waiting?r.selection:r.venue,variant:r.variant,...lineup(r)}
  }
  function assign(r,ws,i,character){
    ws.seat=i;ws.character=character;r.seats[i]=ws;
    // A sniper can move to another slot during the draft. Keep names unique.
    if(ws.jam)ws.label=label(ws);
    if(ws.member)ws.member.pick=i
  }
  function spare(r,character,old=-1){
    const same=i=>(i&4)===characterSide(character);
    if(old>=0&&same(old))return old;
    const i=r.seats.findIndex((_,i)=>same(i)&&available(r,i));
    if(i>=0||r.variant!==2)return i;
    return old>=0?old:r.seats.findIndex((_,i)=>available(r,i))
  }
  // Validate the entire move before mutating either player. A lobby move
  // can free up an original character without changing the Sniper's pick.
  // A running match never moves a human or their reconnect reservation.
  function claim(r,ws,id,side=-1){
    if(!Number.isInteger(id)||id<0||id>9||side!==-1&&characterSide(id)!==side)return false;
    const old=r.seats.indexOf(ws),host=r.seats[r.host];
    if(old>=0&&ws.character===id)return false;
    let target=id,move=-1;
    if(id>=8){
      const existing=lineup(r).characters.indexOf(id);
      // Take the bot already playing this character before replacing another.
      if(existing>=0&&!available(r,existing))return false;
      target=existing>=0?existing:spare(r,id,old);
      if(target<0)return false
    }else if(target!==old&&!available(r,target)){
      const other=r.seats[target];
      if(r.game||!other||other.character<8)return false;
      move=spare(r,other.character,old);
      if(move<0)return false
    }
    if(old>=0)r.seats[old]=null;
    if(move>=0)assign(r,r.seats[target],move,r.seats[target].character);
    assign(r,ws,target,id);
    if(host)r.host=host.seat;
    return true
  }
  function restoreCrews(r){
    // An FFA roster can have five characters from a single crew. Rehome
    // both Snipers first. Only the fifth pick may need a different kit.
    const captain=r.seats[r.host],scopes=r.seats.filter(s=>s?.character>=8);
    for(const s of scopes)r.seats[s.seat]=null;
    for(const s of scopes){
      const target=spare(r,s.character,s.seat);
      if(target>=0)assign(r,s,target,s.character)
    }
    for(const s of scopes)if(r.seats[s.seat]!==s){
      const free=r.seats.findIndex(v=>!v);
      assign(r,s,free,free)
    }
    if(captain)r.host=captain.seat
  }
  function drawVenue(r){
    // Resolve Random once, after the countdown. Keep the lobby choice for
    // rematches and the actual venue for late arrivals and reconnects.
    if(r.selection===RANDOM_VENUE){
      const choices=(r.variant===1?[1,2]:[0,1,2]).filter(v=>v!==r.venue);
      r.venue=choices[randomInt(choices.length)]
    }else r.venue=r.selection;
  }
  function startGame(r){
    if(r.party)drawVenue(r);
    r.playing=lineup(r).characters;
    r.game=makeGame(LIVE_LEVEL,r.venue,r.variant);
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
        if(r.game.m.closed&&!r.done){r.done=true;dismissPicks(r);record(r)}
        const end=r.done&&r.game.m.cut<=0;
        if(frames>=3||end){publish(r);frames%=3}
        if(end){
          stopRound(r);
          if(r.stream)dropRoom(r);
          else if(r.party&&r.seats.some(Boolean))backToLobby(r);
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
    s.endFrames=0;
    r.playing[s.seat]=s.character;
    r.game.occupy(s.seat,s.label,resume,solo,!prior,s.character>=8,s.character);
    const offsets=track(s,r,prior);
    send(s,{t:type,offsets,code:r.code,host:r.host,id:s.seat,...rules(r),party:r.party,stream:r.stream?.code,token:s.token})
  }
  function available(r,i){return !r.seats[i]&&!(r.reserved[i]?.until>Date.now())}
  // Reserve capacity on a crew, never a specific role, until Lock in.
  // Selecting players get no match frames or career credit. A bot keeps
  // playing that seat through a mid-round selection or cancellation.
  function vacancy(r){
    return r.seats.filter((_,i)=>available(r,i)).length>r.picks.size
  }
  function spaces(r,team){
    let n=0;
    for(let i=team;i<team+4;i++)if(available(r,i))n++;
    for(const ws of r.picks)if(ws.side===team)n--;
    return n
  }
  function pickInfo(ws,conflict=false){
    const r=ws.picking;
    send(ws,{t:'choices',...rules(r),side:ws.side,live:!!r.game,conflict,startsIn:secondsLeft(r),
      names:r.seats.map((s,i)=>s?s.label:available(r,i)?null:'Reconnecting')})
  }
  function dismissPicks(r){
    for(const ws of r.picks){
      ws.picking=null;reject(ws,'Round finished. Find another match.')
    }
    r.picks.clear()
  }
  function empty(r){
    return !r.picks.size&&!r.seats.some(Boolean)&&!r.reserved.some(v=>v?.reclaimUntil>Date.now())
  }
  function cancelPick(ws){
    const r=ws.picking;if(!r)return;
    r.picks.delete(ws);ws.picking=null;
    if(empty(r))dropRoom(r);
    else if(r.formBy)formMatch(r)
  }
  function lockIn(ws,id){
    const r=ws.picking;
    if(r.done||r.waiting)return reject(ws,'Match unavailable.');
    if(!claim(r,ws,id,ws.side)){pickInfo(ws,true);return}
    r.picks.delete(ws);ws.picking=null;
    takePlace(ws,r,ws.seat,ws.pickName,true)
  }
  function quickMatch(jam,build,variant,venue,legacyJam){
    // Prefer human opponents over opening another match full of bots.
    let best=null,population=-1;
    for(const r of rooms.values()){
      if(r.jam!==jam||r.legacyJam!==legacyJam||r.build!==build||r.inviteOnly||r.done||r.variant!==variant)continue;
      // Random is flexible until launch or the first fixed-map player.
      if(venue!==RANDOM_VENUE&&r.venue!==venue&&(legacyJam||r.game||r.selection!==RANDOM_VENUE))continue;
      // Invitations and reconnects may still target the exact room. Fresh
      // public searches shouldn't drop a player into the closing replay.
      if(!legacyJam&&r.game&&!r.game.accepting())continue;
      const humans=r.seats.filter(Boolean).length+r.picks.size;
      if(humans>population&&vacancy(r)){best=r;population=humans}
    }
    return best
  }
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
    if(r.stream)streams.resume(ws,seat);
    ws.label=seat.label;ws.character=seat.character;
    if(old){old.match=null;old.terminate()}
    r.reserved[i]=null;r.seats[i]=ws;ws.seat=i;ws.match=r;
    if(!r.seats[r.host])r.host=i;
    startSeat(ws,r,'seat',false,!!old,seat.stats);roster(r)
  }
  function secondsLeft(r){
    return r.formBy?Math.max(0,Math.ceil((r.formBy-Date.now())/1000)):0
  }
  function showCountdown(r){
    const names=r.seats.map(s=>s?.label||null),count=secondsLeft(r);
    for(const s of r.seats)if(s)send(s,{t:'forming',id:s.seat,names,...lineup(r),count,choosing:r.picks.size,
      venue:r.venue,extended:r.formBy>r.baseBy});
    for(const ws of r.picks)pickInfo(ws)
  }
  // Search from the first lock. No game instance, input, stats or bot
  // movement until the whole group starts. Lock retries never buy time.
  function formMatch(r,arrival=false){
    if(!r.seats.some(Boolean)){cancelStart(r);roster(r);return}
    const now=Date.now();
    if(!r.formBy)r.baseBy=r.formBy=now+fillMs;
    else if(arrival&&now<r.formBy)
      r.formBy=Math.min(r.baseBy+pickGrace,Math.max(r.formBy,now+pickGrace));
    if(!r.seats.every(Boolean)&&now<r.formBy){
      clearTimeout(r.timer);
      r.timer=setTimeout(()=>formMatch(r),Math.min(1000,r.formBy-now));
      r.timer.unref();
      showCountdown(r);return
    }
    cancelStart(r);
    startGame(r);
    const solo=r.seats.filter(Boolean).length===1;
    for(const s of r.seats)if(s)startSeat(s,r,'seat',solo&&s.seat<4);
    roster(r)
  }
  function roster(r){
    for(const ws of r.picks)pickInfo(ws);
    broadcast(r,{t:'roster',host:r.host,code:r.code,...lineup(r),names:r.seats.map(s=>s?s.label:null)})
  }
  server.on('upgrade',(req,socket,head)=>{
    const url=req.url.split('?')[0],origin=req.headers.origin;
    // The exact origin is also the matchmaking and reconnect boundary.
    // A private preview cannot join the published game or the website.
    req.jam=jamOrigins.has(origin)?origin:false;
    if(origin&&!req.jam&&origin!=='https://'+req.headers.host&&origin!=='http://'+req.headers.host){
      socket.destroy();return
    }
    if(!req.jam&&classic&&url==='/ws')return classic.handleUpgrade(req,socket,head,ws=>classic.emit('connection',ws,req));
    if(url!==endpoint||wss.clients.size>=128){socket.destroy();return}
    wss.handleUpgrade(req,socket,head,ws=>wss.emit('connection',ws,req))
  });
  function crew(r){
    const left=spaces(r,0),right=spaces(r,4);
    // One fair draw for each pair of arrivals. Count character selectors
    // and reconnect holds so the next player balances the smaller crew.
    if(left!==right||r.legacyJam||r.variant===2)return left>=right?0:4;
    // With equally many protected seats, help the side whose players
    // are still reconnecting. A hold keeps its original seat either way.
    const now=Date.now();
    const absent=r.reserved.reduce((n,v,i)=>v?.until>now?n+(i<4?1:-1):n,0);
    return absent?(absent>0?0:4):randomInt(2)*4
  }
  function seat(r,role){
    const first=crew(r);
    if(available(r,first+role))return first+role;
    if((r.legacyJam||r.variant===2)&&spaces(r,0)===spaces(r,4)&&available(r,4-first+role))return 4-first+role;
    const best=r.seats.findIndex((_,i)=>available(r,i)&&(i&4)===first);
    return best>=0?best:r.seats.findIndex((_,i)=>available(r,i))
  }
  function reject(ws,message,extra={}){
    send(ws,{t:'error',message,...extra});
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
    clearInterval(r.timer);r.timer=null;r.count=0;r.formBy=r.baseBy=0
  }
  function waiting(r){
    const info={t:'waiting',code:r.code,host:r.host,names:r.seats.map(s=>s?.label||null),
      ready:r.seats.map(s=>!!s?.ready),count:r.count,...rules(r)};
    for(const ws of r.seats)if(ws)send(ws,{...info,id:ws.seat})
  }
  function backToLobby(r){
    r.done=false;r.waiting=true;
    if(r.selection!==RANDOM_VENUE)r.selection=r.variant===1?(r.venue===1?2:1):(r.venue+1)%3;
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
        if(ws.seat!==r.host||![0,1,2].includes(msg.variant)||![0,1,2,RANDOM_VENUE].includes(msg.venue))return;
        if(msg.variant===1&&!msg.venue||r.selection===msg.venue&&r.variant===msg.variant)return;
        const restore=r.variant===2&&msg.variant!==2;
        cancelStart(r);r.variant=msg.variant;r.selection=msg.venue;
        if(restore)restoreCrews(r);
        for(const s of r.seats)if(s)s.ready=false;
        break
      }
      case 'pick':{
        if(!claim(r,ws,msg.id)){waiting(r);return}
        cancelStart(r);ws.ready=false;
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
    const pre=msg.t==='party',find=msg.t==='find',role=Number.isInteger(msg.role)&&msg.role>=0&&msg.role<4?msg.role:0;
    const code=typeof msg.code==='string'&&/^[0-9A-F]{8}$/.test(msg.code)?msg.code:'';
    const build=typeof msg.build==='string'?msg.build.slice(0,18):'';
    if(currentBuild&&build!==currentBuild)return reject(ws,'Refresh for the latest multiplayer build.');
    // Old portal clients go straight into Delivery. Keep them separate
    // so a direct join cannot claim a seat reserved by a draft.
    const legacyJam=!!ws.jam&&msg.t==='join';
    if(ws.jam){
      const delivery=msg.variant===undefined||msg.variant===0;
      if(msg.code||!(find||legacyJam)||!(delivery||find&&msg.variant===2))return reject(ws,'Quick play only.')
    }
    if(msg.code&&!code)return reject(ws,'Check the eight-character code.');
    if(ws.player&&streams.busy(ws.player.id))return reject(ws,'Already in a stream lobby.');
    if(ws.player&&Array.from(rooms.values()).some(room=>[...room.picks].some(s=>s.player?.id===ws.player.id)||room.seats.some(other=>other?.player?.id===ws.player.id)||
      room.reserved.some(seat=>seat?.until>Date.now()&&seat.player?.id===ws.player.id)))
      return reject(ws,'Already playing. Close the other match first.');
    const variant=[1,2].includes(msg.variant)?msg.variant:0;
    const venue=[1,2,RANDOM_VENUE].includes(msg.venue)?msg.venue:+(variant===1);
    // An authenticated join supersedes a soft reconnect hold only after
    // the exclusive reservation check above. A stream also owns a queue slot.
    function releaseHolds(){
      if(ws.player)for(const room of rooms.values()){
        for(let i=0;i<8;i++)if(room.reserved[i]?.player?.id===ws.player.id){
          streams.clearHold(room.reserved[i]);room.reserved[i]=null
        }
      }
    }
    if(msg.t==='stream'||streams.has(code)){
      if(ws.jam||(!pre&&msg.t!=='stream'))return reject(ws,'Join the stream lobby first.');
      releaseHolds();return streams.enter(ws,code,build,variant,venue,msg.name,role)
    }
    let r=code?rooms.get(code):pre?null:quickMatch(ws.jam,build,variant,venue,legacyJam);
    if(pre&&code&&!r)return reject(ws,'Lobby closed or code not found.');
    if(r){
      if(r.stream||r.jam!==ws.jam)return reject(ws,'Match unavailable.');
      if(r.done)return reject(ws,'Round ending. Try again shortly.');
      if(r.build!==build)return reject(ws,'Refresh to match the current version.');
      if(!vacancy(r))return reject(ws,'Room full. Quick Play finds another match.',{full:true,...rules(r)});
      if(pre&&!r.waiting){send(ws,{t:'running',code:r.code,...rules(r)});ws.close();return}
      if(!pre&&r.waiting)return reject(ws,'Join the lobby first.');
      if(r.waiting)cancelStart(r)
    }else{
      if(rooms.size>=16)return reject(ws,'All match rooms are busy. Try again shortly.');
      let id=code||randomBytes(4).toString('hex').toUpperCase();
      while(rooms.has(id)||streams.has(id))id=randomBytes(4).toString('hex').toUpperCase();
      r={code:id,jam:ws.jam,legacyJam,inviteOnly:pre||!!code,party:pre,waiting:pre,count:0,selection:venue,variant,
        reserved:Array(8).fill(null),seats:Array(8).fill(null),picks:new Set(),host:-1,build};
      if(!pre)drawVenue(r);
      rooms.set(id,r)
    }
    releaseHolds();
    // Freeze the first explicit choice even if Random happened to draw
    // the same map. No later search can move this group to another map.
    const fixed=!code&&!legacyJam&&!r.inviteOnly&&!r.game&&
      r.selection===RANDOM_VENUE&&venue!==RANDOM_VENUE;
    if(fixed)r.selection=r.venue=venue;
    if(find){
      ws.side=r.variant===2?-1:crew(r);
      ws.picking=r;ws.pickName=ws.jam?'':msg.name;ws.pickUntil=Date.now()+90000;
      r.picks.add(ws);
      if(r.formBy)formMatch(r,true);else if(fixed)showCountdown(r);else pickInfo(ws);
      return
    }
    takePlace(ws,r,seat(r,role),msg.name)
  }
  function takePlace(ws,r,id,name,locked=false){
    if(!locked)assign(r,ws,id,id);
    r.reserved[ws.seat]=null;ws.match=r;ws.ready=false;
    if(r.host<0)r.host=ws.seat;
    ws.label=label(ws,name);
    if(r.waiting){waiting(r);return}
    const fresh=!r.game;
    if(fresh&&!r.inviteOnly&&(locked||r.formBy||r.picks.size)){formMatch(r);return}
    if(fresh)startGame(r);
    startSeat(ws,r,'seat',fresh&&ws.seat<4);
    roster(r)
  }
  wss.on('connection',(ws,req)=>{
    ws.jam=req.jam;
    try{if(!ws.jam)ws.player=accounts?.identify(req)}catch{return reject(ws,'Could not load your profile. Try again.')}
    ws.lastSeen=ws.started=Date.now();ws.window=0;ws.count=0;
    ws.on('error',()=>ws.terminate());
    // New guests echo a one-use token on this socket. A reconnect already
    // has a seat token, which resume() checks against the room and origin.
    if(ws.jam){
      ws.guestToken=randomBytes(24).toString('hex');
      send(ws,{t:'guest',token:ws.guestToken})
    }
    ws.on('pong',()=>{ws.lastSeen=Date.now();ws.rtt=Math.min(500,ws.lastSeen-ws.pingAt)});
    ws.on('message',(buf,binary)=>{
      if(binary||buf.length>4096)return;
      const now=Date.now();ws.lastSeen=now;
      if(now-ws.window>=1000){ws.window=now;ws.count=0}
      if(++ws.count>115)return;
      let o;try{o=JSON.parse(buf)}catch{return}
      if(!o||typeof o!=='object')return;
      if(ws.jam&&!ws.picking&&!ws.match){
        if(!ws.guestToken||buf.length>=600||now-ws.started>10000||!(o.t==='resume'||((o.t==='find'||o.t==='join')&&o.token===ws.guestToken)))
          return reject(ws,'Guest session expired. Find another match.');
        ws.guestToken=null
      }
      const r=ws.match;
      if(ws.member&&!r){
        if(o.t==='leave'){depart(true);ws.close();return}
        if(ws.count<=12&&buf.length<600)streams.action(ws,o);
        return
      }
      if(ws.picking){
        if(o.t==='leave'){cancelPick(ws);ws.close();return}
        if(o.t==='lock'&&ws.count<=25)lockIn(ws,o.id);
        return
      }
      if(!r){
        if(o.t==='resume')return resume(ws,o);
        if((o.t==='join'||o.t==='party'||o.t==='stream'||o.t==='find')&&buf.length<600)enter(ws,o);
        return
      }
      if(o.t==='leave'){depart(true);ws.close();return}
      if(o.t==='ping'&&Number.isFinite(o.at)){send(ws,{t:'pong',at:o.at});return}
      if(r.waiting){if(ws.count<=25&&buf.length<600)lobbyAction(ws,r,o);return}
      if(o.t==='input')r.game?.input(ws.seat,o,ws.rtt)
    });
    ws.on('close',()=>depart(false));
    function depart(explicit){
      if(ws.picking)return cancelPick(ws);
      const r=ws.match;if(!r){streams.leave(ws);return}
      ws.match=null;r.seats[ws.seat]=null;
      if(r.waiting)cancelStart(r);
      else if(r.game){
        const stats=collect(ws,r);
        if(!explicit){
          // Fifteen seconds exclusive. In an invite lobby a sleeping client
          // can still recover an unclaimed seat for a further minute.
          const until=Date.now()+15000;
          r.reserved[ws.seat]={token:ws.token,label:ws.label,player:ws.player,character:ws.character,stats,until,
            reclaimUntil:until+(r.party?60000:0)}
        }
        r.game.vacate(ws.seat)
      }
      if(r.stream)streams.leave(ws,r.reserved[ws.seat]);
      if(empty(r)){dropRoom(r);return}
      if(ws.seat===r.host)r.host=r.seats.findIndex(Boolean);
      if(r.waiting)waiting(r);else if(r.formBy)formMatch(r);else roster(r)
    }
  });
  // Ping at the protocol level so background tabs can still answer. Two
  // missed replies detect a lost connection before the client falls back.
  const timer=setInterval(()=>{
    const now=Date.now();
    for(const r of rooms.values()){
      if(r.stream&&r.waiting)continue;
      if(empty(r))dropRoom(r);
      else if(r.picks.size&&r.reserved.some(Boolean)){
        for(const ws of r.picks)pickInfo(ws)
      }
    }
    for(const s of wss.clients){
      if(s.picking&&now>s.pickUntil){cancelPick(s);reject(s,'Pick timed out. Find another match.');continue}
      if(now-s.lastSeen>4500||(!s.member&&!s.picking&&!s.match&&now-s.started>12000)){s.terminate();continue}
      if(s.readyState===WebSocket.OPEN){s.pingAt=now;s.ping()}
    }
  },2000);
  timer.unref();server.on('close',()=>{clearInterval(timer);for(const r of rooms.values())dropRoom(r);streams.close()});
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
