// Four corners on the winding high street. The print sheet holds a fascia,
// glazed interior, door, emblem, flyposter and side mural for each business.
// The shell, window reveals, guttering and suspended signs share the street
// geometry batches. All the fixtures below the awnings stay inside the box.
function buildCorners(stat,solid) {
  const paper='#fff4d4', coal='#121925', steel=0x38444b;
  const shops=[
    ['SPIN CITY','LAUNDERETTE','WASH • DRY • FOLD','24 HR','#17567c','#5ceaff',0x194461],
    ['WING IT','CHICKEN','HOT WINGS  +  FRIES','£3.99','#a51f28','#ffb73b',0x801720],
    ['DUBPLATE','RECORDS','UK GARAGE  /  JUNGLE','12 INCH','#39222b','#ffd253',0x422939],
    ['FRESH TRIM','BARBERS','FADES   •   SHAVES','WALK IN','#0d453e','#83eec4',0x0d4740]
  ];
  const print=mkCanvas(2048,1536), c=print.getContext('2d');
  const mist=mkCanvas(512,256), q=mist.getContext('2d');
  const box=(colour,x,y,w,h)=>artBox(c,colour,x,y,w,h);
  function disk(x,y,r,colour){
    c.fillStyle=colour;c.beginPath();c.arc(x,y,r,0,TAU);c.fill();
  }
  function word(str,x,y,w,h,col,font='Anton, '+FONT_D){
    c.fillStyle=col;c.textAlign='center';c.textBaseline='middle';
    fitFont(c,str,w,h,font);c.fillText(str,x,y,w);
  }
  function crop(x,y,w,h,paint){
    c.save();c.translate(x,y);c.beginPath();c.rect(0,0,w,h);c.clip();
    paint();c.restore();
  }
  function vinyl(x,y,r,col){
    disk(x,y,r,'#10121b');
    for(let n=1;n<5;n++){
      c.beginPath();c.arc(x,y,r*(1-.11*n),0,TAU);
      c.strokeStyle='#614753';c.lineWidth=1.4;c.stroke();
    }
    for(const a of [.14,Math.PI+.14]){
      c.beginPath();c.moveTo(x,y);c.arc(x,y,r,a,a+.51);c.fillStyle='#91b2be45';c.fill();
    }
    disk(x,y,r*.39,col);disk(x,y,r*.075,coal);
  }
  function stripes(x,y,w,h){
    crop(x,y,w,h,()=>{
      box(paper,0,0,w,h);
      for(let i=-3;i<1+h/12;i++) {
        c.save();c.translate(0,i*17);c.transform(1,-.57,0,1,0,0);
        box(i%2?'#d93532':'#225796',0,0,w,11);c.restore();
      }
    });
  }
  // A different silhouette on each projecting sign for quick recognition.
  function emblem(id,x,y,r){
    const [, , , ,ink,neon]=shops[id];
    c.save();c.translate(x,y);c.scale(r/64,r/64);
    disk(0,0,64,paper);disk(0,0,59,ink);
    if(id===0){
      disk(0,1,42,neon);disk(0,1,35,'#185878');
      c.fillStyle=paper;c.fill(new Path2D('M-31 4 Q-19 16 -2 3 T31 1 Q29 30 0 31 Q-28 30 -31 4'));
      for(const [a,b,d] of [[-20,-6,6],[0,-14,10],[28,-29,8]])disk(a,b,d,paper);
    }else if(id===1){
      c.fillStyle=paper;c.fill(new Path2D('M-35 25 L-17 9 Q-17 -34 15 -39 C49 -42 46 17 -9 17 L-26 34 Q-26 49 -35 42 Q-52 40 -35 25'));
      c.fillStyle=neon;c.fill(new Path2D('M-10 10 Q-8 -31 18 -32 C42 -31 29 9 -10 10'));
      c.fillStyle=paper;c.fill(new Path2D('M0 -6 Q4 -29 18 -25 Q6 -18 0 -6'));
    }else if(id===2)vinyl(0,0,56,neon);
    else {
      stripes(-16,-32,32,64);
      for(const sign of [-1,1]){
        disk(0,sign*32,17,paper);box(coal,-20,sign*32-6,40,12);
        box(neon,-19,sign*32-3,38,6);
      }
    }
    c.restore();
  }
  function stock(id,ink,neon){
    artFade(c,0,0,704,340,ink,'#161828');
    const tile=id===1?48:64;
    for(let i=0;i<704/tile;i++)for(let j=0;j<8;j++)
      box((i+j)%2?'#ffe8bb18':'#cadbec16',i*tile,j*33,tile-2,31);
    for(const x of [119,359,598])artPool(c,x,8,202,307,id===1?'#ffbf678f':neon+'77');
    if(id===0){
      // Two rows of coin-operated machines.
      for(let j=0;j<2;j++)for(let i=0;i<5;i++){
        const x=12+i*138,y=49+j*145;
        artFade(c,x,y,132,141,'#b2d7de','#49778a');
        box('#24394e',x+5,y+4,122,18);
        box('#ce7377',x+100,y+10,19,6);
        for(let k=0;k<5;k++)box('#b2dadd',x+10+k*8,y+10,5,6);
        disk(x+66,y+82,54,'#233441');disk(x+66,y+82,50,'#a2b7bc');
        disk(x+66,y+82,43,'#294254');disk(x+64,y+77,38,'#102336');
        artPool(c,x+56,y+60,32,26,'#8ed3e676');
        disk(x+108,y+88,6,coal);
      }
    }else if(id===1){
      // Steel extract hood, trays and warming rack.
      artFade(c,2,4,700,75,'#34282d','#746050');
      for(let i=0;i<33;i++)box('#271f23',8+i*21,15,13,56);
      for(let i=0;i<3;i++){
        const x=14+i*224;
        box(coal,x,95,213,91);box('#fee2a2',x,95,213,5);
        word(['WINGS','CHIPS','COMBO'][i],x+106,123,150,28,paper);
        word(['6  /  £3.99','LARGE  /  £2','MEAL  /  £5'][i],x+106,161,184,21,neon,FONT_S);
      }
      artFade(c,38,201,625,146,'#ffae4d','#63352c');
      for(const y of [232,310]){
        for(let j=0;j<26;j++)disk(67+j*22,y+15,17,j%2?'#995122':'#c98531');
        box('#663928',38,y+26,625,12);box('#ffbf68',38,y+27,625,3);
      }
    }else if(id===2){
      // Record sleeves, flight cases and two pairs of woofer cones.
      box('#15151c',0,20,704,320);
      for(const x of [108,474]){
        box('#3b3030',x,50,130,290);
        for(const y of [132,260]){
          disk(x+65,y,61,'#17131b');disk(x+65,y,52,'#41373b');
          disk(x+65,y,47,'#211d28');disk(x+65,y,23,'#070813');
          artPool(c,x+70,y-10,25,13,'#dadcfc35');
        }
      }
      for(let j=0;j<3;j++){
        for(const x of [0,252,362,612]){
          const y=34+j*104;
          box(['#9e4650','#476d72','#8d6852','#7a5373'][(j+x/2)%4],x,y,92,94);
          vinyl(x+46,y+45,38,j%2?paper:neon);
        }
        box('#554239',0,129+j*104,704,7);
      }
    }else{
      for(const x of [119,359,598]){
        artFade(c,x-85,26,170,197,'#15252c','#587378');
        for(const k of [-1,1])box('#d5e3bb',x+k*83,30,4,189);
        box('#172126',x-110,208,222,12);
        for(let i=0;i<5;i++){
          box(i%2?'#c1b79c':'#825741',x-84+i*14,185,10,23);
          box(coal,x-82+i*14,178,6,8);
        }
        box(coal,x-23,153,46,50);
        box('#221f28',x-68,181,136,119);box('#393941',x-63,186,126,80);
        box('#171921',x-17,288,34,44);
        for(const k of [-1,1])box('#b0ab93',x+k*75,216,8,81);
      }
    }
    for(const x of [23,259,490])box('#fff5cb',x,11,192,6);
    artFade(c,0,0,704,340,'#09183211','#050a1b66');
    for(const x of [37,407]){
      c.save();c.translate(x,0);c.transform(1,0,-.55,1,0,0);
      box('#bbe2fc1a',0,0,68,340);box('#bbe2fc14',81,0,12,340);c.restore();
    }
    artFade(c,0,0,704,40,'#11131ccc','#11131c00');
    artFade(c,0,284,704,56,'#11131c00','#11131cd9');
  }
  shops.forEach(([name,service,offer,promo,ink,neon],id)=>{
    c.save();c.translate(id%2*1024,(id>>1)*768);
    crop(0,0,1024,164,()=>{
      artFade(c,0,0,1024,164,ink,coal);
      for(const x of [115,405,694,982])artPool(c,x,12,270,157,neon+'55');
      for(const y of [7,153])box(neon,0,y,1024,4);
      if(id===1)for(let j=0;j<40;j++)for(let k=0;k<2;k++)
        box((j+k)%2?'#efcc9c':ink,j*26,139+k*13,26,13);
      if(id===3)for(const x of [26,942])stripes(x,14,56,136);
      else for(const x of [86,938])emblem(id,x,81,60);
      c.save();c.translate(512,67);
      if(id<2)c.transform(1,0,-.13,1,0,0);
      const font=id===0||id===2?'Anton, '+FONT_D:FONT_S;
      word(name,4,6,683,102,'#160f1c',font);
      word(name,0,0,683,102,paper,font);c.restore();
      word([...service].join(' '),512,128,501,id===1?23:27,neon,FONT_S);
      for(const x of [180,778])box(neon,x,126,66,2);
    });
    crop(0,164,704,340,()=>stock(id,ink,neon));
    crop(704,164,176,340,()=>{
      artFade(c,0,0,176,340,'#4b6065','#0c1120');
      for(let i=0;i<19;i++)box('#11182339',0,i*15,176,6);
      artPool(c,80,27,106,182,neon+'7a');
      box('#191e26',21,64,134,67);
      box(neon,23,66,130,63);box('#17202c',26,69,124,57);
      word(id===0?'24/7':'OPEN',88,97,103,40,neon);
      box('#fff5d2',0,185,176,7);box(ink,0,192,176,51);
      word('SE69',88,218,82,28,paper,FONT_S);box('#10151b',0,279,176,61);
    });
    crop(880,164,144,144,()=>{
      box(coal,0,0,144,144);emblem(id,72,72,67);
    });
    crop(880,308,144,196,()=>{
      box(paper,0,0,144,196);box(ink,5,5,134,186);
      word('FRIDAY',72,27,119,32,neon);
      vinyl(72,97,49,neon);
      word(['JUNGLE','BASS','DUB','GARAGE'][id],72,167,119,35,paper);
    });
    crop(0,504,512,264,()=>{
      drawBrick(c,0,0,512,264,['#4b5461','#824635','#654239','#58453c'][id],22,8);
      box(ink+'ba',24,29,464,206);
      c.save();c.translate(256,127);c.rotate(-.06);
      word(promo,3,5,404,110,'#171523');word(promo,0,0,404,110,neon);
      word(offer,0,66,356,33,paper);c.restore();
      weatherWall(c,512,264);
    });
    crop(512,504,512,264,()=>{
      drawBrick(c,0,0,512,264,'#533d3a',19,7);
      artFade(c,0,0,512,264,'#4b658535','#0d1525b5');weatherWall(c,512,264);
    });
    speckle(c,0,0,1024,768,9400,['#251117','#747685','#fbe8ce'],.17,1.7);
    c.restore();
    artPool(q,64+128*id,192,64,64,neon+'99');
    q.save();q.globalCompositeOperation='destination-out';
    for(let i=0;i<90;i++) {
      q.fillStyle=i%3?'#0005':'#0009';
      q.fillRect(id*128+rnd(4,86),rnd(128,255),rnd(3,41),rnd(.25,1.1));
    }
    q.restore();
  });
  q.filter='blur(6px)';artBox(q,'#050610f5',18,16,476,96);
  const paint=new THREE.MeshBasicMaterial({map:texFrom(print)});
  const spill=new THREE.MeshBasicMaterial({map:texFrom(mist),transparent:true,depthWrite:false});
  function sign(group,id,src,w,h,x,y,z,mat=paint){
    const [a,b,d,e]=src,geo=GEO.plane.clone(),uv=geo.attributes.uv;
    const full=mat===paint,ox=full?id%2*1024:0,oy=full?(id>>1)*768:0;
    const {width,height}=mat.map.image;
    for(let i=0;i<4;i++)uv.setXY(i,(ox+a+2+(d-4)*uv.getX(i))/width,1-(oy+b+2+(e-4)*(1-uv.getY(i)))/height);
    const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);m.scale.set(w,h,1);group.add(m);
    return m;
  }
  function shop(id,s,cx,cz,w,d){
    const h=id>1?4.75:4.98, dark=0x151822, tin=0x68737b;
    const [, , , , ,neon,rim]=shops[id], light=MB(parseInt(neon.slice(1),16));
    const root=grp();
    root.position.set(cx*s,0,cz*s);
    stat.add(root);solid(cx*s,cz*s,w,d,h);
    const brick=[512,504,512,264];
    sign(root,id,[0,0,512,128],w*1.145,d*1.46,0,.068,0,spill).rotation.x=-Math.PI/2;
    root.add(B(w-.23,h-.2,d-.23,dark,0,(h-.2)/2,0),
      B(w,.185,d,steel,0,.13,0),
      B(w+.19,.19,d+.19,dark,0,h-.123,0),
      B(w+.24,.064,d+.24,tin,0,h-.032,0),
      B(w+.06,.14,d+.06,steel,0,3.992,0));
    // Small metal vents on the roof break the otherwise straight skyline.
    const x=(id%2?1:-1)*(w*.5-1.3);
    root.add(B(1.12,.37,.85,steel,x,h+.18,.47),B(1.21,.065,.94,tin,x,h+.385,.47));
    for(let j=0;j<4;j++)root.add(B(1.14,.032,.86,dark,x,h+.09+j*.063,.47));
    for(const facing of [1,-1]){
      const face=grp(), flank=grp();
      face.position.z=facing*d*.5;face.rotation.y=facing===1?0:Math.PI;
      flank.position.x=facing*w*.5;flank.rotation.y=facing*Math.PI/2;
      root.add(face,flank);
      const door=w/2-.91, glass=w-1.91;
      face.add(B(w-.2,.41,.14,rim,0,.36,-.085),
        B(w-.2,.107,.18,tin,0,.546,-.074),
        B(w-.2,.138,.13,steel,0,2.69,-.086),
        B(w+.055,.92,.33,rim,0,3.423,.027),
        B(w+.1,.21,.57,dark,0,2.849,.147),
        B(w+.14,.044,.602,light,0,2.937,.147),
        B(w+.09,.09,.4,dark,0,3.916,.096));
      sign(face,id,[0,0,1024,164],w-.07,.918,0,3.423,.198);
      sign(face,id,brick,w-.24,h-4.22,0,(h+3.84)*.5,-.093);
      sign(face,id,[0,164,704,340],glass,2.055,-.7,1.616,-.086);
      sign(face,id,[704,164,176,340],1.19,2.44,door,1.407,-.055);
      face.add(B(.059,.64,.076,tin,door-.418,1.15,-.014),
        B(1.17,.11,.052,steel,door,.228,-.025));
      for(const side of [-1,1]){
        const rx=side*(w-.22)*.5;
        face.add(B(.212,h-.28,.214,rim,rx,h*.5,-.11),
          B(.07,2.48,.044,tin,rx,1.47,-.009),
          B(.084,2.46,.094,steel,door+side*.615,1.417,-.056),
          B(.07,2.12,.085,dark,-.7+side*glass*.21,1.604,-.056));
      }
      if(id===0){
        // Streamline Moderne parapet on the launderette.
        for(let i=0;i<3;i++)face.add(B(4.1-i*.57,.124,.39,rim,0,h+.062+i*.124,-.104),
          B(4.04-i*.57,.037,.041,light,0,h+.088+i*.124,.097));
      }else if(id===1){
        // Striped fabric valance with a separate rolled edge.
        for(let i=-7;i<=7;i++){
          const width=w/15, col=i%2?rim:0xffe5b9;
          const awning=B(width,.066,.726,col,i*width,2.791,.308);
          awning.rotation.x=.31;
          face.add(awning,B(width,.121,.05,col,i*width,2.644,.652));
        }
      }else if(id===2){
        // Roof aerial over the record shop.
        if(facing===1) {
          root.add(CY(.035,1.42,steel,-x,h+.67,0));
          for(let i=0;i<3;i++)root.add(B(.62+i*.41,.038,.052,tin,-x,h+1.36-i*.25,0));
        }
        for(let i=-2;i<=2;i++)face.add(B(.056,.068,.22,tin,i*1.22,4.393,.004),
          B(.47,.117,.134,dark,i*1.22,4.363,.16),
          B(.408,.033,.12,light,i*1.22,4.303,.16));
      }else{
        // Enamel strips hung from the barbershop pelmet.
        for(let i=-3;i<=3;i++)face.add(B(.74,.155,.132,rim,i*.78,2.741,.455),
          B(.715,.026,.137,0xefeacf,i*.78,2.677,.455));
      }
      for(let i=-1;i<=1;i++)face.add(B(1.19,.041,.083,MB(0xffe6ac),i*w*.3,2.744,.346));
      // The service wall bears a painted advert, gig posters, a downpipe
      // fixed with steel clips and an illuminated projecting shop badge.
      const end=d*.5-.63;
      sign(flank,id,brick,d-.43,4.44,0,2.432,-.102);
      sign(flank,id,[0,504,512,264],d-1.58,(d-1.58)*.566,-.238,1.883,-.084);
      flank.add(B(d-.32,.08,.16,dark,0,3.64,-.063),
        B(d-.32,.114,.17,rim,0,.361,-.064),
        CY(.063,h-.26,steel,end,2.415,-.035));
      for(let j=0;j<3;j++)flank.add(CY(.081,.096,tin,end,.63+j*1.72,-.03));
      for(let j=0;j<2;j++){
        const handbill=sign(flank,(id+j)%4,[880,308,144,196],.505,.677,end-.473,1.24+j*.72,-.069+j*.004);
        handbill.rotation.z=j?.09:-.062;
      }
      for(let j=0;j<2;j++)flank.add(B(.055,.07,.62,steel,-end,3.69+j*.49,.211));
      flank.add(B(.109,.855,.852,dark,-end,3.868,.532));
      for(const side of [-1,1]){
        const badge=sign(flank,id,[880,164,144,144],.804,.804,-end+side*.061,3.868,.532);
        badge.rotation.y=side*Math.PI*.5;
      }
      const shine=sign(face,id,[id*128,128,128,128],w*1.36,5.74,0,.072,.61,spill);
      shine.rotation.x=-Math.PI/2;
    }
  }
  for(const s of [1,-1]){
    shop(s===1?0:1,s,1.35,8.375,6,6.35);
    shop(s===1?2:3,s,-2.175,21.125,7.65,4.75);
  }
}
