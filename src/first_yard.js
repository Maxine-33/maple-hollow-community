// First delivery, editable estate map, and in-world execution.
window.FirstYard=(()=>{
  'use strict';
  const dialog=$('deliveryScene'), editor=$('lawnEditor'), offer=$('parcelOffer');
  const map=$('lawnCanvas'), ctx=map.getContext('2d');
  $('hud').append($('guidePanel'));
  const chapters=[
    ['A Christmas delivery!', 'Fresh snow has covered Maple Hollow. Open the present waiting at your dock.', 'Open box'],
    ['Meet Pip', 'Slide the snow blower left to fit it onto Pip, or tap the button below.', 'Attach snow blower'],
    ['Home for Christmas', 'Pair Pip with the charging dock. After clearing the snow, Pip will drive home to recharge.', 'Pair with dock'],
    ['The first snow', 'Nell is hanging the last lanterns. Can you clear the courtyard before she arrives? Draw a boundary or try the sample route.', 'Draw first map']
  ];
  let parcel,cinema,step=0,elapsed=0,guide=null;
  let enterWorld=null;
  const box=()=>parcel||(parcel=buildDeliveryBox());
  const parcelDistance=()=>Math.max(7.8,5.1/camera.aspect);
  function prepare(){
    // Only a new save should place a sealed parcel at the dock.
    if(save.delivery || Checkpoint.arrival() || save.stats.missions || save.lawnMap || save.snowMap ||
       Object.values(save.neighbors||{}).some(q=>q?.step>0))return false;
    const {pallet}=box();
    robot.visible=world.userData.dock.visible=false;
    pallet.position.set(DOCK.x,groundH(DOCK.x,DOCK.z)+.025,DOCK.z);
    pallet.scale.setScalar(.50);pallet.rotation.y=1.46;
    world.add(pallet);
    return true;
  }
  const openBox=$('parcelOpen');
  function placeTarget(){
    // Project the corners, including the lid, after the flight and whenever
    // a phone rotates. CSS coordinates stay independent of devicePixelRatio.
    camera.position.sub(camTarget).setLength(parcelDistance()).add(camTarget);
    camera.updateMatrixWorld();
    const {crate}=parcel;
    crate.updateWorldMatrix(true,false);
    const bounds=new THREE.Box2(), p=new THREE.Vector3();
    for(const x of [-3,3])for(const y of [0,2.56])for(const z of [-1.81,1.81]){
      p.set(x,y,z).applyMatrix4(crate.matrixWorld).project(camera);
      bounds.expandByPoint(new THREE.Vector2((1+p.x)*innerWidth/2,(1-p.y)*innerHeight/2));
    }
    const {min,max}=bounds;
    Object.assign(openBox.style,{left:min.x+'px',top:min.y+'px',width:max.x-min.x+'px',height:max.y-min.y+'px'});
  }
  let needsLayout=false;
  addEventListener('resize',()=>{if(offer.open)needsLayout=true;});
  function invite(enter){
    enterWorld=enter;
    openBox.disabled=false;
    needsLayout=true;
    offer.showModal();
  }
  function resume(enter){
    if(!save.setupStep || save.delivery!=='opened' || Checkpoint.arrival())return false;
    enterWorld=enter;
    story(clamp(save.setupStep|0,1,3));
    elapsed=1;
    return true;
  }
  function clearInput(){
    dragging=false;fitting=null;interactQueued=false;joyEnd();
    for(const k in keys)keys[k]=false;
  }
  offer.oncancel=e=>e.preventDefault();
  offer.onkeydown=e=>{
    e.stopPropagation();
    if(!e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey && e.key.toLowerCase()==='e')openBox.click();
  };
  dialog.onkeydown=e=>e.stopPropagation();
  // Drag the detached deck onto Pip, or use the button or keyboard.
  let fitting=null;
  const stage=$('deliveryFocus');
  stage.onclick=e=>{if(step===0 && cinema.hit(e))$('deliveryGo').click();};
  stage.onpointerdown=e=>{
    if(step!==1||!e.isPrimary||e.button!==0)return;
    const r=stage.getBoundingClientRect();
    if(e.clientX<r.left+r.width*.5)return;
    stage.setPointerCapture(e.pointerId);
    fitting={id:e.pointerId,x:e.clientX,width:Math.min(r.width/9.35,r.height/6.4)*1.24,amount:0};
  };
  stage.onpointermove=e=>{
    if(fitting?.id===e.pointerId)fitting.amount=clamp((fitting.x-e.clientX)/fitting.width,0,1);
  };
  stage.onpointerup=stage.onpointercancel=e=>{
    if(fitting?.id!==e.pointerId)return;
    const snap=e.type==='pointerup'&&fitting.amount>.65;
    fitting=null;
    if(snap){showStep(2);elapsed=1;sfx('swap');}
  };
  function showStep(index){
    fitting=null;
    stage.classList.toggle('attaching',index===1);
    step=index;elapsed=0;
    if(enterWorld && save.delivery==='opened' && save.setupStep!==index){
      save.setupStep=index;persist();
    }
    const [title,line,cta]=chapters[index];
    $('deliveryTitle').textContent=index===1?'Meet '+ROBOT_NAME:title;
    $('deliveryLine').textContent=line;
    $('deliveryGo').textContent=cta;
    [...$('deliverySteps').children].forEach((el,i)=>el.classList.toggle('done',i<=step));
  }
  function available(fromSurvey=false){
    return !uiLock && phase!=='intro' && (!flight||fromSurvey&&flight.survey) && !photoMode && !pendingFinish && nw.phase==='off';
  }
  function story(index){
    clearInput();
    if(!cinema)cinema=makeDeliveryScene(box());
    cinema.enter();showStep(index);
    $('skipDelivery').textContent=enterWorld?'Explore now':'Exit tutorial';
    dialog.showModal();sfx(index?'chime':'blip');
  }
  function reveal(){
    const openedFor=elapsed;
    offer.close();
    robot.visible=world.userData.dock.visible=true;
    story(1);
    elapsed=openedFor;
  }
  openBox.onclick=e=>{
    if(!offer.open || openBox.disabled)return;
    // Keyboard and assistive clicks have no position. For pointers, reject
    // clicks in the empty corners of the projected rectangle.
    if(e.detail && !parcel.hit(e,camera))return;
    openBox.disabled=true;
    elapsed=0;
    sfx('swap');
    // Resume an interrupted setup without replaying the sealed parcel.
    save.delivery='opened';save.setupStep=1;persist();
    if(REDUCED)reveal();
  };
  $('deliveryBtn').onclick=()=>{if(available())story(0);};
  function finishDelivery(completed){
    clearInput();
    const enter=enterWorld;
    enterWorld=null;
    if(completed)save.delivery='ready';
    delete save.setupStep;
    persist();
    dialog.close();
    if(enter){
      cam.tDist=11.2;cam.tPitch=.27;
      enter();
    }
    if(completed){
      // Replaying the Christmas tutorial also opens the winter map. Leave
      // an active story job safely checkpointed until the player returns.
      if(!enter && (!snowPractice() || robotState.module!=='snow')){
        startFree('christmas');
        flight.then=()=>edit();
        return;
      }
      edit();
    }
  }
  dialog.oncancel=e=>{e.preventDefault();finishDelivery(false);};
  $('skipDelivery').onclick=()=>finishDelivery(false);
  $('deliveryGo').onclick=()=>{
    sfx('swap');
    if(step<chapters.length-1){showStep(step+1);return;}
    finishDelivery(true);
  };
  function frame(dt,t,render){
    // Start the hinge movement at the dock, then carry the same box and
    // animation time into the close-up before Pip comes into view.
    if(offer.open && openBox.disabled){
      elapsed+=dt;
      parcel.open(unpackProgress(elapsed));
      if(elapsed>=.32)reveal();
    }else if(dialog.open)elapsed+=dt;
    if(offer.open){
      if(render){
        if(needsLayout){placeTarget();needsLayout=false;}
        if(!REDUCED)tickWeather(dt);
        Village.frame(camera,t);
        CloudSky.draw(camera);
      }
      return true;
    }
    if(!dialog.open)return false;
    if(render)cinema.draw(step,elapsed,t,fitting?.amount||0);
    return true;
  }

  // Each editor works in its own world coordinates. Both zones have
  // the same aspect ratio, but the home apron is one quarter the width.
  const {minX,minZ,maxX,maxZ}=zoneMow;
  const valid=([x,z],area)=>Number.isFinite(x)&&Number.isFinite(z)&&
    x>=area.minX&&x<=area.maxX&&z>=area.minZ&&z<=area.maxZ;
  const posts={x:goal.position.x,z:goal.position.z,hw:2.55,hz:.2};
  const lawnObstacles=[
    posts,
    {...HOUSE_H,hw:HOUSE_H.hw+1,hz:HOUSE_H.hz+1},GARAGE_H,
    {x:64.5,z:25,hw:3.5,hz:13,passage:true},{x:58,z:36,hw:5.5,hz:1.5},
    {x:84,z:33,hw:4.5,hz:3,avoid:true},
    ...FLOWER_BEDS.map(([x,z])=>({x,z,r:3,flower:true})),
    ...colliders.circles.filter(c=>!c.goalPost&&c.x+c.r>=minX-3&&c.x-c.r<=maxX+3&&c.z+c.r>=minZ-3&&c.z-c.r<=maxZ+3),
    ...colliders.rects.filter(c=>c.x+c.hw>=minX-3&&c.x-c.hw<=maxX+3&&c.z+c.hz>=minZ-3&&c.z-c.hz<=maxZ+3)
  ];
  const blank=()=>({outline:[],holes:[],vertical:false});
  const clone=state=>JSON.parse(JSON.stringify(state));
  const roaming=()=>nw.phase==='off'&&!mission&&phase==='roam';
  const snowPractice=()=>roaming()&&seasonName==='winter';
  const zone=()=>snowPractice()?homeSnow:zoneMow;
  const key=area=>area===homeSnow?'snowMap':'lawnMap';
  const hasMap=()=>Object.hasOwn(save,key(zone()));
  const snowy=()=>zone()===homeSnow;
  const obstacles=()=>snowy()?[]:lawnObstacles;
  const moduleName=()=>snowy()?'snow':'mower';
  const workTitle=()=>snowy()?'Pip · Clearing snow':'Pip · Auto mow';
  // Keep the final pivot and straight reverse lane accessible. The red
  // spot has a radius of 2.8 m and Pip needs about 2.4 m to swivel.
  const blocksDock=([x,z])=>Math.hypot(Math.min(0,x-(DOCK.x-6)),z-DOCK.z)<5.25;
  function savedDraft(area=zone()){
    const m=save[key(area)];
    const points=(a,max)=>Array.isArray(a)&&a.length<=max&&a.every(p=>Array.isArray(p)&&p.length===2&&valid(p,area));
    if(!m||!points(m.outline,128)||m.outline.length<3||!points(m.holes,20)||
       (area===homeSnow&&m.holes.some(blocksDock))||
       (m.vertical!==undefined&&typeof m.vertical!=='boolean')||
       (m.section!==undefined&&(!Number.isSafeInteger(m.section)||m.section<0)))return null;
    return {outline:clone(m.outline),holes:clone(m.holes),vertical:m.vertical??false,section:m.section??0};
  }
  let draft=blank(),history=[],result,exclusion=false,gesture,visitors=[];
  // Show visitors as live landmarks. A passing neighbor must never change
  // which section or rows a saved route will follow.
  function surveyVisitors(){
    visitors=[];
    for(const body of dynCols){
      const pos=body.get();
      if(pos&&valid(pos,zone()))visitors.push({x:pos[0],z:pos[1],r:body.r,ball:body.ball,crossing:!!(body.walker||body.passing)});
    }
  }
  const goZones=()=>draft.holes.map(([x,z])=>({x,z,r:2.8,avoid:true}));
  const isJob=()=>phase==='work'&&mission?.id==='mow';
  const practice=()=>roaming()&&seasonName!=='sunrise';
  const canPractice=()=>practice()&&robotState.module===moduleName();
  function runIssue(){
    if(!isJob()&&!practice())return 'Choose Summer Mowing in Modes to run this lawn map.';
    if(bat.v<=20||batReturn)return 'Recharge before starting this route.';
    return '';
  }
  function edit(problem=''){
    if(!available(true))return;
    history=[];gesture=null;surveyVisitors();
    const saved=savedDraft();
    draft=saved||blank();
    const snow=snowy();
    $('lawnPlace').textContent=snow?'Christmas at home · Snow blower':'Henderson Estate · '+(isJob()?'Mower':'Practice lawn');
    $('lawnTitle').textContent=snow?'Map the courtyard':'Map your lawn';
    $('lawnRun').textContent=snow?'Start clearing':'Start mowing';
    $('lawnMetric').textContent=snow?'Snow':'Lawn';
    map.setAttribute('aria-label',snow?'Draw a snow route in your courtyard':'Draw on Robert’s lawn');
    editor.showModal();select(false);refresh();
    if(problem)hint(problem,true);
    else if(!saved&&hasMap())hint('Your saved map could not be read. Draw a boundary or try the sample.',true);
  }
  $('mapYardBtn').onclick=$('mapShortcut').onclick=$('surveyPlan').onclick=()=>edit();
  $('lawnClose').onclick=()=>editor.close();
  function select(value){
    exclusion=value;
    $('lawnBoundary').setAttribute('aria-pressed',String(!value));
    $('lawnExclude').setAttribute('aria-pressed',String(value));
  }
  function snapshot(){
    history.push(clone(draft));if(history.length>50)history.shift();
  }
  function hint(message,bad=false){
    $('lawnHint').textContent=message;$('lawnHint').classList.toggle('bad',bad);
  }
  function plan(){
    return LawnPlanner.plan(draft.outline,obstacles().concat(goZones(),visitors.filter(v=>!v.crossing)),draft.vertical,draft.section,snowy());
  }
  function refresh(){
    result=plan();
    draft.section=result.section||0;
    $('lawnSample').classList.toggle('gold',snowy()&&!draft.outline.length);
    $('lawnSection').classList.toggle('hidden',!(result.sections>1));
    $('lawnSection').textContent='Section '+(draft.section+1)+' / '+result.sections+' ↻';
    const ok=!result.error;
    $('lawnArea').textContent=ok?result.area+' m²':'—';
    $('lawnLength').textContent=ok?Math.round(result.metres)+' m':'—';
    $('lawnCount').textContent=draft.holes.length;
    $('lawnSave').disabled=!ok;
    $('lawnUndo').disabled=!history.length;
    $('lawnExclude').disabled=draft.outline.length<3;
    $('lawnTurn').disabled=draft.outline.length<3;
    $('lawnReset').disabled=!draft.outline.length;
    const reason=runIssue();
    $('lawnRun').disabled=!ok||!!reason;
    if(result.error&&draft.outline.length>=3)hint(result.error,true);
    else if(reason)hint(reason,true);
    else if(exclusion&&snowy())hint('Tap to add or remove a no-go zone. Leave the striped dock approach clear.');
    else if(exclusion)hint('Tap inside your outline to protect a spot. Tap a red circle to remove it.');
    else if(result.sections>1)hint('This map has separate sections. Tap Section to switch. Only the blue route will run.');
    else if(snowy())hint(ok?'Pip will clear the blue route and return to the dock.':'Tap the corners of the snowy area or choose Try sample.');
    else if(ok)hint('Save this map for Auto route, or start mowing along the blue line now.');
    else hint('Tap Try sample for a ready-made route, or tap the corners of your own lawn.');
    drawMap(result.route);
  }
  $('lawnBoundary').onclick=()=>{select(false);refresh();};
  $('lawnExclude').onclick=()=>{select(true);refresh();};
  $('lawnTurn').onclick=()=>{snapshot();draft.vertical=!draft.vertical;refresh();};
  $('lawnSection').onclick=()=>{draft.section=(draft.section+1)%result.sections;refresh();};
  $('lawnSample').onclick=()=>{
    snapshot();
    draft=snowy()
      ? {outline:[[173,-26.5],[193,-26.5],[193,-16],[173,-16]],holes:[],vertical:false}
      : {outline:[[18,15],[45,15],[45,32],[36,32],[36,37],[18,37]],holes:[[30,26]],vertical:false};
    select(false);refresh();
  };
  $('lawnUndo').onclick=()=>{if(history.length){draft=history.pop();if(draft.outline.length<3)select(false);refresh();}};
  $('lawnReset').onclick=()=>{snapshot();draft=blank();select(false);refresh();};
  function point(e){
    const r=map.getBoundingClientRect();
    const a=zone();
    return [clamp(a.minX+a.w*(e.clientX-r.left)/r.width,a.minX,a.maxX),
            clamp(a.minZ+a.d*(e.clientY-r.top)/r.height,a.minZ,a.maxZ)].map(n=>Math.round(n*10)/10);
  }
  map.onpointerdown=e=>{
    if(!e.isPrimary||e.button!==0)return;
    const p=point(e);
    if(exclusion){
      const i=draft.holes.findIndex(q=>LawnPlanner.dist(q,p)<2.8);
      if(i<0&&snowy()&&blocksDock(p))return hint('Keep the striped area clear so Pip can return to the dock.',true);
      if(i<0&&(!LawnPlanner.inside(p,draft.outline)||draft.holes.length>=20))return hint('Choose a spot inside the boundary. Up to 20 zones per map.',true);
      snapshot();
      if(i>=0)draft.holes.splice(i,1);else draft.holes.push(p);
      refresh();return;
    }
    const list=draft.outline;
    const handle=list.findIndex(q=>LawnPlanner.dist(q,p)<Math.max(.012,9/map.clientWidth)*zone().w);
    if(handle<0&&list.length>=128)return hint('Boundary limit reached. Drag a corner to adjust it.',true);
    map.setPointerCapture(e.pointerId);snapshot();
    gesture={id:e.pointerId,handle};
    if(handle<0)list.push(p);
    drawMap([]);
  };
  map.onpointermove=e=>{
    if(!gesture||gesture.id!==e.pointerId)return;
    const p=point(e),list=draft.outline;
    if(gesture.handle>=0)list[gesture.handle]=p;
    else if(list.length<128&&LawnPlanner.dist(list.at(-1),p)>(snowy()?1.1:2.8))list.push(p);
    drawMap([]);
  };
  map.onpointerup=map.onpointercancel=e=>{
    if(gesture?.id!==e.pointerId)return;
    const list=draft.outline;
    if(list.length>3&&LawnPlanner.dist(list[0],list.at(-1))<(snowy() ? .85 : 2.6))list.pop();
    gesture=null;refresh();
  };
  function storeMap(){save[key(zone())]=clone(draft);persist();}
  $('lawnSave').onclick=()=>{storeMap();editor.close();toast(snowy()?'Snow map saved · Choose Auto route to clear it':'Map saved · Auto route will follow it when mowing');};

  // Fixed world coordinates let the same points drive the robot and the map.
  function drawMap(route){
    const area=zone(),scale=map.width/area.w;
    ctx.setTransform(scale,0,0,scale,-scale*area.minX,-scale*area.minZ);
    ctx.lineJoin=ctx.lineCap='round';
    const rect=(x,z,w,h,c)=>{ctx.fillStyle=c;ctx.fillRect(x,z,w,h);};
    const circle=(x,z,r,c,stroke,width=.18)=>{
      ctx.beginPath();ctx.arc(x,z,r,0,Math.PI*2);ctx.fillStyle=c;ctx.fill();
      if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();}
    };
    function line(points,c,width,closed=false,fill=''){
      if(!points.length)return;
      ctx.beginPath();for(const [x,z] of points)ctx.lineTo(x,z);
      if(closed)ctx.closePath();
      if(fill){ctx.fillStyle=fill;ctx.fill();}
      ctx.strokeStyle=c;ctx.lineWidth=width;ctx.stroke();
    }
    if(snowy()){
      const {minX:x,minZ:z,maxX:right,maxZ:bottom,w,d}=area;
      const ice=ctx.createLinearGradient(x,z,x+4,bottom);
      ice.addColorStop(0,'#b2d7ec');ice.addColorStop(.54,'#e7f5fb');ice.addColorStop(1,'#c1dfee');
      rect(x,z,w,d,ice);
      for(let i=0;i<220;i++){
        const a=x+(i*6.17)%w,b=z+(i*i*1.731)%d;
        circle(a,b,i%7 ? .027 : .062,'#ffffffd9');
      }
      for(let i=0;i<w;i+=2)rect(x+i,z,.028,d,'#629eb033');
      for(let i=0;i<d;i+=2)rect(x,z+i,w,.028,'#629eb033');
      // The charging pad is just east of the courtyard. Keep this marker
      // off the route and use the same north-up view as the main map.
      if(exclusion){
        ctx.save();
        ctx.beginPath();
        ctx.arc(DOCK.x-6,DOCK.z,5.25,Math.PI/2,Math.PI*1.5);
        ctx.lineTo(right,DOCK.z-5.25);ctx.lineTo(right,DOCK.z+5.25);
        ctx.closePath();ctx.clip();
        for(let t=0;t<24;t+=.6)line([[right-t,z],[right-t+d,bottom]],'#60849e48',.31);
        ctx.restore();
      }
      rect(right-.42,DOCK.z-.68,.42,1.36,'#335363');
      rect(right-.42,DOCK.z-.5,.072,1,'#63fcb6');
      for(let i=0;i<5;i++){
        const left=x+i*w/5;
        ctx.beginPath();ctx.moveTo(left,z);
        ctx.quadraticCurveTo(left+w/10,z+.7,left+w/5,z);
        ctx.strokeStyle='#255648';ctx.lineWidth=.065;ctx.stroke();
        for(let j=1;j<=5;j++){
          const t=j/6;
          circle(left+t*w/5,z+1.4*t*(1-t)+.08,.098,['#d54a40','#ffce47','#208476'][j%3],'#fff9dc',.039);
        }
      }
      line([[x+.6,bottom-.65],[x+.6,bottom-.4],[x+2.6,bottom-.4],[x+2.6,bottom-.65]],'#285565',.056);
      ctx.font='900 .41px Nunito,sans-serif';ctx.fillStyle='#285565';ctx.textAlign='center';
      ctx.fillText('2 m',x+1.6,bottom-.71);
    }else drawEstate();
    function drawEstate(){
      rect(16,12,88,48,'#b7d997');
      for(let i=0;i<780;i++){
        const x=16+((i*37.51)%88),z=12+((i*i*3.817)%48);
        line([[x-.14,z-.2],[x,z],[x+.19,z-.25]],'#90be7b',.12);
      }
      for(let i=0;i<=90;i+=4){
        rect(minX+i,minZ,.064,48,'#ffffff70');rect(minX,minZ+i,88,.064,'#ffffff70');
      }
      rect(61,12,7,26,'#aaa99e');rect(61.4,12,6.2,26,'#d5d0bb');
      for(let z=15;z<38;z+=4)rect(61.4,z,6.2,.14,'#b6b6a5');
      for(const b of lawnObstacles){
        if(b.r==null||b.flower)continue;
        const {x,z}=b,r=Math.max(.8,b.r);
        circle(x+.3,z+.4,r+.32,'#4273544d');
        circle(x,z,r,'#428762','#366c4a');circle(x-.18*r,z-.23*r,r*.72,'#68a457');
        circle(x-.29*r,z-.44*r,r*.36,'#8fbd5c');
      }
      for(const [x,z] of FLOWER_BEDS){
        circle(x,z,3,'#427e50','#faf4d5',.35);
        for(let i=0;i<18;i++){
          const a=i*2.4,r=.51*Math.sqrt(i);
          circle(x+r*Math.sin(a),z+r*Math.cos(a),.37,['#f1b9b4','#ffe57f','#fff9e4'][i%3]);
        }
      }
      function roof({x,z,hw,hz},c){
        rect(x-hw+.47,z-hz+.58,hw*2,hz*2,'#224a3855');
        rect(x-hw-.18,z-hz-.18,2*hw+.36,2*hz+.36,'#fff1ce');
        rect(x-hw,z-hz,hw*2,hz*2,c);rect(x-hw,z,hw*2,hz,'#542e3a33');
        for(const side of [-1,1]){
          const end=x+side*hw;
          line([[end,z-hz],[end-side*hw*.48,z],[end,z+hz]],'#fff7da80',.24);
        }
        rect(x-hw*.52,z-.15,hw*1.04,.3,'#fff2dc');
      }
      roof(HOUSE_H,'#cf7047');roof(GARAGE_H,'#567983');
      for(const b of lawnObstacles)if(b.avoid)rect(b.x-b.hw,b.z-b.hz,b.hw*2,b.hz*2,'#d4644c99');
      for(let x=16;x<105;x++)if(x<61||x>68)rect(x,12,.9,.62,'#f1e8cb');
      rect(posts.x-2.6,posts.z-.25,5.2,.55,'#42694f');
      rect(posts.x-2.5,posts.z-.4,5,.42,'#ffffff');
      for(const side of [-1,1])circle(posts.x+2.4*side,posts.z,.39,'#ffffff','#52795d',.14);
      ctx.font='900 1.4px Nunito, sans-serif';ctx.fillStyle='#1f513a';ctx.textAlign='center';
      ctx.fillText('10 m',96,56.9);
      line([[91,57.5],[91,58.4],[101,58.4],[101,57.5]],'#1f513a',.26);
    }
    for(const {x,z,r,ball} of visitors){
      if(ball){circle(x,z,r+.09,'#fffef6','#375346',.13);continue;}
      circle(x,z,r+.42,'#345166','#fffdf4',.22);
      circle(x,z,r*.73,'#ffd283');
    }
    const poly=draft.outline,k=snowy() ? .43 : 1;
    line(poly,'#155444',.4*k,poly.length>2,snowy()?'#ffffff63':'#fff08b52');
    for(const [x,z] of draft.holes){
      circle(x,z,2.8,'#dc6753bd','#a23027',.35*k);
      rect(x-1.4,z-.26,2.8,.52,'#fff4dc');
    }
    if(route.length){
      line(route,'#fffdf4',.72*k);line(route,snowy()?'#166fa7':'#127483',.37*k);
      const [x,z]=route[0];
      circle(x,z,1.16*k,'#ffcd2d','#184736',.28*k);
      circle(...route.at(-1),.7*k,'#184736','#fffdf4',.2*k);
    }
    for(const [x,z] of poly)circle(x,z,.78*k,'#fffdf1','#174e40',.27*k);
  }
  function overlay(route){
    const group=new THREE.Group();
    const ribbon=(points,color,dashed)=>{
      const vertices=[];
      for(let i=1;i<points.length;i++){
        const p=points[i-1],q=points[i],n=Math.ceil(LawnPlanner.dist(p,q));
        for(let j=0;j<n;j++){
          const x=lerp(p[0],q[0],j/n),z=lerp(p[1],q[1],j/n);
          vertices.push(new THREE.Vector3(x,groundH(x,z)+(snowy() ? .32 : .22),z));
        }
      }
      const [x,z]=points.at(-1);vertices.push(new THREE.Vector3(x,groundH(x,z)+(snowy() ? .32 : .22),z));
      const line=new THREE.Line(new THREE.BufferGeometry().setFromPoints(vertices),
        dashed?new THREE.LineDashedMaterial({color:ccol(color),dashSize:.45,gapSize:.29}):
        new THREE.LineBasicMaterial({color:ccol(color)}));
      if(dashed)line.computeLineDistances();
      group.add(line);
    };
    ribbon([...draft.outline,draft.outline[0]],snowy()?0xc3463b:0xffe15d,false);
    ribbon(route,snowy()?0x13799f:0xedffff,true);
    for(const [x,z] of draft.holes)ribbon(Array.from({length:41},(_,i)=>[x+2.8*Math.cos(i*TAU/40),z+2.8*Math.sin(i*TAU/40)]),0xff5137,false);
    world.add(group);return group;
  }
  function stop(message){
    if(!guide)return;
    world.remove(guide.group);
    for(const m of guide.group.children){m.geometry.dispose();m.material.dispose();}
    guide=null;robotState.speed=0;
    $('guidePanel').classList.add('hidden');document.body.classList.remove('guiding');
    if(message)toast(message);
  }
  $('guidePause').onclick=()=>{
    if(!guide)return;
    guide.paused=!guide.paused;
    $('guidePause').textContent=guide.paused?'Resume':'Pause';
    $('guideTitle').textContent=guide.paused?'Pip · Paused':workTitle();
  };
  $('guideStop').onclick=()=>stop('Route stopped · Choose Edit map to adjust the route');
  // Returning false is reserved for a yard with no saved boundary.
  // A damaged map must not silently start whole-estate mowing.
  function startSaved(){
    if(!hasMap())return false;
    const saved=savedDraft();
    if(!saved){edit('Your saved map could not be read. Draw a boundary or try the sample.');return true;}
    draft=saved;
    surveyVisitors();
    result=plan();
    if(result.error)edit(result.error);
    else if(result.section!==draft.section)edit('Your saved section changed. Check the blue route before starting.');
    else if(runIssue())toast(runIssue());
    else run();
    return true;
  }
  $('lawnRun').onclick=()=>{
    if(!result.route.length||runIssue())return;
    storeMap();editor.close();run();
  };
  function run(){
    // When a visitor occupies the first row, the opposite end of the
    // same route can be a safe starting point.
    const {route,metres}=result;
    const startPose=([[x,z],[x1,z1]])=>[x,z,Math.atan2(z-z1,x1-x)];
    if(!Drive.fits(...startPose(route),moduleName())){
      route.reverse();
      if(!Drive.fits(...startPose(route),moduleName())){
        toast('Both ends of the route are blocked · Try again when clear');
        return;
      }
    }
    stop();
    if(earthMode)toggleEarth();
    if(autoMode)toggleAuto();
    const snow=snowy();
    const fromDock=snow && Math.hypot(robotState.x-DOCK.x,robotState.z-DOCK.z)<.12;
    const approach=fromDock?Dock.approach(route[0]):[];
    if(!approach){
      edit('The dock approach is blocked. Move a no-go zone or choose another section.');
      return;
    }
    setModule(moduleName());
    const view=snow?{dist:camera.aspect<.8?13:10.6,pitch:.55,yaw:.58}:{dist:18,pitch:1.02,yaw:Math.PI/2};
    if(fromDock){
      clearWorldKeys();joyEnd();focusWorld();Dock.cancel();
      approach.unshift([robotState.x,robotState.z]);
      if(flight)Object.assign(flight.to,view);
      else Object.assign(cam,{tDist:view.dist,tPitch:view.pitch,tYaw:view.yaw});
    }else{
      teleportTo(startPose(route));
      Object.assign(flight.to,view);
    }
    const outline=clone(draft.outline),avoid=goZones().concat(obstacles().filter(b=>b.avoid));
    const eligible=(x,z)=>LawnPlanner.allowed([x,z],outline,avoid,.001);
    guide={route:approach.concat(route),first:approach.length,metres,eligible,group:overlay(route),
      index:1,travel:0,paused:false,job:mission,tool:moduleName()};
    if(snowy()){
      // Each practice run starts in fresh snow, including replays after a
      // manual pass. This never touches the night driveway checkpoint.
      homeSnow.completed=false;
      homeSnow.reset();
      homeSnow.surface.reset(true);
    }else zoneMow.cuts.last=null;
    document.body.classList.add('guiding');
    $('guidePanel').classList.remove('hidden');
    $('guidePanel').setAttribute('aria-label',workTitle());
    $('guidePause').textContent='Pause';$('guideTitle').textContent=workTitle();
    $('guideProgress').textContent='My map · Heading to the first row';
    sfx('accept');
  }
  // Pivot first, then drive exactly to the next corner. Normal collision,
  // grade, tread animation, battery and task logic still run in tickRobot.
  function drive(s,dt,manual){
    const g=guide;
    if(!g)return null;
    if(manual || nw.phase!=='off' || batReturn || autoMode || s.module!==g.tool || g.tool!==moduleName() || g.job!==mission || !(isJob()||practice())){
      stop(manual?'Manual control · Route stopped':null);return null;
    }
    if(uiLock||earthMode||flight||g.paused||dt<=0)return 0;
    const [x,z]=g.route[g.index],d=Math.hypot(x-s.x,z-s.z);
    if(d<.005){
      if(g.index>g.first)g.travel+=LawnPlanner.dist(g.route[g.index-1],g.route[g.index]);
      g.index++;
      if(g.index===g.route.length){
        sfx('accept');
        if(isJob() && zoneMow.pct()>=.93)completeMission();
        else {
          if(g.tool==='snow'){
            homeSnow.completed=true;
            showChristmasCard();
          }
          stop();
          Checkpoint.flush();
          Dock.afterWork();
        }
      }
      return 0;
    }
    const remaining=g.metres-g.travel-LawnPlanner.dist(g.route[g.index-1],g.route[g.index])+d;
    const status=g.index<=g.first?'Leaving the dock':Math.floor(100*clamp(1-remaining/g.metres,0,1))+'% · '+Math.ceil(remaining)+' m left';
    if($('guideProgress').textContent!==status)$('guideProgress').textContent=status;
    // Stop if we leave the planned lane, before cutting across the map.
    const [ax,az]=g.route[g.index-1];
    if(Math.abs((x-ax)*(s.z-az)-(z-az)*(s.x-ax))>.12*Math.hypot(x-ax,z-az)){
      stop('Path blocked · Check the route before restarting');return 0;
    }
    const turn=wrapA(Math.atan2(s.z-z,x-s.x)-s.heading);
    s.heading+=clamp(turn,-dt*3.6,dt*3.6);
    if(Math.abs(turn)>.001)return 0;
    // tickRobot times out actual blocked motion. A planned stop for a
    // crossing neighbor is not a failed drive attempt.
    return Math.min(d/dt,Math.sqrt(26*d),Math.max(0,s.speed)+dt*15,TIME_SCALE===1?.65:5.2);
  }
  function tick(){
    if(offer.open && needsLayout){placeTarget();needsLayout=false;}
    const auto=$('autoBtn'), mapBtn=$('mapShortcut');
    const mapped=isJob()||canPractice(),saved=mapped&&hasMap();
    const editLabel=snowy()?'Map snow':'Map lawn';
    for(const btn of [$('mapYardBtn'),$('surveyPlan')])if(btn.textContent!==editLabel)btn.textContent=editLabel;
    const enabled=!guide&&available()&&!batReturn;
    const showAuto=enabled&&(autoMode||saved||(phase==='work'&&mission&&autoUnlocked));
    auto.classList.toggle('hidden',!showAuto);
    mapBtn.classList.toggle('hidden',!enabled||!mapped||autoMode);
    if(showAuto&&!autoMode){
      const label=saved?'Auto route · My map':mapped?'Auto route · Full lawn':mission.id==='snow'?'Auto route · Snow':'Auto route · Leaves';
      if(auto.textContent!==label)auto.textContent=label;
    }
    const label=saved?'Edit map':snowy()?'Plan snow route':'Plan mowing route';
    if(mapBtn.textContent!==label)mapBtn.textContent=label;
  }
  function cut(s,waiting,dt,inTransit){
    const snow=snowPractice()&&s.module==='snow';
    const surface=homeSnow.surface;
    if(!snow||inTransit||flight||uiLock||earthMode||waiting||guide?.paused)surface.last=null;
    if(guide?.paused||flight||uiLock||earthMode||inTransit||(!guide&&!snow))return;
    if(waiting){
      if(guide)$('guideTitle').textContent=waiting.passing?'Waiting for deer':'Waiting for a neighbor';
      return;
    }
    const x=s.x+TOOL_REACH*Math.cos(s.heading), z=s.z-TOOL_REACH*Math.sin(s.heading);
    if(snow){
      if(guide&&guide.index<=guide.first){surface.last=null;return;}
      if(guide&&$('guideTitle').textContent!==workTitle())$('guideTitle').textContent=workTitle();
      if(!homeSnow.contains(x,z)||(!guide&&Math.abs(s.speed)<.04)){surface.last=null;return;}
      homeSnow.stamp(x,z,s.heading,1,snowStamp,guide?.eligible);
      if(homeSnow.load>.01){
        BlowerMotion.feed('snow',dt,homeSnow.load);
        lastFreshT=perfNow;
      }
      return;
    }
    const active=zoneMow.contains(x,z);
    const label=active?'Pip · Auto mow':'Crossing · Mower off';
    if($('guideTitle').textContent!==label)$('guideTitle').textContent=label;
    if(active&&guide.eligible(x,z))zoneMow.paintCut(x,z,s.heading,guide.eligible);
    else zoneMow.cuts.last=null;
  }
  const protectedSpots=()=>savedDraft()?.holes||[];
  return {zone,hasMap,frame,prepare,resume,parcelDistance,invite,tick,drive,cut,stop,startSaved,canPractice,protectedSpots,creditFilter:()=>guide?.eligible,active:()=>!!guide};
})();
