// North-up map and live, camera-relative driving radar. The destinations are
// read from Neighbors on each update, including when a resident walks away.
window.Town=(()=>{
  const atlas=$('storyAtlas'),panel=$('townPanel'),dock=$('dockBtn'),info=$('trailInfo');
  $('hud').append(panel,info);
  $('driveStatus').prepend(dock);
  $('prompt').onclick=()=>{interactQueued=true;};
  dock.onclick=()=>Dock.request();
  const gold='#ffca26', pine='#133831', paper='#fffbed';
  const round=()=>phase==='roam'||phase==='done-all';
  const safe=()=>!uiLock&&!earthMode&&!photoMode&&!pendingFinish&&nw.phase==='off'&&!flight;
  const stories=()=>[...Neighbors.entries(),WinterStory.entry()];
  const residents=()=>Neighbors.people();
  const meters=e=>Math.hypot(robotState.x-e.x,robotState.z-e.z);
  const ids={garden:'june',post:'kit',bells:'bea'};
  const portraits=new Map();
  function portrait(id){
    if(!portraits.has(id))portraits.set(id,WinterStory.portrait(id)||People.portrait(Neighbors.focus(id))||'data:image/gif;base64,R0lGODlhAQABAAAAACw=');
    return portraits.get(id);
  }
  let selected='',tracked=typeof save.trackedStory==='string'?save.trackedStory:'',lastDraw=-1;
  const selectedStory=()=>stories().find(e=>e.id===selected);
  function track(id){
    tracked=save.trackedStory=id;
    lastDraw=-1;
    persist();
  }
  window.addEventListener('neighbor-progress',ev=>{
    const e=ev.detail;
    if(e.status==='complete'){
      if(tracked===e.id)track('');
    }else track(e.id);
  });
  $('atlasClose').onclick=()=>atlas.close();
  atlas.addEventListener('keydown',e=>{
    if(e.key.toLowerCase()==='j')atlas.close();
    e.stopPropagation();
  });
  atlas.addEventListener('wheel',e=>e.stopPropagation(),{passive:true});
  function open(prefer){
    if(phase==='intro'||window.FirstYard?.active()||!safe()||document.querySelector('dialog[open]'))return;
    const list=stories(),next=list.find(e=>e.id===prefer)||list.find(e=>e.id===tracked)||list.find(e=>e.status==='active')||
        list.find(e=>e.id==='winter'&&e.status==='available')||
        list.filter(e=>e.status!=='complete').sort((a,b)=>meters(a)-meters(b))[0]||list[0];
    selected=next.id;
    for(const k in keys)keys[k]=false;
    interactQueued=false;
    $('atlasProgress').querySelector('b').textContent=list.filter(e=>e.status==='complete').length+' / '+list.length+' complete';
    $('storyChoices').replaceChildren();
    for(const button of $('atlasScene').querySelectorAll('button'))button.remove();
    // Leave room for the second pin while the owl shares the pier.
    const owlAtPier=list.some(e=>e.characterId==='owl');
    for(const e of list){
      const id=e.characterId||ids[e.id], pic=portrait(id);
      const button=document.createElement('button');
      const state=e.status==='complete'?'Complete':e.status==='active'?e.step+' / '+e.total:'+'+e.reward+' Y';
      button.innerHTML='<img alt=""><span><strong></strong><em></em></span><b></b>';
      button.querySelector('img').src=pic;
      button.querySelector('strong').textContent=e.title;
      button.querySelector('em').textContent=e.name+' · '+e.area;
      button.querySelector('b').textContent=state;
      const pin=document.createElement('button');
      pin.innerHTML='<img alt=""><span></span>';
      pin.querySelector('img').src=pic;
      pin.querySelector('span').textContent=e.area;
      const [px,py]=projection(e.x,e.z);
      pin.dataset.place=e.characterId||'';
      const right=owlAtPier && e.id==='bells' ? .66 : .84;
      pin.style.left=Math.min(right,Math.max(.16,px))*100+'%';
      pin.style.top=Math.min(.79,Math.max(.23,py))*100+'%';
      for(const ctrl of [button,pin]){
        ctrl.dataset.story=e.id;
        ctrl.onclick=()=>{
          selected=e.id;
          details();
          // On short screens the action row otherwise stays below the fold.
          if(atlas.scrollHeight>atlas.clientHeight)$('visitStory').scrollIntoView({block:'nearest'});
        };
      }
      $('atlasScene').append(pin);$('storyChoices').append(button);
    }
    details();
    atlas.showModal();
    atlas.scrollTop=0;
  }
  function details(){
    const e=selectedStory();
    atlas.querySelectorAll('[data-story]').forEach(btn=>{
      const on=btn.dataset.story===selected;
      btn.setAttribute('aria-pressed',String(on));btn.classList.toggle('chosen',on);
    });
    const team=e.team||residents().filter(p=>p.storyId===e.id).map(p=>p.name).join(' & ');
    const desc=$('storyDetails');
    desc.innerHTML='<small></small><p></p><strong></strong>';
    desc.querySelector('small').textContent=team+'  ·  '+Math.round(meters(e))+' m';
    desc.querySelector('p').textContent=e.choice||e.summary;
    desc.querySelector('strong').textContent=e.objective;
    $('trackStory').textContent=tracked===e.id?'Stop tracking':'Track story';
    $('trackStory').classList.toggle('hidden',e.status==='complete');
    $('visitStory').textContent=e.characterId?'Visit '+e.name:'Travel nearby';
    const blocked=batReturn||bat.charging;
    $('visitStory').disabled=blocked;
    $('trackStory').disabled=!round()&&tracked!==e.id;
    $('atlasHint').textContent=blocked?'Finish charging or cancel the return trip to travel.':round()?'':freeMode?'Travel ends this seasonal job.':'Travel pauses this job. Use Resume World to return to a saved job.';
    drawMap(true,e);
  }
  $('trackStory').onclick=()=>{
    const e=selectedStory();
    track(tracked===e.id?'':e.id);
    atlas.close();toast(tracked?e.objective+' · '+e.area:'Tracking off');
  };
  $('visitStory').onclick=()=>{
    const e=selectedStory();
    if(!e||bat.charging||batReturn)return;
    // Spawn outside the trigger. Visits must never collect a reward, choose
    // a branch, or drive through a checkpoint on the player's behalf.
    let spot=e.arrival && Drive.fits(...e.arrival)?e.arrival:null;
    for(let j=0;!spot && j<16;j++){
      const a=Math.PI*.5+j*2.4;
      const x=e.x+Math.cos(a)*5.55,z=e.z+Math.sin(a)*5.55;
      const heading=Math.atan2(z-e.z,e.x-x);
      if(!Drive.fits(x,z,heading))continue;
      if(colliders.rects.some(r=>Math.abs(r.x-(x+e.x)/2)<r.hw&&Math.abs(r.z-(z+e.z)/2)<r.hz))continue;
      spot=[x,z,heading];break;
    }
    if(!spot){$('atlasHint').textContent='The path is blocked. Track this story and drive closer.';return;}
    atlas.close();
    if(!round())startFree('roam');
    Dock.cancel();
    track(e.status==='complete'?'':e.id);
    // Explicitly visiting a resident from Stories starts a fresh visit,
    // even if the player was already standing next to them.
    if(e.characterId)greeted.delete(e.characterId);
    teleportTo(spot,e.id==='winter');
    Checkpoint.flush();
    toast(e.area+' · '+e.objective,2500);
  };
  $('stories').onclick=info.onclick=open;
  addEventListener('keydown',ev=>{
    if(!ev.repeat && !ev.metaKey&&!ev.altKey&&!ev.ctrlKey&&ev.key.toLowerCase()==='j')open();
  });

  // Fixed district bounds for the illustrated atlas. Radar rotates with the
  // camera so a dot at three o'clock always means right on screen.
  const projection=(x,z)=>[(x+36)/384,(z+215)/298];
  function drawMap(full,target){
    const canvas=full?$('storyMap'):$('radar'),ctx=canvas.getContext('2d');
    const w=canvas.width,h=canvas.height;
    const {x,z,heading}=robotState;
    const c=Math.cos(cam.yaw),s=Math.sin(cam.yaw);
    const point=(u,v)=>{
      if(full){const [i,j]=projection(u,v);return [i*w,j*h];}
      return [w/2+1.76*((u-x)*s-(v-z)*c),h/2+1.76*((u-x)*c+(v-z)*s)];
    };
    const dot=(p,r,fill,stroke,line=2)=>{
      ctx.beginPath();ctx.arc(...p,r,0,TAU);ctx.fillStyle=fill;ctx.fill();
      if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=line;ctx.stroke();}
    };
    const path=(points,color,width,fill=false)=>{
      ctx.beginPath();
      for(const [u,v] of points)ctx.lineTo(...point(u,v));
      if(fill){ctx.fillStyle=color;ctx.fill();}
      else{ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();}
    };
    const snow=SNOWY[seasonName];
    ctx.fillStyle=snow?'#d3e9f3':'#abd486';ctx.fillRect(0,0,w,h);ctx.lineCap='round';ctx.lineJoin='round';
    for(const [u,v,r] of [[320,-220,full?176:124],[23,-81,15]]){
      dot(point(u,v),r,'#72c4d5','#f8dfad',full?13:5);
      dot(point(u,v),r*.8,'#61b2c7');
    }
    for(let j=0;j<108;j++){
      const u=Math.sin(j*78.114+j*j*.72)*185+144,v=-58+Math.cos(j*j*.716)*115;
      if(v<-165&&u>247||Math.abs(v)<12)continue;
      if(snow){
        const [a,b]=point(u,v),r=full?12:6;
        for(const [dy,ink] of [[0,j%2?'#427863':'#3f7373'],[-.5,'#fafdfc']]){
          ctx.fillStyle=ink;ctx.beginPath();ctx.moveTo(a,b+r*(dy-1));
          ctx.lineTo(a-r*.78,b+r*(dy+.65));ctx.lineTo(a+r*.78,b+r*(dy+.65));ctx.fill();
        }
      }else{
        dot(point(u,v),full?12:5,j%2?'#83b368':'#88c372');
        if(full)dot(point(u-1,v-2),9,j%2?'#659e53':'#6aa462');
      }
    }
    for(const line of [[[-340,0],[180,0]],[[-230,0],[-230,-160]],[[64,32],[64,-53]],[[168,-32],[168,0]]]){
      path(line,'#a09977',full?26:19);path(line,'#fff1c9',full?20:14);
    }
    dot(point(180,0),full?30:23,'#fff1c9','#ac9c77');
    path(Village.trail.map(p=>[p.x,p.z]),'#ffe6a7',full?12:7);
    for(const {x,z,w,d} of villageLots) {
      const corners=[[-1,-1],[-1,1],[1,1],[1,-1]].map(([a,b])=>[x+a*w/2,z+b*d/2]);
      path(corners,snow?'#bb5147':'#ac6544',0,true);
      path([corners[0],corners[3]],snow?'#ffffff':'#ffe1ac',full?7:4);
    }
    dot(point(DOCK.x,DOCK.z),full?15:9,pine,paper,3);
    if(full){
      ctx.fillStyle=gold;ctx.textAlign='center';ctx.font='900 22px Nunito';
      ctx.fillText('ϟ',...point(DOCK.x,DOCK.z+2.7));
      ctx.font='italic 900 24px Nunito';ctx.fillStyle='#fffbdf';ctx.fillText('Lake Ada',...point(310,-194));
    }else{
      for(const p of residents())dot(point(p.x,p.z),7,'#da7149',paper,2);
      for(const n of Object.values(NPCS))if(n.mesh.visible)dot(point(n.mesh.position.x,n.mesh.position.z),6,pine,paper,2);
    }
    if(target){
      let [u,v]=point(target.x,target.z);
      const [ax,ay]=point(x,z);
      ctx.setLineDash(full?[10,11]:[6,8]);ctx.beginPath();ctx.moveTo(ax,ay);ctx.lineTo(u,v);ctx.strokeStyle=pine;ctx.lineWidth=full?6:4;ctx.stroke();ctx.setLineDash([]);
      if(!full){
        const k=Math.min(1,131/(Math.hypot(u-150,v-150)||1));
        u=150+(u-150)*k;v=150+(v-150)*k;
        dot([u,v],12,gold,pine,4);
      }
    }
    const [ax,ay]=point(x,z),[bx,by]=point(x+Math.cos(heading),z-Math.sin(heading));
    ctx.save();ctx.translate(clamp(ax,19,w-19),clamp(ay,19,h-19));ctx.rotate(Math.atan2(by-ay,bx-ax));
    if(full)ctx.scale(1.48,1.48);
    ctx.beginPath();ctx.moveTo(20,0);ctx.lineTo(-14,14);ctx.lineTo(-7,0);ctx.lineTo(-14,-14);ctx.closePath();
    ctx.fillStyle=gold;ctx.strokeStyle=pine;ctx.lineWidth=5;ctx.fill();ctx.stroke();ctx.restore();
  }
  const dockTitles={idle:'Return to dock',returning:'Returning · Cancel',aligning:'Aligning · Cancel',reversing:'Backing in · Cancel',charging:'Pause charge',docked:'Docked'};
  function frame(t){
    const state=Dock.status(),full=state==='docked'&&bat.v>=99.995;
    const title=state==='docked'&&!full?'Resume charge':dockTitles[state];
    if(dock.title!==title){dock.title=title;dock.querySelector('span').textContent=title;dock.dataset.state=state;}
    const canCancel=batReturn && !uiLock && !earthMode && !photoMode;
    dock.disabled=full||(!canCancel&&!safe());
    const hide=!safe() || phase==='intro' || window.FirstYard?.active();
    if(hide)info.classList.add('hidden');
    panel.classList.toggle('hidden',hide);
    if(hide || Math.abs(lastDraw-t)<.09)return;
    lastDraw=t;
    const todo=stories();
    const next=round()&&!batReturn&&todo.find(e=>e.id===tracked&&e.status!=='complete');
    info.classList.toggle('hidden',!next);
    if(next){
      const id=next.characterId||ids[next.id],img=info.querySelector('img');
      if(img.dataset.person!==id){
        img.dataset.person=id;
        img.src=portrait(id);
      }
      const dx=next.x-robotState.x,dz=next.z-robotState.z;
      const bearing=wrapA(Math.atan2(-dz,dx)-robotState.heading);
      const d=meters(next);
      info.querySelector('small').textContent=next.title;
      info.querySelector('b').textContent=next.objective;
      info.querySelector('i').textContent=d<6?'●':'➤';
      info.querySelector('i').style.transform='rotate('+(-bearing-Math.PI/2)+'rad)';
      info.querySelector('span span').textContent=next.area+' · '+Math.ceil(d)+' m';
    }
    if($('radar').clientWidth)drawMap(false,batReturn||phase==='equip'?DOCK:next);
  }
  // Reverse angle for an in-world conversation. Only the camera and transient
  // labels change. When the player leaves, orbit and vehicle remain untouched.
  const reverse=new THREE.PerspectiveCamera(40,1,.08,2400);
  const gaze=new THREE.Vector3();
  const bounce=new THREE.DirectionalLight(ccol(0xfff1e8),.86);
  bounce.visible=false;
  scene.add(bounce,bounce.target);
  function conversation(){
    const dialog=$('neighborDialog');
    const id=dialog.open && dialog.dataset.speaker;
    const actor=id?Neighbors.focus(id):dlgQueue?NPCS[$('dlg').dataset.speaker]?.mesh:null;
    if(!actor?.visible || Math.abs(actor.position.x)>490)return false;
    const p=actor.position, width=innerWidth, height=innerHeight, ar=width/height;
    const side=id && width>=870 && ar>=1.14;
    const dist=id&&!side?Math.max(5.5,2.2/ar):side?3.79:3.84;
    actor.userData.parts.eyes.getWorldPosition(gaze);
    gaze.y-=side?.33:id?.16:.42;
    let angle=Math.atan2(robotState.x-p.x,robotState.z-p.z);
    for(const delta of [.13,-.39,.71,-1.14,1.6,-2,2.7]){
      const a=angle+delta;
      const blocked=[.34,.63,1].some(k=>{
        const x=p.x+Math.sin(a)*dist*k,z=p.z+Math.cos(a)*dist*k;
        return colliders.rects.some(r=>Math.abs(x-r.x)<r.hw+.08&&Math.abs(z-r.z)<r.hz+.08);
      });
      if(!blocked){angle=a;break;}
    }
    const facing=actor.rotation.y;
    actor.rotation.y=angle-.13;
    reverse.position.set(p.x+Math.sin(angle)*dist,gaze.y+.45,p.z+Math.cos(angle)*dist);
    reverse.lookAt(gaze);
    let offset=.11;
    if(id)offset=side?.04:clamp(.5-dialog.getBoundingClientRect().top/height*.51,.11,.30);
    reverse.setViewOffset(width,height,side?width*.227:0,height*offset,width,height);
    const hidden=[];
    const hide=o=>{if(o?.visible){hidden.push(o);o.visible=false;}};
    hide(robot);
    for(const n of Object.values(NPCS))hide(n.marker);
    actor.parent.children.forEach(o=>{if(o.isSprite)hide(o);});
    const start=sun.target.position.clone();
    sun.target.position.copy(p);sun.position.copy(p).add(sunOffset.v);
    bounce.position.copy(reverse.position);
    bounce.position.y+=1;
    bounce.target.position.copy(gaze);
    bounce.visible=true;
    const head=actor.userData.parts.head,tilt=head.rotation.x;
    if(id)head.rotation.x=-.034;
    try{ CloudSky.draw(reverse); }
    finally{
      actor.rotation.y=facing;head.rotation.x=tilt;bounce.visible=false;
      for(const o of hidden)o.visible=true;
      sun.target.position.copy(start);sun.position.copy(start).add(sunOffset.v);
    }
    return true;
  }
  return {frame,conversation,openWinter:()=>open('winter')};
})();
