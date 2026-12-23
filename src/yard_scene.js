// A small snowy diorama for the menu only. The same black and yellow rig
// moves back to the playable town, with its winter hat still on.
function makeYardScene() {
  const view=new THREE.Scene(), lens=new THREE.PerspectiveCamera(32,1,.06,140);
  const horizon=document.createElement('canvas');
  horizon.width=4;horizon.height=256;
  const ctx=horizon.getContext('2d'),gradient=ctx.createLinearGradient(0,0,0,256);
  for(const [y,color] of [[0,'#102657'],[.09,'#34558b'],[.18,'#34558b'],[1,'#e1eaff']])gradient.addColorStop(y,color);
  ctx.fillStyle=gradient;ctx.fillRect(0,0,4,256);
  view.background=new THREE.CanvasTexture(horizon);view.background.encoding=THREE.sRGBEncoding;
  view.fog=new THREE.Fog(0x34558b);
  const hemi=new THREE.HemisphereLight(ccol(0xc6e4ff),ccol(0xb4d1ff),.86);
  const key=new THREE.DirectionalLight(ccol(0xffe5c9),.64);
  key.position.set(-4,9,5);
  key.castShadow=true;
  key.shadow.mapSize.set(1024,1024);
  Object.assign(key.shadow.camera,{left:-12,right:12,top:11,bottom:-11,near:.1,far:35});
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.bias=-.0004;
  key.shadow.normalBias=.018;
  const rim=new THREE.DirectionalLight(ccol(0x92c2ff),.53);
  rim.position.set(3,3,-6);
  const carrier=new THREE.Group(),hat=new THREE.Group();
  const fill=new THREE.PointLight(ccol(0xfff1d9),1.86,9);
  fill.position.set(-2.5,3.8,3.8);carrier.add(fill);
  view.add(hemi,key,rim,carrier);
  const floor=new THREE.Mesh(new THREE.PlaneGeometry(180,180),stdMat(0xb6d3ea));
  floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;view.add(floor);
  const disc=softDiscTex();
  const contact=new THREE.Mesh(new THREE.PlaneGeometry(6.4,3.9),
    new THREE.MeshBasicMaterial({color:0x172535,transparent:true,opacity:.73,depthWrite:false,map:disc}));
  contact.rotation.x=-Math.PI/2;contact.position.set(0,.012,0);carrier.add(contact);
  const {geo,rnd,pick,prop,box,round,batch,pine,cottage}=makeGardenProps(2512);
  const gold=0xffbf27;
  function stockingCap(){
    const bands=[
      // Center X/Y, radius, angle of the cross section around Z.
      [-.15,1.73,.62,0],[-.15,1.91,.574,0],[-.19,2.14,.496,.11],
      [-.27,2.38,.403,.29],[-.41,2.58,.307,.58],[-.61,2.69,.232,1.14],
      [-.82,2.71,.166,1.73],[-.99,2.63,.126,2.29],[-1.09,2.46,.069,2.78]
    ];
    const positions=[],indices=[],sides=12;
    bands.forEach(([x,y,r,tilt],k)=>{
      for(let j=0;j<sides;j++){
        const a=2*Math.PI*j/sides;
        positions.push(x+r*Math.cos(a)*Math.cos(tilt),y+r*Math.cos(a)*Math.sin(tilt),r*Math.sin(a));
        if(!k)continue;
        const i=k*sides+j,next=k*sides+(j+1)%sides;
        indices.push(i-sides,i,next,next,next-sides,i-sides);
      }
    });
    const cap=new THREE.BufferGeometry();
    cap.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    cap.setIndex(indices);cap.computeVertexNormals();
    return cap;
  }
  function parcel(x,y,z,size,tint){
    const ribbon=tint===gold?0xcf1c3e:0xffd841;
    box(tint,x,y+size*.4,z,size,.8*size,size);
    box(tint,x,y+size*.8,z,1.05*size,.21*size,1.05*size);
    box(ribbon,x,y+size*.46,z,size*1.07,size*.93,size*.16);
    box(ribbon,x,y+size*.46,z,size*.16,size*.94,size*1.07);
    for(const d of [-1,1])round(ribbon,x+d*size*.16,y+size,z,size*.4,size*.22,size*.23,d*.5);
  }

  geo.stocking=stockingCap();
  prop('stocking',0xde1834,0,0,0,1,1,1);
  for(let i=0;i<15;i++){
    const a=TAU*i/15;
    round(0xfff7e4,-.15+.55*Math.cos(a),1.755,.55*Math.sin(a),.34,.36,.34);
  }
  round(0xfff7e4,-1.12,2.39,0,.49,.49,.49);
  batch(hat);hat.position.y=-.115;
  hat.name='Christmas hat';
  seasonToggles.push((t,name,prev)=>{hat.visible=SNOWY[t<.5?prev:name];});
  // Snow-loaded pines and lit windows frame the playing area.
  const windows=[],lanterns=[];
  const cabinX=[-16,-9.5,2.83,10.9,18.6];
  for(let i=0;i<49;i++)pine(rnd(-33,33),rnd(-32,-18),0,rnd(3.5,6.1),true);
  for(const x of cabinX){
    const z=-10.8,s=1.35;
    cottage(x,z,s);
    for(const side of [-1,1]){
      box(0xeaf4ff,x+side*.98*s,2.29*s,z,2.37*s,.21*s,3.11*s,-side*.52);
      windows.push([x+side*1.06*s,.94*s,z+1.324*s]);
      for(let i=0;i<8;i++){
        const v=.12+i*.246;
        lanterns.push([x+side*v*s,(2.62-.57*v)*s,z+1.57*s]);
      }
    }
    round(0xd7f4ff,x+1.08*s,3.065*s,z-.53*s,.79,.25,.84);
    // A wreath on each front door.
    for(let i=0;i<14;i++){
      const a=TAU*i/14;
      round(i%2?0x166451:0x247253,x+Math.sin(a)*.3,1.17+Math.cos(a)*.3,z+1.85,.26,.26,.14);
    }
    for(const d of [-1,1])round(0xf64343,x+d*.103,1.46,z+1.93,.28,.19,.09,.34*d);
  }
  for(const x of [-19,-12.2,-6.4,-1.86,6.4,14.9])pine(x,-8.4,0,rnd(3.7,4.6),true);
  for(let i=0;i<41;i++)round(0xc4e1ff,rnd(-19,19),-.11,rnd(-9,-6.5),rnd(1,4),rnd(.38,1.15),rnd(1,3));
  batch(view);
  function litGroup(parent,color){
    const g=new THREE.Group();
    batch(g);parent.add(g);
    const mat=new THREE.MeshBasicMaterial({color:ccol(color),fog:false});
    for(const mesh of g.children){mesh.material=mat;mesh.castShadow=mesh.receiveShadow=false;}
    return mat;
  }
  function halos(parent,lights,size,tint,opacity){
    const positions=new THREE.Float32BufferAttribute(lights.flat(),3);
    const cloud=new THREE.Points(new THREE.BufferGeometry().setAttribute('position',positions),
      new THREE.PointsMaterial({size,color:ccol(tint),map:disc,opacity,transparent:true,
        depthWrite:false,blending:THREE.AdditiveBlending,fog:false}));
    parent.add(cloud);
    return cloud;
  }
  for(const [x,y,z] of windows)box(0xffffff,x,y,z,.78,.93,.015);
  for(const [x,y,z] of lanterns)round(0xffffff,x,y,z,.117,.134,.117);
  litGroup(view,0xffdb87);
  halos(view,windows,4.6,0xff9a36,.34);
  halos(view,lanterns,.94,0xffaa37,.72);
  const tree=new THREE.Group();
  view.add(tree);
  prop('pole',0x784735,0,1,0,.39,2,.39);
  const bulbs=[];
  for(let i=0;i<4;i++){
    const w=3.95-i*.73, y=.55+i*.93;
    prop('cone',0x0a5a55,0,y+1.13,0,w,2.3,w);
    prop('cone',0xe1f2ff,0,y+1.45,0,w*.71,1.8,w*.71);
    for(let j=0;j<24;j++){
      const a=j*TAU/24+i*.4,r=w*.468;
      const x=Math.cos(a)*r,z=Math.sin(a)*r;
      bulbs.push([x,y+.13+Math.cos(a*4+i)*.095,z]);
      if(j%2===0)round(pick([0xffbf23,0xe51d37,0xff5136]),x,y-.007,z,.23,.26,.23);
    }
  }
  parcel(-1.48,0,.36,.7,0xd63a43);parcel(-.65,0,1.05,.62,gold);parcel(.28,0,1.21,.86,0x00816b);
  batch(tree);
  for(const [x,y,z] of bulbs)round(0xffffff,x,y,z,.114,.118,.114);
  const warm=litGroup(tree,0xffee96);
  const glints=halos(tree,bulbs,1.23,0xffac33,.78);
  const star=new THREE.Shape();
  for(let i=0;i<10;i++){
    const r=i%2?.198:.49,a=i*Math.PI/5;
    star[i?'lineTo':'moveTo'](r*Math.sin(a),r*Math.cos(a));
  }
  const topper=new THREE.Mesh(new THREE.ExtrudeGeometry(star,{depth:.06,bevelEnabled:false}),warm);
  topper.position.y=5.72;tree.add(topper);
  halos(tree,[[0,5.72,.13]],3.9,0xffb323,.89);

  // A freshly cleared lane lies behind the blower. The two tread impressions
  // follow the same spacing as the tracks and fade away in the distance.
  const lane=new THREE.Group();carrier.add(lane);
  const laneMat=new THREE.MeshBasicMaterial({color:ccol(0x48659d),depthWrite:false,transparent:true,opacity:.28});
  const strip=new THREE.Mesh(new THREE.PlaneGeometry(7.6,2.37),laneMat);
  strip.rotation.x=-Math.PI/2;strip.position.set(-2.02,.005,0);lane.add(strip);
  for(const sign of [-1,1]){
    for(let i=0;i<19;i++){
      const x=-1.65-i*.207, z=sign*ROVER_TRACKS.side;
      box(0x91adce,x,.011,z,.117,.006,.36);
    }
    for(let i=0;i<37;i++){
      const x=1.8-i*.204,z=sign*rnd(1.23,1.39);
      round(0xdcecff,x,.012,z,rnd(.42,.77),rnd(.21,.45),rnd(.28,.64));
    }
  }
  batch(lane);
  // The preview uses the playable chute socket. Vary velocity and spread
  // across a continuous stream of ballistic arcs for clumps and fine spray.
  const plume=new THREE.Group();carrier.add(plume);
  const nozzle=moduleMeshes.snow.getObjectByName('outlet').position;
  const dx=Math.cos(Pip.outletAngle),dz=-Math.sin(Pip.outletAngle);
  function stream(count,size,opacity){
    const dust=Array.from({length:count},()=>[rnd(0,1),rnd(2.1,3.45),rnd(3.3,4.8),rnd(-.74,.74),rnd(-.098,.098)]);
    const attr=new THREE.BufferAttribute(new Float32Array(count*3),3);
    const cloud=new THREE.Points(new THREE.BufferGeometry().setAttribute('position',attr),
      new THREE.PointsMaterial({color:0xf4fcff,map:disc,transparent:true,opacity,depthWrite:false,size}));
    cloud.frustumCulled=false;plume.add(cloud);
    return t=>{
      dust.forEach(([seed,vy,v,wind,offset],i)=>{
        const life=(vy+Math.sqrt(vy*vy+19.62*nozzle.y))/9.81;
        const age=(t/life+seed)%1*life,run=v*age,drift=wind*age+offset;
        attr.setXYZ(i,nozzle.x+dx*run+dz*drift,nozzle.y+age*(vy-4.905*age)+offset,nozzle.z+dz*run-dx*drift);
      });
      attr.needsUpdate=true;
    };
  }
  const spray=stream(620,.185,.98), mist=stream(138,.54,.26);
  const flakes=new Float32Array(1460*3);
  for(let i=0;i<flakes.length;i+=3){flakes[i]=rnd(-15,15);flakes[i+1]=rnd(0,12);flakes[i+2]=rnd(-10,7);}
  const flakeGeo=new THREE.BufferGeometry();
  flakeGeo.setAttribute('position',new THREE.BufferAttribute(flakes,3));
  const snow=new THREE.Points(flakeGeo,new THREE.PointsMaterial({
    color:0xffffff,map:disc,transparent:true,depthWrite:false,size:.22,opacity:.89}));
  snow.frustumCulled=false;view.add(snow);
  let rotation=0,previous='',last=0,variant;
  function changeModule(name){
    variant=name;
    plume.visible=lane.visible=name==='snow';
    for(const [k,v] of Object.entries(moduleMeshes))v.visible=k===name;
  }
  function enter(){
    carrier.add(robot);robot.scale.setScalar(1);robot.position.set(-.82,-.02,0);
    plume.position.copy(robot.position);plume.position.x+=Pip.mount;
    robot.rotation.set(0,0,0);robot.add(hat);rollTracks(0);
  }
  function leave(){
    hat.visible=SNOWY[seasonName];
    world.add(robot);robot.scale.setScalar(WORLD_RIG_SCALE);
    changeModule(robotState.module);
    robot.position.set(robotState.x,0,robotState.z);
    robot.rotation.set(0,robotState.heading,0);
    // Only release resources created by the title. The disc is shared.
    const disposed=new Set();
    view.traverse(m=>{
      if(m.isInstancedMesh)m.dispose();
      for(const part of [m.geometry,m.material])if(part&&!disposed.has(part)){part.dispose();disposed.add(part);}
    });
    view.background.dispose();
    key.shadow.dispose?.();
  }
  function render(dt,t,draw){
    const shot=[innerWidth,innerHeight,variant,rotation].join('/');
    if(!draw||(shot===previous&&(REDUCED||document.hidden||Math.abs(t-last)<1/30)))return;
    const step=REDUCED?0:Math.min(.08,t-last);
    previous=shot;last=t;
    const ar=innerWidth/innerHeight,portrait=ar<.94;
    lens.aspect=ar;lens.updateProjectionMatrix();
    const scale=portrait?Math.min(ar*.78,.54):Math.min(ar*.414,.77);
    const cx=portrait ? .14 : ar*1.026/scale;
    carrier.position.x=cx;
    carrier.rotation.y=-2.42+rotation+(REDUCED?0:Math.sin(t*.54)*.045);
    tree.position.set(cx+(portrait?2.76:3.53),0,portrait?-2.94:-3.45);
    tree.scale.setScalar(portrait ? .61 : Math.min(.76,.454/scale));
    if(plume.visible){spray(REDUCED?0:t);mist(REDUCED?0:t);}
    if(!REDUCED)glints.material.opacity=.73+.17*Math.sin(t*2);
    lens.position.set(0,3.2/scale,8.55/scale);
    view.fog.near=8.55/scale;view.fog.far=view.fog.near+38;
    lens.lookAt(0,(portrait ? .82 : 1.05)/scale,0);
    for(let i=1;i<flakes.length;i+=3){
      flakes[i]=(flakes[i]+12-step*(.48+(i%7)*.085))%12;
    }
    flakeGeo.attributes.position.needsUpdate=true;
    if(!REDUCED)snow.position.x=Math.sin(t*.52)*.42;
    renderer.render(view,lens);
  }
  return {enter,leave,render,changeModule,spin:r=>{rotation+=r;}};
}

function makeGardenProps(seed=479) {
  const geo = {
    box:new THREE.BoxGeometry(1,1,1), puff:new THREE.DodecahedronGeometry(.5,0),
    ball:new THREE.IcosahedronGeometry(.5,1), pole:new THREE.CylinderGeometry(.45,.5,1,8),
    cone:new THREE.ConeGeometry(.5,1,7), grass:new THREE.ConeGeometry(.5,1,4)
  };
  const greenery = new THREE.MeshStandardMaterial({roughness:.92,metalness:0});
  const unit = new THREE.Object3D();
  function rnd(a,b) { seed = (Math.imul(seed,1664525)+1013904223)>>>0; return a+(b-a)*seed/4294967296; }
  const pick = a => a[Math.floor(rnd(0,a.length))];
  let shapes = {};
  function prop(type,c,x,y,z,w,h,d,rz=0,ry=0,rx=0) {
    unit.position.set(x,y,z);
    unit.scale.set(w,h,d);
    unit.rotation.set(rx,ry,rz,'YXZ');
    unit.updateMatrix();
    (shapes[type] ||= []).push([unit.matrix.clone(),ccol(c)]);
  }
  const box = (...args) => prop('box',...args);
  const round = (...args) => prop('puff',...args);
  function batch(parent) {
    for(const [type,items] of Object.entries(shapes)) {
      const m = new THREE.InstancedMesh(geo[type],greenery,items.length);
      items.forEach(([matrix,color],i) => { m.setMatrixAt(i,matrix); m.setColorAt(i,color); });
      m.castShadow = type !== 'grass'; m.receiveShadow = true;
      parent.add(m);
    }
    shapes = {};
  }
  const meadow = [0x75ac33,0x84b63c,0x589534,0x85b732];
  const fall = [0xff9a27,0xeb6420,0xffc220,0xd35426];
  function tuft(x,z,y,s,color) {
    for (let i=-1;i<=1;i++)
      prop('grass',color,x+i*s*.17,y+s*.45,z,s*.25,s*rnd(.72,1.28),s*.3,-i*.48,rnd(0,3));
  }
  function bloom(x,z,y,s,c) {
    const cy = y+s*.83;
    prop('pole',0x378342,x,y+s*.43,z,s*.08,s*.86,s*.08);
    for (let i=0;i<5;i++) {
      const a = i/5*TAU;
      round(c,x+s*Math.sin(a)*.25,cy+s*Math.cos(a)*.17,z-Math.cos(a)*s*.18,s*.38,s*.28,s*.28);
    }
    round(0xffb317,x,cy+s*.07,z+s*.06,s*.3,s*.22,s*.24);
  }
  function pine(x,z,y,h,snow) {
    prop('pole',0x84452b,x,y+h*.2,z,h*.105,h*.4,h*.105);
    [0x126152,0x208359,0x47a359].forEach((c,i) => {
      const w = h*(.54-i*.091);
      prop('cone',c,x,y+h*(.42+i*.18),z,w,h*.49,w);
      if(snow) prop('cone',0xe8faff,x,y+h*(.48+i*.18),z,w*.86,h*.42,w*.86);
    });
  }
  function tree(x,z,h,autumn) {
    const colors = autumn ? fall : [0x397d39,0x5a9e2e,0x79b52b,0xa1c938];
    prop('pole',0x854a33,x,h*.28,z,h*.105,h*.56,h*.105,.045);
    for (const sign of [-1,1]) prop('pole',0x914627,x+h*.09*sign,h*.45,z,h*.045,h*.32,h*.045,-.68*sign);
    for(let i=0;i<9;i++) {
      const a=i*2.4, r=(i<6?.2:.105)*h;
      round(colors[i<3?0:i<6?1:i<8?2:3],x+Math.cos(a)*r,h*(.61+i*.027),z+Math.sin(a)*r,h*.52,h*.46,h*.53,0,a);
    }
  }
  function rail(z,x1,x2,h,step) {
    for (let x=x1;x<=x2;x+=step) {
      box(0xffefcb,x,h*.48,z,h*.19,h*.96,h*.12);
      prop('cone',0xffe8bc,x,h*1.02,z,h*.275,h*.15,h*.18,0,Math.PI*.25);
    }
    for(const k of [.28,.71]) box(0xe7cca3,(x1+x2)/2,h*k,z-.07,x2-x1,h*.145,h*.107);
  }
  function cottage(x,z,s) {
    const part = (c,X,Y,Z,W,H,D,r) => box(c,x+X*s,Y*s,z+Z*s,W*s,H*s,D*s,r);
    part(0xffdda6,0,.85,0,3.5,1.7,2.5);
    for(let i=0;i<10;i++) part(0xf6c786,0,1.71+i*.1,.01,3.42-i*.346,.103,2.48);
    for(const side of [-1,1]) {
      part(0xb4482b,side*.98,2.14,0,2.33,.2,3.02,-side*.52);
      part(0xfff4d5,side*.98,2.13,1.53,2.34,.134,.09,-side*.52);
      part(0xfff3cf,side*1.72,.86,1.26,.15,1.72,.12);
      part(0x3c5f68,side*1.06,.94,1.26,.71,.83,.06);
      part(0xffca67,side*1.06,.94,1.3,.58,.69,.03);
      part(0xfff8d3,side*1.06,.94,1.34,.06,.71,.04);
      part(0xfff8d3,side*1.06,.94,1.34,.62,.054,.04);
      part(0xfffcda,side*1.06,.49,1.37,.84,.1,.21);
    }
    part(0x346666,0,.66,1.26,.68,1.32,.1);
    part(0xb2543c,1.08,2.36,-.53,.38,1.1,.43);
    part(0x854138,1.08,2.94,-.53,.48,.13,.55);
    round(0x456675,x,s*2.03,z+s*1.29,s*.45,s*.45,s*.08);
  }
  function swapBatch(next={}) {
    const pending=shapes;
    shapes=next;
    return pending;
  }
  return {geo,rnd,pick,prop,box,round,batch,meadow,fall,tuft,bloom,pine,tree,rail,cottage,
    reset(value){seed=value;},swapBatch};
}
