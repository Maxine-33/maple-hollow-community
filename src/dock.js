// Local game units. The charging surface is a small, level platform.
const PAD_SURFACE = Object.freeze({toe:-2,head:2,half:1.5,slope:0,height:.12});
const ROVER_TRACKS = Object.freeze({axle:.77,side:.89,halfWidth:.20,bottom:.025,lug:.01});
const Dock = (() => {
  const {toe,head,half,height}=PAD_SURFACE;
  const {axle,side,halfWidth,bottom,lug}=ROVER_TRACKS;
  let lamp, state='idle', path=[], stalled=0, previous=Infinity, reroutes=0;
  let paused=false, waitingForRelease=false;

  function install() {
    const pad = makeChargePad();
    pad.scale.setScalar(WORLD_RIG_SCALE);
    pad.position.set(DOCK.x, groundH(DOCK.x,DOCK.z), DOCK.z);
    pad.getObjectByName('body').receiveShadow=true;
    const print=pad.getObjectByName('mark');
    print.material.emissive.setHex(0x472700);
    lamp=pad.getObjectByName('signal').material;
    lamp.vertexColors=false;
    lamp.color.setHex(0x152640);
    lamp.emissive.setHex(0x189dff);
    world.add(pad);
    return pad;
  }

  function seat(obj,heading=Math.PI) {
    const scale=WORLD_RIG_SCALE;
    const x=(obj.position.x-DOCK.x)/scale,z=(obj.position.z-DOCK.z)/scale;
    if(Math.abs(x)>5.5||Math.abs(z)>5.5)return;
    const c=Math.cos(heading),sn=Math.sin(heading);
    // Ease the track ends up over the lip as their outer edges reach it.
    function support(u,w){
      const px=x+c*u+sn*w,pz=z-sn*u+c*w;
      const gap=Math.max(toe-px,px-head,Math.abs(pz)-half);
      // Include half the spacing between consecutive contact samples.
      return height*(1-sm01((gap-axle/4)/.5));
    }
    function roller(u,w){
      return Math.max(support(u,w-halfWidth),support(u,w+halfWidth));
    }
    const fl=roller(axle,-side),fr=roller(axle,side);
    const bl=roller(-axle,-side),br=roller(-axle,side);
    // Limit the descent as the front attachment reaches the grass.
    const downhill=-Math.atan((.13-bottom+lug)/(2.95-axle));
    const pitch=Math.max(downhill,Math.atan((fl+fr-bl-br)/(4*axle)));
    const roll=-Math.atan((fr+br-fl-bl)/(4*side)*Math.cos(pitch));
    obj.rotation.set(roll,heading,pitch,'YZX');
    obj.updateMatrix();
    const m=obj.matrix.elements;
    let lift=-Infinity;
    function contact(u,v,w){
      const y=scale*support(u,w)-(m[1]*u+m[5]*v+m[9]*w);
      lift=Math.max(lift,y);
    }
    for(const u of [-axle,-axle/2,0,axle/2,axle])for(const sign of [-1,1]){
      contact(u,bottom-lug,sign*(side-halfWidth));
      contact(u,bottom-lug,sign*(side+halfWidth));
    }
    // Account for the front attachment when driving off or across the pad.
    for(const u of [1,2,2.95])for(const w of [-1.12,0,1.12])contact(u,.13,w);
    obj.position.y=groundH(DOCK.x,DOCK.z)+lift;
    obj.updateMatrixWorld(true);
  }

  function plan(s) {
    const shore=LanternPier.departure(s);
    const route=townRoute(shore||s);
    if(!route.length)return route;
    if(shore){
      route.unshift([shore.x,shore.z,shore.reverse]);
      return route;
    }
    const exit=Drive.departure(s,route[0][0],route[0][1]);
    if(!exit)return route;
    const onward=townRoute(exit);
    if(!onward.length)return route;
    onward.unshift([exit.x,exit.z,exit.reverse]);
    return onward;
  }
  // The home courtyard needs finer cells than the town grid. Otherwise
  // rounding a no-go circle can seal off a clear lane beside the pad.
  function townRoute(s,refine=false) {
    const spots=window.FirstYard?.protectedSpots() || [];
    const local=spots.length && window.FirstYard?.zone()===homeSnow && Math.hypot(s.x-DOCK.x,s.z-DOCK.z)<32;
    const n=local?161:refine?941:471, unit=local ? .5 : refine?1:2;
    const total=n*n, margin=local?2.34:refine?2.72:3.86;
    const x0=local?DOCK.x-40:-470, z0=local?DOCK.z-40:-470;
    const back=new Int32Array(total), queue=new Int32Array(total);
    const cell=u=>Math.max(0,Math.min(n-1,Math.round(u/unit)));
    const cx=i=>unit*(i%n)+x0, cz=i=>unit*Math.floor(i/n)+z0;
    function block(x,z,w,d,r=0){
      if(x+w<x0||x-w>cx(n-1)||z+d<z0||z-d>cz(total-1))return;
      for(let row=cell(z-d-z0); row<=cell(z+d-z0);row++){
        for(let col=cell(x-w-x0);col<=cell(x+w-x0);col++){
          const id=row*n+col;
          if(Math.abs(cx(id)-x)>w||Math.abs(cz(id)-z)>d)continue;
          if(!r||(cx(id)-x)**2+(cz(id)-z)**2<=r*r)back[id]=-1;
        }
      }
    }
    const boxMargin=local||refine?margin:3.65;
    for(const o of colliders.rects)block(o.x,o.z,o.hw+boxMargin,o.hz+boxMargin);
    for(const o of colliders.circles)block(o.x,o.z,o.r+margin,o.r+margin,o.r+margin);
    // A protected spot is still off limits with the attachment off.
    for(const [x,z] of spots){
      const r=2.8+margin;
      block(x,z,r,r,r);
    }
    for(const o of dynCols){
      const p=o.get(), r=o.r+margin;
      if(p)block(p[0],p[1],r,r,r);
    }
    const goal=cell(DOCK.z-z0)*n+cell(DOCK.x-6-x0);
    const start=cell(s.z-z0)*n+cell(s.x-x0);
    let from=0, end=0, best=goal, nearest=Infinity;
    back[goal]=goal+1;
    queue[end++]=goal;
    while(from<end){
      const at=queue[from++];
      const d=(cx(at)-s.x)**2+(cz(at)-s.z)**2;
      if(d<nearest){best=at;nearest=d;}
      if(at===start || (back[start]===-1 && nearest<(local ? .64 : 10)))break;
      for(const step of [-1,1,n,-n,n+1,n-1,1-n,-1-n]){
        const next=at+step;
        if(next<0 || next>=total || back[next]!==0 || Math.abs(cx(next)-cx(at))>unit)continue;
        if(Math.abs(step)!==1 && Math.abs(step)!==n){
          const side=cx(next)>cx(at)?1:-1;
          if(back[at+side]===-1 || back[next-side]===-1)continue;
        }
        back[next]=at+1;
        queue[end++]=next;
      }
    }
    // At a narrow gate the coarse cells can all touch the clearance
    // margin of a passing neighbor. Retry once with metre cells. Actual
    // turns and travel still pass through Drive's swept collision checks.
    if(nearest>(local?1:64))return local||refine ? [] : townRoute(s,true);
    const route=[];
    let prevStep=null;
    while(best!==goal){
      const next=back[best]-1,step=next-best;
      if((prevStep===null && nearest>(local ? .04 : 2.25)) || (prevStep!==null && prevStep!==step))route.push([cx(best),cz(best)]);
      prevStep=step;
      best=next;
    }
    route.push([cx(goal),cz(goal)]);
    return route;
  }

  // The same swept-clear lane works in reverse when a snow job starts
  // at home. Leave the pad straight before turning toward a custom map.
  function approach([x,z]) {
    const exit=DOCK.x-6;
    if(!window.FirstYard?.protectedSpots().length){
      return Math.abs(z-DOCK.z)<.6 ? [] : [[exit,DOCK.z]];
    }
    const path=townRoute({x,z});
    return path.length ? path.reverse() : null;
  }
  function centered(s) {
    return Math.hypot(s.x-DOCK.x,s.z-DOCK.z)<.115 &&
      Math.abs(wrapA(s.heading-Math.PI))<.067 && Math.abs(s.speed)<.1;
  }
  function cancel(){
    if(batReturn)robotState.speed=0;
    state='idle';path=[];batReturn=bat.charging=false;
    waitingForRelease=paused=false;
  }
  function latch(){
    if(!centered(robotState))return false;
    batReturn=false;path=[];paused=false;
    robotState.speed=0;
    if(bat.v>=99.995){
      bat.v=100;bat.charging=false;bat.low=false;state='docked';
      return true;
    }
    if(!bat.charging){
      bat.charging=true;state='charging';
      sfx('accept');
      toast('Recharging at the dock · Steer to resume play',2100);
    }
    return true;
  }
  function begin(s,reason='manual'){
    if(centered(s))return latch();
    paused=false;
    autoMode=false;autoNav.target=null;
    path=plan(s);
    if(!path.length){
      cancel();
      toast('Route blocked · move into open space and try again');
      return false;
    }
    state='returning';batReturn=true;
    previous=Infinity;stalled=reroutes=0;
    waitingForRelease=reason==='low';
    if(reason==='manual')toast('Returning to the dock · steer to take over',2300);
    if(reason==='complete')toast('Route complete · Returning to dock',3400);
    return true;
  }
  // Only natural completion uses this path. A pause, a blocked path or a
  // manual stop leaves the player in control, with no delayed return timer.
  function afterWork(){
    robotState.speed=0;
    return begin(robotState,'complete');
  }
  function yieldToTraffic(){
    previous=Infinity;
    stalled=0;
  }
  function request(){
    if(phase==='intro'||uiLock)return false;
    if(batReturn){cancel();toast('Return cancelled');return false;}
    if(bat.charging){
      bat.charging=false;paused=true;state='docked';
      toast('Charging paused · drive away or resume charging');return false;
    }
    return begin(robotState);
  }
  // Return a signed target speed. The normal drive and collision pass still
  // owns every displacement. Only snap the last few millimetres of alignment.
  function command(s,dt,manual){
    if(!batReturn)return null;
    if(uiLock||phase==='intro'){s.speed=0;return 0;}
    if(state==='idle'&&!begin(s,'low'))return null;
    if(!batReturn)return 0;
    if(!manual)waitingForRelease=false;
    if(manual&&!waitingForRelease){cancel();return null;}
    if(state==='returning'){
      const [x,z,reverse]=path[0];
      let d=Math.hypot(x-s.x,z-s.z);
      if(d<(path.length===1?.028:.24)){
        path.shift();previous=Infinity;stalled=0;
        s.speed=0;
        if(!path.length)state='aligning';
        return 0;
      }
      const ang=wrapA(Math.atan2(s.z-z,x-s.x)+(reverse?Math.PI:0)-s.heading);
      s.heading+=clamp(ang,-dt*2.8,dt*2.8);
      if(Math.abs(ang)>.072){s.speed=0;return 0;}
      stalled=previous-d<.004?stalled+dt:0;previous=d;
      if(stalled>1.45){
        path=plan(s);stalled=0;previous=Infinity;
        if(++reroutes>2||!path.length){
          cancel();toast('Path blocked · steer clear, then return to the dock.');
        }
        s.speed=0;
        return 0;
      }
      const speed=Math.min(reverse?5:16,Math.sqrt(40*d),d/Math.max(dt,.001));
      s.speed=reverse?clamp(s.speed,-speed,0):clamp(s.speed,0,speed);
      return reverse?-speed:speed;
    }
    if(state==='aligning'){
      const ang=wrapA(Math.PI-s.heading);
      s.heading+=clamp(ang,-dt*2.4,dt*2.4);
      if(Math.abs(ang)<.005){s.heading=Math.PI;state='reversing';}
      s.speed=0;
      return 0;
    }
    const gap=DOCK.x-s.x;
    if(Math.abs(s.z-DOCK.z)>.12 || gap<-.1 || gap>6.1){
      cancel();
      return 0;
    }
    if(gap<.009){
      s.x=DOCK.x;s.z=DOCK.z;s.speed=0;
      latch();return 0;
    }
    const speed=Math.min(gap<2.9?1.75:3.75,Math.sqrt(30*gap),gap/Math.max(dt,.001));
    s.speed=Math.max(s.speed,-speed);
    return -speed;
  }
  function tick(s,dt,manual){
    if(state==='charging'||state==='docked'){
      if(!centered(s)||manual||autoMode)cancel();
    }else if(!manual&&!batReturn&&centered(s)&&phase!=='intro'&&!uiLock&&!autoMode&&!paused){
      latch();
    }
    if(bat.charging){
      bat.v=Math.min(100,bat.v+dt*10);
      if(bat.v>20)bat.low=false;
      if(bat.v>=100){
        bat.charging=false;state='docked';
        sfx('chime');toast('Fully charged · drive away when ready',2200);
      }
    }
    lamp.emissive.setHex(bat.charging?0x28ff8a:state==='docked'?0x53d8ff:0x2095ff);
    lamp.emissiveIntensity=bat.charging?1.7+Math.sin(perfNow*.005):1.2;
    return state==='charging'||state==='docked';
  }
  return {install, seat, approach, request, afterWork, yieldToTraffic, status:()=>state, cancel, command, tick, latch};
})();
