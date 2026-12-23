// Maple Hollow. Each house uses the footprint and rotation of the simulation.
// Batch by geometry, with a second distance band for close-up details.
window.Village = (() => {
  let seed=93431;
  const rnd=(a=0,b=1)=>a+(b-a)*((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const pick=list=>list[Math.floor(rnd(0,list.length))];
  const geo={
    box:new THREE.BoxGeometry(1,1,1), puff:new THREE.DodecahedronGeometry(.5,0),
    taper:new THREE.CylinderGeometry(.36,.5,1,8), cone:new THREE.ConeGeometry(.5,1,8),
    barrel:new THREE.CylinderGeometry(.5,.5,1,16), leaf:new THREE.IcosahedronGeometry(.5,0),
    shadow:new THREE.PlaneGeometry(1,1)
  };
  const cream=0xfff1ca, white=0xfffae6, timber=0x8b533c, iron=0x304951;
  const flowers=[0xfff9e3,0xffbe20,0xf95744,0xff86a2,0xb48bfb];
  const greens=[0x398948,0x63a331,0x90c539,0x338556,0x528d38];
  const scratch=new THREE.Object3D(), batches=new Map(), tiles=[];
  const basic=stdMat(0xffffff,{roughness:.9});
  const shade=new THREE.MeshBasicMaterial({color:0x152926,transparent:true,opacity:.61,depthWrite:false,map:softDiscTex()});
  const leafMat=stdMat(0xffffff);
  reg(leafMat,'color','color',{summer:ccol(0xffffff),autumn:ccol(0xffac69),winter:ccol(0xcbe8e9),sunrise:ccol(0xd5e6f8)});
  // Local heights keep the snow line fixed on each instanced tree as
  // the camera moves. One seasonal control also frosts the low hedges.
  const frost={value:0};
  reg(frost,'value','num',{summer:0,autumn:0,winter:1,sunrise:.85});
  function snowcap(material,level){
    material.customProgramCacheKey=()=>'snowcap-'+level;
    material.onBeforeCompile=shader=>{
      shader.uniforms.frost=frost;
      shader.vertexShader='varying vec3 crown;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        crown=position;
      `);
      shader.fragmentShader='varying vec3 crown; uniform float frost;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        float y=crown.y+0.03*sin(crown.x*17.0+crown.z*8.0)+0.02*cos(crown.z*25.0);
        float drift=smoothstep(${level},${level}+.055,y);
        vec3 evergreen=diffuseColor.rgb*vec3(.50,.76,.85)+vec3(.008,.022,.044);
        diffuseColor.rgb=mix(diffuseColor.rgb,mix(evergreen,vec3(.83,.91,.99),drift),frost);
      `);
    };
    return material;
  }
  snowcap(leafMat,.105);
  const firMat=snowcap(stdMat(0xffffff),-.34);
  const bedMat=snowcap(stdMat(0xffffff),-.095);
  const garland=stdMat(0xffffff,{emissive:ccol(0xffad3e),emissiveIntensity:.15});
  const glass=stdMat(0xacecee,{transparent:true,opacity:.36,side:THREE.DoubleSide,depthWrite:false});
  const glowing=stdMat(0xffffff);
  let tile='main';
  function piece(type,c,x,y,z,w,h,d,rz=0,ry=0,rx=0,mat=basic){
    const key=tile+'-'+type+mat.id;
    if(!batches.has(key))batches.set(key,{type,mat,items:[],tile});
    scratch.position.set(x,y,z);
    scratch.scale.set(w,h,d);
    scratch.rotation.set(rx,ry,rz,'YXZ');
    scratch.updateMatrix();
    batches.get(key).items.push([scratch.matrix.clone(),c]);
  }
  function flush(parent=world){
    for(const {type,mat,items,tile} of batches.values()){
      const m=new THREE.InstancedMesh(geo[type],mat,items.length);
      items.forEach(([matrix,c],i)=>{m.setMatrixAt(i,matrix);m.setColorAt(i,ccol(c));});
      m.castShadow=mat!==shade && mat!==glass && tile!=='horizon' && tile!=='pond';
      m.receiveShadow=mat!==shade;
      m.frustumCulled=false;
      m.name='Maple Hollow / '+tile+' / '+type;
      if(tile.includes(',')){
        const [x,z,r]=tile.split(',').map(Number);
        tiles.push({x,z,r,m});
      }
      parent.add(m);
    }
    batches.clear();
  }
  const box=(...a)=>piece('box',...a);
  const blob=(...a)=>piece('puff',...a);
  const shadow=(x,z,w,d=w,y=.034)=>piece('shadow',0xffffff,x,y,z,w,d,1,0,0,-Math.PI/2,shade);
  const foliage=(c,x,y,z,w,h,d)=>piece('puff',c,x,y,z,w,h,d,rnd(-.16,.16),rnd(0,6),0,leafMat);
  function bed(x,z,r=1,count=10,y=0) {
    const c=pick(flowers);
    for(let k=0;k<count;k++){
      const a=rnd(0,TAU), t=rnd(0,r), bx=x+t*Math.sin(a), bz=z+t*Math.cos(a),s=rnd(.23,.52);
      piece('leaf',pick(greens),bx,y+s*.35,bz,s,s,s,0,0,0,bedMat);
      piece('leaf',k%4?c:white,bx+.03,y+s*.88,bz,.18,.15,.19,0,0,0,bedMat);
    }
  }
  function homestead({x,z,w,d,hh,rot=0,wall,roof,porch}) {
    const y=groundH(x,z);
    const b=(c,u,v,t,...args)=>{
      const p=_lw(x,z,y,rot,u,v,t);
      const [sx,sy,sz,rz=0,ry=0,rx=0,mat=basic]=args;
      box(c,p.x,p.y,p.z,sx,sy,sz,rz,rot+ry,rx,mat);
    };
    const frame=pick([0x26576a,0x336759,0x384d59,0x763c35]);
    const slope=Math.atan2(3.2,w/2+.5);
    for(const k of [-1,1]){
      const front=k*(d/2+.51);
      for(const side of [-1,1]){
        // Gable trim and corner boards
        b(cream,side*(w/4+.28),hh+1.64,front,Math.hypot(w/2+.5,3.2)+.19,.23,.18,-side*slope);
        b(cream,side*(w/2-.07),hh*.5,k*(d/2-.07),.24,hh,.24);
      }
      b(cream,0,hh-.04,front,w+1.23,.22,.23);
      b(roof,0,hh+.16,front+.025*k,w+1.16,.12,.26);
      b(frame,0,hh+1.23,front,1.48,1.4,.13);
      b(0x93c5cf,0,hh+1.23,front+.08*k,1.12,1.05,.05);
      b(cream,0,hh+1.23,front+.13*k,1.16,.09,.08);
      b(cream,0,hh+1.23,front+.13*k,.08,1.09,.08);
      b(cream,0,hh+.45,front+.08*k,1.78,.15,.26);
      b(white,k*(w/2+.46),hh-.07,0,.21,.22,d+1.14);
      b(0x857261,0,.21,k*d*.5,w,.41,.17);
      b(0x857261,k*w*.5,.21,0,.17,.41,d);
    }
    b(roof,0,hh+3.22,0,.32,.19,d+1.35);
    b(0x59413c,w*.28,hh+3.55,d*.18,1.38,.22,1.38);
    b(frame,0,1.28,d*.5+.15,1.78,2.56,.14);
    b(0xc5ede5,0,1.93,d*.5+.23,.96,.72,.06);
    b(frame,0,1.93,d*.5+.28,.095,.73,.06);
    b(0xf7b938,.56,1.13,d*.5+.28,.12,.17,.09);
    for(const k of [-1,1]){
      b(cream,.92*k,1.34,d*.5+.21,.16,2.69,.16);
      if(porch){
        b(cream,k*w*.188,1.14,d/2+2.44,w*.19,.135,.16);
        for(let i=1;i<7;i++) b(cream,k*w*(.088+i*.03),.74,d/2+2.44,.076,.81,.076);
        b(cream,k*w*.28,.65,d/2+2.44,.39,.73,.39);
      }
    }
    b(cream,0,2.63,d*.5+.21,2.03,.18,.23);
    if(porch){
      b(cream,0,2.91,d/2+2.9,w*.64,.25,.2);
      b(0xbfa787,0,.12,d/2+2.94,2.4,.23,.56);
    }
    // Clapboards, shutters, mullions and boxes. Side elevations matter from the driver's seat.
    tile=Math.round(x/70)*70+','+Math.round(z/70)*70+',120';
    const siding=new THREE.Color(wall).multiplyScalar(.84).getHex();
    for(let h=.56;h<hh;h+=.32)for(const k of [-1,1]){
      b(siding,0,h,k*d/2,w,.033,.059);
      b(siding,k*w/2,h,0,.059,.033,d);
    }
    for(let face=0;face<4;face++){
      const a=face*Math.PI/2, len=face%2?d:w, dep=face%2?w:d;
      const frameBox=(c,u,v,depth,width,height,thick,mat)=>{
        const p=_lw(0,0,0,a,u,v,dep/2+depth);
        b(c,p.x,p.y,p.z,width,height,thick,0,a,0,mat);
      };
      for(const side of [-1,1]){
        const u=side*len/4, v=hh*.55;
        frameBox(frame,u,v,.083,1.99,1.89,.15);
        frameBox(0x78bcca,u,v,.172,1.71,1.65,.035,glowing);
        frameBox(cream,u,v,.23,1.73,.087,.07);
        frameBox(cream,u,v,.23,.09,1.7,.07);
        for(const k of [-1,1]){
          frameBox(white,u,v+k*.98,.17,2.14,.12,.33);
          frameBox(frame,u+1.27*k,v,.12,.39,1.87,.14);
        }
        if(face===0 || (x>120 && face!==2)){
          frameBox(timber,u,v-1.14,.33,1.95,.32,.6);
          for(let i=-3;i<=3;i++){
            frameBox(pick(greens),u+i*.26,v-.91,.38,.31,rnd(.22,.48),.31);
            frameBox(i%2?white:0xff7754,u+i*.26,v-.68,.39,.18,.17,.18);
          }
        }
      }
    }
    for(const k of [-1,1]){
      for(let i=0;i<6;i++){
        const p=_lw(x,z,y,rot,k*(w*.37+i*.42),.49,d/2+rnd(.45,1.28));
        foliage(pick(greens),p.x,p.y,p.z,1.82,rnd(1.15,2.17),1.49);
      }
      const p=_lw(x,z,y,rot,k*w*.4,0,d/2+2.02);
      bed(p.x,p.z,1.1,21);
    }
    tile='main';
    shadow(x,z,w*1.75,d*1.9);
  }
  villageLots.forEach(homestead);
  // Match the woodwork on both sides of Robert's garage to his house.
  for(const k of [-1,1]){
    for(const j of [-1,1])box(white,84+k*3.46,1.64,26+j*3.46,.25,3.25,.25);
    box(cream,84,3.21,26+k*3.96,8.16,.22,.18);
    box(cream,84+k*3.96,3.21,26,.18,.22,8.18);
    for(let i=0;i<5;i++)box(0xd3ad75,84,.33+i*.48,26+k*3.62,4.77,.42,.12);
    for(let i=-1;i<=1;i++)box(0x44606a,84+i*1.43,2.18,26+k*3.71,1.27,.42,.1);
    box(iron,84+k*3.56,1.84,26,.17,1.34,3.3);
    box(0x94cbd2,84+k*3.67,1.84,26,.07,1.14,3.08,0,0,0,glowing);
    for(let i=-1;i<=1;i++)box(white,84+k*3.78,1.84,26+.79*i,.15,1.36,.1);
    box(white,84+k*3.78,1.84,26,.16,.12,3.19);
    for(let j=-2;j<=2;j++)foliage(pick(greens),84+k*3.83,.52,26+j*1.04,1.18,rnd(.98,1.64),1.62);
    for(let j=1;j<11;j++)box(0xbda98b,84+k*3.51,j*.26,26,.028,.04,7);
  }
  shadow(84,26,12,12,.13);
  function fence(x1,x2,z,h=1.22){
    const n=Math.ceil((x2-x1)/.44);
    for(let i=0;i<=n;i++){
      const x=x1+(x2-x1)*i/n;
      const s=i%6===0?.32:.24, y=h+(i%6===0?.19:0);
      box(cream,x,y*.5,z,s,y,.13);
      piece('cone',white,x,y+.086,z,s*1.38,.21,.22,0,Math.PI/4);
    }
    for(const y of [.31,h-.23]) box(white,(x1+x2)/2,y,z-.11,x2-x1,.14,.14);
    addRectCol((x1+x2)/2,z,(x2-x1)/2,.09);
  }
  fence(307,324.9,-145.5,1.09);
  fence(176,185,-29);fence(204,216,-28);
  fence(120,136,-20);fence(93,103,-52);
  fence(20,32,-31); fence(-16,9,-24);
  fence(23,49,67);fence(69,101,67);
  function maple(x,z,h,colors,solid=true){
    const y=groundH(x,z);
    piece('taper',timber,x,y+h*.266,z,h*.089,h*.54,h*.089);
    for(const k of [-1,1])piece('taper',timber,x+k*h*.085,y+h*.41,z,h*.05,h*.31,h*.05,k*-.77,rnd(-.3,.3));
    for(let i=0;i<8;i++){
      const a=i*2.4,s=h*rnd(.36,.55), d=i<6?h*rnd(.13,.22):0;
      foliage(colors[i<4?0:i<7?1:2],x+Math.cos(a)*d,y+h*(.54+i*.041),z+Math.sin(a)*d,s,s*rnd(.82,1.2),s);
    }
    if(solid){shadow(x,z,h*1.19,h*1.07);addCircleCol(x,z,h*.053);}
  }
  function fir(x,z,h,solid=true){
    const y=groundH(x,z);
    piece('taper',timber,x,y+h*.21,z,h*.065,h*.45,h*.065);
    for(let i=0;i<4;i++){
      const w=h*(.51-.084*i);
      piece('cone',[0x225952,0x23705c,0x328665,0x55a267][i],x,y+h*(.36+i*.154),z,w,h*.43,w,0,rnd(0,6),0,firMat);
    }
    if(solid){shadow(x,z,h*.78);addCircleCol(x,z,h*.04);}
  }
  const palettes=[[0x357542,0x599e35,0x97cb37],[0x237253,0x3d9e62,0x86c944],[0x46792f,0x86b82d,0xc6dc54],[0x9d482b,0xe56938,0xff9a41]];
  const oak=(x,z,h=10)=>maple(x,z,h,pick(palettes.slice(0,3)));
  for(const [x,z,h] of [[315,-146,9],[317,-151,5],[338,-142,12],[184,-32,9],[176,-43,13],[158,-31,9],
    [203,-34,8],[218,-27,12],[149,-17,10],[136,-27,8],[155,14,9],[116,-28,10],[92,-29,9],[83,-24,12],
    [78,9,9],[32,8,11],[11,28,13],[16,67,9],[48,74,12],[94,75,9],[112,38,10],[-33,6,9],[-103,68,10],[-130,-43,11],[295,-119,13],[261,-132,8]])oak(x,z,h);
  for(const [x,z,h] of [[174,-53,14],[197,-52,18],[192,-58,13],[221,-69,21],[153,-34,16],[146,-22,13],
    [228,-29,14],[230,-50,15],[99,-57,16],[115,-51,15],[68,-41,13],[302,-126,16],[269,-118,17],[300,-157,13],[331,-137,10],
    [107,63,12],[110,67,16],[118,38,17],[18,80,14],[6,43,9],[-102,-115,17],[-187,-12,13]])fir(x,z,h);
  // Bands of evergreens along the lake, farm perimeter and old railway cut.
  for(const [x,z,n,l] of [[319,-306,49,172],[232,-198,23,21],[414,-211,25,34],[72,-138,45,291],[-88,159,72,530],[35,179,42,326],[-318,-169,33,164],[246,80,52,184],[160,-84,16,83]]){
    for(let i=0;i<n;i++){
      const xx=x+rnd(-l*.5,l*.5),zz=z+rnd(-13,13);
      if(Math.hypot(xx-320,zz+220)<74)continue;
      if(i%6)fir(xx,zz,rnd(8,z<-280?15:21));else maple(xx,zz,rnd(9,15),pick(palettes));
    }
  }
  for(const [x,z,length] of [[308,-146.7,16],[176,-30,9],[203,-29,12],[148,-28,11],[120,-21,15],[18,69,31],[69,69,32],[17,-33,15],[-16,-26,24]]){
    for(let i=0;i<length;i++){
      foliage(pick(greens),x+i,.64,z,2.72,rnd(1.27,2.6),1.84);
      if(i%2===0)bed(x+i,z+1.95,.71,9);
    }
  }
  // Bunting sags between posts. Its lights share the day/night clock.
  function bunting(x,z,length,height){
    for(const i of [0,length]){
      piece('taper',timber,x+i,height/2,z,.19,height,.19);
      addCircleCol(x+i,z,.18);
    }
    const colors=[0xf05d48,0xffc524,0x27ad9e,cream];
    for(let i=0;i<length;i++){
      const y=height-.1-.83*Math.sin(Math.PI*(i+.5)/length);
      box(iron,x+i+.5,y,z,1.04,.049,.049,-.83*Math.cos(Math.PI*i/length)*Math.PI/length);
      piece('cone',colors[i%4],x+i+.5,y-.35,z,.69,.75,.12,Math.PI,i*.42%1);
      blob(white,x+i,y-.08,z,.19,.19,.19,0,0,0,garland);
    }
  }
  // Farm stand, glasshouse and boat shed
  function stall(x,z,c){
    addRectCol(x,z,3,1.75);
    box(timber,x,.55,z,5.9,1.09,3.5);
    for(const k of [-1,1]){
      for(const j of [-1,1])box(cream,x+k*2.86,1.8,z+j*1.45,.13,3.62,.13);
      for(let i=-5;i<=5;i++){
        const color=i%2?white:c;
        box(color,x+i*.61,3.73,z+k*1.23,.612,.13,2.67,0,0,k*.37);
        box(color,x+i*.61,3.03,z+k*2.42,.612,.46,.1);
        blob(color,x+i*.61,2.79,z+k*2.42,.62,.36,.16);
      }
    }
    for(let i=-2;i<=2;i++){
      box(0xe3ab63,x+i*1.11,1.19,z+1.08,1.08,.28,1.08);
      const fruit=[0xec5241,0x91c643,0xff922c,0xffd334,0x883958][i+2];
      for(let j=0;j<11;j++)blob(fruit,x+i*1.11+rnd(-.39,.39),rnd(1.34,1.54),z+rnd(.64,1.46),.32,.34,.32);
    }
    shadow(x,z,10,7);
  }
  stall(97,-34,0xf2654a);stall(105,-34,0x259f82);stall(113,-34,0xf9b425);
  bunting(93,-28,21,5.8);
  function greenhouse(x,z){
    const teal=0x326967;
    addRectCol(x,z,7.04,4.1);
    shadow(x,z,22,14);
    box(0xb17651,x,.49,z,14.1,.98,8.1);
    for(const k of [-1,1]){
      box(white,x,2.36,z+k*4,14,2.78,.06,0,0,0,glass);
      box(white,x+7*k,2.36,z,.06,2.78,8,0,0,0,glass);
      box(white,x,4.96,z+k*2,14.3,.065,4.87,0,0,k*.56,glass);
      for(const j of [1,2.6,3.71]){
        box(teal,x,j,z+k*4,14.26,.13,.18);
        box(teal,x+k*7,j,z,.12,.16,8);
      }
      for(let i=-7;i<=7;i+=2){
        box(teal,x+i,2.33,z+k*4,.135,2.8,.14);
        box(teal,x+i,4.99,z+k*2,.15,.16,4.88,0,0,k*.56);
        foliage(pick(greens),x+i*.84,1.66,z+k*2.45,2.1,rnd(2,3.4),2.31);
      }
      for(let i=-2;i<=2;i+=2)box(teal,x+k*7,2.7,z+i,.14,5.37-Math.abs(i)*.66,.14);
    }
    box(teal,x,6.29,z,14.5,.26,.37);
    box(teal,x,1.66,z+4.15,2.1,3.32,.13);
    box(0x94dcde,x,2.19,z+4.25,1.65,1.69,.06);
    for(const i of [-6,-4,4,6])bed(x+i,z+4.92,1.09,19);
  }
  greenhouse(213,-56);
  function boathouse(x,z){
    addRectCol(x,z,6,3.68);
    box(0xd86642,x,2.44,z,12,4.9,7.3);
    for(const k of [-1,1]){
      for(let i=-6;i<=6;i++)box(0xb44f37,x+i,2.4,z+k*3.67,.11,4.8,.1);
      box(0x2a5862,x,5.96,z+k*2.19,13.58,.29,5.24,0,0,k*.49);
      box(white,x,4.65,z+k*4.37,13.52,.26,.21);
      box(iron,x+2.86*k,1.95,z-3.83,4.62,4,.31);
      for(let j=0;j<6;j++)box(0x4c9095,x+2.86*k,1.72,z-4.01+j*.68,4.2,3.33,.18);
      for(const j of [-1,1])box(cream,x+2.86*k,1.82,z-4.17,5.04,.18,.12,j*.67);
      box(0x76baba,x+6.09*k,2.52,z, .25,2,4);
      for(let i=-2;i<=2;i++)box(white,x+6.24*k,2.52,z+i,.21,2.2,.14);
      box(white,x+6.24*k,2.52,z,.21,.12,4.14);
    }
    for(let i=-6;i<=6;i++)box(0xd0995e,x+i*.91,.12,z-5.55,.87,.22,3.65);
    shadow(x,z,20,16);
  }
  boathouse(277,-131);
  // Along Main Street: inset granite curbs, gas lamps and pedestrian crossings.
  for(let x=-338;x<162;x+=2.6)for(const k of [-1,1]){
    if(Math.abs(x+230)<6 || Math.abs(x-64)<4 || Math.abs(x+86)<4)continue;
    box(0xdad0b4,x,.055,k*4.68,2.57,.126,.37);
    box(0xe3d8ba,x,.03,k*6.02,2.57,.079,2.26);
  }
  for(const x of [152,85,41,-25,-138,-287]){
    for(let i=-4;i<=4;i++)box(white,x,.051,i*.92,3.15,.015,.5);
  }
  for(let x=-308;x<164;x+=31){
    const z=-7.34;
    addCircleCol(x,z,.22);
    piece('taper',iron,x,2.13,z,.23,4.26,.23);
    piece('taper',iron,x,.45,z,.49,.91,.49);
    piece('taper',cream,x,4.61,z,.66,.92,.66,Math.PI,0,0,garland);
    piece('cone',iron,x,5.28,z,1.08,.55,1.08);
    box(0x368674,x+.52,3.15,z,.9,1.44,.078);
    box(0xffd24c,x+.52,3.15,z+.05,.45,.45,.05,.785);
    bed(x,z-.92,.71,10);
  }
  // A gravel trail runs to Lantern Pier without crossing the driveable task areas.
  const path=new THREE.CatmullRomCurve3([[168,-24],[172,-31],[191,-38],[198,-57],[213,-75],[241,-85],[259,-107],[268,-137],[277,-143],[304,-136],[324,-133]].map(([x,z])=>new THREE.Vector3(x,0,z)));
  const trail=path.getSpacedPoints(149);
  trail.slice(1).forEach((p,i)=>{
    const q=trail[i],a=Math.atan2(q.z-p.z,p.x-q.x);
    box(i%7?0xe1bd87:0xe5c08a,(p.x+q.x)/2,.021+i%2*.002,(p.z+q.z)/2,p.distanceTo(q)+.34,.024,4.1,0,a);
    for(const k of [-1,1]){
      const dx=Math.sin(a)*k,dz=Math.cos(a)*k;
      blob(pick([0xf1cc94,0xd8b994,0xc09d78]),p.x+dx*2,.041,p.z+dz*2,rnd(.27,1.1),.11,rnd(.32,.87));
      if(!(i%6))bed(p.x+dx*2.8,p.z+dz*2.8,.69,7);
    }
  });
  // The wind pump on the ridge is a navigable landmark.
  const wx=147,wz=-66;
  addRectCol(wx,wz,2.25,2.24);
  for(const i of [-1,1])for(const j of [-1,1])box(timber,wx+1.37*i,7,wz+1.37*j,.32,14.6,.32,i*.145,0,-j*.145);
  for(const y of [4,9,13.7])box(y===13.7?0xa54a2c:timber,wx,y,wz,6-y*.23,.26,6-y*.23);
  box(iron,wx,14.5,wz+1.41,.45,.45,3.1);
  flush();
  const windmill=new THREE.Group();
  for(let i=0;i<14;i++){
    const a=i*TAU/14;
    box(i%2?0xeebf71:cream,Math.sin(a)*3.55,Math.cos(a)*3.55,0,.98,2.88,.12,-a,.29);
    box(iron,Math.sin(a)*1.34,Math.cos(a)*1.34,0,.09,2.92,.1,-a);
  }
  blob(0xc64b2a,0,0,0,1.18,1.18,.79);
  flush(windmill);windmill.position.set(wx,14.5,wz+3.1);world.add(windmill);
  tile='horizon';
  for(let x=162;x<510;x+=31){
    blob(pick([0x487f92,0x479899,0x5a9d91]),x,-4,-356,rnd(110,160),rnd(47,83),95);
    blob(0x4b9c85,x,-7,-334,84,rnd(31,48),66);
  }
  tile='pond';
  for(let i=0;i<284;i++){
    const a=rnd(0,TAU), r=Math.sqrt(rnd(0,1))*62;
    box(i%3?0x96e2ee:0xc8fbfa,320+Math.cos(a)*r,-.514,-220+Math.sin(a)*r,rnd(.78,6.3),.04,.18);
  }
  tile='main';
  flush();
  const turf = new THREE.CanvasTexture(turfTile);
  turf.wrapS = turf.wrapT = THREE.RepeatWrapping;
  turf.repeat.set(36, 36);
  turf.anisotropy = 4;
  groundMat.map = turf;
  groundMat.needsUpdate = true;

  // Keep a stable population of world-space roots around the player.
  // A clump fades down to its root before its tile is ever recycled.
  const meadow = new THREE.Group();
  world.add(meadow);
  const focus = new THREE.Vector2();
  const grassMat = new THREE.MeshBasicMaterial({vertexColors:true, side:THREE.DoubleSide});
  grassMat.onBeforeCompile = shader => {
    shader.uniforms.focusPoint = {value:focus};
    shader.vertexShader = `attribute vec4 root;
      attribute float growth;
      uniform vec2 focusPoint;
    ` + shader.vertexShader.replace('#include <begin_vertex>', `
      float range = distance(root.xz, focusPoint);
      float size = (1. - smoothstep(root.w*.44, root.w, range)) * growth;
      vec3 transformed = root.xyz + position * size;
    `);
  };

  // Bake each clump into the patch when crossing a tile edge. This avoids
  // thousands of tiny instances. Only one byte per vertex changes as we mow.
  function patch(name, positions, capacity, flowers) {
    const g = new THREE.BufferGeometry(), stride = positions.length / 3;
    const count = capacity * stride;
    g.userData.verticesPerClump = stride;
    const root = new THREE.BufferAttribute(new Float32Array(count*4),4);
    const offset = new THREE.BufferAttribute(new Float32Array(count*3),3);
    const tint = new THREE.BufferAttribute(new Uint8Array(count*3),3,true);
    const growth = new THREE.BufferAttribute(new Uint8Array(count),1,true);
    for(const [key,a] of Object.entries({root,position:offset,color:tint,growth})){
      g.setAttribute(key,a);a.setUsage(THREE.DynamicDrawUsage);
    }
    const samples = new Int32Array(capacity), fields = new Array(capacity);
    const mesh = new THREE.Mesh(g,grassMat);
    mesh.name = name;
    mesh.frustumCulled = false;
    meadow.add(mesh);
    let used = 0;
    return {
      clear() {
        used = 0;
        growth.array.fill(255);
        root.needsUpdate = tint.needsUpdate = offset.needsUpdate = true;
      },
      put(x,y,z,range,dx,dz,color,cuts) {
        const i=used++, h=Math.hypot(dx,dz);
        for(let k=0;k<stride;k++){
          const n=i*stride+k, u=positions[3*k], v=positions[3*k+1], w=positions[3*k+2];
          root.setXYZW(n,x,y,z,range);
          offset.setXYZ(n,u*dx-w*dz,v*h,u*dz+w*dx);
          const s=255*(.86+.54*v);
          tint.setXYZ(n,Math.min(255,color.r*s),Math.min(255,color.g*s),Math.min(255,color.b*s));
        }
        fields[i] = cuts?.depth;
        if (cuts) samples[i] = Math.floor((z-cuts.zone.minZ)*cuts.scale)*cuts.cols +
                               Math.floor((x-cuts.zone.minX)*cuts.scale);
      },
      trim() {
        for(let i=0;i<used;i++)if(fields[i]){
          const depth=fields[i][samples[i]];
          const height=flowers?Math.max(0,255-depth*1.8):255-depth*.77;
          growth.array.fill(height,i*stride,(i+1)*stride);
        }
        g.setDrawRange(0,used*stride);
        growth.needsUpdate = true;
      }
    };
  }
  const blades = patch('Meadow tufts',[
    -.18,0,.08, .12,0,.01, .31,1,0,
    -.28,0,-.04, -.12,0,.15, -.62,.76,.11,
    .17,0,-.13, .32,0,.1, .57,.68,-.12
  ],9000,false);
  const daisy = [];
  for(let i=0;i<5;i++){
    const dx = Math.cos(i*TAU/5)*.30, dz = Math.sin(i*TAU/5)*.30;
    daisy.push(.19,.85,0, .19+dx-.45*dz,1.05,dz+.45*dx, .19+dx+.45*dz,1.05,dz-.45*dx);
  }
  const blooms = patch('Wildflowers',daisy,900,true);
  const mowable = [zoneMow,gusDemoZone,priyaDemoZone];
  let lastPatch = '', lastTrim = -1;
  function grass(x,z,title) {
    focus.set(x,z);
    const tx=Math.floor(x/5),tz=Math.floor(z/5);
    const key=[tx,tz,title,seasonName].join('/');
    const version=zoneMow.cuts.tex.version+gusDemoZone.cuts.tex.version+priyaDemoZone.cuts.tex.version;
    if (key!==lastPatch) rebuild(tx,tz);
    if (key!==lastPatch || lastTrim!==version) {
      blades.trim();
      blooms.trim();
      lastTrim = version;
    }
    lastPatch=key;
  }
  function rebuild(tx,tz) {
    const hues=(seasonName==='autumn'?[0xb79141,0xe6b34b,0x918533]:[0x77a742,0x91bc4a,0x70a345,0xb1d857]).map(ccol);
    const petals=[white,0xffcb21,0xfff7c8,0xff8f36].map(ccol);
    blades.clear();
    blooms.clear();
    const previousSeed = seed;
    // Always generate the same prefix of each tile's sequence. Each band
    // fits inside the previous one's buffer (8,754 clumps total).
    for (let a=tx-8; a<=tx+8; a++) for (let b=tz-8; b<=tz+8; b++) {
      const near = Math.hypot(Math.max(0,Math.abs(a-tx)-1),Math.max(0,Math.abs(b-tz)-1))*5;
      const count = near<14 ? 118 : near<25 ? 33 : near<40 ? 9 : 0;
      seed=(Math.imul(a,39723)^Math.imul(b,83917))>>>0;
      for (let j=0; j<count; j++) {
        const x=(a+rnd())*5,z=(b+rnd())*5;
        if(Math.abs(z)<7.1&&x<168 || Math.hypot(x-180,z)<15.5 || Math.abs(x+230)<4.5&&z>-162&&z<0 ||
           Math.hypot(x-320,z+220)<73 || LanternPier.covers(x,z,.18) || Math.abs(x-196)<7&&z>-27&&z<-16 ||
           Math.abs(x-321)<4.25&&Math.abs(z+141)<2.55 ||
           Math.abs(x-125)<6.45&&z>-40.5&&z<-29.2 ||
           z>-46&&z<46&&(Math.abs(x-64.5)<2.6 || x<-82&&x>-89&&z>=0 || x>165&&x<172&&z<0) ||
           z>12&&z<125&&x>-160&&x<0&&!zoneLeaf.contains(x,z) || z<-28&&x>166&&x<332&&trail.some(p=>Math.abs(x-p.x)<2.35&&Math.abs(z-p.z)<2.35))continue;
        const lawn=zoneLeaf.contains(x,z) ? zoneLeaf : mowable.find(q=>x>q.minX&&x<q.maxX&&z>q.minZ&&z<q.maxZ);
        if(lawn&&!lawn.maskFn(x,z))continue;
        const manicured = !lawn && Math.abs(x-priyaLawn.position.x)<55 && Math.abs(z-priyaLawn.position.z)<50;
        const y=groundH(x,z)+(lawn ? .087 : manicured ? .077 : -.005);
        const range=(j<9?40:j<33?25:14)*rnd(.83,1);
        const h=rnd(.10,.24)*(lawn===zoneLeaf ? .46 : manicured ? .24 : 1);
        const angle=rnd(0,TAU), dx=h*Math.cos(angle), dz=h*Math.sin(angle);
        blades.put(x,y,z,range,dx,dz,pick(hues),lawn?.cuts);
        if(lawn!==zoneLeaf && !manicured && j%23===4) blooms.put(x,y,z,range,dx,dz,pick(petals),lawn?.cuts);
      }
    }
    seed = previousSeed;
  }
  // Independent foreground daisies on the cover lawn.
  tile='320,-141,40';
  for(let i=0;i<84;i++){
    const x=rnd(312,328),z=rnd(-145,-136.4);
    if(Math.abs(x-321)<4.3&&Math.abs(z+141)<2.89)continue;
    const h=rnd(.15,.45), c=pick([white,0xffcd26,white,0xff7355]);
    box(0x52914a,x,h/2,z,.034,h,.032);
    for(let j=0;j<6;j++){
      const a=j*TAU/6;
      piece('leaf',c,x+.086*Math.cos(a),h,z+.086*Math.sin(a),.17,.102,.17);
    }
    piece('leaf',0xffb728,x,h+.04,z,.14,.108,.14);
  }
  flush();
  const fill=new THREE.DirectionalLight(ccol(0xe2f4ff),.38);
  fill.position.set(-2,4,-5);scene.add(fill);
  const contact=new THREE.Mesh(new THREE.PlaneGeometry(7.63,4.22,8,4),shade);
  contact.scale.setScalar(WORLD_RIG_SCALE);
  const footprint=contact.geometry.attributes.position;
  world.add(contact);
  function frame(lens,t,title=false){
    const x=title?320:robotState.x,z=title?-141:robotState.z;
    contact.visible=!title&&robot.visible;
    if(!title){
      const h=robotState.heading;
      const y=(zoneMow.contains(x,z)||zoneLeaf.contains(x,z)) ? .13 : .046;
      const c=Math.cos(h), sn=Math.sin(h), scale=WORLD_RIG_SCALE;
      const cx=x+c*.79*scale, cz=z-sn*.79*scale, base=LanternPier.surface(cx,cz);
      contact.position.set(cx,base+y,cz);
      contact.rotation.set(-Math.PI/2,h,0,'YXZ');
      // Drape the soft contact shadow over the hillside independently of
      // the chassis, including when one end has already crested the hill.
      const uneven = base!==0 || LanternPier.covers(cx,cz,3) || z>90 && z<127 || Math.hypot(cx,cz)>415;
      if (uneven || contact.userData.bent) {
        for(let i=0;i<footprint.count;i++) {
          const u=footprint.getX(i)*scale, v=-footprint.getY(i)*scale;
          footprint.setZ(i,(LanternPier.surface(cx+c*u+sn*v,cz-sn*u+c*v)-base)/scale);
        }
        footprint.needsUpdate=true;
        contact.userData.bent=uneven;
      }
    }
    const wide=!title&&cam.dist>155;
    for(const {m,x:tx,z:tz,r} of tiles)m.visible=!wide&&Math.hypot(x-tx,z-tz)<r;
    insects(REDUCED?0:t);
    if(!REDUCED)windmill.rotation.z=t*.31;
    glowing.emissive.copy(winMat.emissive);glowing.emissiveIntensity=winMat.emissiveIntensity;
    garland.emissiveIntensity=.15+porchLightMat.emissiveIntensity;
    fill.intensity=Math.min(.42,sun.intensity*.38);
    meadow.visible=!wide && seasonName!=='winter' && seasonName!=='sunrise';
    if(meadow.visible)grass(x,z,title);
    grassMat.color.setScalar(Math.min(.98,sun.intensity*.64+.14));
  }
  // A flock banks across the drive, with each bird a little behind the leader.
  // A single instanced draw carries both wings, the chest, tail and bill.
  const flock=new THREE.InstancedMesh(geo.leaf, basic, 5*5);
  flock.name='Creek swallows';flock.frustumCulled=false;
  flock.visible=false;world.add(flock);
  for(let i=0;i<5;i++){
    [0x173851,0x173851,0xf3cf9b,0x274159,0xe88b38].forEach((c,j)=>flock.setColorAt(i*5+j,ccol(c)));
  }
  const swarm=new THREE.InstancedMesh(geo.leaf,garland,36);
  swarm.name='Pollinators and fireflies';swarm.frustumCulled=false;world.add(swarm);
  const gardens=[[186,-30],[211,-48],[97,-27],[171,-34],[264,-147],[284,-144],[325,-144],[34,35],[84,58]];
  function insects(t){
    const night=(window.TIME?.hour??10)>=19 || window.TIME?.hour<6;
    swarm.visible=seasonName==='summer' || seasonName==='autumn';
    if(!swarm.visible)return;
    for(let i=0;i<36;i++){
      const [x,z]=gardens[i%gardens.length],a=t*.9+i*23.6;
      const r=1+.7*Math.sin(a);
      scratch.position.set(x+Math.sin(a)*r,1.13+.33*Math.sin(a*1.82)+.09*Math.cos(a*6),z+Math.cos(a*1.4)*1.35);
      scratch.rotation.set(0,a,i*.49);
      scratch.scale.set(.116,.067,.071).multiplyScalar(night ? .88+.43*Math.cos(a*4) : 1);
      scratch.updateMatrix();swarm.setMatrixAt(i,scratch.matrix);
      swarm.setColorAt(i,ccol(night?0xfffb97:i%3?0xffb424:0xfff9ca));
    }
    swarm.instanceMatrix.needsUpdate=swarm.instanceColor.needsUpdate=true;
  }
  let outing=0,untilSong=8,flyTime=-1,visiting=false;
  function wildlife(dt,t){
    Wildlife.tick(dt,t);
    const hour=window.TIME?.hour??9;
    const roam=phase==='roam'||phase==='done-all';
    const daylight=hour>=5&&hour<20;
    const grazing=roam && !mission && (hour>=5&&hour<9 || hour>=17&&hour<20);
    // The herd browses at the edge of the grove at either end of the day.
    // A visit never interrupts the separate Henderson encounter.
    if(grazing && deerT<0){
      const x=hour<9?154:231,z=hour<9?-53:-72;
      deerGroup.visible=visiting=true;
      deerGroup.position.set(x+Math.sin(t*.13)*4,0,z+Math.sin(t*.08)*2);
      const vx=.52*Math.cos(t*.13),vz=.16*Math.cos(t*.08);
      deerGroup.rotation.y=0;
      deerGroup.children.forEach((d,i)=>{
        d.position.y=0;
        d.rotation.y=Math.atan2(vx,vz);
        Critters.animate(d,t+i,Math.hypot(vx,vz));
      });
      Wildlife.spot('deer',deerGroup.position.x,deerGroup.position.z,hour<9?'Windmill Ridge':'Lantern Trail');
    } else if(visiting){
      visiting=false;if(deerT<0)deerGroup.visible=false;
    }
    if(!roam || uiLock || batReturn || flight || earthMode || nw.phase!=='off'){
      flock.visible=false;flyTime=-1;return;
    }
    if(Math.abs(robotState.speed)>.45)outing+=Math.abs(robotState.speed)*dt;
    untilSong-=dt;
    if(untilSong<=0 && outing>12){
      outing=0;untilSong=rnd(13,22);
      const angle=robotState.heading, offset=rnd(11,17);
      flock.position.set(robotState.x+Math.cos(angle)*offset,robot.position.y,robotState.z-Math.sin(angle)*offset);
      flock.rotation.y=angle+(rnd()<.5?1:-1)*Math.PI*.5;
      const lake=Math.hypot(robotState.x-320,robotState.z+220)<143;
      sfx(!daylight?'owl':lake?'gull':'swallow');
      if(daylight&&!REDUCED)flyTime=0;
    }
    flock.visible=flyTime>=0;
    if(!flock.visible)return;
    flyTime+=dt;
    for(let i=0;i<5;i++){
      const u=flyTime-i*.13;
      const x=-14+u*7,y=2.8+Math.max(0,u)*1.9+Math.sin(u*3)*.26,z=(i%2?1:-1)*i*.8;
      const part=(j,px,py,pz,w,h,d,a)=>{
        scratch.position.set(px,py,pz);
        scratch.scale.set(w,h,d);
        scratch.rotation.set(a,0,.22);
        scratch.updateMatrix();flock.setMatrixAt(i*5+j,scratch.matrix);
      };
      for(const k of [-1,1]){
        const beat=Math.sin(u*13)*.74;
        part(k===-1?0:1,x,y+.29*Math.sin(beat),z+k*.25*Math.cos(beat),.28,.08,.68,-k*beat);
      }
      part(2,x,y,z,.64,.23,.24,0);part(3,x-.28,y-.05,z,.49,.084,.22,0);
      part(4,x+.3,y+.07,z,.18,.079,.08,0);
    }
    flock.instanceMatrix.needsUpdate=true;
    if(flyTime>6)flyTime=-1;
  }
  // The eye slides in along its horizontal bearing. The former 20-point
  // ray marched a whole step at a time and snapped to a fixed roof height.
  let boom = 1;
  function sightLimit(target,dx,dy,dz,eye) {
    const reach=Math.hypot(dx,dz);
    if (reach<.01) return 1;
    const margin=5; // Look ahead by about half a second at driving speed.
    let limit=1;
    for (const r of colliders.rects) {
      const bounds=r.local || r;
      if (bounds.hw<2.1 || bounds.hz<2.1) continue;
      const x=target.x-r.x, z=target.z-r.z;
      if (Math.abs(x)>Math.abs(dx)+r.hw+margin+.2 || Math.abs(z)>Math.abs(dz)+r.hz+margin+.2) continue;
      const c=r.local?.c ?? 1, s=r.local?.sn ?? 0;
      const ax=c*x-s*z, az=s*x+c*z, w=bounds.hw+.2, d=bounds.hz+.2;
      const ux=(c*dx-s*dz)/reach, uz=(s*dx+c*dz)/reach;
      const sx=Math.abs(ax)-w, sz=Math.abs(az)-d;
      const roof=groundH(r.x,r.z)+8.9;
      if (target.y>=roof) continue;
      // A legacy save can start inside a newly solid building.
      if (eye && sx<=0 && sz<=0) eye.y=Math.max(eye.y,roof);
      // Test the sight segment below the roof on the box axes and on
      // the segment normal. A positive gap gives room to ease around an
      // approaching corner before the line actually crosses the wall.
      const below=dy>0 ? Math.min(1,(roof-target.y)/dy) : 1;
      const bx=ax+ux*reach*below, bz=az+uz*reach*below;
      const gap=Math.max(Math.min(ax,bx)-w, -Math.max(ax,bx)-w,
        Math.min(az,bz)-d, -Math.max(az,bz)-d,
        Math.abs(ax*uz-az*ux)-w*Math.abs(uz)-d*Math.abs(ux));
      if (gap>=margin) continue;
      // The later of the two wall crossings is the first point inside.
      // Blend closing speed toward 1 to anticipate grazing a corner.
      // This can only shorten the boom compared with the exact hit.
      const vx=.5-.5*Math.sign(ax)*ux, vz=.5-.5*Math.sign(az)*uz;
      const entry=Math.max(sx/Math.max(.05,vx), sz/Math.max(.05,vz), .12);
      limit=Math.min(limit,lerp(entry/reach,1,sm01(gap/margin)));
    }
    return limit;
  }
  function clearSight(eye,target,dt,shot) {
    const dx=eye.x-target.x, dz=eye.z-target.z, dy=eye.y-target.y;
    if (shot) {
      // Solve at the landing point. A house under the middle of a
      // flyover must not pull the eye down to street level.
      const {yaw,pitch,dist,target:landing}=shot.to;
      const span=dist*Math.cos(pitch);
      const end=sightLimit(landing,span*Math.cos(yaw),dist*Math.sin(pitch),span*Math.sin(yaw));
      shot.from.boom ??= boom;
      boom=lerp(shot.from.boom,end,sm01(shot.t));
    } else {
      // Never lag into a solid wall. Ease back as the line clears.
      const limit=sightLimit(target,dx,dy,dz,eye);
      boom=Math.min(limit,lerp(boom,limit,1-Math.exp(-6*dt)));
    }
    if (boom<.9999) {
      eye.x=target.x+dx*boom;
      eye.z=target.z+dz*boom;
      const framing=dy+Math.max(0,5.2-dy)*(1-boom);
      eye.y=Math.max(eye.y,groundH(eye.x,eye.z)+1.6,target.y+framing);
    }
  }
  return {frame,trail,clearSight,wildlife};
})();
