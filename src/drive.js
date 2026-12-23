// The rover faces local +X. The two tracks run parallel to it.
// No contact is allowed to change the direction of a requested displacement.
// Shared by scheduled walkers and story residents. Conversation range is separate.
const RESIDENT_RADIUS = .75;
const Drive = (() => {
  const scale = WORLD_RIG_SCALE;
  // Body and tool use separate boxes so the narrow nozzle can pass a post.
  function box(back, front, halfWidth) {
    return { offset: (front + back) * .5 * scale, length: (front - back) * .5 * scale,
      width: halfWidth * scale };
  }
  const core = box(-1.23, 1.23, 1.16);
  const tools = {
    mower: box(1, 2.95, 1.07), snow: box(1, 2.95, 1.12),
    blower: box(1, 2.95, .84)
  };
  function pointGap(part, u, v) {
    const a = Math.abs(u - part.offset) - part.length;
    const b = Math.abs(v) - part.width;
    return a > 0 && b > 0 ? Math.hypot(a, b) : Math.max(a, b);
  }
  function pointGapBoth(tool, u, v) {
    return Math.min(pointGap(core, u, v), pointGap(tool, u, v));
  }
  function clearance(x, z) {
    const s = robotState, c = Math.cos(s.heading), sn = Math.sin(s.heading);
    const dx = x - s.x, dz = z - s.z;
    return pointGapBoth(tools[s.module], c*dx - sn*dz, sn*dx + c*dz);
  }
  // The four separating axes of an oriented vehicle box and a town rectangle.
  function rectGap(part, o, dx, dz, c, sn, ac, as) {
    return Math.max(
      Math.abs(dx - c*part.offset) - o.hw - ac*part.length - as*part.width,
      Math.abs(dz + sn*part.offset) - o.hz - as*part.length - ac*part.width,
      Math.abs(c*dx - sn*dz - part.offset) - part.length - ac*o.hw - as*o.hz,
      Math.abs(sn*dx + c*dz) - part.width - as*o.hw - ac*o.hz
    );
  }
  const nearby = [];
  function gather(s, reach) {
    nearby.length = 0;
    for (const o of colliders.circles) {
      if (Math.abs(o.x-s.x) <= reach+o.r && Math.abs(o.z-s.z) <= reach+o.r) nearby.push(o);
    }
    for (const o of colliders.rects) {
      if (Math.abs(o.x-s.x) <= reach+o.hw && Math.abs(o.z-s.z) <= reach+o.hz) nearby.push(o);
    }
    // Freeze a moving actor at one position for the entire sweep.
    for (const d of dynCols) {
      const p = d.get();
      if (p && Math.abs(p[0]-s.x) <= reach+d.r && Math.abs(p[1]-s.z) <= reach+d.r)
        nearby.push({x:p[0], z:p[1], r:d.r, resident:!!(d.walker || d.resident)});
    }
  }
  function gap(o, tool, x, z, c, sn) {
    // The three pier curbs bound this small opening in the lake obstacle.
    // Evaluate at every candidate pose, including turns and equipment swaps.
    if (o===WORLD.lake && LanternPier.covers(x,z)) return Infinity;
    let dx = o.x-x, dz = o.z-z;
    if (o.r != null) return pointGapBoth(tool, c*dx-sn*dz, sn*dx+c*dz) - o.r;
    if (o.local) {
      o = o.local;
      [dx,dz] = [dx*o.c-dz*o.sn, dx*o.sn+dz*o.c];
      [c,sn] = [c*o.c+sn*o.sn, sn*o.c-c*o.sn];
    }
    const ac = Math.abs(c), as = Math.abs(sn);
    return Math.min(rectGap(core,o,dx,dz,c,sn,ac,as), rectGap(tool,o,dx,dz,c,sn,ac,as));
  }
  // Use the same footprint for travel shortcuts and equipment swaps. A
  // center point can fit just fine while the deck is inside a wall.
  function fits(x, z, heading, module=robotState.module) {
    if (Math.abs(x)>470 || Math.abs(z)>470) return false;
    gather({x,z}, 2.65);
    const c = Math.cos(heading), sn = Math.sin(heading);
    return nearby.every(o => gap(o,tools[module],x,z,c,sn) >= .026);
  }
  // Check the commanded pose before committing it, including a stationary
  // pivot. Only stop for an approaching contact, never block a retreat.
  function crossing(s, heading, dt, waitingFor) {
    const travel=s.speed*dt;
    if (!travel && s.heading===heading) return null;
    const c=Math.cos(s.heading), sn=Math.sin(s.heading), tool=tools[s.module];
    for (const d of dynCols) {
      if (!d.walker && !d.passing) continue;
      const p=d.get();
      if (!p || Math.abs(p[0]-s.x)>7 || Math.abs(p[1]-s.z)>7) continue;
      const o={x:p[0],z:p[1],r:d.r};
      const now=gap(o,tool,s.x,s.z,Math.cos(heading),Math.sin(heading));
      // Leave room for the deck to accelerate again. Otherwise the first
      // short step from rest can alternate with a full brake every frame.
      if (d===waitingFor && now<1.2) return d;
      const next=gap(o,tool,s.x+c*travel,s.z-sn*travel,c,sn);
      if (next<.48 && next<now-1e-9) return d;
    }
    return null;
  }
  let contact = null;
  function sweep(s, dx, dz, turn, span, margin) {
    if (!span) return 1;
    const tool = tools[s.module], {x,z,heading} = s;
    // A visiting animal or an older save can start inside the buffer. Allow
    // a retreat from each such overlap, never push the player out sideways.
    const c0 = Math.cos(heading), sn0 = Math.sin(heading);
    function clear(t) {
      const px = x+dx*t, pz = z+dz*t;
      if (Math.abs(px)>470 || Math.abs(pz)>470) return false;
      const c = turn ? Math.cos(heading+turn*t) : c0;
      const sn = turn ? Math.sin(heading+turn*t) : sn0;
      for (const o of nearby) {
        const d = gap(o,tool,px,pz,c,sn);
        if (d < margin && d < gap(o,tool,x,z,c0,sn0)-1e-9) {
          contact = o;
          return false;
        }
      }
      return true;
    }
    if (!nearby.length && clear(1)) return 1;
    // Bound the travel of the outermost corner, even for a sprint or a fast
    // pivot around a thin goalpost. Refine the first contact to < 0.1 mm.
    const steps = Math.ceil(span/.075);
    for (let i=1; i<=steps; i++) {
      if (clear(i/steps)) continue;
      let lo=(i-1)/steps, hi=i/steps;
      for (let j=0; j<10; j++) {
        const mid=(lo+hi)/2;
        if (clear(mid)) lo=mid; else hi=mid;
      }
      return lo;
    }
    return 1;
  }
  // A wide module can clear the last strip alongside a house but catch a
  // corner when turning home. Test a short departure using the same swept
  // footprint as driving. Planning never displaces the vehicle.
  function departure(s, x, z) {
    const turn=wrapA(Math.atan2(s.z-z,x-s.x)-s.heading);
    if(Math.abs(turn)<.07)return null;
    const oldContact=contact;
    gather(s,7);
    for(const [px,pz] of window.FirstYard?.protectedSpots()||[])
      nearby.push({x:px,z:pz,r:2.8});
    function canTurn(a){
      return sweep(s,0,0,a,2.35*Math.abs(a),.04)===1;
    }
    try {
      if(canTurn(turn))return null;
      // Try backing out first. Beside a wall a shallow turn may be all that
      // fits. Leave enough space to pivot even if we stop just short.
      for(const a of [0,.36,-.36,.22,-.22,.12,-.12]){
        if(!canTurn(a))continue;
        const heading=s.heading+a, c=Math.cos(heading), sn=Math.sin(heading);
        for(const sign of [-1,1]){
          for(const span of [1.3,2.3,3.3,4.3]){
            const dx=sign*c*span, dz=-sign*sn*span;
            if(sweep({...s,heading},dx,dz,0,span,.17)<1)break;
            const px=s.x+dx, pz=s.z+dz;
            // Circumscribed disk of the deck plus waypoint tolerance.
            if(nearby.every(o=>o.r!=null ? Math.hypot(o.x-px,o.z-pz)>o.r+2.2 :
                Math.hypot(Math.max(0,Math.abs(o.x-px)-o.hw),Math.max(0,Math.abs(o.z-pz)-o.hz))>2.2))
              return {x:px,z:pz,reverse:sign<0};
          }
        }
      }
      return null;
    } finally {
      contact=oldContact;
    }
  }
  let brake = null;
  function move(s, previousHeading, dt, throttle=0) {
    contact = null;
    // Keep a held key or stick braked even if the pet walks away. Release,
    // steer or reverse to take control again. Autopilot has its own recovery.
    if (brake && throttle*brake.direction>0 && s.heading===brake.heading &&
        s.x===brake.x && s.z===brake.z && s.module===brake.module) {
      s.speed=0;
      return true;
    }
    brake=null;
    const turn = wrapA(s.heading-previousHeading);
    const travel = dt*s.speed;
    if (!turn && !travel) return false;
    gather(s, 2.65+Math.abs(travel));
    s.heading = previousHeading;
    const yaw = sweep(s,0,0,turn,2.35*Math.abs(turn),.026);
    s.heading += turn*yaw;
    const dx = Math.cos(s.heading)*travel, dz = -Math.sin(s.heading)*travel;
    // Brake slightly before contact, leaving room to pivot away from a wall.
    const fraction = sweep(s,dx,dz,0,Math.abs(travel),.16);
    s.x += dx*fraction;
    s.z += dz*fraction;
    if (fraction < 1) {
      s.speed = 0;
      // Recheck pedestrians while the key is down so a cleared path opens
      // immediately. A still-blocked sweep leaves speed and position at rest.
      if (travel*throttle>0 && !contact?.resident)
        brake={direction:throttle, heading:s.heading, x:s.x, z:s.z, module:s.module};
    }
    if (travel && fraction) rollTracks(travel*fraction/scale);
    return fraction < 1 || yaw < 1;
  }

  const {axle,side,halfWidth,bottom,lug}=ROVER_TRACKS;
  const contacts=[];
  for(const u of [-axle,0,axle])for(const w of [side-halfWidth,side+halfWidth])
    contacts.push([u,bottom-lug,w]);
  const tips={};
  for(const [key,tool] of Object.entries(tools))
    tips[key]=[[1,.13,tool.width/scale],[2,.13,tool.width/scale],[2.95,.13,tool.width/scale]];
  function ground(s) {
    const {x,z,heading} = s, h = LanternPier.surface(x,z);
    const c = Math.cos(heading), sn = Math.sin(heading);
    // Fit the tangent plane to the front and rear rollers on each side.
    const run=axle*scale, width=side*scale;
    const sample=(u,w)=>LanternPier.surface(x+c*u+sn*w,z-sn*u+c*w);
    const fl=sample(run,-width),fr=sample(run,width);
    const bl=sample(-run,-width),br=sample(-run,width);
    const forward=(fl+fr-bl-br)/(4*run),across=(fr+br-fl-bl)/(4*width);
    // In YZX order the local +Z edge moves DOWN under positive X rotation.
    // Solve both angles from the same tangent plane, with no lag on turns.
    s.pitch = Math.atan(forward);
    s.roll = -Math.atan(across*Math.cos(s.pitch));
    robot.rotation.set(s.roll,heading,s.pitch,'YZX');
    robot.position.set(x,h,z);
    robot.updateMatrix();
    const e = robot.matrix.elements;
    function penetration(rows,step) {
      let lift=-Infinity;
      for (const [u,v,w] of rows) for (let k=-1;k<=1;k+=step) {
        const px=x+e[0]*u+e[4]*v+e[8]*w*k;
        const pz=z+e[2]*u+e[6]*v+e[10]*w*k;
        // Leave space for the raised joints between pier boards.
        lift=Math.max(lift,LanternPier.surface(px,pz,.005)-h-(e[1]*u+e[5]*v+e[9]*w*k));
      }
      return lift;
    }
    // A steep transition can touch the tool first. Pitch about the rear axle.
    const nose=tips[s.module];
    let base=penetration(contacts,2), tip=penetration(nose,1);
    const rise=tip-base;
    if (rise>0) {
      s.pitch += Math.atan(rise/((2.95+axle)*scale))*Math.cos(s.pitch);
      s.roll = -Math.atan(across*Math.cos(s.pitch));
      robot.rotation.set(s.roll,heading,s.pitch,'YZX');
      robot.updateMatrix();
      base=penetration(contacts,2);
      tip=penetration(nose,1);
    }
    robot.position.y+=Math.max(base,tip);
    Dock.seat(robot,heading);
    robot.updateMatrixWorld(true);
    return h;
  }
  return {move, ground, clearance, fits, crossing, departure, get residentContact(){ return !!contact?.resident; }};
})();
const rigClearance = Drive.clearance;
