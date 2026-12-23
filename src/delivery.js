// The package on the dock and the opening cinematic share the same crate.
function buildDeliveryBox(){
  const pallet=new THREE.Group(),crate=new THREE.Group(),flaps=[];
  const {box,batch,round,rnd}=makeGardenProps(28);
  // A little timber loading deck with snow caught along the outer edge.
  box(0x82462e,0,.02,0,8.91,.09,5.62);
  for(let i=0;i<12;i++){
    const z=(i-5.5)*.48;
    box([0xc58b60,0xd39b6c,0xdaa476,0xd19665][i%4],0,.036,z,9,.1,.463);
    for(const sign of [-1,1]){
      box(0x724331,sign*4.3,.09,z,.043,.012,.043);
      if(i<3||i>8)round(0xe3f5ff,sign*4.43,.045,z,rnd(.38,.92),rnd(.16,.35),.83);
    }
  }
  batch(pallet);
  crate.position.y=.1;
  pallet.add(crate);
  const unit=new THREE.BoxGeometry(1,1,1),cranberry=0xc51c36,gold=0xffc13e;
  function part(parent,c,x,y,z,w,h,d){
    const m=new THREE.Mesh(unit,stdMat(c));
    m.position.set(x,y,z);m.scale.set(w,h,d);
    m.castShadow=m.receiveShadow=true;parent.add(m);return m;
  }
  for(const sign of [-1,1]){
    part(crate,0x105746,sign*2.95,1.25,0,.1,2.5,3.38);
    part(crate,0x13725c,0,1.25,sign*1.74,6,2.5,.1);
    part(crate,0xd52a3a,sign*3.004,1.25,0,.03,2.52,.52);
    const fold=new THREE.Group();
    fold.position.set(0,2.5,sign*1.74);
    part(fold,0x188064,0,0,-sign*.86,6.02,.09,1.72);
    part(fold,cranberry,0,.053,-sign*1.59,6.03,.026,.26);
    for(const x of [-2.28,2.28]){
      part(crate,cranberry,x,1.25,sign*1.8,.43,2.52,.035);
      part(fold,0xdc2738,x,.056,-sign*.86,.43,.03,1.72);
      for(const edge of [-.16,.16]){
        part(crate,gold,x+edge,1.25,sign*1.82,.026,2.52,.014);
        part(fold,gold,x+edge,.073,-sign*.86,.026,.012,1.72);
      }
    }
    crate.add(fold);flaps.push({fold,sign});
  }
  // Folded satin loops meet at the seam. The knot releases before the lid opens.
  const bow=new THREE.Group();
  bow.position.y=2.58;crate.add(bow);
  const satin=stdMat(0xe62740);satin.side=THREE.DoubleSide;
  for(const side of [-1,1]){
    const path=new THREE.CatmullRomCurve3([
      [0,.08,0],[.48,.39,.03],[.89,.4,.06],[1,.18,.08],[.74,.036,.056],[.1,.035,0]
    ].map(([x,y,z])=>new THREE.Vector3(x*side,y,z)));
    const points=[],indices=[],ribbon=new THREE.BufferGeometry();
    path.getPoints(26).forEach((p,i)=>{
      for(const d of [-1,1])points.push(p.x,p.y+d*.055,p.z+d*.185);
      const a=i*2;
      if(i)indices.push(a-2,a-1,a,a,a-1,a+1);
    });
    ribbon.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
    ribbon.setIndex(indices);ribbon.computeVertexNormals();
    const loop=new THREE.Mesh(ribbon,satin);
    loop.castShadow=true;bow.add(loop);
    part(bow,cranberry,side*.4,.023,.56,.31,.036,1.31).rotation.y=side*.61;
  }
  const knot=new THREE.Mesh(new THREE.SphereGeometry(.23,14,10),stdMat(gold));
  knot.position.y=.16;bow.add(knot);

  // A cream gift tag, printed locally so its text stays crisp on small screens.
  const label=document.createElement('canvas');label.width=768;label.height=316;
  const ctx=label.getContext('2d');
  ctx.fillStyle='#fff5d7';ctx.beginPath();ctx.roundRect(0,0,768,316,32);ctx.fill();
  ctx.strokeStyle='#db9b45';ctx.lineWidth=7;
  ctx.beginPath();ctx.roundRect(15,15,738,286,23);ctx.stroke();
  ctx.textAlign='center';ctx.fillStyle='#123e34';ctx.font='400 192px Lilita,sans-serif';
  ctx.fillText('Pip',384,185);
  ctx.fillStyle='#ab2033';ctx.font='1000 46px Nunito,sans-serif';ctx.fillText('MAPLE HOLLOW',384,267);
  for(const x of [132,636]){
    ctx.fillStyle='#1a7157';
    for(let i=0;i<3;i++){
      const r=31+i*13,y=52+i*37;
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x-r,y+63);ctx.lineTo(x+r,y+63);ctx.fill();
    }
    ctx.fillStyle='#e69b16';ctx.beginPath();ctx.arc(x,54,10,0,TAU);ctx.fill();
    ctx.fillStyle='#ca263f';
    for(const [u,v] of [[-8,106],[12,140],[-21,169]]){
      ctx.beginPath();ctx.arc(x+u,v,8,0,TAU);ctx.fill();
    }
  }
  const tex=new THREE.CanvasTexture(label);tex.encoding=THREE.sRGBEncoding;
  tex.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());
  const tag=new THREE.Mesh(new THREE.PlaneGeometry(3.58,1.47),new THREE.MeshBasicMaterial({map:tex,alphaTest:.4}));
  tag.position.set(0,1.25,1.805);crate.add(tag);
  function open(unpack){
    const angle=sm01(unpack*1.8)*2.32;
    bow.scale.setScalar(1-sm01(unpack*4));bow.visible=unpack<.25;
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
  view.background=ccol(0xbddef6);view.fog=new THREE.Fog(ccol(0x8db9dd),22,40);
  const sun=new THREE.DirectionalLight(ccol(0xffe8cd),.95);
  sun.position.set(-5,10,6);sun.castShadow=true;
  Object.assign(sun.shadow.camera,{left:-12,right:12,top:10,bottom:-10,near:.1,far:38});
  sun.shadow.mapSize.set(1024,1024);sun.shadow.bias=-.00035;sun.shadow.normalBias=.012;
  const rim=new THREE.DirectionalLight(ccol(0xaad8ff),.61);rim.position.set(3,6,-6);
  view.add(new THREE.HemisphereLight(ccol(0xd4e7ff),ccol(0xbed3ef),.89),sun,rim);
  const {prop,box,batch,round,pine,rnd,cottage}=makeGardenProps(311);
  const yard=new THREE.Group(),tree=new THREE.Group(),lanterns=new THREE.Group();
  yard.rotation.y=.31;view.add(yard);yard.add(tree,lanterns);
  const snow=0xb9d6ef, fir=0x126450, red=0xce273c, gold=0xffc542;
  box(0x8aa7c4,0,-.26,0,120,.49,120);
  for(let i=0;i<29;i++)pine(rnd(-22,22),rnd(-18,-12),0,rnd(6,13),true);
  for(const x of [-13,-7,-4,4.6,8,13])pine(x,rnd(-10,-8),0,rnd(4.3,7),true);
  // Frost the roof and hang a small evergreen wreath over the door.
  cottage(.6,-10,1.45);
  for(const side of [-1,1])box(snow,.6+side*1.43,3.31,-10,3.49,.19,4.48,-side*.52);
  for(let i=0;i<14;i++){
    const a=TAU*i/14;
    round(fir,.6+.291*Math.cos(a),1.29+.291*Math.sin(a),-8,.246,.246,.167);
  }
  for(const s of [-1,1])round(red,.6+s*.108,1.032,-7.91,.32,.179,.131,s*.34);
  for(let i=0;i<34;i++)round(snow,rnd(-16,16),-.09,rnd(-8.1,-5.8),rnd(1.5,3.7),rnd(.6,1.2),rnd(1.1,3.2));
  for(let i=-8;i<=8;i++){
    const x=i*1.67;
    box(0x9a6246,x,.58,-5.7,.19,1.27,.19);
    round(snow,x,1.24,-5.7,.34,.2,.34);
    if(i===8)continue;
    for(const h of [.32,.88])box(0xba8058,x+.835,h,-5.74,1.67,.16,.11);
    box(snow,x+.835,1,-5.74,1.67,.09,.154);
    for(let j=0;j<8;j++){
      const y=k=>.94-.24*Math.sin(k*Math.PI/8);
      box(fir,x+(j+.5)*1.67/8,(y(j)+y(j+1))/2,-5.6,.25,.043,.06,Math.atan2(y(j+1)-y(j),1.67/8));
    }
  }
  for(const side of [-1,1]){
    for(let i=0;i<18;i++)round(snow,side*rnd(5.6,13),-.08,rnd(-4.6,6),rnd(1,3),rnd(.45,1),rnd(1,2.5));
    pine(side*7.8,1.1,0,4.9,true);
    pine(side*10.3,-3.2,0,6,true);
    for(let i=0;i<8;i++)round(snow,side*rnd(3.6,7),-.096,rnd(4.3,7),rnd(1.4,3),rnd(.6,1),rnd(1,2));
  }
  // A night patrol's footprints disappear beneath the foreground snowdrift.
  for(let i=0;i<11;i++){
    const x=-1.25-i*.24+.13*Math.sin(i)+(i%2?.17:-.17);
    round(0x6b8aab,x,-.006,4+i*.4,.204,.024,.355,0,-.36);
  }
  batch(yard);

  // Three evergreen tiers decorated with baubles and a lit star.
  prop('pole',0x774835,0,.43,0,.31,.86,.31);
  for(let i=0;i<3;i++){
    const y=.38+i*.83,w=3.07-.63*i;
    prop('cone',fir,0,y+.92,0,w,1.84,w);
    prop('cone',snow,0,y+1.17,0,w*.9,1.56,w*.9);
    for(let j=0;j<16;j++){
      const a=j*TAU/16+i*.61;
      round(j%2?gold:red,Math.cos(a)*w*.47,y+.12+Math.cos(4*a)*.06,Math.sin(a)*w*.47,.185,.216,.185);
    }
  }
  for(const [x,z,w,c] of [[-.78,.9,.77,red],[.02,1,.65,gold],[.66,.91,.55,0x298e81]]){
    box(c,x,w*.42,z,w,w*.84,w);
    box(c,x,w*.86,z,w*1.07,w*.18,w*1.07);
    box(c===gold?red:gold,x,w*.48,z,w*.2,w*.975,w*1.09);
  }
  batch(tree);
  const light=new THREE.MeshBasicMaterial({color:ccol(0xffed93)});
  const star=new THREE.Shape();
  for(let i=0;i<10;i++){
    const a=i*Math.PI/5,r=i%2?.155:.35;
    star[i?'lineTo':'moveTo'](Math.sin(a)*r,Math.cos(a)*r);
  }
  const topper=new THREE.Mesh(new THREE.ExtrudeGeometry(star,{depth:.07,bevelEnabled:false}),light);
  topper.position.y=4.24;tree.add(topper);
  for(let i=-64;i<=64;i+=2){
    const x=i*1.67/8;
    round(0xffffff,x,.94-.24*Math.abs(Math.sin(i*Math.PI/8)),-5.57,.093,.128,.093);
  }
  batch(lanterns);
  for(const bulbs of lanterns.children){bulbs.material=light;bulbs.castShadow=false;}
  const disc=softDiscTex();
  const lightMist=new THREE.SpriteMaterial({map:disc,color:ccol(0xffb338),opacity:.49,
    blending:THREE.AdditiveBlending,transparent:true,depthWrite:false});
  function glow(parent,x,y,z,w){
    const halo=new THREE.Sprite(lightMist);
    halo.position.set(x,y,z);halo.scale.set(w,w,1);parent.add(halo);
  }
  glow(tree,0,4.24,.11,1.22);
  for(const side of [-1,1])glow(yard,.6+side*1.54,1.36,-8,2.34);
  const post=new THREE.Group();yard.add(post);
  prop('pole',0x203647,0,.85,0,.142,1.7,.142);
  prop('pole',0x243e48,0,.23,0,.344,.46,.344);
  box(0x233e46,0,1.68,0,.58,.09,.58);
  box(0x233e46,0,2.32,0,.68,.09,.68);
  prop('cone',snow,0,2.49,0,.975,.365,.975,0,Math.PI*.25);
  for(const x of [-.232,.232])for(const z of [-.232,.232])box(0x233e46,x,2,z,.055,.61,.055);
  round(snow,0,.07,0,1.2,.44,.74);batch(post);
  const glass=new THREE.Mesh(new THREE.BoxGeometry(.443,.559,.443),light);
  glass.position.y=2;post.add(glass);glow(post,0,2,.33,1.9);
  const flakes=new Float32Array(320*3);
  for(let i=0;i<flakes.length;i+=3){
    flakes[i]=rnd(-13,13);flakes[i+1]=rnd(0,11);flakes[i+2]=rnd(-11,6);
  }
  const drift=new THREE.BufferGeometry();
  const initial=flakes.slice();
  drift.setAttribute('position',new THREE.BufferAttribute(flakes,3));
  const powder=new THREE.Points(drift,new THREE.PointsMaterial({
    map:disc,color:0xffffff,size:5,sizeAttenuation:false,transparent:true,opacity:.85,depthWrite:false}));
  powder.frustumCulled=false;yard.add(powder);

  const base=Pip.body(),tool=buildModuleMesh('snow');
  const cap=robot.getObjectByName('Christmas hat').clone();
  cap.visible=true;
  base.add(tool,cap);
  const pad=makeChargePad();
  pad.rotation.y=Math.PI;pad.position.set(-1.12,.09,0);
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
    base.position.set(-1.12,.071+PAD_SURFACE.height*lift-.14*(1-unpack),0);
    base.rotation.z=-Math.atan(PAD_SURFACE.slope)*lift;
    // Wait until the side of the box clears the intake before moving it out.
    const detached=sm01((unpack-.66)/.34)*(1-Math.max(drag,clamp(progress-1,0,1)));
    tool.position.set(Pip.mount+1.24*detached,0,0);
    const rect=$('deliveryFocus').getBoundingClientRect();
    const scale=Math.min(rect.width/7.8,rect.height/5.2);
    const left=-(rect.x+rect.width/2)/scale,top=(rect.y+rect.height*.53)/scale;
    Object.assign(lens,{left,right:left+innerWidth/scale,top,bottom:top-innerHeight/scale});
    const portrait=rect.height>rect.width;
    tree.scale.setScalar(portrait?.86:.64);
    tree.position.set(portrait?-2.86:-5.15,0,portrait?-5.1:-2);
    post.position.set(portrait?2.89:4.75,0,portrait?-5.04:-2.9);
    const az=.29+.07*unpack+(REDUCED?0:Math.sin(t*.48)*.036);
    lens.position.set(18*Math.sin(az),10.2,18*Math.cos(az));
    lens.lookAt(0,1.01,0);lens.updateProjectionMatrix();
    if(!REDUCED){
      for(let i=1;i<flakes.length;i+=3)flakes[i]=(initial[i]+11-t*(.45+(i%7)*.056)%11)%11;
      drift.attributes.position.needsUpdate=true;
    }
    renderer.render(view,lens);
  }
  return {enter,draw,hit:event=>parcel.hit(event,lens)};
}
