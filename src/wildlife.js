// The field guide shares the existing Critters dex. Only first-sighting
// metadata is saved. Portraits and the illustrated cards are drawn locally.
window.Wildlife = (() => {
  'use strict';
  const cards = JUICE.animals;
  const album = $('wildAlbum'), find = $('wildFind'), canvas = $('wildCard');
  const collected = id => save.dex.animal.includes(id);
  const byId = id => cards.find(c => c.id === id);
  const canLook = () => !uiLock && !earthMode && !photoMode && !flight && !pendingFinish &&
    nw.phase === 'off' && phase !== 'intro';
  const exploring = () => (phase === 'roam' || phase === 'done-all') && !mission &&
    !batReturn && !bat.charging && !window.FirstYard?.active();
  const distance = (x,z) => Math.hypot(robotState.x-x, robotState.z-z);
  const twilight = h => h >= 5 && h < 9 || h >= 17 && h < 20;
  const dawnDusk = '05:00–09:00 / 17:00–20:00';
  const habitats = {
    dog:       { home:dogHome, approach:225 },
    cat:       { home:[53,-22], radius:3, pace:.86 },
    rabbit:    { home:[193,-31], radius:1.35, pace:1.45, approach:255 },
    fox:       { home:[253,-98], radius:4, pace:1.38 },
    raccoon:   { home:[109,-23], radius:2.4, pace:.91, hours:'19:00–05:00', active:h=>h>=19||h<5 },
    deer:      { hours:dawnDusk, active:twilight, approach:330 },
    whiteDeer: { home:[137,-57], radius:3.5, pace:1.17, hours:dawnDusk, active:twilight, approach:270 },
    snowFox:   { home:[257,-157], radius:2.6, pace:1.07, approach:135 },
    snowOwl:   { home:[290,-146] }
  };
  const area = (id, h = TIME.hour) => id === 'deer' ? (h < 9 ? 'Windmill Ridge' : 'Lantern Trail') : byId(id).sub;
  const present = id => !habitats[id].active || habitats[id].active(TIME.hour);
  const home = id => id === 'deer' ? (TIME.hour < 9 ? [154,-53] : [231,-72]) : habitats[id].home;
  const roamers = [];
  function resident(id, x, z, scale=1) {
    const mesh = Critters.create(id);
    mesh.visible = false;
    mesh.scale.setScalar(scale);
    mesh.position.set(x, groundH(x,z), z);
    world.add(mesh);
    const n = roamers.length, clearance = Critters.radius(id) * scale;
    roamers.push({id,mesh,x,z,clearance,tx:x,tz:z,idle:n*.6,angle:n*2.4});
    dynCols.push({r:clearance, get:()=> mesh.visible ? [mesh.position.x,mesh.position.z] : null});
  }
  for (const c of cards) if (habitats[c.id].pace) resident(c.id, ...home(c.id));
  resident('rabbit', 190,-31,.82);

  // The owl's feet meet either cap at y=1.74. Only the posts have a ground
  // footprint. A bird passing overhead must never stall the player's tracks.
  const owl = Critters.create('snowOwl'), perches = new THREE.Group();
  const [pierX,pierZ] = home('snowOwl');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let crossing = 0;
  owl.position.set(pierX-3,1.74,pierZ);
  perches.visible=owl.visible=false;
  world.add(owl,perches);
  {
    const frame=0x23434b, trim=0xe5a337;
    const parts=[
      [frame,0,.13,0,.54,.26,.54],[0x8c4934,0,.64,0,.30,.90,.30],
      [trim,0,.27,0,.36,.07,.36],[frame,0,1.09,0,.54,.12,.54],
      [trim,0,1.57,0,.50,.06,.50],[frame,0,1.67,0,.61,.14,.61]
    ];
    for (const x of [-.20,.20]) for (const z of [-.20,.20]) parts.push([frame,x,1.35,z,.055,.42,.055]);
    const cube=new THREE.BoxGeometry(1,1,1), pose=new THREE.Object3D();
    const posts=new THREE.InstancedMesh(cube,stdMat(0xffffff),parts.length*2);
    const lights=new THREE.InstancedMesh(cube,new THREE.MeshBasicMaterial({color:ccol(0xffdc78)}),2);
    for (const [i,x] of [pierX-3,pierX+3].entries()) {
      addCircleCol(x,pierZ,.40);
      parts.forEach(([color,dx,y,dz,w,h,d],j)=>{
        const idx=i*parts.length+j;
        pose.position.set(x+dx,y,pierZ+dz); pose.scale.set(w,h,d); pose.updateMatrix();
        posts.setMatrixAt(idx,pose.matrix); posts.setColorAt(idx,ccol(color));
      });
      pose.position.set(x,1.35,pierZ); pose.scale.set(.41,.43,.41); pose.updateMatrix();
      lights.setMatrixAt(i,pose.matrix);
    }
    posts.castShadow=true;
    perches.add(posts,lights);
  }
  function lookout(dt,t) {
    perches.visible=distance(pierX,pierZ)<90;
    owl.visible=perches.visible;
    if (!owl.visible) return;
    // A smooth launch, a shallow bank over the shore and a soft landing.
    crossing = reduced.matches ? 0 : (crossing+dt)%18;
    const dir=crossing<9 ? 1 : -1;
    const u=Math.max(0,(crossing%9-6.6)/2.4), lift=Math.sin(Math.PI*u);
    const p=owl.position;
    p.set(pierX+dir*(6*u*u*(3-2*u)-3),1.74+1.52*lift,pierZ+lift*lift);
    const watch=distance(p.x,p.z)<9 && !u;
    const yaw=watch ? Math.atan2(robotState.x-p.x,robotState.z-p.z) :
      u ? dir*(Math.PI/2-.57*Math.cos(Math.PI*u)) : dir*.5;
    const delta=yaw-owl.rotation.y;
    owl.rotation.y+=Math.atan2(Math.sin(delta),Math.cos(delta))*Math.min(1,dt*6);
    Critters.animate(owl,t,Math.min(1,2.8*lift),watch);
    spot('snowOwl',p.x,p.z);
  }

  // Short foraging walks separated by pauses. An animal watches an approaching
  // visitor and gives the tracks room when the driver comes too close.
  function forage(a, dt, t) {
    const {id,mesh,x,z} = a, {pace,radius} = habitats[id], p = mesh.position;
    mesh.visible = present(id) && distance(x,z) < 84;
    if (!mesh.visible) return;
    const r = distance(p.x,p.z);
    const watch = r < 7, retreat = r < 3.3;
    if (retreat) {
      a.angle = Math.atan2(p.z-robotState.z,p.x-robotState.x);
      a.tx = x + radius*Math.cos(a.angle);
      a.tz = z + radius*Math.sin(a.angle);
      a.idle = 0;
    } else if (!watch && (a.idle -= dt) <= 0 && Math.hypot(a.tx-p.x,a.tz-p.z) < .05) {
      a.angle += 2.4;
      a.tx = x + radius*Math.cos(a.angle);
      a.tz = z + radius*Math.sin(a.angle);
    }
    const dx = a.tx-p.x, dz = a.tz-p.z, length = Math.hypot(dx,dz);
    const traveling = length > .04 && (!watch || retreat);
    const ox = p.x, oz = p.z;
    const speed = Critters.walk(p, dx, dz, traveling ? pace*(retreat?2:1) : 0, dt, a.clearance);
    if (speed) {
      p.y = groundH(p.x,p.z);
      a.idle = 1.5 + Math.abs(Math.sin(a.angle))*3;
    }
    if (watch || speed) {
      const yaw = speed ? Math.atan2(p.x-ox,p.z-oz) : Math.atan2(robotState.x-p.x,robotState.z-p.z);
      const delta = yaw - mesh.rotation.y;
      mesh.rotation.y += Math.atan2(Math.sin(delta),Math.cos(delta))*Math.min(1,dt*7);
    }
    Critters.animate(mesh, t, speed);
    spot(id,p.x,p.z);
  }

  let selected, arrival, dismiss;
  function tick(dt, t) {
    if (arrival && distance(...arrival) > .6) arrival = null;
    for (const a of roamers) forage(a,dt,t);
    lookout(dt,t);
    spot('dog', dogState.x, dogState.z);
    if (!find.classList.contains('hidden') && (!exploring() || !canLook())) find.classList.add('hidden');
  }
  function spot(id, x, z, place) {
    if (!arrival && distance(x,z) < 6 && !collected(id) && exploring() && canLook())
      JUICE.dex('animal', id, place || area(id));
  }
  $('hud').append(find);
  function record(id, place) {
    // Older Night Watch and mowing encounters still unlock the very same cards.
    if (!save.wildSightings || typeof save.wildSightings !== 'object') save.wildSightings = {};
    save.wildSightings[id] = {day:TIME.day, minutes:TIME.minutes, place:place || 'Henderson Estate'};
    if (!exploring() || !canLook()) return false;
    const c = byId(id);
    selected = id;
    find.className = c.rare ? 'rare' : '';
    find.querySelector('b').textContent = (c.rare ? 'Rare · ' : '') + c.name;
    const pic = find.querySelector('img');
    const src = Critters.portrait(id);
    pic.hidden = !src;
    if (src) pic.src = src;
    find.onclick = () => open(id);
    clearTimeout(dismiss);
    dismiss = setTimeout(() => find.classList.add('hidden'), 7000);
    if (c.rare) sfx('chime');
    return true;
  }

  // Draw once at export resolution. The on-screen card is exactly what gets
  // saved, including the time and place of the player's own first encounter.
  const feet = new Map();
  function draw(c, portrait) {
    const ctx = canvas.getContext('2d'), owned = collected(c.id);
    const pine = c.rare ? '#192f4b' : '#103c34', gold = c.rare ? '#ffcd54' : '#bde8ba';
    const pale = '#fff8da', sea = c.rare ? '#669bb1' : '#78c0b1';
    const first = save.wildSightings?.[c.id];
    const pad = n => String(n).padStart(2,'0');
    const stamp = !owned ? 'UNDISCOVERED' : first ?
      'DAY ' + first.day + '   ·   ' + pad(Math.floor(first.minutes/60)) + ':' + pad(first.minutes%60) :
      'EARLIER SIGHTING';
    const location = owned ? first?.place || 'Maple Hollow' : area(c.id);
    const label = (s, x, y, size, color, font='1000 @px Nunito', align='center') => {
      ctx.fillStyle=color; ctx.textAlign=align; ctx.font=font.replace('@',size);
      ctx.fillText(s,x,y,630);
    };
    function polygon(color, ...xy) {
      ctx.fillStyle=color; ctx.beginPath();
      for (let i=0;i<xy.length;i+=2) ctx.lineTo(xy[i],xy[i+1]);
      ctx.closePath(); ctx.fill();
    }
    function oval(x,y,w,h,color) {
      ctx.fillStyle=color; ctx.beginPath(); ctx.ellipse(x,y,w,h,0,0,Math.PI*2); ctx.fill();
    }
    function star(x,y,s) {
      const a=s*.28;
      polygon(gold,x,y-s,x+a,y-a,x+s,y,x+a,y+a,x,y+s,x-a,y+a,x-s,y,x-a,y-a);
    }
    ctx.fillStyle=pine; ctx.fillRect(0,0,800,1000);
    ctx.strokeStyle=gold; ctx.lineWidth=5;
    ctx.beginPath(); ctx.roundRect(26,26,748,948,38); ctx.stroke();
    label('MAPLE HOLLOW',60,87,32,pale,undefined,'left');
    label((c.rare?'RARE':'FIELD')+'    '+pad(cards.indexOf(c)+1)+' / '+pad(cards.length),740,87,31,gold,undefined,'right');
    if(c.rare){star(413,73,20);star(440,56,10);}
    ctx.save();
    ctx.beginPath(); ctx.roundRect(53,119,694,610,28); ctx.clip();
    const sky = ctx.createLinearGradient(0,119,0,580);
    const pier=c.id==='snowOwl';
    sky.addColorStop(0,pier?'#0c2048':c.rare?'#7395ce':'#72c3d2');
    sky.addColorStop(1,pier?'#7165ae':c.rare?'#ffd9a5':'#fff3ad');
    ctx.fillStyle=sky; ctx.fillRect(53,119,694,610);
    if(pier) {
      for(let i=0;i<3;i++){
        const strip=ctx.createLinearGradient(0,120,0,302);
        strip.addColorStop(0,'#54dfd400'); strip.addColorStop(1,'#63efc386');
        ctx.beginPath(); ctx.moveTo(38,105);
        for(let x=38;x<780;x+=4) ctx.lineTo(x,218+44*Math.sin(.012*x+i*.53)+i*31);
        ctx.lineTo(780,105); ctx.fillStyle=strip;ctx.fill();
      }
      for(let i=0;i<63;i++) oval(60+i*117%681,132+i*79%213,i%3+1,i%3+1,pale);
    }
    oval(570,285,121,121,'#fff8da45');
    oval(570,285,94,94,pale);
    polygon(sea,30,402,237,255,324,362,480,245,695,448,785,391,785,720,30,720);
    polygon('#fffad5',175,299,237,255,285,314,225,289);
    polygon('#fffad5',416,293,480,245,541,303,486,282);
    polygon('#468d93',40,496,209,369,381,472,572,355,776,432,776,532,40,532);
    polygon('#347771',31,385,322,506,494,526,760,373,760,556,31,556);
    ctx.fillStyle='#fff1c06e';
    for(let i=0;i<17;i++) ctx.fillRect(80+i*143%520,556+i*6,63+i*17%80,3);
    function pineTree(x,y,h) {
      for(let i=0;i<3;i++){
        const w=h*(.23-i*.035), base=y-i*h*.24;
        polygon(i===2?'#215653':pine,x-w,base,x,base-h*.55,x+w,base);
      }
    }
    pineTree(701,600,355); pineTree(619,594,201);
    pineTree(80,605,395); pineTree(145,598,270);
    if(pier) {
      for(const x of [130,400,670]){
        const y=x===400?660:574, w=x===400?144:39;
        oval(x,y+w*.4,w*1.6,w*1.6,'#ffe89036');
        ctx.fillStyle=pine;ctx.fillRect(x-w*.2,y,w*.4,181);
        ctx.fillStyle=gold;ctx.fillRect(x-w*.8,y,w*1.6,w*1.5);
        ctx.fillStyle=pale;ctx.fillRect(x-w*.55,y,w*1.1,w*1.27);
        ctx.fillStyle=pine;ctx.fillRect(x-w,y-3,w*2,w*.21);
      }
    } else {
      oval(391,765,658,165,c.rare?'#b2d0d5':'#aacd71');
      oval(400,652,207,28,'#1438293d');
    }
    if(!pier) for(let i=0;i<36;i++){
      const x=55+i*133%685, y=621+i*41%109;
      if(y<685 && x>160 && x<630)continue;
      polygon('#37744885',x,y,x+7,y-15,x+8,y-3,x+18,y-11,x+14,y);
      if(i%3===0) oval(x+9,y-16,6,6,pale);
    }
    if (portrait?.naturalWidth) {
      // The studio centers the bounding box. Anchor each species by its paws.
      const tile = document.createElement('canvas');
      tile.width = tile.height = 560;
      const model = tile.getContext('2d');
      model.drawImage(portrait,0,0,560,560);
      if (!feet.has(c.id)) {
        const pixels = model.getImageData(0,0,560,560).data;
        let i = pixels.length-1;
        while(i > 0 && pixels[i] < 64) i -= 4;
        feet.set(c.id, Math.floor(i/2240));
      }
      if(!owned) {
        model.globalCompositeOperation='source-in';
        model.fillStyle=pine; model.fillRect(0,0,560,560);
      }
      const base = 665 - feet.get(c.id);
      ctx.drawImage(tile,120,base);
      if (!owned) label('?',400,base+350,132,pale,'400 @px Lilita');
    } else label(owned ? c.ic : '?',400,522,201,pale,'400 @px Lilita');
    if(c.rare){star(166,256,30);star(205,218,13);star(639,392,29);star(667,427,15);}
    ctx.restore();
    label(c.name,400,823,89,pale,'400 @px Lilita');
    label(location,400,887,45,gold);
    label(stamp,400,943,33,pale);
    canvas.setAttribute('aria-label',[c.name,location,stamp].join(', '));
  }

  function select(id) {
    selected = id;
    const c = byId(id), owned = collected(id);
    for(const b of $('wildChoices').children) b.setAttribute('aria-pressed', String(b.dataset.animal===id));
    const img = $('wildChoices').querySelector('[aria-pressed=true] img');
    draw(c,img);
    $('wildSight').textContent = (c.rare?'Rare · ':'') + (owned?'Collected':'Not yet seen');
    $('wildArea').textContent = area(id) + ' · ' + (habitats[id].hours || 'Any time');
    const travel = exploring() && present(id);
    $('wildGo').disabled = !travel;
    $('wildSave').disabled = !owned;
    $('wildNote').textContent = !exploring() ? 'Finish your job or charging session to visit this habitat.' :
      !present(id) ? 'Visit during these hours. Tap the clock in Tools to speed up time.' :
      owned ? c.story : id==='snowOwl' ? 'Look for two lanterns by the shore. Drive within 6 m of the owl.' :
      'Visit the area, then drive within 6 m to collect this card.';
  }
  function open(id) {
    if (!canLook() || document.querySelector('dialog[open]')) return;
    dragging = false;
    joyEnd();
    for (const k in keys) keys[k] = false;
    interactQueued = false;
    find.classList.add('hidden');
    const count = cards.filter(c=>collected(c.id)).length;
    $('wildCount').textContent = count+' / '+cards.length;
    $('wildChoices').replaceChildren();
    for (const c of cards) {
      const owned = collected(c.id);
      const b = document.createElement('button');
      b.dataset.animal = c.id;
      b.classList.toggle('rare', !!c.rare);
      b.classList.toggle('unseen', !owned);
      b.setAttribute('aria-label',c.name + (c.rare?', rare':'') + (owned?', collected':', undiscovered'));
      b.innerHTML = '<img alt=""><span></span><i aria-hidden="true"></i>';
      b.querySelector('span').textContent = c.name;
      b.querySelector('i').textContent = owned ? '✓' : c.rare ? '★' : '';
      const img = b.querySelector('img');
      const src = Critters.portrait(c.id);
      if(src) {
        img.onload = ()=>{ if (album.open && selected===c.id) draw(c,img); };
        img.src = src;
      } else img.hidden = true;
      b.onclick = () => select(c.id);
      $('wildChoices').append(b);
    }
    const initial = id || selected || save.dex.animal.at(-1);
    select(byId(initial) ? initial : 'rabbit');
    album.showModal();
    album.scrollTop = 0;
  }

  // Keep a clear approach on the player's side of the habitat. A visit
  // leaves all quests intact and requires a real approach to unlock a card.
  $('wildGo').onclick = () => {
    if (!exploring() || !present(selected)) return;
    const [x,z] = home(selected), radius = byId(selected).rare ? 14 : 11;
    const bearing = (habitats[selected].approach || 90)*Math.PI/180;
    for (let n=0;n<16;n++) {
      const a=bearing+n*2.4;
      const dx=Math.cos(a), dz=Math.sin(a);
      let path = true;
      for(let j=radius;j>=6;j-=1) {
        const px=x+j*dx,pz=z+j*dz;
        const [fx,fz]=collide(px,pz);
        if(Math.hypot(fx-px,fz-pz)>.025) {path=false;break;}
      }
      const h = Math.atan2(dz,-dx);
      if(!path || !Drive.fits(x+dx*radius,z+dz*radius,h)) continue;
      album.close();
      arrival = [x+dx*radius,z+dz*radius];
      teleportTo([...arrival,h]);
      Object.assign(flight.to, {yaw:Math.PI-h+.32, pitch:.35, dist:7});
      Checkpoint.flush();
      toast(area(selected)+' · Drive closer to spot the '+byId(selected).name.toLowerCase(),2600);
      return;
    }
    $('wildNote').textContent='The approach is blocked. Try again when the path is clear.';
  };
  $('wildSave').onclick = () => {
    if (!collected(selected)) return;
    const a = document.createElement('a');
    a.download='Maple-Hollow-'+selected+'.png';
    a.href=canvas.toDataURL('image/png');
    a.click();
  };
  $('wildlifeBtn').onclick = () => open();
  $('wildClose').onclick = () => album.close();
  album.addEventListener('keydown',e=>{if(album.open)e.stopPropagation();});
  album.addEventListener('wheel',e=>{if(album.open)e.stopPropagation();},{passive:true});
  return {tick,spot,record,open};
})();
