/* Menus stay outside the gameplay camera. The illustration needs no idle WebGL render loop. */
const APP = { state:'boot', mode:'ends', sel:{gang:'mandem',hero:'pullup',opp:'random',diff:'proper'}, last:0, frameN:0,
  set:{sens:1, master:.55, music:true, voice:false, rivals:'soft', shadows:true, shake:true, quality:'auto', fps:false},
  scale:1, panel:'home', prevVolume:.55, frames:0, timeBase:0, slow:0, fast:0 };
function saveSettings() {
  try { localStorage.setItem('rr-settings',JSON.stringify({set:APP.set,sel:APP.sel})); } catch { /* private browsing */ }
}
function loadSettings() {
  try {
    const o=JSON.parse(localStorage.getItem('rr-settings'));
    if (o) {
      for (const key of Object.keys(APP.set)) if(typeof o.set?.[key]===typeof APP.set[key]) APP.set[key]=o.set[key];
      for (const key of Object.keys(APP.sel)) if(typeof o.sel?.[key]==='string') APP.sel[key]=o.sel[key];
    }
  } catch { /* keep defaults */ }
  const s=APP.sel;
  if (!Object.hasOwn(HEROES,s.hero)) s.hero='pullup';
  s.gang=HEROES[s.hero].gang;
  if (!Object.hasOwn(DIFFS,APP.set.rivals)) APP.set.rivals='soft';
  if (!Object.hasOwn(DIFFS,s.diff)) s.diff='proper';
  if (!Object.hasOwn(GANGS,s.opp) || s.gang===s.opp) s.opp='random';
  APP.set.master=clamp(APP.set.master,0,1);
  APP.set.sens=clamp(APP.set.sens,.3,2.5);
  if(!['auto','high','medium','low'].includes(APP.set.quality)) APP.set.quality='auto';
}
function applySettings() {
  const s=APP.set;
  CAM.sens=s.sens;
  AU.musicOn=s.music; AU.voice=s.voice; AU.muted=s.master===0;
  if (AU.master) AU.master.gain.setTargetAtTime(s.master,AU.ctx.currentTime,.025);
  if (AU.muted || !s.voice) window.speechSynthesis?.cancel();
  if (G.renderer) {
    G.renderer.shadowMap.enabled=s.shadows;
    if (W.sun) W.sun.castShadow=s.shadows;
  }
  if (APP.quality!==s.quality) {
    APP.quality=s.quality;
    APP.scale=({auto:1, high:1, medium:.85,low:.65})[s.quality];
    APP.slow=APP.fast=0;
    if (HUD.el.overlay) resize();
  }
  $('#vol-label').textContent=Math.round(100*s.master)+'%';
  $('#sens-label').textContent=s.sens.toFixed(2)+'×';
  $('#mute use').setAttribute('href',AU.muted?'#muteIcon':'#sound');
  $('#mute').title=AU.muted?'Enable sound':'Mute sound';
  $('#mute').setAttribute('aria-label',$('#mute').title);
  show('#fps',s.fps && G.running && !G.over);
}
function updateOptions(){
  for(const [key,v] of Object.entries(APP.set)){
    const el=$('#set-'+key);
    if(el.type==='checkbox') el.checked=v; else el.value=v;
  }
}
const PLAYBOOK = {
  ends:{
    line:'Take the junction. Storm their shop.',
    brief:'Stick together or send one mate to Pirate Radio to win ties.',
    rules:`Hold the junction for 8 seconds. You’ve then got ${PUSH_SECONDS} seconds to hold their shop for 10. Reach 5 seconds and you keep that progress on future pushes. If time runs out, both crews head back to the middle. After 3 minutes, hold the junction for 3 seconds to win.`,
    tip:'Hold Tab for routes. Grab a blue Fizz can to heal and get your special back.'
  },
  trolley:{
    line:'Roll it through their shutters.',
    brief:'Stay close on the bends. A mate at Pirate Radio can swing a tie.',
    rules:'Outnumber them at the trolley. After 8 seconds without new ground, the next push speeds up. Reach their shop or keep it in their half at 3 minutes. If it’s level, push 4 metres to win.',
    tip:'Level numbers? Get close to the trolley or hold Pirate Radio to win ties for your crew.'
  },
  crown:{
    line:'Grab the crown. Get it to their shop.',
    brief:'Run over the crown to take it. First crew to deliver three wins.',
    rules:'Protect your runner. If they go down, anyone can pick the crown up where they dropped it. The leaders win at 3 minutes. If it’s level, the next delivery wins.',
    tip:'Knock out the runner to make them drop the crown. Get there first and take it back.'
  },
  king:{
    line:'Get in the circle. Knock them out.',
    brief:'Outnumber the other crew to score a point every second. First to 30 wins.',
    rules:'Neither crew scores while the circle is tied. The last 15 seconds count double. Highest score wins after 90 seconds. If it’s level, the next point wins.',
    tip:'Stick with your crew. Nobody scores while it’s even in the circle.'
  }
};
function buildMenu(){
  const s=APP.sel,h=HEROES[s.hero],g=GANGS[s.gang];
  const arcade=APP.mode!=='war', rules=PLAYBOOK[APP.mode];
  $('#select').classList.toggle('quick',arcade);
  $('#draft-mode').textContent=MODE_NAMES[APP.mode];
  $('#draft-size').textContent=arcade ? '3 v 3' : 'Strategy';
  $('.win-rule b').textContent=rules?.line||'';
  $('.win-rule span').textContent=rules?.brief||'';
  $('#go').firstChild.textContent=arcade ? 'Let’s go' : 'Start match';
  const faces=Object.keys(HEROES);
  const pos=i=>(i%3*50)+'% '+(i>2?100:0)+'%';
  const card=(id,i)=>{
    const d=HEROES[id], selected=s.hero===id;
    return '<button class="fighter'+(selected?' on':'')+'" data-h="'+id+'" aria-pressed="'+selected+'" style="--pos:'+pos(i)+';--c:'+GANGS[d.gang].css+'"><div class="face"></div><span>'+d.name+'</span></button>';
  };
  $('#heroes').innerHTML=faces.map(card).join('');
  $('.profile').style.setProperty('--c',g.css);
  const shot=$('#fighter-art');
  if(shot.dataset.hero!==h.id){
    shot.dataset.hero=h.id;
    shot.innerHTML='<div class="face" style="--pos:'+pos(faces.indexOf(h.id))+'"></div>';
  }
  $('#team-tag').textContent=g.name;
  $('#fighter-name').textContent=h.name;
  $('#role-tag').textContent=arcade ? lockerTitle(equippedLook(h.id)) : h.role+'   /   '+h.hp+' HP   /   '+h.speed.toFixed(1)+' pace';
  const kit=arcade ? [['Hold click',h.weapon],['Q',KING_SPECIAL[h.id]]] : [['LMB',h.weapon],['Q',h.q],['E',h.e],['F',h.ult]];
  $('#kit').innerHTML=kit.map(([key,skill])=>
    '<div class="kit-row"><kbd>'+key+'</kbd><span><b>'+skill.name+'</b> '+skill.desc+'</span></div>').join('');
  const chip=(key,id,label,active)=>'<button class="chip'+(active?' on':'')+'" data-'+key+'="'+id+'" aria-pressed="'+active+'">'+label+'</button>';
  if(s.opp===s.gang) s.opp='random';
  $('#opps').innerHTML=chip('o','random','Random',s.opp==='random')+Object.values(GANGS).filter(o=>o.id!==s.gang)
    .map(o=>chip('o',o.id,'<i style="--c:'+o.css+'"></i>'+o.name,o.id===s.opp)).join('');
  $('#diffs').innerHTML=Object.values(DIFFS).map(d=>chip('d',d.id,d.name,d.id===s.diff)).join('');
  $('#diff-sub').textContent=DIFFS[s.diff].sub;
}
function menuPanel(id){
  APP.panel=id;
  for(const key of ['select','home','mp','modes']) show('#'+key,key===id);
  $('#'+id).scrollTop=0;
  if(id==='select') buildMenu();
  if(id==='mp' && location.protocol==='file:') netStatus('Private rooms need the hosted game. Solo works offline.');
}
let priorFocus=null;
function closeDialog(){
  if($('#options').hidden && $('#guide').hidden) return false;
  show('#options',false); show('#guide',false);
  if(priorFocus && priorFocus.isConnected) priorFocus.focus({preventScroll:true});
  priorFocus=null; return true;
}
function showRules(mode){
  for(const b of $$('[data-rules]')) {
    const active=b.dataset.rules===mode;
    b.classList.toggle('on',active);b.setAttribute('aria-pressed', active);
  }
  const rules=PLAYBOOK[mode];
  show('#easy-rules',!!rules); show('#advanced-rules',!rules);
  if (rules) {
    $('#easy-rules .lead-rule').textContent=mode==='ends'?'Outnumber them in the circle, then storm their shop.':rules.line+' '+rules.brief;
    const streets=mode==='ends'||mode==='trolley';
    $('#match-rule').textContent=rules.rules+(streets?' Tied for 3 seconds? Whoever gets closest to the centre wins the tie. Hold Pirate Radio for 1 second to win ties and push faster for 8 seconds. Blue Fizz cans restore health and recharge Q.':'');
    for(const row of $$('#easy-rules .ends-key')) row.hidden=!streets;
  }
}
function bindMenu(){
  document.addEventListener('click',e=>{
    const b=e.target.closest('button');
    if(!b) return;
    if(!G.running || G.paused || G.over){auInit();sfx('click',.45);}
    if (b.dataset.rules){showRules(b.dataset.rules);return;}
    if (b.matches('[data-help],[data-settings]')){
      showRules(G.running ? G.mode : APP.panel==='select' ? APP.mode : 'ends');
      priorFocus=b;
      const selector=b.hasAttribute('data-help')?'#guide':'#options';
      updateOptions();show(selector,true);$(selector+' .close').focus({preventScroll:true});return;
    }
    if (b.matches('.close,.done')) {closeDialog();return;}
    if (!b.closest('#menu')) return;
    if (b.hasAttribute('data-back')) {
      if(NET.ws) netLeave();
      netStatus('');menuPanel('home');return;
    }
    const s=APP.sel;
    if(b.id==='solo'||b.dataset.play) { APP.mode=b.dataset.play||'ends'; menuPanel('select'); }
    else if(b.id==='modes-button'||b.hasAttribute('data-browse'))menuPanel('modes');
    else if(b.id==='locker-button'){openLocker();return;}
    else if(b.id==='online') menuPanel('mp');
    else if(b.id==='go') {b.blur();startMatch();}
    else if(b.id==='screen'){
      const op=document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen();
      op.catch(()=>{b.title='Full screen unavailable here';});
    } else if(b.id==='mute'){
      if(APP.set.master>0){APP.prevVolume=APP.set.master;APP.set.master=0;}else APP.set.master=APP.prevVolume;
      applySettings();
    } else if(b.dataset.h || b.dataset.o || b.dataset.d) {
      if(b.dataset.h){s.hero=b.dataset.h;s.gang=HEROES[s.hero].gang;}
      if(b.dataset.o)s.opp=b.dataset.o;
      if(b.dataset.d)s.diff=b.dataset.d;
      const keyboard=e.detail===0, key=b.dataset.h?'h':b.dataset.o?'o':'d';
      buildMenu();
      if(keyboard)$('[data-'+key+'="'+b.dataset[key]+'"]').focus({preventScroll:true});
    }
    saveSettings();
  });
  if(location.protocol==='file:'){
    show('#online',false);
    for(const el of document.querySelectorAll('#mp input,#mp-create,#mp-join')) el.disabled=true;
  }
  $('#screen').hidden=!document.fullscreenEnabled;
  document.addEventListener('keydown',e=>{
    const modal=$('.sheet[role="dialog"]:not([hidden])');
    if(modal) {
      if(e.key==='Escape') {e.preventDefault();closeDialog();}
      if(e.key==='Tab'){
        const items=Array.from(modal.querySelectorAll('button,input,select'));
        if(document.activeElement===(e.shiftKey?items[0]:items.at(-1))){
          e.preventDefault();(e.shiftKey?items.at(-1):items[0]).focus();
        }
      }
      e.stopImmediatePropagation(); return;
    }
    if(!$('#menu').hidden && e.key==='Escape' && APP.panel!=='home') $('#'+APP.panel+' [data-back]').click();
  },true);
  $('#resume').addEventListener('click',()=>{setPaused(false);});
  $('#quit').addEventListener('click',()=>toMenu());
  $('#again').addEventListener('click',()=>{
    if(!NET.role){startMatch();return;}
    clearMatch(); if(NET.role==='guest') guestClear();
    NET.inMatch=false; G.running=false; APP.state='menu';G.over=false;
    if(NET.role==='host') hostBroadcastLobby();
    showLobby();
  });
  $('#end-home').addEventListener('click',()=>toMenu());
  $('#switch-after').addEventListener('click',()=>{toMenu();menuPanel('modes');});
  $('#change').addEventListener('click',()=>toMenu(true));
  for(const key of Object.keys(APP.set)){
    const el=$('#set-'+key);
    el.addEventListener('input',()=>{
      APP.set[key]=el.type==='checkbox'?el.checked:el.type==='range'?+el.value:el.value;
      applySettings();saveSettings();
      if(key==='rivals'&&G.running) $('#tip').textContent='Solo difficulty changes next round.';
    });
  }
  updateOptions();menuPanel(new URLSearchParams(location.search).has('room')?'mp':'home');
}
function show(id,on){$(id).hidden=!on;}
function setPaused(p){
  if(!G.running || G.over) return;
  G.paused=p; show('#pause',p); APP.last=performance.now();
  resetPlayerInput(); NET.fire=false;
  $('#mp-pause-note').hidden=!NET.inMatch;
  $('#pause-mode').textContent=MODE_NAMES[G.mode]+(NET.inMatch?'  /  '+NET.room:'');
  if(p){
    if(document.pointerLockElement)document.exitPointerLock();
    $('#tip').textContent=PLAYBOOK[G.mode]?.tip||pick(BANTER.tips);
  }else {document.activeElement?.blur();requestLock();}
}
function toMenu(change=false){
  const online=!!NET.role;
  if(online) netLeave();
  if(NET.proxies.size) guestClear();
  NET.inMatch=false;
  clearMatch();G.running=false;G.paused=false;G.over=false;APP.state='menu';MT=0;
  closeDialog();
  show('#pause',false);show('#end',false);show('#hud',false);show('#menu',true);show('#fps',false);
  menuPanel(change&&!online?'select':'home');
  if(document.pointerLockElement)document.exitPointerLock();
  HUD.ovx.clearRect(0,0,HUD.el.overlay.width,HUD.el.overlay.height);
  $('#fx-hurt').style.opacity=0;$('#fx-vape').style.opacity=0;
  G.camera.fov=58;G.camera.updateProjectionMatrix();
  if(AU.ctx) window.speechSynthesis?.cancel();
}
function saveResult(won){
  let rec={wins:0,games:0,best:0};
  try {
    const data=JSON.parse(localStorage.getItem('rr-record'));
    if (data && Object.keys(rec).every(k=>Number.isSafeInteger(data[k]) && data[k]>=0)) rec=data;
  } catch { /* storage unavailable */ }
  rec.wins+=won?1:0;rec.games++;rec.best=Math.max(rec.best,G.player.stats.kills);
  try{localStorage.setItem('rr-record',JSON.stringify(rec));}catch{}
  $('#record').textContent='Local record   /   '+rec.wins+(rec.wins===1?' win in ':' wins in ')+rec.games+(rec.games===1?' game':' games')+'   /   Best match  '+rec.best+(rec.best===1?' KO':' KOs');
  $('#result-mode').textContent=MODE_NAMES[G.mode]+'  /  '+G.player.def.name;
}

// Award each superlative to the highest recorded total. Never infer an
// award from the fighter chosen or let an untrusted room name supply markup.
function showHonours() {
  const board=$('#honours');
  board.replaceChildren();
  const fields=[
    ['Biggest menace','kills','KO','bolt'],
    ['Absolute liability','deaths','knockdown','pin'],
    ['Professional beggar','meals','takeaway','chicken'],
    ['Local celebrity',G.king?'circle':'caps',G.king?'second on target':'block','royal'],
    ['Heavy hitter','dmg','damage','layers']
  ];
  for(const [title,field,detail,icon] of fields){
    const score=h=>Math.floor(h.stats[field]||0);
    const hero=G.heroes.reduce((a,h)=>score(h)>score(a)?h:a);
    const n=score(hero);
    if(!n) continue;
    const item=document.createElement('div');
    item.innerHTML='<b><svg><use href="#'+icon+'"/></svg>'+title+'</b><strong></strong><span></span>';
    item.querySelector('strong').textContent=hero===G.player?'You':hero.name;
    item.querySelector('span').textContent=field==='circle'?n+'s on the objective':
      n.toLocaleString('en-GB')+' '+detail+(n===1||field==='dmg'?'':'s');
    board.appendChild(item);
    if(board.children.length===3) break;
  }
  board.hidden=!board.children.length;
}
function renderResult(won,best,reward) {
  const others=1-MT, st=G.player.stats, mode=G.mode;
  const m=Math.floor(G.time/60), sec=Math.floor(G.time%60);
  const score=points=>'Your crew  '+Math.floor(points[MT])+'  –  '+Math.floor(points[others])+'  Rivals';
  const headlines={
    ends: ['You run these ends','Moved out'],
    trolley: ['Delivery complete','Run over'],
    crown: ['Crown secured','Crown nicked'],
    king: ['King of the Ends','Dethroned'],
    war: ['You run these ends','You got moved out']
  };
  let line, objective=['Time on target', Math.floor(st.circle||0)+'s'];
  if(mode==='ends') line=G.sudden?'Decided in sudden death at the junction.':
    won?'Their shutters are down. The street is yours.':'They took your shop. Time to take it back.';
  else if(mode==='trolley') {
    line=G.sudden?'Decided in sudden death, 4 metres past halfway.':G.time>=180?(won?'The trolley finished in their half.':'The trolley finished in your half.'):
      won?'Straight through their shutters. Keep the change.':'Straight through your shutters. That’ll cost you.';
    objective[0]='With the trolley';
  } else if(mode==='crown'){
    line=score(G.route.deliveries)+(G.sudden?'  /  Sudden death':'');
    objective=['Deliveries',st.caps||0];
  } else if(mode==='king') {line=score(G.held);objective[0]='Time in circle';}
  else {line=pick(won?BANTER.win:BANTER.lose);objective=['Blocks taken',st.caps];}
  $('#end').className='sheet '+(won?'won':'lost');
  $('#end-title').textContent=headlines[mode][won?0:1];
  $('#end-sub').textContent=line;
  const rows=[objective,['Knockouts',st.kills],['Knocked out',st.deaths],['Match time',m+':'+String(sec).padStart(2,'0')]];
  if(!G.king) rows.push(['Damage',Math.round(st.dmg).toLocaleString('en-GB')],['Youts',st.youts],['Defences',st.built],['Wave',G.wave]);
  $('#end-stats').innerHTML=rows.map(([k,v])=>'<div><dt>'+k+'</dt><dd>'+v+'</dd></div>').join('');
  const portrait=Object.keys(HEROES).indexOf(best.def.id);
  $('.star-art').style.setProperty('--pos',portrait%3*50+'% '+(portrait>2?100:0)+'%');
  $('#mvp').textContent=best===G.player?'You':best.name;
  $('#award').textContent=reward;
  $('.podium').hidden=!reward;
  if(reward){
    const {xp}=lockerEntry(G.player.def.id), level=lockerLevel(xp);
    const next=LOCKER_LEVELS[level], base=LOCKER_LEVELS[level-1];
    $('.result-xp span').textContent=next?xp+' / '+next+' XP':'Full mastery';
    $('.result-xp').style.setProperty('--progress',next?100*(xp-base)/(next-base)+'%':'100%');
  }
  showHonours();
  $('#again').textContent=NET.role?'Back to the lobby':'Run it back';
  $('#change').textContent=NET.role?'Leave the room':'Change fighter';
  $('#switch-after').hidden=!!NET.role;
  $('#end-home').hidden=!!NET.role;
  $('#end').scrollTop=0;
}
