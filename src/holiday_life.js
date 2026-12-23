// Porch crews walk entirely on the existing, raised, solid decks.
// House-local +Z points toward the street. Keep actors in world space so
// dialogue cameras, People.portrait and eye tracking use the same positions.
window.HolidayLife = (() => {
  'use strict';
  const houses=[], crew=new Map();
  const workers=[
    {id:'nell', lot:'player', role:'priya', shirt:0xca2243, hair:0x522936, trim:0xffcb47, pants:0x21474d, period:10, start:8*60, end:18*60+30},
    {id:'robin',lot:'henderson',role:'finn',shirt:0x167c69, hair:0x452a23, trim:0xee5941, pants:0x30314d, period:13, start:7*60+30, end:18*60},
    {id:'ash',lot:'priya',role:'dave',shirt:0x5e438d, hair:0xc68343, trim:0xeda92c, pants:0x363253, period:11, start:8*60+30, end:19*60}
  ];
  let stage=0, sparkle, time=0, tint=0xffc446;
  const pine=0x136346, fir=0x0b483e, mint=0x249356, red=0xe32942, gold=0xffbe26, cream=0xfff1b5;
  const colors=[0xffefac,0xff3959,0x4bfbc6,0xffc644,0xfff9ce];
  const ball=new THREE.DodecahedronGeometry(.5), box=new THREE.BoxGeometry(1,1,1);
  const cone=new THREE.ConeGeometry(.5,1,12);
  const solid=stdMat(0xffffff), light=new THREE.MeshBasicMaterial();
  const festivalLight=new THREE.MeshBasicMaterial();
  // One pool of warm light reused at the nearest occupied porch.
  const porchLamp=new THREE.PointLight(ccol(0xffdeab),0,7,1.4);
  const dummy=new THREE.Object3D();
  const starShape=new THREE.Shape();
  for(let i=0;i<10;i++){
    const a=i*Math.PI/5,r=i%2?.235:.5;
    starShape[i?'lineTo':'moveTo'](r*Math.sin(a),r*Math.cos(a));
  }
  const stars=new THREE.ExtrudeGeometry(starShape,{depth:.08,bevelEnabled:false});
  function afterHours({start,end}=workers[0]){
    return TIME.minutes<start || TIME.minutes>=end || LIFE.porchDark();
  }

  // Fit a softly backlit curtain behind each front window's existing bars.
  // All three houses share the same small texture and one draw per porch.
  function candlelight(){
    const c=document.createElement('canvas');
    c.width=c.height=128;
    const ctx=c.getContext('2d'),g=ctx.createRadialGradient(62,85,9,65,76,97);
    g.addColorStop(0,'#fff5b5');g.addColorStop(.54,'#ffd274');g.addColorStop(1,'#df8136');
    ctx.fillStyle=g;ctx.fillRect(0,0,128,128);
    for(const flip of [false,true]){
      if(flip){ctx.translate(128,0);ctx.scale(-1,1);}
      ctx.fillStyle='#a54631';
      ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(49,0);
      ctx.quadraticCurveTo(49,47,17,77);ctx.lineTo(35,128);ctx.lineTo(0,128);ctx.fill();
      ctx.strokeStyle='#d26f42';ctx.lineWidth=6;
      ctx.beginPath();ctx.moveTo(32,0);ctx.quadraticCurveTo(31,39,12,77);ctx.lineTo(21,128);ctx.stroke();
      ctx.fillStyle='#f8ba47';ctx.fillRect(0,74,21,6);
    }
    // Keep the woodwork legible even when the house switches to its distant mesh.
    ctx.fillStyle='#884831';ctx.fillRect(61,0,6,128);ctx.fillRect(0,61,128,6);
    ctx.strokeStyle='#613f35';ctx.lineWidth=8;ctx.strokeRect(0,0,128,128);
    const map=new THREE.CanvasTexture(c);map.encoding=THREE.sRGBEncoding;
    return new THREE.MeshBasicMaterial({map,toneMapped:false});
  }
  const curtainMat=candlelight();

  // One draw per material and shape on each visible house, not per bulb.
  function decorate(lot,worker){
    const {w,d,hh,rot=0,x,z,porch}=lot,front=d/2;
    const root=new THREE.Group(), groups=new Map(), glows=[],eaves=[];
    root.name='Holiday porch';
    root.position.set(x,groundH(x,z),z);
    root.rotation.y=rot;
    world.add(root);
    const put=(geo,color,u,y,v,s,h=s,b=s,roll=0,mat=solid,level=0)=>{
      const key=[geo.id,mat.id,level].join('.');
      if(!groups.has(key))groups.set(key,{geo,mat,level,parts:[]});
      dummy.position.set(u,y,v);dummy.scale.set(s,h,b);
      dummy.rotation.set(0,0,roll);dummy.updateMatrix();
      groups.get(key).parts.push([dummy.matrix.clone(),ccol(color)]);
    };
    const bulb=(i,u,y,v,s=.16,level=0)=>{
      const c=level ? (i%2 ? 0xffffff : 0xf1ffff) : colors[i%colors.length];
      put(ball,c,u,y,v,s,s*1.24,s,0,level?festivalLight:light,level);
      if(level===0)glows.push([u,y,v+.08,c]);
      else eaves.push(u,y,v+.1);
    };
    const star=(u,y,v,s)=>{
      put(stars,0xe69424,u,y,v,s,s,s);
      put(stars,0xffffff,u,y,v+.025,s*.88,s*.88,s,0,festivalLight,1);
    };
    const bow=(u,y,v,s)=>{
      for(const k of [-1,1]){
        put(ball,red,u+k*.13*s,y+.04*s,v,.3*s,.22*s,.16*s,k*.39);
        put(box,red,u+k*.08*s,y-.11*s,v,.09*s,.29*s,.06*s,k*.39);
      }
      put(ball,gold,u,y,v+.08,.145*s);
    };
    // A wreath on the front door, scallops of evergreen and lights, then
    // the separate gable bulbs switched on by the story's second milestone.
    for(let i=0;i<18;i++){
      const u=Math.sin(i*TAU/18)*.46,y=1.77+Math.cos(i*TAU/18)*.46;
      put(ball,[mint,pine,fir][i%3],u,y,front+.42,.32);
      if(i%2===0)put(ball,i%4?gold:red,u,y,front+.56,.115);
    }
    bow(0,1.31,front+.64,1.45);
    const edge=front+(porch?3.08:.71), width=porch?w*.62:w;
    const top=porch?2.95:hh;
    const n=Math.ceil(width/.55)*2;
    for(let i=0;i<=n;i++){
      const u=(i/n-.5)*width,y=top-.29*Math.abs(Math.sin(i/n*Math.PI*3));
      put(ball,[fir,pine,mint][i%3],u,y,edge,.48,.29,.26);
      if(i%2===0)bulb(i/2,u,y-.16,edge+.087,.153);
    }
    for(const k of [-1,1]){
      bow(k*width*.46,top-.12,edge+.18,1.45);
      if(porch)for(let j=0;j<15;j++){
        const u=k*w*(.09+.19*j/14),y=1.1-.21*Math.sin(j/14*Math.PI);
        put(ball,j%2?pine:fir,u,y,front+2.59,.36,.28,.23);
        if(j%4===2 && (!worker || k<0))put(ball,j%8===2?gold:red,u,y,front+2.73,.18);
      }
      const count=Math.ceil(w*.82);
      for(let i=1;i<=count;i++){
        const t=i/count;
        bulb(i,k*(w*.5+.45)*t,hh+3.12-3.2*t,front+.73,.215,2);
      }
    }
    if(worker?.id==='nell'){
      // Ada's glass owl. The last three panes appear only after Nell fits
      // the replacement wing. Its crooked outer feather follows the sketch.
      const y=top+.29, v=edge+.18;
      put(ball,0x64382a,0,y,v,1.05,1.21,.34);
      put(ball,0xffefcc,0,y,v+.04,.98,1.12,.33,0,light);
      put(ball,0xffffff,0,y-.2,v+.19,.59,.64,.16,0,festivalLight);
      for(const k of [-1,1]){
        put(cone,0xbc7438,k*.3,y+.46,v,.37,.47,.32,-k*.36);
        put(ball,0x7e5324,k*.199,y+.116,v+.2,.45,.45,.08);
        put(ball,0xffffff,k*.199,y+.116,v+.23,.36,.36,.08,0,light);
        put(ball,0x183b46,k*.199,y+.103,v+.27,.223,.241,.08);
        put(ball,0xffffff,k*.199-.04,y+.15,v+.308,.079,.079,.025,0,light);
        for(let i=0;i<3;i++){
          const x=k*(.57+i*.092), h=y-.23+i*.18;
          const tilt=k*(1.04+i*.06)+(k===1&&i===2?.23:0);
          const level=k===1?3:0;
          put(ball,0x974b33,x,h,v,.246,.5+i*.12,.14,tilt,solid,level);
          put(ball,0xffffff,x,h,v+.046,.205,.43+i*.12,.14,tilt,festivalLight,level);
        }
      }
      put(cone,gold,0,y-.059,v+.309,.19,.219,.129,Math.PI);
    } else star(0,top-.025,edge+.18,.85);
    if(worker){
      // The tree and presents are beside Nell's steps, away from mission paths.
      if(worker.id==='nell'){
        const u=-4.4,v=front+4;
        const p=_lw(x,z,0,rot,u,0,v);
        addCircleCol(p.x,p.z,1.35);
        put(box,0x6b4238,u,.52,v,.48,1.04,.48);
        for(let i=0;i<4;i++){
          const r=1.48-i*.235,y=.66+i*.72;
          put(cone,[fir,pine,0x218157,mint][i],u,y+.84,v,2*r,1.68,2*r);
          for(let j=0;j<16;j++){
            const a=j*Math.PI/8+i*.85,dy=.14+.13*Math.cos(3*a);
            const rr=r*(1-dy/1.68);
            bulb(i+j,u+rr*Math.sin(a),y+dy,v+rr*Math.cos(a),.176);
          }
        }
        star(u,4.49,v,.94);
        for(let j=0;j<4;j++){
          const a=(j-1.5)*.87,s=j%2?.58:.45;
          const px=u+1.06*Math.sin(a),pz=v+1.06*Math.cos(a);
          put(box,[gold,red,0x359cab,red][j],px,s/2,pz,s);
          put(box,cream,px,s/2,pz,.092,s+.01,s+.015);
          put(box,cream,px,s/2,pz,s+.015,s+.01,.092);
          bow(px,s+.01,pz,s*1.3);
        }
      }
      const bin=-w*.28+.65;
      put(box,0xb97543,bin,.62,front+1.64,.79,.52,.62);
      put(box,0xefba6a,bin,.87,front+1.64,.86,.1,.68);
      if(worker.id!=='robin')for(let i=0;i<4;i++)put(ball,[red,gold,cream,red][i],bin+(i%2-.5)*.32,1,front+1.45+(i>>1)*.33,.33);
      hire(worker,lot,bin,root);
    }
    const tiers=[];
    for(const {geo,mat,parts,level} of groups.values()){
      const m=new THREE.InstancedMesh(geo,mat,parts.length);
      parts.forEach(([matrix,c],i)=>{m.setMatrixAt(i,matrix);m.setColorAt(i,c);});
      m.frustumCulled=false;
      root.add(m);
      if(level)tiers.push({m,level});
    }
    const glowGeo=new THREE.BufferGeometry();
    glowGeo.setAttribute('position',new THREE.Float32BufferAttribute(glows.flatMap(p=>p.slice(0,3)),3));
    glowGeo.setAttribute('color',new THREE.Float32BufferAttribute(glows.flatMap(p=>ccol(p[3]).toArray()),3));
    const halo=new THREE.Points(glowGeo,glowMat);
    root.add(halo);
    const eaveGeo=new THREE.BufferGeometry();
    eaveGeo.setAttribute('position',new THREE.Float32BufferAttribute(eaves,3));
    const shimmer=new THREE.Points(eaveGeo,shimmerMat);
    tiers.push({m:shimmer,level:2});
    root.add(shimmer);
    const lamp=_lw(x,z,root.position.y,rot,0,2.58,front+3.78);
    houses.push({lot,root,tiers,worker,lamp});
  }
  const glowMat=new THREE.PointsMaterial({vertexColors:true,map:softDiscTex(),size:1.42,
    transparent:true,opacity:.4,depthWrite:false,blending:THREE.AdditiveBlending});
  const shimmerMat=new THREE.PointsMaterial({map:softDiscTex(),size:1.3,
    transparent:true,depthWrite:false,blending:THREE.AdditiveBlending});
  shimmerMat.color=festivalLight.color;

  // These displays use a baked palette and shared cutouts for their halos.
  // A tree with dozens of ornaments needs just two opaque draws and a glow.
  const displays=[];
  const painted=stdMat(0xffffff,{vertexColors:true,roughness:.82});
  const luminous=new THREE.MeshBasicMaterial({vertexColors:true});
  const shadowMat=new THREE.MeshBasicMaterial({map:softDiscTex(),color:0x152639,
    transparent:true,opacity:.43,depthWrite:false});
  const orb=new THREE.SphereGeometry(.5,16,10);
  const band=new THREE.CylinderGeometry(.5,.5,1,16);
  const snowWhite=0xf4faff, scarf=0xd92339;

  function display(name,x,z,yaw,radius=0){
    const root=new THREE.Group(), parts=[[],[]], glints=[], tones=[];
    root.name=name;
    root.position.set(x,groundH(x,z),z);
    root.rotation.y=yaw;
    function put(shape,color,u,y,v,w,h=w,d=w,roll=0,tilt=0,lit=false){
      const geo=shape.clone();
      if(!geo.index)geo.setIndex(Array.from({length:geo.attributes.position.count},(_,i)=>i));
      dummy.position.set(u,y,v);
      dummy.scale.set(w,h,d);
      dummy.rotation.set(tilt,0,roll);
      dummy.updateMatrix();
      geo.applyMatrix4(dummy.matrix);
      parts[lit?1:0].push({geo,color:ccol(color)});
    }
    function bead(c,u,y,v,s){
      put(ball,c,u,y,v,s,s,s,0,0,true);
      glints.push(u,y,v);
      tones.push(...ccol(c).toArray());
    }
    function finish(){
      for(let i=0;i<parts.length;i++){
        if(!parts[i].length)continue;
        const geo=mergeGeoms(parts[i].map(p=>p.geo));
        const rgb=new Float32Array(geo.attributes.position.count*3);
        let n=0;
        for(const p of parts[i]){
          for(let j=0;j<p.geo.attributes.position.count;j++,n+=3)p.color.toArray(rgb,n);
        }
        geo.setAttribute('color',new THREE.BufferAttribute(rgb,3));
        root.add(new THREE.Mesh(geo,i?luminous:painted));
      }
      if(glints.length){
        const geo=new THREE.BufferGeometry();
        geo.setAttribute('position',new THREE.Float32BufferAttribute(glints,3));
        geo.setAttribute('color',new THREE.Float32BufferAttribute(tones,3));
        root.add(new THREE.Points(geo,glowMat));
      }
      if(radius){
        addCircleCol(x,z,radius);
        const shade=new THREE.Mesh(new THREE.PlaneGeometry(radius*3.8,radius*3.8),shadowMat);
        shade.rotation.x=-Math.PI/2;shade.position.y=.026;
        root.add(shade);
      }
      displays.push({root,x,z,radius});
      world.add(root);
    }
    return {put,bead,finish};
  }

  // Scalloped branch tips and a soft drift of snow on each skirt.
  function skirt(rows){
    const geo=new THREE.LatheGeometry(rows.map(([x,y])=>new THREE.Vector2(x,y)),36);
    const pos=geo.attributes.position;
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i),z=pos.getZ(i),a=Math.atan2(x,z);
      const wave=.5+.5*Math.cos(9*a);
      pos.setY(i,pos.getY(i)-.105*wave*Math.hypot(x,z));
    }
    geo.computeVertexNormals();
    return geo;
  }
  function deliveryTree(){
    // Keep the entire base clear of both the home work area and dock approach.
    const {put,bead,finish}=display('Christmas fir',DOCK.x-1.8,DOCK.z-6.2,.72,1.32);
    const tips=skirt([[0,.08],[.96,.01],[1,.045],[.68,.34],[.32,.79],[.1,1],[0,1]]);
    const icing=skirt([[0,.36],[.66,.32],[.73,.37],[.56,.53],[.12,1.02],[0,1.02]]);
    put(band,0x774733,0,.38,0,.33,.76,.33);
    for(let i=0;i<4;i++){
      const y=.54+i*.635,r=1.26-.212*i,h=1.22-i*.049;
      put(tips,[fir,0x086343,0x087852,0x11885e][i],0,y,0,r,h,r);
      put(icing,snowWhite,0,y,0,r,h,r);
      const strand=[];
      for(let j=0;j<36;j++){
        const a=TAU*j/36+i*.35, lift=.18+.073*Math.cos(5*a);
        const ring=r*(1.018-lift*.76);
        const u=ring*Math.sin(a),v=ring*Math.cos(a);
        const dy=y+lift-.05*(1+Math.cos(9*a))*ring;
        strand.push(new THREE.Vector3(u,dy,v));
        if(j%3===0)bead(colors[(j/3+i)%colors.length],u,dy,v,.115);
        if(j%6===2){
          const tint=[red,gold,0x31c6ce,red,0xff723c,gold][(Math.floor(j/6)+i)%6];
          const px=1.13*u,pz=1.13*v;
          put(band,gold,px,dy-.037,pz,.066,.103,.066);
          put(orb,tint,px,dy-.145,pz,.205);
          put(ball,cream,px-.029,dy-.104,pz+.081,.04,.04,.04,0,0,true);
        }
      }
      const cable=new THREE.TubeGeometry(new THREE.CatmullRomCurve3(strand,true),54,.016,4,true);
      put(cable,gold,0,0,0,1);
    }
    const peak=3.74;
    put(band,gold,0,peak-.34,0,.061,.32,.061);
    put(stars,0xf5a911,0,peak,-.06,.89,.89,1.4,0,0,true);
    put(stars,0xffea65,0,peak,.055,.745,.745,.55,0,0,true);
    bead(0xfff3b5,0,peak,.105,.135);
    // Wrapping paper, snug lids, crossed ribbons and tied loops.
    for(const [u,v,s,c,trim] of [
      [-.82,.5,.456,0x16a7b3,cream],[-.31,.92,.41,gold,scarf],
      [.25,.7,.565,scarf,cream],[.84,.45,.385,0x176852,gold]
    ]){
      put(box,c,u,s*.45,v,s,s*.9,s);
      put(box,c,u,s*.844,v,s*1.055,s*.178,s*1.055);
      for(const across of [false,true]){
        put(box,trim,u,s*.473,v,s*(across?1.072:.168),s*.945,s*(across?.168:1.072));
      }
      for(const k of [-1,1])put(ball,trim,u+k*s*.135,s*1.028,v,s*.313,s*.166,s*.172,k*.43);
      put(ball,trim,u,s*1.024,v,s*.19);
    }
    finish();
  }

  function snowFriend(){
    const {put,bead,finish}=display('Snowy greeter',DOCK.x-.16,DOCK.z+3.91,1.58,.64);
    put(orb,snowWhite,0,.45,0,1.08,1.04,1.02);
    put(orb,snowWhite,0,1.22,0,.855,.82,.83);
    for(const k of [-1,1]){
      put(orb,0x23203c,k*.154,1.278,.381,.069);
      put(orb,0xff9588,k*.236,1.178,.33,.128,.068,.043);
      put(band,0x704434,k*.544,.741,0,.05,.55,.05,-k*.95);
      put(band,0x704434,k*.685,.903,0,.043,.2,.043,k*.15);
    }
    put(cone,0xff781a,0,1.211,.538,.14,.335,.14,0,1.49);
    for(let j=-2;j<=2;j++){
      const u=j*.057;
      put(ball,0x302635,u,1.079+.011*j*j,.391,.036);
    }
    for(const [y,v] of [[.691,.458],[.519,.505],[.342,.497]])put(ball,0x243043,.025,y,v,.079);
    put(band,scarf,0,.938,0,.719,.18,.719);
    put(band,cream,0,.958,0,.726,.035,.726);
    put(box,scarf,-.217,.719,.411,.17,.482,.114,-.253,-.366);
    put(box,cream,-.263,.565,.475,.176,.053,.124,-.253,-.366);
    put(orb,scarf,-.028,1.557,0,.756,.474,.707,.25);
    put(band,cream,0,1.485,0,.835,.137,.814,.08);
    put(orb,cream,-.272,1.755,0,.252);
    for(const k of [-1,1])put(ball,pine,.194+k*.085,1.518,.36,.105,.196,.062,-.91*k);
    bead(red,.19,1.509,.394,.093);
    finish();
  }

  // Hang wreaths from existing streetlamps. Their geometry stays overhead
  // and uses the lamp pole's original footprint and collision shape.
  function streetWreaths(){
    for(const {x,z} of _lampT){
      const {put,bead,finish}=display('Lamppost wreath',x,z,z>0?Math.PI:0);
      for(let j=0;j<18;j++){
        const a=TAU*j/18,u=.568*Math.sin(a),y=3.95+.568*Math.cos(a);
        put(ball,[pine,fir,mint][j%3],u,y,.174,.375);
        if(j%2===0)bead(j%4?cream:red,u,y,.343,.123);
      }
      for(const k of [-1,1]){
        put(ball,red,k*.19,3.52,.421,.425,.29,.21,k*.45);
        put(box,red,k*.151,3.22,.393,.161,.47,.074,k*.422);
      }
      bead(gold,0,3.48,.52,.211);
      finish();
    }
  }

  function showDisplays(){
    const eye=camera.position,s=robotState;
    const dx=eye.x-s.x,dz=eye.z-s.z,length=dx*dx+dz*dz;
    for(const {root,x,z,radius} of displays){
      const u=x-s.x,v=z-s.z;
      root.visible=u*u+v*v<86*86;
      if(!root.visible||!radius||length<.01)continue;
      // Hide the foreground prop only if it would cover the rover during orbit.
      const t=clamp((u*dx+v*dz)/length,0,1);
      if(t>0 && .85+(eye.y-.85)*t<(radius>1?4.15:1.92) &&
          (u-dx*t)**2+(v-dz*t)**2<(radius+.28)**2)root.visible=false;
    }
  }

  function hire(cfg,lot,bin,root){
    const actor=People.create(cfg);
    actor.name=cfg.id;world.add(actor);
    if (cfg.id==='nell'){
      const brooch=new THREE.Mesh(stars,festivalLight);
      brooch.position.set(-.227,.168,.258);
      brooch.scale.setScalar(.163);
      brooch.rotation.y=-.52;
      actor.userData.parts.head.add(brooch);
    }
    const hanging=[red,gold,red,cream].map((c,i)=>{
      const b=new THREE.Mesh(ball,stdMat(c,{emissive:c,emissiveIntensity:.15}));
      b.scale.setScalar(.32);
      b.position.set(lot.w*(.11+i*.044),1.1-.21*Math.sin((i+.5)*Math.PI/4),lot.d/2+2.74);
      root.add(b);
      return b;
    });
    const carried=new THREE.Mesh(ball,hanging[0].material);
    carried.scale.setScalar(.31);
    carried.position.set(.064,-.69,.12);
    actor.userData.parts.arms[0].add(carried);
    const curtains=new THREE.InstancedMesh(new THREE.PlaneGeometry(1.72,1.66),curtainMat,2);
    for(let j=0;j<2;j++)curtains.setMatrixAt(j,new THREE.Matrix4().makeTranslation(
      (2*j-1)*lot.w/4,lot.hh*.55,lot.d/2+.193));
    curtains.frustumCulled=false;curtains.visible=false;
    root.add(curtains);
    const job={actor,hanging,carried,bin,lot,curtains,seconds:crew.size*3.4,period:cfg.period};
    if(cfg.id==='nell'){
      // A wax-sealed note clipped to the garland keeps the errand available
      // after Nell goes in. No new collision shape or floating quest marker.
      const note=job.note=new THREE.Group();
      note.name='Nell’s note';
      note.position.set(-1.58,1.06,lot.d/2+2.87);note.rotation.z=-.08;
      const paper=new THREE.Mesh(box,new THREE.MeshBasicMaterial({color:ccol(0xffe9b3)}));
      paper.scale.set(.86,.56,.045);note.add(paper);
      const ink=stdMat(0xbd703a);
      for(const k of [-1,1]){
        const crease=new THREE.Mesh(box,ink);crease.scale.set(.49,.033,.017);
        crease.rotation.z=.56*k;crease.position.set(.206*k,.14,.028);note.add(crease);
      }
      const seal=new THREE.Mesh(ball,new THREE.MeshBasicMaterial({color:ccol(0xd63537)}));
      seal.position.z=.052;seal.scale.set(.18,.18,.084);note.add(seal);
      const clip=new THREE.Mesh(box,stdMat(gold));
      clip.scale.set(.088,.136,.58);clip.position.set(0,.218,-.211);
      clip.rotation.x=-.27;note.add(clip);
      note.visible=false;root.add(note);
    }
    if(cfg.id==='ash'){
      // Ash takes the lantern along the rail to check each connection.
      const lamp=new THREE.Group();
      const brass=stdMat(0xc38330);
      for(const h of [-.2,.2]){
        const cap=new THREE.Mesh(box,brass);
        cap.scale.set(.305,.063,.305);cap.position.y=h;lamp.add(cap);
      }
      const glass=new THREE.Mesh(box,festivalLight);
      glass.scale.set(.229,.36,.229);
      const handle=new THREE.Mesh(new THREE.TorusGeometry(.112,.02,4,10),brass);
      handle.position.y=.28;
      lamp.add(glass,handle);
      lamp.position.set(.062,-.65,-.293);
      actor.userData.parts.arms[0].add(lamp);
      lamp.name='Porch lantern';
      job.lamp=lamp;
    }
    if(cfg.id==='robin'){
      // Robin carries a parcel out to check its tag, then returns for the next.
      const parcel=new THREE.Group();
      parcel.name='Christmas parcel';
      const wrap=new THREE.Mesh(box,stdMat(red)),ribbon=stdMat(gold);
      wrap.scale.set(.602,.43,.43);parcel.add(wrap);
      for(const across of [false,true]){
        const tape=new THREE.Mesh(box,ribbon);
        tape.scale.set(across?.61:.088,across?.079:.443,.444);parcel.add(tape);
      }
      actor.add(parcel);
      job.parcel=parcel;
    }
    crew.set(cfg.id,job);
    pose(job,0);
  }

  function pose(job,dt){
    const {actor,lot,period,carried,hanging,bin}=job;
    if(actor.userData.speaking)return;
    job.seconds+=dt;
    const count=Math.floor(job.seconds/period),i=count%4;
    const q=job.seconds/period-count;
    const {arms,legs,head}=actor.userData.parts;
    const rise=(a,b)=>sm01((q-a)/(b-a));
    // Reach into the crate, turn, cross the porch, fasten a bauble, admire it,
    // then return. The hand and rail ornaments change ownership on the same tick.
    const outward=rise(.14,.43),back=rise(.64,.93);
    const start=bin+.64,finish=hanging[i].position.x+.34;
    const u=lerp(start,finish,outward-back);
    const facing=-1+2*rise(.08,.18)-rise(.395,.47)-rise(.585,.68);
    const walk=Math.min(1,Math.abs(Math.sin(Math.PI*(outward+back)))*2.5);
    const angle=(u-start)/.89*Math.PI;
    const swing=Math.sin(angle)*walk;
    const p=_lw(lot.x,lot.z,0,lot.rot||0,u,.36+.047*swing*swing,lot.d/2+1.98);
    actor.position.set(p.x,p.y,p.z);
    actor.rotation.y=p.ry+Math.PI*.5*facing;
    const checking=count>i || stage>=1 || actor.name!=='nell';
    const pick=rise(0,.05)-rise(.09,.17),reach=rise(.42,.49)-rise(.52,.61);
    const hold=rise(checking?.39:.06,checking?.46:.13)-rise(.52,.59);
    legs[0].rotation.x=.47*swing;legs[1].rotation.x=-.47*swing;
    arms[0].rotation.x=-.28*swing*(1-hold)-.94*hold-.69*pick-.25*reach;
    arms[1].rotation.x=.31*swing-.46*reach;
    head.rotation.x=.35*pick+.2*reach;
    head.rotation.y=-.29*reach+.22*(rise(.51,.56)-rise(.56,.61));
    // Once the garland is full, the crew checks each ornament in place.
    carried.visible=!checking && q>=.065 && q<.501;
    carried.material=hanging[i].material;
    hanging.forEach((b,j)=>{
      b.visible=checking || j<count || (i===j && q>=.501);
      b.material.emissiveIntensity=.15+(j===i?reach:0);
    });
    // A wave between tasks when the driver stops by.
    if(!REDUCED && Math.hypot(p.x-robotState.x,p.z-robotState.z)<8) {
      arms[1].rotation.z=(rise(.49,.54)-rise(.59,.64))*(2.25+.18*Math.sin(q*117));
    } else arms[1].rotation.z=0;
    if(job.lamp){
      const angle=-.92-.21*reach-.055*swing;
      arms[0].rotation.x=angle;
      job.lamp.rotation.x=-angle;
      job.lamp.position.set(.062,-.522-.38*Math.cos(angle),.081+.38*Math.sin(angle));
    } else if(job.parcel){
      const lift=rise(.02,.09)-rise(.93,.99);
      job.parcel.position.set(0,.795+.203*lift+.125*reach,.62-.13*lift);
      arms[0].rotation.x=arms[1].rotation.x=-.86-.24*lift-.18*reach;
      arms[1].rotation.z=0;
      head.rotation.x=.27*reach+.19*(1-lift);
    }
  }

  // Follow the visible part of the route to the door at the end of a shift.
  // Jumping time, loading a save or travelling from far away goes directly
  // to the correct state, so an empty house never spawns a late passer-by.
  function shift(job,worker,visible,dt){
    const {actor,lot,note,curtains}=job;
    const inside=afterHours(worker);
    const elapsedMinutes=TIME.minutes-job.lastMinute;
    job.lastMinute=TIME.minutes;
    if(!visible || flight || elapsedMinutes<0 || elapsedMinutes>2 || LIFE.porchDark())job.walk=null;
    curtains.visible=inside;
    if(note)note.visible=inside && (stage===0||stage===2);
    if(job.inside!==inside){
      const edge=inside?worker.end:worker.start;
      const crossing=elapsedMinutes>0 && elapsedMinutes<=2 && TIME.minutes>=edge && TIME.minutes-edge<elapsedMinutes &&
        job.wasVisible && visible && !REDUCED && !flight && !LIFE.porchDark();
      job.inside=inside;
      job.walk=null;
      if(crossing){
        if(!inside)pose(job,0);
        const door=_lw(lot.x,lot.z,0,lot.rot||0,0,.36,lot.d/2+.79);
        const from=actor.position.clone(), to=new THREE.Vector3(door.x,door.y,door.z);
        from.y=.36;
        job.walk={from,to,elapsed:0,duration:from.distanceTo(to)/1.62};
      }
    }
    job.wasVisible=visible;
    if(job.walk){
      job.walk.elapsed+=dt;
      if(job.walk.elapsed>=job.walk.duration)job.walk=null;
    }
    const walk=job.walk;
    actor.visible=visible && (!inside || !!walk);
    if(!actor.visible)return;
    if(job.lamp)job.lamp.visible=!walk;
    if(job.parcel)job.parcel.visible=!walk;
    if(!walk){pose(job,dt);return;}
    const {from,to,elapsed,duration}=walk;
    const t=elapsed/duration,dir=inside?1:-1;
    const swing=Math.sin(elapsed*7)*Math.min(1,(1-t)*5);
    actor.position.lerpVectors(from,to,inside?t:1-t);
    actor.position.y+=.037*swing*swing;
    const target=Math.atan2((to.x-from.x)*dir,(to.z-from.z)*dir);
    actor.rotation.y+=wrapA(target-actor.rotation.y)*Math.min(1,dt*10);
    job.carried.visible=false;
    actor.userData.parts.legs.forEach((leg,i)=>leg.rotation.x=(i?-.41:.41)*swing);
    actor.userData.parts.arms.forEach((arm,i)=>arm.rotation.set((i?.28:-.28)*swing,0,0));
    actor.userData.parts.head.rotation.set(.035,0,0);
  }

  // A short starburst over each crew's house. Reuse the same
  // geometry and a shared particle clock, with no extra dynamic lights.
  function makeSparkles(){
    const geometry=new THREE.BufferGeometry();
    const pos=new Float32Array(72*3),color=new Float32Array(pos.length);
    const heads=[];
    for(let i=0;i<24;i++){
      const a=i*TAU/24,len=i%2?4.2:2.6;
      heads.push([Math.sin(a)*len,Math.cos(a)*len,1.7*Math.sin(3*a)]);
      const c=ccol(i%2?0xffffff:0xf2fbff);
      for(let j=0;j<3;j++)c.clone().multiplyScalar(1-j*.29).toArray(color,i*9+j*3);
    }
    geometry.setAttribute('position',new THREE.BufferAttribute(pos,3));
    geometry.setAttribute('color',new THREE.BufferAttribute(color,3));
    const mat=new THREE.PointsMaterial({map:softDiscTex(),transparent:true,vertexColors:true,
      size:1.35,depthWrite:false});
    mat.color=festivalLight.color;
    const clouds=houses.filter(h=>h.worker).map(({root})=>{
      const cloud=new THREE.Points(geometry,mat);
      cloud.name='New Year stars';
      cloud.frustumCulled=false;cloud.visible=false;root.add(cloud);
      return cloud;
    });
    return dt=>{
      time+=dt;
      const n=Math.floor(time/3.9),t=(time%3.9)/2.12;
      const show=stage>=3 && !REDUCED && t<=1;
      for(const cloud of clouds){
        cloud.visible=show;
        if(show)cloud.position.set(n%2?7:-6,16+n%3,-16);
      }
      if(!show)return;
      mat.opacity=1-sm01((t-.59)/.41);
      heads.forEach(([x,y,z],i)=>{
        for(let j=0;j<3;j++){
          const age=Math.max(0,t-j*.055);
          const r=1-(1-age)**3;
          const k=i*9+j*3;
          pos[k]=x*r;pos[k+1]=y*r-3.4*age*age;pos[k+2]=z*r;
        }
      });
      geometry.attributes.position.needsUpdate=true;
    };
  }

  function setStage(value,color=0xffc446){
    const next=clamp(Math.floor(Number(value)||0),0,3);
    if(stage!==next)time=0;
    stage=next;
    tint=color;
    festivalLight.color.copy(ccol(stage===3 ? tint : cream));
    for(const h of houses)for(const {m,level} of h.tiers)m.visible=stage>=level;
    for(const job of crew.values())pose(job,0);
    if(sparkle)sparkle(0);
  }
  function init(){
    if(houses.length)return;
    world.add(porchLamp);
    deliveryTree();
    snowFriend();
    streetWreaths();
    for(const lot of villageLots){
      const worker=workers.find(({lot:key})=>{
        const p=WORLD.lots[key].house;
        return lot.x===p.x && lot.z===p.z;
      });
      decorate(lot,worker);
    }
    sparkle=makeSparkles();
    setStage(stage,tint);
    tick(0,0);
  }
  function tick(dt,t){
    showDisplays();
    glowMat.opacity=(stage>=2?.42:.25)+(REDUCED||stage<2?0:.08*Math.sin(2.4*t));
    shimmerMat.opacity=glowMat.opacity;
    let nearest=40;
    for(const {root,lot,worker,lamp} of houses){
      const dist=Math.hypot(robotState.x-lot.x,robotState.z-lot.z);
      root.visible=dist<110;
      if(!worker)continue;
      shift(crew.get(worker.id),worker,root.visible,dt);
      if(dist<nearest){
        nearest=dist;
        porchLamp.position.copy(lamp);
      }
    }
    porchLamp.intensity=sm01((40-nearest)/15)*clamp(2.8-1.9*sun.intensity,.18,2.4);
    if(stage>=3 && sparkle)sparkle(dt);
  }
  return {init,tick,setStage,afterHours,focus:id=>crew.get(id)?.actor};
})();
