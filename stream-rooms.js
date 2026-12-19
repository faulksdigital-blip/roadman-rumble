'use strict';
// A stream has one persistent invitation and one socket per viewer. The lobby
// owns the socket until launch, then a private simulation takes it until results.
const {randomInt,randomBytes}=require('node:crypto');
const CAP=32;
function shuffled(a){
  const b=a.slice();
  for(let i=b.length-1;i>0;i--){
    const j=randomInt(i+1);
    [b[i],b[j]]=[b[j],b[i]]
  }
  return b
}
function streamRooms({rooms,send,reject,label,startGame,startSeat,roster,drawVenue,dropRoom,snipers,canSnipe}){
  const groups=new Map();
  function unique(){
    let code;
    do{code=randomBytes(4).toString('hex').toUpperCase()}while(rooms.has(code)||groups.has(code));
    return code
  }
  const queued=g=>g.members.filter(p=>p.ready&&!p.room).sort((a,b)=>a.turn-b.turn);
  const assigned=g=>g.members.filter(p=>p.room&&!p.room.game);
  const chooseHost=g=>g.members.find(p=>p.ws)?.id;
  function update(g){
    if(!g.members.length)return;
    if(g.host==null)g.host=chooseHost(g);
    const count=g.until?Math.max(0,Math.ceil((g.until-Date.now())/1000)):0;
    const members=g.members.map(p=>({id:p.id,name:p.name,ready:p.ready,room:p.room?.number||0}));
    const queue=queued(g).filter(p=>p.id!==g.host).map(p=>p.id);
    const base={t:'stream',code:g.code,host:g.host,round:g.round,variant:g.variant,venue:g.selection,
      playing:g.rooms.size,members,queue,count,capacity:CAP};
    for(const p of g.members){
      const r=p.room;
      if(!p.ws||r?.game)continue;
      const draft=r?{side:p.side,number:r.number,pick:p.pick,venue:r.venue,snipers:snipers(r),
        names:r.seats.map(ws=>ws?.label||null)}:undefined;
      send(p.ws,{...base,id:p.id,draft,snipers:draft?.snipers})
    }
  }
  function enter(ws,code,build,variant,selection,name,role){
    let g=groups.get(code);
    if(!g){
      if(code)return reject(ws,'Stream closed or code not found.');
      if(groups.size>=16)return reject(ws,'All stream lobbies are busy.');
      code=unique();
      g={code,build,variant,selection,round:0,members:[],rooms:new Set(),seq:0,next:0};
      groups.set(code,g)
    }
    if(g.build!==build)return reject(ws,'Refresh to join the stream.');
    if(g.members.length>=CAP)return reject(ws,'Stream full. Try again next round.');
    const id=++g.seq;
    ws.seat=(id-1)%8;ws.label=label(ws,name);
    const p=ws.member={id,group:g,ws,name:ws.label,turn:++g.next,ready:false,role,pick:-1};
    g.members.push(p);
    update(g)
  }
  function plan(g,host){
    const viewers=queued(g).filter(p=>p!==host);
    const n=viewers.length+1,total=Math.ceil(n/8);
    if(rooms.size+total>16){send(host.ws,{t:'streamBusy'});return}
    g.round++;
    drawVenue(g);
    // Distribute real opponents evenly. Retain the longest-waiting viewers
    // for the host, then mix the other rooms and flip the sides independently.
    const hostSize=Math.ceil(n/total);
    let remaining=shuffled(viewers.slice(hostSize-1));
    for(let j=0;j<total;j++){
      const size=Math.floor(n/total)+Number(j<n%total);
      const squad=j?remaining.splice(0,size):[host,...viewers.slice(0,size-1)];
      const r={code:unique(),stream:g,number:j+1,build:g.build,variant:g.variant,selection:g.venue,
        venue:g.venue,party:true,inviteOnly:true,jam:false,waiting:true,count:0,host:-1,
        seats:Array(8).fill(null),reserved:Array(8).fill(null),picks:new Set()};
      rooms.set(r.code,r);g.rooms.add(r);
      const first=randomInt(2);
      shuffled(squad).forEach((p,i)=>{
        p.side=g.variant===2?-1:((i+first)%2)*4;
        p.room=r;p.ready=false;p.pick=-1;p.ws.sniper=false
      })
    }
    g.until=Date.now()+16000;
    g.timer=setInterval(()=>tick(g),500);g.timer.unref();
    update(g)
  }
  function pick(p,id,sniper=p.ws.sniper){
    if(!Number.isInteger(id)||id<0||id>7||p.side!==-1&&(id&4)!==p.side||p.room.seats[id])return false;
    p.ws.sniper=sniper===true&&canSnipe(p.room,id,p.pick);
    if(p.pick!==-1)p.room.seats[p.pick]=null;
    p.pick=id;p.room.seats[id]=p.ws;
    return true
  }
  function stop(g){
    clearInterval(g.timer);g.until=g.timer=0
  }
  function tick(g){
    const players=assigned(g);
    if(!players.length){stop(g);update(g);return}
    // The final chooser can still switch kits. Repeated changes never
    // extend the original draft deadline or restart this grace period.
    if(players.every(p=>p.pick>=0))g.until=Math.min(g.until,Date.now()+4000);
    if(g.until>Date.now()){update(g);return}
    stop(g);
    for(const p of shuffled(players)){
      if(p.pick<0){
        const order=shuffled([0,1,2,3,4,5,6,7]);
        order.sort((a,b)=>Number(b%4===p.role)-Number(a%4===p.role));
        order.some(id=>pick(p,id))
      }
      if(p.room.number===1)p.turn=++g.next
    }
    for(const r of g.rooms){
      r.waiting=false;
      r.host=r.seats.findIndex(s=>s?.member?.id===g.host);
      if(r.host<0)r.host=r.seats.findIndex(Boolean);
      startGame(r);
      for(const s of r.seats)if(s){
        s.match=r;s.seat=s.member.pick;
        startSeat(s,r,'launch')
      }
      roster(r)
    }
    update(g)
  }
  function remove(p){
    const g=p.group;
    if(p.ws)p.ws.member=null;
    g.members=g.members.filter(m=>m!==p);
    if(p.id===g.host)g.host=chooseHost(g);
    if(!g.members.length){stop(g);groups.delete(g.code)}
  }
  // A departure during selection can leave two people facing only bots.
  // Move an undecided viewer first. Keep the same kit if everyone picked.
  function rebalance(r){
    if(r.variant===2)return;
    const members=r.stream.members.filter(p=>p.room===r);
    const difference=members.reduce((n,p)=>n+(p.side===0?1:-1),0);
    if(Math.abs(difference)<2)return;
    const from=difference>0?0:4;
    const options=shuffled(members.filter(p=>p.side===from));
    const moved=options.find(p=>p.pick<0)||
      options.find(p=>!r.seats[p.pick^4]&&!p.ws.sniper)||options.find(p=>!r.seats[p.pick^4]);
    moved.side^=4;
    if(moved.pick>=0)pick(moved,moved.pick^4)
  }
  function clearHold(hold){
    const p=hold?.member;
    if(!p)return;
    hold.member=null;remove(p);update(p.group)
  }
  function leave(ws,hold){
    const p=ws.member;if(!p)return;
    const g=p.group,r=p.room;
    if(hold){
      hold.member=p;p.ws=null;ws.member=null;
      return
    }
    remove(p);
    if(r?.waiting){
      if(p.pick>=0)r.seats[p.pick]=null;
      if(!g.members.some(m=>m.room===r))dropRoom(r);else rebalance(r);
      if(!g.members.some(m=>m.room))stop(g)
    }
    update(g)
  }
  function resume(ws,source){
    const p=source.member;
    if(!p||!p.group.members.includes(p))return;
    source.member=null;p.ws=ws;ws.member=p
  }
  // On the final frame the browser holds its connection on the results page.
  // Only a fresh Ready up can put it back in the pool for another round.
  function finish(r){
    const g=r.stream;
    if(!g||!g.rooms.delete(r))return;
    for(const p of g.members.slice())if(p.room===r){
      if(!p.ws){remove(p);continue}
      p.ws.match=null;p.ws.sniper=false;p.room=null;p.ready=false;p.pick=-1
    }
    update(g)
  }
  function action(ws,o){
    const p=ws.member,g=p.group,host=g.host===p.id;
    if(p.room){
      if(!p.room.waiting)return;
      if(o.t==='pick'&&pick(p,o.id,o.sniper))tick(g);
      else if(o.t==='sniper'&&p.pick>=0&&typeof o.sniper==='boolean'){
        if(!o.sniper||canSnipe(p.room,p.pick))ws.sniper=o.sniper;
        update(g)
      }
      return
    }
    switch(o.t){
      case 'name':p.name=ws.label=label(ws,o.name);break;
      case 'ready':p.ready=o.value===true;break;
      case 'pitch':
        if(!host||g.rooms.size||![0,1,2].includes(o.variant)||![0,1,2,3].includes(o.venue)||o.variant===1&&!o.venue)return;
        g.variant=o.variant;g.selection=o.venue;
        for(const m of g.members)m.ready=false;
        break;
      case 'start':
        if(host&&p.ready&&!g.rooms.size)plan(g,p);
        return;
      case 'remove':{
        const target=g.members.find(m=>m.id===o.id&&m!==p);
        if(!host||!target||target.room)return;
        const s=target.ws;remove(target);reject(s,'Removed from the stream lobby.');
        break
      }
      default:return
    }
    update(g)
  }
  return {enter,action,leave,resume,finish,clearHold,has:code=>groups.has(code),
    busy:id=>Array.from(groups.values()).some(g=>g.members.some(p=>p.ws?.player?.id===id)),
    close(){for(const g of groups.values())stop(g);groups.clear()}}
}
module.exports=streamRooms;
