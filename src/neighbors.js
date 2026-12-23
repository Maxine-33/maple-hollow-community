/* Lakeside stories. World props, routes and map pins follow saved story steps.
   Return conversations have their own cursor and never advance a quest. */
window.Neighbors = (() => {
  'use strict';
  const residents = {
    june: {name:'June', role:'Flower grower', home:'Honey Garden', storyId:'garden',
      cfg:{shirt:0xea7960, pants:0x477f79, hair:0x572e20, skin:0xb8714e, scale:1.04},
      walk:[[187,-19],[185,-16],[181,-18],[184,-23]],
      // In winter June checks the porch path beside the snow clearing area.
      winterWalk:[[169,-21],[169,-17],[166,-17],[167,-22]]},
    eli: {name:'Eli', role:'Beekeeper', home:'Honey Garden', storyId:'garden',
      cfg:{shirt:0xffc447, pants:0x66513e, hair:0x513f37, skin:0xe2a271, scale:1.09},
      walk:[[218,-41],[221,-43],[226,-42],[222,-38]]},
    kit: {name:'Kit', role:'Photographer', home:'Market Green', storyId:'post',
      cfg:{shirt:0xd55942, pants:0x334b65, hair:0x2b2627, skin:0xe3a782, scale:1},
      walk:[[102,-15],[105,-15],[108,-18],[102,-19]]},
    omar: {name:'Omar', role:'Retired mail carrier', home:'Market Green', storyId:'post',
      cfg:{shirt:0x46749c, pants:0x344868, hair:0xd8d0c1, skin:0x895339, scale:1.04},
      walk:[[42,-19],[45,-17],[45,-13],[41,-14]]},
    bea: {name:'Bea', role:'Lake ranger', home:'Lantern Pier', storyId:'bells',
      cfg:{shirt:0x488563, pants:0x364a47, hair:0x593121, skin:0xb06744, scale:1.06},
      walk:[[258,-149],[262,-147],[258,-144],[255,-146]]},
    finn: {name:'Finn', role:'Boatbuilder', home:'Lantern Pier', storyId:'bells',
      cfg:{shirt:0x417695, pants:0x533f37, hair:0x963f20, skin:0xeeb790, scale:1.1},
      walk:[[298,-137],[301,-140],[305,-138],[302,-134]]}
  };
  const stories = {
    garden: {title:'A Path for June', first:'june', last:'eli', total:5, reward:90,
      summary:'Trace a garden path for a family reunion. Who gets the clover?',
      routes:[[[190,-33],[196,-41],[205,-42]], [[188,-35],[182,-40],[195,-47]]],
      options:['Save the clover for the bees','Mark a picnic lane for the family'],
      greeting:'Dad used to mow a path to our reunion table. This year the bees moved into his clover. Could you teach Pip a new route? Drive through all three gold circles and tell my brother Eli.',
      finish:['See the little pink blooms? Dad always left a patch for me to keep my first hive. Now the bees have a whole corridor. I’ll put the family table under the maple.',
              'A picnic lane right under the old maple! Dad used to tie those pennants on his mower. I’ll take my bees up to the greenhouse, where June keeps the lavender.'],
      ending:['The clover trail is in bloom.','Picnic flags line the garden path.']},
    post: {title:'One Last Postcard', first:'kit', last:'omar', total:3, reward:110,
      summary:'Recover an undelivered picture and decide where its story belongs.',
      options:['Frame it here at the market','Send it back to Lantern Pier'],
      greeting:'Omar found four scraps of a postcard in his last mailbag. He left them in the green box down the road. Put the picture together and take it to him. Where should we hang the print?',
      finish:['That’s my mother Ada’s ferry! She sold pictures here to pay for her first crossing. I promised her a show one day. Let’s hang this right by the stalls.',
              'See the red sail? My mother Ada stitched it from an old picnic blanket. We used to wave from the pier. Now every kid who boards there will know her name.'],
      ending:['Ada’s print hangs at Market Green.','Ada’s print overlooks Lantern Pier.']},
    bells: {title:'The Ferry Call', first:'bea', last:'finn', total:4, reward:125,
      summary:'Teach the old pier bells to call a rebuilt ferry home.',
      options:['Play the sunrise call','Play the lantern call'],
      greeting:'Finn finished rebuilding Ada’s ferry, but the pier bells forgot their tune. Cross the gold circle to wake the relay, then answer the bells. Which crossing should we bring back?',
      finish:['I heard the morning call all the way across the lake! Ada rang it for the first market run. I’ve hung golden lights so the stallholders can find the pier.',
              'There’s the evening call! We’d race home from the lake as kids to watch those blue lanterns. I’ve lit every last one for tonight’s ride.'],
      ending:['The golden morning crossing is back.','Blue lights mark the evening crossing.']}
  };
  const mailBox = [79,-15], relay = [266,-136], chimes = [275,-151];
  const ids = Object.keys(stories);
  const state = id => {
    const q = save.neighbors?.[id];
    const step = Number.isInteger(q?.step) ? clamp(q.step,0,stories[id].total) : 0;
    return {step, branch:q?.branch === 1 ? 1 : 0};
  };
  const done = id => state(id).step === stories[id].total;
  const festival = () => ids.every(done);
  const people = () => Object.entries(residents).map(([id,r]) => ({
    id, name:r.name, role:r.role, storyId:r.storyId, area:r.home,
    x:r.mesh.position.x, z:r.mesh.position.z
  }));
  function entry(id) {
    const story=stories[id], {step,branch}=state(id);
    const {title,summary,total,reward,first,last}=story;
    const status = step === total ? 'complete' : step ? 'active' : 'available';
    const characterId = step === 0 ? first : step >= total-1 ? last : null;
    const speaker = residents[characterId || first];
    const {name,role,home:area}=speaker;
    let objective, point;
    if (characterId) {
      const {x,z}=speaker.mesh.position;
      point=[x,z];
      const delivery={garden:'Tell Eli about the path',post:'Take the picture to Omar',bells:'Find Finn at the pier'};
      objective=status === 'complete' ? story.ending[branch] : step ? delivery[id] : 'Meet '+name;
    } else if (id === 'garden') {
      point=story.routes[branch][step-1];
      objective='Drive through circle '+step+' of 3';
    } else if (id === 'post') {
      point=mailBox;
      objective='Restore the postcard at the green mailbox';
    } else if (step === 1) {
      point=relay;
      objective='Drive through the relay circle';
    } else {
      point=chimes;
      objective='Repeat the tune at the pier bells';
    }
    return {id,title,summary,status,objective,step,total,reward,characterId,name,role,area,
      x:point[0],z:point[1],choice:step ? story.options[branch] : ''};
  }

  // Labels are sprites in world space so buildings occlude them. The map can
  // point to the same moving actors through people() and focus().
  function tag(text, gold) {
    const canvas=document.createElement('canvas');
    canvas.width=320; canvas.height=110;
    const c=canvas.getContext('2d');
    c.font='900 54px Nunito, sans-serif';
    const w=Math.min(306,c.measureText(text).width+62);
    c.fillStyle=gold ? '#ffd046' : '#173f39';
    c.strokeStyle='#fffbea'; c.lineWidth=6;
    c.beginPath(); c.roundRect(160-w/2,5,w,80,38); c.fill(); c.stroke();
    c.beginPath(); c.moveTo(143,79); c.lineTo(160,104); c.lineTo(177,79); c.fill();
    c.fillStyle=gold ? '#123832' : '#fffbea'; c.textAlign='center'; c.textBaseline='middle';
    c.fillText(text,160,47,w-20);
    const map=new THREE.CanvasTexture(canvas);
    map.encoding=THREE.sRGBEncoding;
    const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map,depthWrite:false,toneMapped:false}));
    sprite.renderOrder=4;
    return sprite;
  }
  const root=new THREE.Group();
  root.name='Lakeside stories';
  world.add(root);
  Object.entries(residents).forEach(([id,r],i) => {
    r.cfg.role=id;
    const actor=r.mesh=person(r.cfg);
    const [x,z]=r.walk[0];
    actor.name='Resident · '+r.name;
    actor.position.set(x,.09,z);
    actor.rotation.y = id === 'june' ? 2 : 0;
    r.nametags=[tag(r.name,false),tag('!  '+r.name,true)];
    r.nametags.forEach(s=>{s.visible=false; root.add(s);});
    r.index=0; r.pause=3+i; r.seed=i*2.23;
    root.add(actor);
    dynCols.push({r:RESIDENT_RADIUS, resident:id, get:()=>[actor.position.x,actor.position.z]});
  });
  const distance=(x,z)=>Math.hypot(robotState.x-x,robotState.z-z);
  function moveResident(id,r,dt,t,show) {
    const actor=r.mesh,p=actor.position,d=distance(p.x,p.z),near=d<8;
    const welcoming=canGreet(id,d,state(r.storyId).step);
    const hour=window.TIME?.hour ?? 9;
    // Between the morning round, lunch and the evening walk, stop at a
    // different end of the path. Give a nearby player time to talk.
    if (!near && (r.pause-=dt) <= 0) {
      r.index=hour<6 || hour>=21 ? 0 : (r.index+(hour>=15 ? 3 : 1))%4;
      r.pause=(r.index === (hour<12 ? 0 : 2) ? 12 : 4)+r.seed*.34;
    }
    const path=r.winterWalk&&SNOWY[seasonName]?r.winterWalk:r.walk;
    const [x,z]=path[r.index],dx=x-p.x,dz=z-p.z;
    const len=Math.hypot(dx,dz),moving=!near && len>.025;
    let face=actor.rotation.y;
    if (moving) {
      const f=Math.min(1,dt*1.3/len);
      p.x+=dx*f; p.z+=dz*f;
      face=Math.atan2(dx,dz);
    } else if (d<12) face=Math.atan2(robotState.x-p.x,robotState.z-p.z);
    actor.rotation.y+=wrapA(face-actor.rotation.y)*Math.min(1,dt*6);
    actor.visible=d<110 || phase==='intro';
    r.nametags.forEach(s=>s.visible=false);
    if (!actor.visible) return;
    const a=t+r.seed;
    const stride=moving ? Math.sin(a*7)*.49 : 0;
    p.y=groundH(p.x,p.z)+.085+(REDUCED ? 0 : moving ? Math.abs(stride)*.09 : Math.sin(a*2)*.012);
    const {legs,arms,head,waveArm}=actor.userData.parts;
    if (legs) legs.forEach((leg,i)=>leg.rotation.x=i ? -stride : stride);
    if (arms) arms.forEach((arm,i)=>arm.rotation.x=i ? stride*.7 : -stride*.7);
    if (head && !REDUCED) head.rotation.y=near ? 0 : Math.sin(a*1.1)*.21;
    if (waveArm) {
      const lift=near && welcoming && !REDUCED && Math.sin(a*1.5)>-.2 ? 2.15+.36*Math.sin(a*8) : .09;
      waveArm.rotation.z+=(lift-waveArm.rotation.z)*Math.min(1,9*dt);
    }
    if (!show || d>48) return;
    const isTarget=!done(r.storyId) && entry(r.storyId).characterId===id;
    if (!isTarget && d>16) return;
    const label=r.nametags[isTarget ? 1 : 0];
    const distanceToEyes=Math.hypot(camera.position.x-p.x,camera.position.y-p.y-2.6,camera.position.z-p.z);
    if(distanceToEyes<4.4)return;
    const size=clamp(distanceToEyes*.053,.28,2.1);
    label.scale.set(size*2.91,size,1);
    label.position.set(p.x,p.y+2.6+size*.6+(REDUCED ? 0 : Math.sin(a*2)*.06),p.z);
    label.material.opacity=Math.min(1,((isTarget ? 48 : 16)-d)/5);
    label.visible=true;
  }

  // Small props are batched by primitive, even the flowers and pennants.
  const shapes = {
    box:new THREE.BoxGeometry(1,1,1), bud:new THREE.IcosahedronGeometry(.5,0),
    bell:new THREE.CylinderGeometry(.28,.5,1,12), lamp:new THREE.DodecahedronGeometry(.5)
  };
  const diffuse=stdMat(0xffffff), glowing=new THREE.MeshBasicMaterial({toneMapped:false});
  function prop(name,x,z,draw) {
    const items={},g=new THREE.Group();
    g.name=name;
    g.position.set(x,groundH(x,z),z);
    const add=(shape,color,px,py,pz,w,h,d,tilt=0)=>{
      (items[shape] ||= []).push({color,px,py,pz,w,h,d,tilt});
    };
    draw(add);
    const temp=new THREE.Object3D();
    for (const [shape,list] of Object.entries(items)) {
      const mesh=new THREE.InstancedMesh(shapes[shape],shape==='lamp' ? glowing : diffuse,list.length);
      list.forEach(({color,px,py,pz,w,h,d,tilt},index)=>{
        temp.position.set(px,py,pz); temp.scale.set(w,h,d); temp.rotation.z=tilt;
        temp.updateMatrix();
        mesh.setMatrixAt(index,temp.matrix);
        mesh.setColorAt(index,ccol(color));
      });
      mesh.frustumCulled=false;
      g.add(mesh);
    }
    root.add(g);
    return g;
  }
  const wood=0x965338, ivory=0xffefb7, green=0x176254;
  prop('Kit’s post box',...mailBox,add=>{
    add('box',wood,0,.88,0,.26,1.76,.29);
    add('box',ivory,0,1.35,0,1.26,.14,1.32);
    add('box',green,0,1.78,0,1.14,.84,1.18);
    add('box',green,0,2.21,0,.82,.14,1.18);
    add('box',ivory,0,1.86,.6,.75,.4,.04);
    add('box',green,0,1.9,.63,.53,.07,.02);
    add('box',0xdc4e38,.63,2.25,0,.09,.99,.12);
    add('box',0xdc4e38,.63,2.63,.19,.09,.27,.46);
  });
  prop('Pier bells',...chimes,add=>{
    for (const s of [-1,1]) {
      add('box',wood,s*2,1.63,0,.29,3.26,.32);
      add('box',ivory,s*2,3.35,0,.4,.22,.45);
    }
    add('box',green,0,2.96,0,4.8,.32,.4);
    [0x79c3ab,0xffcd53,0xf28b62].forEach((color,i)=>{
      const x=(i-1)*1.26,y=1.85+i*.13;
      add('box',wood,x,2.4,0,.1,.9,.1);
      add('bell',color,x,y,0,1.02-i*.12,.97-i*.12,1.02-i*.12);
      add('bud',ivory,x,y-.51+i*.06,0,.25,.27,.25);
    });
  });
  addCircleCol(...mailBox,1.5);
  addCircleCol(...chimes,2.7);
  const routeProps=stories.garden.routes.map((points,branch)=>points.map(([x,z],i)=>
    prop(branch ? 'Picnic flags' : 'Clover ribbon',x,z,add=>{
      if (branch) {
        for (const s of [-1,1]) {
          const px=s*3.6;
          add('box',wood,px,1,0,.11,2,.11);
          add('bud',ivory,px,2,0,.25,.25,.25);
          add('box',i===1 ? green : 0xec6f4b,px+s*.56,1.61,0,1.12,.54,.08,-s*.13);
          add('box',ivory,px+s*.84,1.56,.05,.13,.52,.04,-s*.13);
        }
      } else {
        for (let j=0;j<18;j++) {
          const a=j*.35, px=Math.cos(a)*(3.2+.4*Math.sin(7*a)),pz=Math.sin(a)*3.2;
          const h=.44+.21*Math.cos(4*a);
          add('bud',0x538750,px,.25,pz,.87,.55,.82);
          add('bud',[0xffabbe,0xfff5af,0xff795c][(i+j)%3],px,h+.15,pz,.45,.45,.45);
          add('bud',0xffbe4e,px,h+.29,pz,.26,.19,.26);
        }
      }
    })));
  // A single original illustration is used for both the puzzle and the
  // two possible permanent exhibition sites.
  function paintCard() {
    const card=document.createElement('canvas');
    card.width=card.height=640;
    const c=card.getContext('2d');
    const rect=(color,...args)=>{c.fillStyle=color;c.fillRect(...args);};
    const disc=(color,x,y,r)=>{c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,TAU);c.fill();};
    const polygon=(color,...points)=>{
      c.fillStyle=color; c.beginPath();
      for(let i=0;i<points.length;i+=2) c.lineTo(points[i],points[i+1]);
      c.closePath(); c.fill();
    };
    rect('#ffd78b',0,0,640,640); disc('#fff7cf',447,151,88);
    for (const [x,y,s] of [[84,123,1.3],[245,73,.9],[587,193,.68]]) {
      for (const dx of [-40,0,40]) disc('#fff4d0',x+dx*s,y,(dx ? 25 : 38)*s);
      rect('#fff4d0',x-40*s,y,80*s,23*s);
    }
    polygon('#85ad94',0,211,117,142,268,277,367,232,420,256,573,150,640,212,640,401,0,401);
    polygon('#477f77',0,158,165,281,237,251,358,323,550,252,640,298,640,401,0,401);
    rect('#64bbb8',0,371,640,269);
    for (let i=0;i<35;i++) rect(i%4 ? '#3ba0a1' : '#ffe7a6',(i*93)%640,387+(i*64)%252,27+i,5);
    for (const [x,y,h] of [[39,117,330],[115,223,237],[585,232,194],[638,132,285]]) {
      for (const j of [0,1,2]) {
        const w=h*.19+j*8;
        polygon('#194f4d',x-w,y+h*(.54+j*.23),x,y+h*j*.21,x+w,y+h*(.54+j*.23));
      }
    }
    rect('#224f4b',325,138,10,335);
    polygon('#fff2be',347,217,470,414,347,414);
    polygon('#e75e43',315,187,315,414,162,414);
    polygon('#e75e43',334,138,423,159,334,180);
    polygon('#173e3e',138,451,494,451,432,501,201,501);
    polygon('#f9ac51',138,451,494,451,473,468,159,468);
    rect('#ffe4a4',183,517,263,8);
    rect('#e7ae65',226,540,164,6);
    rect('#1f5654',0,579,640,61);
    c.font='900 31px Nunito, sans-serif'; c.textAlign='center'; c.fillStyle='#fff4d4';
    c.fillText('ADA   •   LANTERN PIER',320,620);
    return card;
  }
  const card=paintCard(),cardMap=new THREE.CanvasTexture(card);
  cardMap.encoding=THREE.sRGBEncoding;
  const prints=[[106,-23],[286,-139]].map(([x,z],i)=>{
    const g=prop('Ada’s postcard',x,z,add=>{
      for(const s of [-1,1]) add('box',wood,s*1.36,1.3,0,.24,2.6,.26);
      add('box',wood,0,3,0,4.59,4.59,.25);
      add('box',ivory,0,3,.15,4.36,4.36,.13);
    });
    const art=new THREE.Mesh(new THREE.PlaneGeometry(4,4),new THREE.MeshBasicMaterial({map:cardMap,toneMapped:false}));
    art.position.set(0,3,.23);
    g.add(art);
    dynCols.push({r:2.4,get:()=>done('post')&&state('post').branch===i ? [x,z] : null});
    return g;
  });
  const lights = [0xffd463,0x7edaff].map(color=>prop('Crossing lanterns',292,-146,add=>{
    for(const s of [-1,1]) {
      add('box',wood,s*7,2.7,0,.24,5.4,.26);
      add('lamp',color,s*7,5.5,0,.54,.54,.54);
    }
    for(let i=-6;i<=6;i++) {
      const y=4.13+.018*i*i;
      add('box',wood,i,y+.45,0,1.1,.062,.082,.036*i);
      add('box',wood,i,y+.25,0,.08,.42,.08);
      add('lamp',color,i,y,0,.53,.74,.54);
      add('box',green,i,y-.35,0,.29,.13,.29);
    }
  }));
  for (const x of [285,299]) dynCols.push({r:1.4,get:()=>done('bells') ? [x,-146] : null});
  const ferry=prop('Ada’s ferry',295,-172,add=>{
    add('box',green,0,0,0,10,1.42,3.7);
    add('box',ivory,0,.67,0,10.6,.28,4);
    add('box',wood,-.5,4.2,0,.19,7,.19);
    add('box',0xde4937,.32,7.29,0,1.66,.71,.12);
    add('box',wood,-1.7,1.54,0,4.8,.12,.15);
  });
  for (const [points,color] of [
    [[-.72,6.72,0,-.72,1.66,0,-4.2,1.66,0],0xde4937],
    [[-.23,5.99,0,-.23,1.66,0,3.55,1.66,0],ivory]
  ]) {
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
    geo.computeVertexNormals();
    ferry.add(new THREE.Mesh(geo,stdMat(color,{side:THREE.DoubleSide})));
  }
  // Completing all three memories lights the floating lanterns.
  const flotilla=prop('Lantern Night',309,-183,add=>{
    for(let i=0;i<42;i++) {
      const x=Math.sin(i*2.4)*(13+i*.39), z=Math.cos(i*2.4)*(10+i*.35);
      add('box',wood,x,0,z,1,.24,1);
      add('lamp',[0xff814d,0xffcf61,0xffe9c4][i%3],x,.63,z,.8,1.22,.8);
    }
  });
  function refreshProps() {
    const path=state('garden');
    routeProps.forEach((route,b)=>route.forEach((g,i)=>g.visible=b===path.branch && path.step>=i+2));
    prints.forEach((g,b)=>g.visible=done('post') && state('post').branch===b);
    lights.forEach((g,b)=>g.visible=done('bells') && state('bells').branch===b);
    ferry.visible=done('bells');
    flotilla.visible=festival();
    flotilla.position.y=-.48;
  }
  refreshProps();

  const targets={};
  const circleGeo=new THREE.RingGeometry(2.9,3.24,56);
  const fillGeo=new THREE.CircleGeometry(2.92,56);
  for(const id of ids) {
    const g=targets[id]=new THREE.Group();
    const ring=new THREE.Mesh(circleGeo,new THREE.MeshBasicMaterial({color:ccol(0xffcd3e),toneMapped:false}));
    const fill=new THREE.Mesh(fillGeo,new THREE.MeshBasicMaterial({
      color:ccol(0xffe359),transparent:true,opacity:.24,depthWrite:false,toneMapped:false
    }));
    ring.rotation.x=fill.rotation.x=-Math.PI/2;
    const label=tag({garden:'Path',post:'Mail',bells:'Bells'}[id],true);
    label.scale.set(4.1,1.4,1);
    label.position.y=4.3;
    g.add(ring,fill,label);
    g.visible=false;
    root.add(g);
  }
  const isDrive=e=>!e.characterId && (e.id==='garden' || (e.id==='bells' && e.step===1));
  const dialog=$('neighborDialog');
  function inTown() {
    return (phase==='roam'||phase==='done-all') && !window.FirstYard?.active() && !uiLock && !flight && !dlgQueue && !pendingFinish &&
      !earthMode && !photoMode && nw.phase==='off' && !batReturn && !bat.charging;
  }
  function advance(id,prev,branch=state(id).branch) {
    if (state(id).step!==prev || done(id)) return;
    if (!save.neighbors || typeof save.neighbors!=='object' || Array.isArray(save.neighbors)) save.neighbors={};
    save.neighbors[id]={step:prev+1,branch};
    refreshProps();
    const e=entry(id);
    if (e.status==='complete') {
      JUICE.addCoins(e.reward,e.x,e.z,{big:true}); // persists the reward and the final step together
    } else persist();
    window.dispatchEvent(new CustomEvent('neighbor-progress',{detail:e}));
    targets[id].visible=false;
    const celebrate=e.status==='complete';
    const line=celebrate ? e.title+'  ·  +'+e.reward+' coins'+(festival() ? '  ·  Lantern Night at the pier!' : '') : e.objective;
    toast(line,celebrate ? 5000 : 3200);
    sfx(celebrate ? 'accept' : 'chime');
    spawnBurst(robotState.x,1,robotState.z,[1,.76,.1],celebrate ? 32 : 15,2.5,4,[0,0,0]);
  }

  let stopPuzzle=null;
  function cleanup() {
    if (stopPuzzle) stopPuzzle();
    stopPuzzle=null;
    $('nbPuzzle').replaceChildren();
    $('nbOptions').replaceChildren();
  }
  $('nbClose').onclick=()=>dialog.close();
  // Close is queued. Do not erase a conversation opened on the next frame.
  dialog.addEventListener('close',()=>{if (!dialog.open) cleanup();});
  dialog.addEventListener('wheel',e=>e.stopPropagation(),{passive:true});
  dialog.addEventListener('keydown',e=>{if (dialog.open) e.stopPropagation();});
  function panel(id,personId,title,sub,text,options=[]) {
    cleanup();
    const r=residents[personId];
    dialog.dataset.speaker=personId||'';
    $('nbStory').textContent=stories[id].title+'  ·  '+residents[stories[id].first].home;
    $('nbTitle').textContent=r?.name || title;
    $('nbRole').textContent=r?.role || sub;
    const image=$('nbPortrait');
    image.hidden=true;
    if (r && window.People?.portrait) {
      try {
        const src=People.portrait(r.mesh);
        if (src) { image.src=src; image.hidden=false; }
      } catch (err) {
        // A second GL context is optional on low-memory phones.
        console.warn('Cannot display resident portrait',err);
      }
    }
    $('nbText').textContent=text;
    for (const [copy,action] of options) {
      const b=document.createElement('button');
      b.type='button'; b.textContent=copy;
      b.onclick=()=>{
        if (!dialog.open) return;
        dialog.close();
        if (action) action();
      };
      $('nbOptions').append(b);
    }
    if (!dialog.open) {
      for(const key in keys) keys[key]=false;
      // The simulation pauses under a modal. Clear the underlying controls
      // now, so closing it cannot reveal the pre-conversation prompt.
      interactQueued=false;
      setPrompt(null);
      robotState.speed=0;
      dialog.showModal();
    }
    dialog.scrollTop=0;
    $('nbOptions').firstElementChild?.focus({preventScroll:true});
  }
  // Each ending has its own little sequel. Visits are counted per person,
  // independent of mission progress, rewards and other residents.
  const epilogues={
    june:[
      ['The bees voted with their wings. Guess which path is busiest now?',
       'Dad’s old chair is in the clover. Eli sits there with his tea and counts the bees.',
       'My niece brought a magnifying glass to the picnic. We spent an hour looking at one flower.'],
      ['The kids follow your pennants all the way to the picnic table.',
       'One of the pennants came loose. Dad’s youngest grandson tied it back on with a shoelace.',
       'We took the family photo under the maple. Even Eli made it down from the greenhouse.']
    ],
    eli:[
      ['Our first honey jar is for June. Second one has your name on it.',
       'See the pale pollen on their legs? That’s from the clover you left along the path.',
       'June put the honey on warm biscuits. I turned around and the jar was empty.'],
      ['Even the bees like a little change. Turns out they love lavender.',
       'June saved me a seat under the maple. I could still hear the hive from there.',
       'We tried the first greenhouse honey this morning. Close your eyes and you can smell the lavender.']
    ],
    kit:[
      ['Omar’s been signing prints at the market. He still writes the date like a postmark.',
       'A stallholder spotted her grandmother in Ada’s photo. She’s the girl holding the basket.',
       'I’m taking portraits in front of the print. Omar insists on wearing his old cap.'],
      ['I keep finding people taking the same picture from the pier.',
       'I found the spot where Ada stood. You have to lean out just a bit to get the whole sail in.',
       'I put my photo beside Ada’s. Same stretch of water, three new trees, one very old boat.']
    ],
    omar:[
      ['Ada would’ve loved seeing her work above those stalls.',
       'A little girl asked who took the picture. First time in years I got to introduce someone to my mom.',
       'Kit let me write the caption. I had room for one line. “My mother, on her way home.”'],
      ['I thought I’d retired. Now I walk to Lantern Pier every day to visit her picture.',
       'A boy on the pier asked how Mom got that sail so red. I told him about the picnic blanket.',
       'I took my old mailbag down to the pier. For once, it held a sandwich and nothing else.']
    ],
    bea:[
      ['Five notes and the ducks lined up for the ferry.',
       'The bakers caught the first crossing. I could smell the bread before I saw the boat.',
       'Finn brought me a coffee on the morning run. Still hot when he tied up.'],
      ['That blue glow on the water means Finn’s on his way home.',
       'The kids counted twice as many lanterns as I hung. Then I noticed they were counting the reflections.',
       'I heard someone whistling the evening call all the way up the trail.']
    ],
    finn:[
      ['The early run smells like fresh bread from the market.',
       'The sun hits the brass bell just as we cast off. Best clock I ever had.',
       'Bea saved me a spot at the market. I traded a crossing for a jar of honey.'],
      ['The last run is my favorite. We turn the lights down and count stars.',
       'A blue lantern swung loose on the crossing. Bea caught it without spilling her tea.',
       'A passenger asked me to take the long way home. First time anyone’s asked for a slower ferry.']
    ]
  };
  function afterStory(id,storyId,branch) {
    const lines=epilogues[id][branch];
    // Zero means this resident has never shared an epilogue. Keep that
    // distinct from wrapping back to the first line after a full cycle.
    const visit=clamp(save.neighborLines?.[id]|0,0,lines.length);
    const index=visit%lines.length;
    save.neighborLines={...save.neighborLines,[id]:index+1};
    persist();
    let line=lines[index];
    // Offer a lead once, and never send someone back to a started story.
    if (!visit) {
      if (festival()) line+=' Everyone’s meeting by the lanterns at the pier.';
      else if (storyId==='post' && !state('bells').step) line+=' Ask Bea about the ferry at Lantern Pier.';
      else if (storyId==='garden' && !state('post').step) line+=' Kit’s over at Market Green with a puzzle for you.';
    }
    return line;
  }
  function reminder(id,e) {
    const r=residents[id];
    const hint={
      june:'Dad always mowed that path in one go. I’ve marked the next turn in gold.',
      eli:e.step?'I can see June’s markers from here. Follow the gold circles.':'June’s been staring at those clover patches for hours. Can you check on her?',
      kit:e.step===1?'Look for the green mailbox. Turn the pieces until the horizon lines up.':'That red sail looks familiar. Show Omar the note on the back.',
      omar:e.step?'The green box still has my old route number. That’s where I left the pieces.':'Kit makes old photographs look brand new. I left a little mystery for her.',
      bea:e.step===1?'Start at the gold circle by the shore. It wakes up the relay.':e.step===2?'You can replay the call as often as you like. Listen for the first bell.':'That red sail means Finn heard you. He’ll want to know who rang the bells.',
      finn:e.step?'I’ll listen from the boat. The bells are on the wooden frame by the water.':'Bea knows all the old crossings by heart. Ask her about the call.'
    };
    const repeat=r.lastHint===e.step;
    r.lastHint=repeat?null:e.step;
    return repeat ? e.objective+'. I marked it on your map.' : hint[id];
  }
  function chat(id) {
    const {storyId}=residents[id],q=stories[storyId],e=entry(storyId);
    const {step,branch}=state(storyId);
    const turn=(line,options)=>panel(storyId,id,null,null,line,options);
    // Leaving a decision or reward unclaimed must allow an immediate retry.
    // After a choice, silence the resulting reminder for this visit too.
    function choose(b) {
      advance(storyId,step,b);
      greeted.set(id,state(storyId).step);
    }
    if (!step && q.first===id) {
      turn(q.greeting,q.options.map((label,b)=>[label,()=>choose(b)]));
    } else if (step===q.total-1 && q.last===id) {
      let line=q.finish[branch];
      if (ids.every(key=>key===storyId || done(key))) line+=' Everyone’s meeting at Lantern Pier tonight. Look for the lights on the water!';
      turn(line,[['Finish story  ·  +'+q.reward+' coins',()=>choose(branch)]]);
    } else {
      greeted.set(id,step);
      if (done(storyId)) turn(afterStory(id,storyId,branch),[['See you around']]);
      else turn(reminder(id,e),[['On my way']]);
    }
  }
  function postcard() {
    panel('post',null,'A picture in pieces','Green mailbox  ·  Market Green',
      'Tap a piece to turn it clockwise. Line up the sail and the horizon.');
    const turns=[1,3,2,1];
    const board=$('nbPuzzle');
    board.innerHTML='<div id="nbTiles"></div><output id="nbProgress" aria-live="polite"></output>';
    const src='url('+card.toDataURL()+')';
    const update=()=>{
      const n=turns.filter(t=>t%4===0).length;
      $('nbProgress').textContent=n+' of 4 pieces upright';
      if (n===4) {
        advance('post',1);
        panel('post',null,'Ada’s ferry','Postcard restored',
          'There’s a note on the back. “For Omar, so you’ll always know where to find me. Love, Mom.”',
          [['Take the picture to Omar']]);
        card.id='nbPostcard';
        card.setAttribute('role','img');
        card.setAttribute('aria-label','Ada’s red sailboat crossing the lake at Lantern Pier.');
        board.append(card);
      }
    };
    turns.forEach((turn,i)=>{
      const tile=document.createElement('button');
      tile.type='button';
      tile.style.backgroundImage=src;
      tile.style.backgroundPosition=(i%2 ? '100%' : '0%')+' '+(i>=2 ? '100%' : '0%');
      const rotate=()=>{
        tile.style.transform='rotate('+turns[i]*90+'deg)';
        tile.setAttribute('aria-label','Turn piece '+(i+1)+', currently '+turns[i]%4*90+' degrees');
      };
      rotate();
      tile.onclick=()=>{turns[i]++; rotate(); sfx('blip'); update();};
      $('nbTiles').append(tile);
    });
    update();
  }
  function bells() {
    const {branch}=state('bells');
    const score=branch ? [2,1,2,0,1] : [0,1,2,0,2];
    panel('bells',null,branch ? 'The lantern call' : 'The sunrise call','Pier bells  ·  Lantern Pier',
      'Watch the bells light up, then play the same five notes. Replay the call as often as you like.');
    const board=$('nbPuzzle');
    board.innerHTML='<div id="nbScore"></div><div id="nbBells"></div><output id="nbProgress" aria-live="polite"></output>'+
      '<button id="nbReplay" type="button">Replay call</button><button id="nbHint" type="button" hidden aria-pressed="false">Show notes</button>';
    const hint=$('nbHint'), again=$('nbReplay'), progress=$('nbProgress');
    const notes=score.map(()=>{
      const el=document.createElement('span');
      $('nbScore').append(el);
      return el;
    });
    const pads=['Low','Middle','High'].map((label,i)=>{
      const el=document.createElement('button');
      el.type='button'; el.innerHTML='<b>'+(i+1)+'</b>'+label;
      el.onclick=()=>answer(i);
      $('nbBells').append(el);
      return el;
    });
    let cursor=0,misses=0,timer,showNotes=false;
    const sound=i=>{
      if (AC && sndOn) musicNote([392,494,587][i],AC.currentTime,.74,.075,'sine',AC.destination);
    };
    function display(playing=-1) {
      notes.forEach((el,i)=>{
        const active=i===playing;
        el.classList.toggle('playing',active);
        el.classList.toggle('lit',i<cursor);
        el.textContent=active || showNotes ? score[i]+1 : i<cursor ? '✓' : '·';
      });
      pads.forEach((pad,i)=>{
        pad.disabled=playing>=0;
        pad.classList.toggle('playing',i===score[playing]);
      });
      again.disabled=hint.disabled=playing>=0;
    }
    function answer(i) {
      sound(i);
      if (score[cursor]!==i) {
        if (++misses>=2) hint.hidden=false;
        progress.textContent='Try note '+(cursor+1)+' again.'+(hint.hidden || showNotes ? '' : ' Need a hint?');
        return;
      }
      if (++cursor===score.length) {
        advance('bells',2);
        panel('bells',null,'A reply from the lake','Signal received',
          'A red sail appears beyond the trees. Finn answers your call with the same five notes.',
          [['Tell Finn the signal works']]);
      } else {
        display();
        progress.textContent=cursor+' of '+score.length+' notes';
      }
    }
    function replay(i=0) {
      if (i===score.length) {
        display();
        progress.textContent=cursor ? 'Continue from note '+(cursor+1)+'.' : 'Your turn. Play the five notes.';
        return;
      }
      display(i);
      progress.textContent='Note '+(i+1)+' · Bell '+(score[i]+1);
      sound(score[i]);
      timer=setTimeout(()=>replay(i+1),650);
    }
    stopPuzzle=()=>clearTimeout(timer);
    hint.onclick=()=>{
      showNotes=!showNotes;
      hint.setAttribute('aria-pressed',String(showNotes));
      hint.textContent=showNotes ? 'Hide notes' : 'Show notes';
      progress.textContent='Play note '+(cursor+1)+'.';
      display();
    };
    again.onclick=()=>replay();
    replay();
  }
  function nearby() {
    if (!inTown() || dialog.open) return null;
    for (const id of ids) {
      const e=entry(id);
      if (e.characterId || isDrive(e) || distance(e.x,e.z)>7) continue;
      return id==='post' ? {action:postcard,label:'Open the mailbox'} : {action:bells,label:'Play the pier bells'};
    }
    let nearest=null,min=7.4;
    for (const r of people()) {
      const d=distance(r.x,r.z);
      if (d<min && canGreet(r.id,d,state(r.storyId).step)) {
        nearest={action:()=>chat(r.id),label:'Talk to '+r.name};
        min=d;
      }
    }
    return nearest;
  }
  function tick(dt,t) {
    const show=inTown() && !dialog.open;
    for(const [id,r] of Object.entries(residents)) moveResident(id,r,dt,t,show);
    for(const id of ids) {
      const g=targets[id],e=entry(id);
      g.visible=show && !e.characterId;
      if (!g.visible) continue;
      g.position.set(e.x,groundH(e.x,e.z)+.23,e.z);
      const ambient=REDUCED ? 0 : Math.sin(t*3.5);
      g.children[1].material.opacity=.24+.09*ambient;
      g.children[2].position.y=4.3+.14*ambient;
      if (isDrive(e) && distance(e.x,e.z)<3.24) advance(id,e.step);
    }
    if (ferry.visible) {
      ferry.position.y=-.27+.11*Math.sin(t*1.4);
      if (!REDUCED) {
        ferry.position.x=311+17*Math.sin(t*.055);
        ferry.position.z=-179+6*Math.cos(t*.055);
        ferry.rotation.z=.021*Math.sin(t*1.7);
      }
    }
    if (flotilla.visible && !REDUCED) flotilla.position.y=-.48+.04*Math.sin(t*1.22);
  }
  return {
    visitChristmas(){
      const june=residents.june, [x,z]=june.winterWalk[0];
      june.index=0;june.mesh.position.set(x,.085,z);
    },
    entries:()=>ids.map(entry),people,focus:id=>residents[id]?.mesh || null,tick,
    prompt() {
      const hit=nearby();
      return hit ? '<span class="kbd">E</span> '+hit.label : '';
    },
    interact() {
      const hit=nearby();
      if (!hit) return false;
      hit.action();
      return true;
    }
  };
})();
