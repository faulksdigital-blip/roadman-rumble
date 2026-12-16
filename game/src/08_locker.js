// Cosmetic codes are positional indices only. Never accept colours, names,
// shader parameters or arbitrary geometry from another player's browser.
const LOCKER_LEVELS = [0,100,225,375,550,750];
const LOCKER_SLOTS = [
  {name:'Outfit',items:[
    {name:'Original kit',lv:1}, {name:'Ice blue',lv:1,colours:[0x5cb7e3,0x102639,0xe8fcff]},
    {name:'Grape soda',lv:2,colours:[0x6d38c8,0x332851,0xffb642]},
    {name:'Top boy',lv:5,colours:[0xd1a24e,0x171722,0xfff2ca]}
  ]},
  {name:'Trainers',items:[
    {name:'Original pair',lv:1},{name:'Black cabs',lv:1,colours:[0x222328]},
    {name:'Traffic cones',lv:2,colours:[0xff6520]},{name:'Bubblegum',lv:4,colours:[0xf14381]}
  ]},
  {name:'Extras',items:[
    {name:'No extras',lv:1},{name:'Festival shades',lv:1},
    {name:'Portable rave',lv:3},{name:'The crown',lv:6}
  ]},
  {name:'Moves',items:[
    {name:'Hands up',lv:1},{name:'The dab',lv:1},{name:'Two-step',lv:3},{name:'Last train home',lv:5}
  ]},
  {name:'Title',items:[
    {name:'New on the block',lv:1},{name:'Local celebrity',lv:2},
    {name:'Boss of the bus stop',lv:4},{name:'Postcode royalty',lv:6}
  ]}
];
function lockerClean(input,lv=LOCKER_LEVELS.length) {
  return LOCKER_SLOTS.map(({items},i) => {
    const n = Array.isArray(input) ? input[i] : 0;
    return Number.isInteger(n) && n>=0 && n<items.length && items[n].lv<=lv ? n : 0;
  });
}
function lockerLevel(xp) { return LOCKER_LEVELS.filter(n=>n<=xp).length; }
const lockerBook = Object.create(null);
function lockerEntry(id) {
  if (lockerBook[id]) return lockerBook[id];
  const result = {matches:0,wins:0,kos:0,mvps:0,best:0,xp:0};
  let stored;
  try { stored=JSON.parse(localStorage.getItem('rr-locker-'+id)); } catch { /* private profile */ }
  for(const key of Object.keys(result)){
    const n=stored?.[key];
    if(Number.isSafeInteger(n)&&n>=0) result[key]=n;
  }
  result.look=lockerClean(stored?.look,lockerLevel(result.xp));
  lockerBook[id]=result;
  return result;
}
function lockerStore(id) {
  try { localStorage.setItem('rr-locker-'+id,JSON.stringify(lockerEntry(id))); return true; }
  catch { return false; }
}
function equippedLook(id){ return lockerEntry(id).look.slice(); }
function lockerTitle(look){ return LOCKER_SLOTS[4].items[lockerClean(look)[4]].name; }
function lockerAward(won,mvp) {
  const id=G.player.def.id, e=lockerEntry(id), before=lockerLevel(e.xp);
  const earned=100+(won?25:0)+(mvp?25:0);
  e.matches++; e.wins+=won?1:0; e.mvps+=mvp?1:0; e.xp+=earned;
  e.kos+=G.player.stats.kills;
  e.best=Math.max(e.best,G.player.stats.kills);
  lockerStore(id);
  const level=lockerLevel(e.xp);
  const unlocks=LOCKER_SLOTS.flatMap(s=>s.items.filter(item=>item.lv>before && item.lv<=level).map(item=>item.name));
  return 'Level '+level+'  /  +'+earned+' XP'+(unlocks.length?'  /  Unlocked '+unlocks.join(' + '):'');
}

// The showroom reuses the game context, lights only one character and runs
// at 30 Hz. No scene, canvas texture or animation loop survives closing it.
function lockerStage(frame) {
  const renderer=G.renderer, scene=new THREE.Scene();
  const camera=new THREE.PerspectiveCamera(31,1,.1,20);
  const board=document.createElement('canvas');
  board.width=board.height=768;
  const ctx=board.getContext('2d');
  const fill=ctx.createRadialGradient(360,330,8,360,330,467);
  fill.addColorStop(0,'#608598'); fill.addColorStop(.63,'#24404e'); fill.addColorStop(1,'#07141c');
  ctx.fillStyle=fill; ctx.fillRect(0,0,768,768);
  ctx.fillStyle='rgba(0,9,16,.19)';
  for(let x=0;x<=768;x+=8) for(let y=0;y<=768;y+=8) {
    const d=(x-384)**2+(y-306)**2;
    ctx.beginPath(); ctx.arc(x,y,Math.min(3,d*.000016),0,TAU); ctx.fill();
  }
  ctx.save();
  ctx.transform(1,-.088,-.076,1,0,0);
  ctx.fillStyle='#d5e8e71c';ctx.font='400 218px Anton, sans-serif';ctx.textAlign='center';
  ctx.fillText('RUMBLE',399,379,826);
  ctx.restore();
  const floor=ctx.createLinearGradient(0,590,0,768);
  floor.addColorStop(0,'#23374000');floor.addColorStop(.4,'#233740');floor.addColorStop(1,'#08141b');
  ctx.fillStyle=floor;ctx.fillRect(0,590,768,178);
  const backdrop=new THREE.CanvasTexture(board);
  backdrop.colorSpace=THREE.SRGBColorSpace;
  scene.background=backdrop;
  const key=new THREE.DirectionalLight(0xffe5ca,2.8);
  key.position.set(-3,5,5);
  const rim=new THREE.DirectionalLight(0xb6f8ff,3.7);
  rim.position.set(3,4,-3);
  scene.add(key,rim,new THREE.HemisphereLight(0xddefff,0xbd94ac,1.75));
  function disc(top,r,y,h,colour) {
    const obj=new THREE.Mesh(new THREE.CylinderGeometry(top,r,h,64),new THREE.MeshBasicMaterial({color:colour}));
    obj.position.y=y;scene.add(obj);return obj;
  }
  const platform=[disc(.94,.94,-.047,.09,0x0b151d),disc(.942,.942,-.029,.012,0xddff35),disc(.79,.79,-.001,.003,0x14232b)];
  const shadow=disc(.43,.43,.001,.002,0x0b131a);
  platform.push(shadow);
  let id,body,start=performance.now(),last=0,handle,spin=-.33,drag=null,moves=false;
  const motion=!matchMedia('(prefers-reduced-motion:reduce)').matches;
  let shoes=false,back=false,zoom=0;
  function select(next,look,slot){
    if(next!==id){
      removeBody();
      id=next; body=makeHumanoid(HERO_LOOKS[id]); scene.add(body); spin=-.33;
    }
    const p=body.userData.P;
    rrApplyKit(p,id,look); moves=slot===3; start=performance.now();
    if (shoes !== (slot===1) || back !== (slot===2 && look[2]===2)) {
      shoes=slot===1; back=slot===2 && look[2]===2;
      spin=shoes?1.32:back?Math.PI+.36:-.33;
    } else if(shoes) spin=1.32;
    else if (back) spin=Math.PI+.36;
  }
  function removeBody(){
    if(!body)return;
    const p=body.userData.P;
    if(p.custom){p.custom.geo.dispose();p.custom.far?.dispose();}
    scene.remove(body);
  }
  frame.onpointerdown=e=>{
    if(e.target!==frame) return;
    frame.setPointerCapture(e.pointerId);drag=e.clientX;
  };
  frame.onpointermove=e=>{
    if(drag===null) return;
    spin+=(e.clientX-drag)*.016;drag=e.clientX;
  };
  frame.onlostpointercapture=()=>{drag=null;};
  function tick(now) {
    handle=requestAnimationFrame(tick);
    if(!body || document.hidden || now-last<31) return;
    const dt = Math.min(.08,(now-last)*.001);
    last=now;
    const box=frame.getBoundingClientRect(),w=Math.round(box.width),h=Math.round(box.height);
    if(!w||!h)return;
    const t=(now-start)*.001;
    body.rotation.y=spin+(motion&&drag===null?.24*Math.sin(t*1.1):0);
    const p=body.userData.P;
    const beat=motion ? t : 0;
    rrPose(p,beat,0,0,0,0,0,0,0,0,0,moves?1:0,0);
    if(moves&&p.move)lockerDance(p,beat,1);
    camera.aspect=w/h;camera.updateProjectionMatrix();
    zoom=lerp(zoom,shoes?1:0,motion?1-Math.exp(-dt*15):1);
    camera.position.set(0,lerp(1.47,.52,zoom),Math.max(4.66,3.47/camera.aspect)*(1-zoom*(p.seated?.52:.72)));
    camera.lookAt(0,lerp(1,p.seated?.44:.195,zoom),0);
    renderer.setViewport(Math.round(box.left),Math.round(innerHeight-box.bottom),w,h);
    renderer.render(scene,camera);
    renderer.setViewport(0,0,Math.max(320,innerWidth),Math.max(240,innerHeight));
  }
  handle=requestAnimationFrame(tick);
  return {
    select,
    turn(dir){spin+=dir*Math.PI/2;},
    destroy(){
      cancelAnimationFrame(handle);
      removeBody();
      for (const piece of platform) {piece.geometry.dispose();piece.material.dispose();}
      backdrop.dispose();
    }
  };
}

function openLocker() {
  if ($('#locker') || G.running) return;
  const roster=Object.keys(HEROES);
  let id=APP.sel.hero, tab=0, preview=0;
  const totals=roster.reduce((t,h)=>{
    const e=lockerEntry(h);
    return [t[0]+e.matches,t[1]+e.wins,t[2]+e.kos,t[3]+e.mvps];
  },[0,0,0,0]);
  const locker=document.createElement('section');
  locker.id='locker';
  locker.setAttribute('role','dialog');
  locker.setAttribute('aria-modal','true');
  locker.setAttribute('aria-label','Locker');
  locker.innerHTML='<header><button id="lk-back"><svg><use href="#back"/></svg>Main menu</button>'+
    '<h2>The locker</h2><div id="lk-totals">'+['Played',totals[1]===1?'Win':'Wins',totals[2]===1?'KO':'KOs','MVP'].map((label,i)=>'<span><b>'+totals[i]+'</b> '+label+'</span>').join('')+'</div></header>'+
    '<div class="lk-layout"><div class="lk-left"><div id="lk-stage">'+
    '<button data-turn="-1" aria-label="Turn left"><svg><use href="#back"/></svg></button>'+
    '<button data-turn="1" aria-label="Turn right"><svg><use href="#back"/></svg></button>'+
    '<span id="lk-tag"></span></div>'+
    '<div id="lk-roster">'+roster.map((h,i)=>'<button data-pick="'+h+'" aria-label="'+HEROES[h].name+'" title="'+HEROES[h].name+'"><span class="face" style="--pos:'+(i%3*50)+'% '+(i>2?100:0)+'%"></span></button>').join('')+'</div></div>'+
    '<div class="lk-right"><div id="lk-rank"></div><h1 id="lk-name"></h1><div id="lk-hero-stats"></div>'+
    '<div class="lk-progress"><i></i></div><div id="lk-next"></div>'+
    '<nav>'+LOCKER_SLOTS.map((s,i)=>'<button data-slot="'+i+'">'+s.name+'</button>').join('')+'</nav>'+
    '<div id="lk-list"></div><div id="lk-line"><button class="action primary" id="lk-equip">Equip</button><span id="lk-status" aria-live="polite"></span></div></div></div>';
  document.body.appendChild(locker);
  show('#menu',false);
  const stage=lockerStage($('#lk-stage'));
  const prior=$('#locker-button');
  const lockIcon='<svg viewBox="0 0 24 24"><rect x="5" y="10" width="14" height="11" rx="1"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/></svg>';
  const tickIcon='<svg viewBox="0 0 24 24"><path d="m4 12 5 5 11-11" stroke-width="3"/></svg>';
  const equip=$('#lk-equip');
  const status=$('#lk-status');
  function draw(relist,reset){
    const hero=HEROES[id], e=lockerEntry(id), lv=lockerLevel(e.xp);
    const {items}=LOCKER_SLOTS[tab];
    if(reset)preview=e.look[tab];
    const look=e.look.slice();look[tab]=preview;
    const picked=items[preview],locked=picked.lv>lv;
    if(relist) {
      $$('#lk-roster button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.pick===id));
      $$('#locker nav button').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.slot===tab));
      $('#lk-name').textContent=hero.name;
      $('#lk-rank').textContent='Level '+lv+'  /  '+GANGS[hero.gang].name;
      $('#lk-hero-stats').textContent=e.matches+' played   /   '+e.wins+(e.wins===1?' win':' wins')+'   /   '+e.kos+(e.kos===1?' KO':' KOs')+'   /   Best '+e.best+(e.best===1?' KO':' KOs');
      const goal=LOCKER_LEVELS[lv], base=LOCKER_LEVELS[lv-1];
      $('.lk-progress i').style.width=(goal?(e.xp-base)/(goal-base)*100:100)+'%';
      $('#lk-next').textContent=goal ? e.xp+' / '+goal+' XP   ·   Finish matches with '+hero.name+' to level up' : 'Full mastery   /   '+e.xp+' XP';
      $('#lk-list').innerHTML=items.map((item,i)=>{
        const closed=item.lv>lv;
        const swatch=item.colours?'<i style="background:'+hex(item.colours[0])+(item.colours[1]?';border-right:9px solid '+hex(item.colours[1]):'')+'"></i>':'<em>0'+(i+1)+'</em>';
        return '<button data-item="'+i+'">'+swatch+'<strong>'+item.name+'</strong><span>'+(closed?lockIcon+' Level '+item.lv:e.look[tab]===i?tickIcon+' Equipped':'')+'</span></button>';
      }).join('');
    }
    $('#lk-tag').textContent=lockerTitle(look);
    $$('#lk-list button').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.item===preview));
    equip.disabled=locked||e.look[tab]===preview;
    equip.textContent=locked?'Level '+picked.lv+' required':equip.disabled?'Equipped':'Equip';
    status.textContent=locked?'Preview only':tab===3?'Victory move and taunt':tab===4?'Shown on your player card':'Drag the fighter to turn';
    stage.select(id,look,tab);
  }
  function close(){
    stage.destroy();
    window.removeEventListener('keydown',keys,true);
    locker.remove();
    show('#menu',true);prior?.focus({preventScroll:true});
  }
  function keys(e) {
    if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();close();}
    if(e.key==='Tab'){
      const buttons=$$('#locker button:enabled');
      if(document.activeElement===(e.shiftKey?buttons[0]:buttons.at(-1))){
        e.preventDefault(); (e.shiftKey?buttons.at(-1):buttons[0]).focus();
      }
    }
  }
  window.addEventListener('keydown',keys,true);
  locker.onclick=e=>{
    const b=e.target.closest('button'); if(!b)return;
    const d=b.dataset;
    if(b.id==='lk-back'){close();return;}
    if(d.turn){stage.turn(+d.turn);return;}
    if(d.pick){id=d.pick;draw(true,true);}
    if(d.slot!=null){tab=+d.slot;draw(true,true);}
    if(d.item!=null){preview=+d.item;draw(false,false);}
    if(b===equip&&!equip.disabled){
      lockerEntry(id).look[tab]=preview;
      const saved=lockerStore(id);
      draw(true,false);
      status.textContent=saved?'Saved on this device':'This session only';
      $('#lk-list [aria-pressed="true"]').focus({preventScroll:true});
    }
  };
  draw(true,true);
  $('#lk-back').focus({preventScroll:true});
}
