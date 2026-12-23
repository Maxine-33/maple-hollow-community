// The package on the dock and the opening cinematic share the same crate.
function buildDeliveryBox(){
  const pallet=new THREE.Group(),crate=new THREE.Group(),flaps=[];
  const {box,batch}=makeGardenProps();
  for(let i=0;i<12;i++){
    box(i%2?0xdbbd8f:0xe2c89e,0,.036,(i-5.5)*.48,9,.1,.462);
    for(const sign of [-1,1])box(0x806b56,sign*4.29,.09,(i-5.5)*.48,.046,.012,.046);
  }
  batch(pallet);
  crate.position.y=.1;
  pallet.add(crate);
  const unit=new THREE.BoxGeometry(1,1,1);
  function part(parent,c,x,y,z,w,h,d){
    const m=new THREE.Mesh(unit,stdMat(c));
    m.position.set(x,y,z);m.scale.set(w,h,d);
    m.castShadow=m.receiveShadow=true;parent.add(m);return m;
  }
  for(const sign of [-1,1]){
    part(crate,0xd59443,sign*2.95,1.25,0,.1,2.5,3.38);
    part(crate,0xeca955,0,1.25,sign*1.74,6,2.5,.1);
    const fold=new THREE.Group();
    fold.position.set(0,2.5,sign*1.74);
    part(fold,0xe8a756,0,0,-sign*.86,6.02,.09,1.72);
    part(fold,0xffd32b,0,.05,-sign*1.55,6.03,.02,.3);
    for(const x of [-2.48,2.48]){
      part(crate,0x28413c,x,1.26,sign*1.8,.17,2.52,.035);
      part(fold,0x28413c,x,.05,-sign*.86,.17,.025,1.72);
    }
    crate.add(fold);flaps.push({fold,sign});
  }
  const label=document.createElement('canvas');label.width=768;label.height=256;
  const ctx=label.getContext('2d');
  ctx.fillStyle='#ffd22e';ctx.fillRect(0,0,768,256);
  ctx.fillStyle='#25282a';ctx.font='400 110px Lilita,sans-serif';ctx.fillText('PIP',34,132);
  ctx.font='900 31px Nunito,sans-serif';ctx.fillText('MAPLE HOLLOW    /    01',36,192);
  for(let i=0;i<13;i++)ctx.fillRect(578+12*i,43,3+(7*i%6),170);
  const tex=new THREE.CanvasTexture(label);tex.encoding=THREE.sRGBEncoding;
  const logo=new THREE.Mesh(new THREE.PlaneGeometry(3.98,1.33),new THREE.MeshBasicMaterial({map:tex}));
  logo.position.set(0,1.27,1.809);crate.add(logo);
  function open(unpack){
    const angle=sm01(unpack*1.8)*2.32;
    for(const {fold,sign} of flaps)fold.rotation.x=sign*angle;
  }
  // The same meshes are clickable both at the dock and in the replay.
  const ray=new THREE.Raycaster();
  function hit(event,lens){
    lens.updateMatrixWorld();
    crate.updateWorldMatrix(true,true);
    ray.setFromCamera({x:2*event.clientX/innerWidth-1,y:1-2*event.clientY/innerHeight},lens);
    return ray.intersectObject(crate,true).length>0;
  }
  return {pallet,crate,open,hit};
}

const unpackProgress=seconds=>REDUCED?1:sm01(seconds/.82);
function makeDeliveryScene(parcel){
  const view=new THREE.Scene(), lens=new THREE.OrthographicCamera(-5,5,5,-5,.1,120);
  view.background=ccol(0xafe4f5);view.fog=new THREE.Fog(ccol(0xd4f0e9),26,49);
  const sun=new THREE.DirectionalLight(ccol(0xfff3d7),1.04);
  sun.position.set(-5,10,6);sun.castShadow=true;
  Object.assign(sun.shadow.camera,{left:-10,right:10,top:10,bottom:-10,near:.1,far:38});
  sun.shadow.mapSize.set(1024,1024);sun.shadow.bias=-.00035;sun.shadow.normalBias=.012;
  view.add(new THREE.HemisphereLight(ccol(0xfff9f2),ccol(0xd1e8ff),.84),sun);
  const {box,batch,tree,pine,rail,bloom,tuft,rnd,pick,meadow,cottage}=makeGardenProps(311);
  box(0x86b55a,0,-.26,0,120,.49,120);
  for(let i=0;i<19;i++){
    const x=i*3.3-26;
    pine(x,-11-rnd(0,4),0,rnd(4,10));
    if(i%2)tree(x,-11,rnd(3,6),i%3===0);
  }
  rail(-4.8,-22,22,1.57,1.48);cottage(5,-8.2,1.55);
  for(let i=0;i<500;i++){
    const x=rnd(-13,13),z=rnd(-7,7);
    if(Math.abs(x)<4.7&&Math.abs(z)<3.4)continue;
    tuft(x,z,0,rnd(.08,.29),pick(meadow));
    if(i%6===0)bloom(x+.24,z,.01,rnd(.2,.51),pick([0xffcd29,0xfff8f4,0xf0734c]));
  }
  batch(view);
  const base=Pip.body(),tool=buildModuleMesh('mower');
  base.add(tool);
  const pad=makeChargePad();
  pad.rotation.y=Math.PI;pad.position.set(-.99,.09,0);
  const lamp=pad.getObjectByName('signal');
  lamp.material=lamp.material.clone();lamp.material.emissive.setHex(0x44e8a2);
  view.add(base,pad);
  const {pallet,crate}=parcel;
  function enter(){
    view.add(pallet);
    pallet.position.set(0,0,0);pallet.rotation.y=0;pallet.scale.setScalar(1);
  }
  function draw(index,elapsed,t,drag){
    const f=unpackProgress(elapsed);
    const progress=Math.max(0,index-1+f);
    const lift=clamp(progress-2,0,1),unpack=clamp(progress,0,1);
    parcel.open(unpack);
    crate.position.set(0,.1-4*sm01((unpack-.41)/.59),0);
    crate.visible=unpack<1;
    pad.visible=lift>0;pad.position.y=.09-.65*(1-lift);
    base.position.set(-.99,.093+(PAD_SURFACE.height-.025)*lift,0);
    base.rotation.z=-Math.atan(PAD_SURFACE.slope)*lift;
    tool.position.set(Pip.mount+1.24*(unpack-Math.max(drag,clamp(progress-1,0,1))),0,0);
    const rect=$('deliveryFocus').getBoundingClientRect();
    const scale=Math.min(rect.width/9.35,rect.height/6.4);
    const left=-(rect.x+rect.width/2)/scale,top=(rect.y+rect.height*.53)/scale;
    Object.assign(lens,{left,right:left+innerWidth/scale,top,bottom:top-innerHeight/scale});
    const az=.63-.26*unpack+(REDUCED?0:Math.sin(t*.48)*.056);
    lens.position.set(-18*Math.sin(az),10.2,18*Math.cos(az));
    lens.lookAt(0,1.01,0);lens.updateProjectionMatrix();
    renderer.render(view,lens);
  }
  return {enter,draw,hit:event=>parcel.hit(event,lens)};
}
