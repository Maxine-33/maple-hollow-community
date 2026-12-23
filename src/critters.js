// Blender exports rigid skin weights on the rest pose. Each animal is one draw.
// All coats of the same species share the geometry except for the color array.
window.Critters = (() => {
  'use strict';
  const {models, coats} = WILDLIFE_KIT;
  const bodies = new Map(), costumes = new Map(), portraits = new Map();
  const moving = matchMedia('(prefers-reduced-motion: reduce)');
  const fur = new THREE.MeshStandardMaterial({skinning:true, vertexColors:true, roughness:.86});
  const distantFur = new THREE.MeshLambertMaterial({vertexColors:true});

  // Horizontal reach of the Blender models, including the snout and tail.
  // Both coats of a species use the same clearance when walking and driving.
  const radii = {cat:.55, dog:.8, rabbit:.45, raccoon:.9, deer:.95, fox:1.1};
  const radius = id => id==='snowOwl' ? .36 : radii[coats[id][0]];

  function walk(p, dx, dz, speed, dt, r) {
    if (dt <= 0) return 0;
    const rx = p.x - robotState.x, rz = p.z - robotState.z;
    const near = Math.hypot(rx, rz) < 5;
    const clearance = near ? rigClearance(p.x, p.z) : Infinity;
    if (clearance < r - .001) {
      // A restored checkpoint can put a parked vehicle over a roaming pet.
      // Walk out on the nearest side without displacing the vehicle.
      const sx = Math.sin(robotState.heading), sz = Math.cos(robotState.heading);
      const side = rx * sx + rz * sz < 0 ? -1 : 1;
      dx = side * sx; dz = side * sz;
      speed = 1.8;
    } else if (!speed) return 0;
    const d = Math.hypot(dx, dz);
    if (!d) return 0;
    const step = Math.min(d, speed * dt);
    const x = p.x + dx * step / d, z = p.z + dz * step / d;
    if (near && rigClearance(x, z) < Math.min(r, clearance) - 1e-6) return 0;
    p.x = x; p.z = z;
    return step / dt;
  }

  function decode(name) {
    if (bodies.has(name)) return bodies.get(name);
    const {vertices, data, bones, simpleCount} = models[name];
    const bytes = Uint8Array.from(atob(data), c => c.charCodeAt(0));
    const view = new DataView(bytes.buffer);
    const pos = new Float32Array(vertices * 3);
    const indices = new Uint8Array(vertices * 4);
    const weights = new Float32Array(vertices * 4);
    const slots = new Uint8Array(vertices);
    for (let i=0; i<vertices; i++) {
      for (let j=0; j<3; j++) pos[3*i+j] = view.getInt16(8*i+j*2, true)/16384;
      slots[i] = bytes[8*i+6];
      indices[4*i] = bytes[8*i+7];
      weights[4*i] = 1;
    }
    // Adjacent triangles in each strip reference neighboring vertices.
    const faces = [];
    let v=0;
    for (let i=vertices*8; i<bytes.length; i++) {
      const step = bytes[i];
      v = step===255 ? view.getUint16(++i,true) : v+step-127;
      if (step===255) ++i;
      faces.push(v);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setIndex(faces);
    geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geometry.setAttribute('skinIndex', new THREE.BufferAttribute(indices, 4));
    geometry.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4));
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    geometry.boundingSphere.radius *= 1.17;
    const body = {geometry, slots, bones, simpleCount};
    bodies.set(name,body);
    return body;
  }

  // The pier owl is built directly in its resting pose. Batch the plumage,
  // face disks and talons into the same one-draw rig used by the other animals.
  function makeOwl() {
    const bones = [
      ['body',-1,0,.37,0], ['head',0,0,.60,.03], ['eyes',1,0,.725,.293],
      ['wingL',0,-.21,.57,0], ['wingR',0,.21,.57,0]
    ];
    const pos=[], color=[], faces=[], joints=[], weights=[];
    const shapes=[8,12,18].map(n=>new THREE.SphereGeometry(1,n,n/2));
    const v=new THREE.Vector3(), q=new THREE.Euler();
    function oval(bone,hex,x,y,z,w,h,d,roll=0,pitch=0,detail=0) {
      const g=shapes[detail], base=pos.length/3, rgb=ccol(hex).toArray();
      q.set(pitch,0,roll);
      for (let i=0;i<g.attributes.position.count;i++) {
        v.fromBufferAttribute(g.attributes.position,i);
        v.set(v.x*w,v.y*h,v.z*d).applyEuler(q);
        pos.push(x+v.x,y+v.y,z+v.z);
        color.push(...rgb);
        joints.push(bone,0,0,0); weights.push(1,0,0,0);
      }
      for(const i of g.index.array) faces.push(base+i);
    }
    const white=0xfffdf0, frost=0xd3e5ef, bar=0x52637b, ink=0x1c2538;
    oval(0,frost,0,.36,0,.274,.335,.242,0,0,2);
    oval(0,white,0,.365,.075,.25,.28,.20,0,0,2);
    oval(0,0xb0c6d9,0,.21,-.215,.156,.07,.206,0,-.48,1);
    oval(1,frost,0,.735,.04,.334,.287,.279,0,0,2);
    for(const s of [-1,1]) {
      oval(1,white,.129*s,.733,.21,.196,.205,.135,-.25*s,0,2);
      oval(2,ink,.131*s,.725,.324,.093,.099,.032,0,0,2);
      oval(2,0xffb831,.131*s,.725,.34,.081,.083,.03,0,0,2);
      oval(2,ink,.124*s,.727,.358,.062,.071,.022,0,0,2);
      oval(0,white,.106*s,.094,0,.079,.10,.078);
      oval(s<0?3:4,0xb2c8de,s*.243,.39,-.042,.094,.245,.185,s*.08,.47,1);
    }
    oval(1,ink,0,.658,.342,.041,.047,.043,0,.58,1);
    oval(1,ink,0,.62,.348,.022,.034,.024,0,.58,1);
    const simpleCount=faces.length;
    for(const s of [-1,1]) {
      const wing=s<0?3:4;
      // Overlapping flight feathers fan out from the wrist on each stroke.
      for(let i=0;i<5;i++) {
        const y=.30-i*.012,z=.068-i*.074;
        oval(wing,i%2?0xe5f0f9:white,s*(.305-i*.009),y,z,.051,.186,.074,s*.042,.25+i*.12,1);
        oval(wing,bar,s*(.35-i*.009),y-.039,z-.025,.012,.021,.04,0,.34);
      }
      oval(wing,frost,.31*s,.443,0,.055,.139,.131,0,.27,1);
      for(let i=0;i<3;i++) {
        oval(wing,bar,.358*s,.417,.07-i*.069,.014,.018,.022);
        oval(1,0x8096a9,(.042+.066*i)*s,.967-.019*i,.151,.022,.014,.046,0,-.3);
        const x=(.103+(i-1)*.048)*s;
        oval(0,0xd99139,x,.031,.049,.023,.031,.086);
        oval(0,ink,x,.022,.119,.018,.016,.032,0,.38);
      }
      oval(1,white,.127*s,.848,.303,.122,.035,.042,-.04*s,0,1);
      oval(2,0xffffff,.124*s-.019,.753,.377,.021,.023,.01);
      oval(2,white,.124*s+.021,.704,.379,.008,.008,.006);
      for(let i=0;i<3;i++) {
        const x=i===1?.105:.061;
        oval(0,0x8295aa,x*s,.43-.074*i,i===1?.253:.261,.044,.014,.011,s*.26);
      }
    }
    const g=new THREE.BufferGeometry();
    g.setIndex(faces);
    g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(color,3));
    g.setAttribute('skinIndex',new THREE.Uint8BufferAttribute(joints,4));
    g.setAttribute('skinWeight',new THREE.Float32BufferAttribute(weights,4));
    g.computeVertexNormals(); g.computeBoundingSphere();
    g.boundingSphere.radius=1.45;
    const far=new THREE.BufferGeometry();
    far.setIndex(g.index);
    for(const [k,a] of Object.entries(g.attributes)) far.setAttribute(k,a);
    far.setDrawRange(0,simpleCount);
    return {name:'snowOwl',bones,near:g,far};
  }

  function coat(id) {
    if (costumes.has(id)) return costumes.get(id);
    if(id==='snowOwl') {
      const owl=makeOwl();
      costumes.set(id,owl);
      return owl;
    }
    const [name, colors] = coats[id];
    const {geometry, slots, bones, simpleCount} = decode(name);
    const palette = colors.map(hex => new THREE.Color(parseInt(hex,16)).convertSRGBToLinear().toArray());
    const rgb = new Float32Array(slots.length*3);
    for (let i=0; i<slots.length; i++) rgb.set(palette[slots[i]],3*i);
    const attribute = new THREE.BufferAttribute(rgb,3);
    function shade(count) {
      const g = new THREE.BufferGeometry();
      g.setIndex(geometry.index);
      for (const [k,v] of Object.entries(geometry.attributes)) g.setAttribute(k,v);
      g.setAttribute('color',attribute);
      g.boundingSphere = geometry.boundingSphere;
      g.setDrawRange(0,count);
      return g;
    }
    const style = {name, bones, near:shade(geometry.index.count), far:shade(simpleCount)};
    costumes.set(id, style);
    return style;
  }

  function create(id) {
    const style = coat(id);
    const root = new THREE.LOD();
    root.name = id;
    const animal = new THREE.SkinnedMesh(style.near,fur);
    animal.castShadow = animal.frustumCulled = true;
    const joints = {}, rig = [];
    for (const [joint,parent,x,y,z] of style.bones) {
      const bone = new THREE.Bone();
      bone.name = joint;
      const origin = style.bones[parent];
      bone.position.set(x,y,z);
      if (origin) bone.position.sub(new THREE.Vector3(...origin.slice(2)));
      (rig[parent] || animal).add(bone);
      rig.push(bone);
      joints[joint] = bone;
    }
    animal.bind(new THREE.Skeleton(rig));
    const far = new THREE.Mesh(style.far,distantFur);
    far.visible = false;
    root.addLevel(animal,0);
    root.addLevel(far,style.name==='deer' || style.name==='snowOwl' ? 43 : 31);
    root.userData.critter = {
      name:style.name, joints, seed:root.id*2.399963%7,
      hip:joints.body.position.y, gait:0, last:null
    };
    return root;
  }

  const reach=(p,a)=>p.y*(1-Math.cos(a))+p.z*Math.sin(a);

  // t is in seconds and speed is in world units/s. Keep the weight-bearing
  // pairs opposite one another. In a rabbit bound both back feet push at once.
  function animate(root,t,speed=0,watch=false) {
    if (!root.visible || root.getCurrentLevel()!==0) return;
    const rig = root.userData.critter;
    const {name,joints:b,hip,seed} = rig;
    const isDeer=name==='deer', hop=name==='rabbit', canine=name==='dog';
    const stride=isDeer ? .53 : .24;
    const rate=Math.abs(speed)/Math.max(.05,root.scale.y);
    const walk=Math.min(1,rate/.55);
    const dt=rig.last===null ? 0 : Math.min(.12,Math.max(0,t-rig.last));
    rig.last=t;
    rig.gait=(rig.gait + dt*Math.min(20,rate/stride*2.85+1.4))%(Math.PI*2);
    const cycle=rig.gait;
    const idle=moving.matches ? 0 : t+seed;
    const breathe=moving.matches ? 0 : Math.sin(idle*2.55);
    const blink=(idle%(3.4+.17*seed))-.4;
    b.eyes.scale.y=moving.matches ? 1 : Math.min(1,.045+blink*blink*153);
    if (name==='snowOwl') {
      // Flight uses a 0–1 extension envelope. Fold the leading edge first
      // as the feet meet the lantern cap, then resume scanning the water.
      const flying=moving.matches ? 0 : speed;
      const beat=flying*Math.sin(t*16);
      b.wingR.rotation.z=1.54*flying+.50*beat;
      b.wingL.rotation.z=-b.wingR.rotation.z;
      b.wingL.scale.y=b.wingR.scale.y=1+.75*flying;
      b.body.rotation.x=.73*flying;
      b.head.rotation.x=-.59*flying+(watch ? .23 : 0)+.04*breathe;
      b.head.rotation.z=.19*Math.sin(idle*1.45)*(1-flying);
      b.head.rotation.y=(watch ? .13 : 1.05)*Math.tanh(2*Math.sin(idle*.91))*(1-flying);
      return;
    }
    const airborne=hop ? Math.max(0,Math.sin(cycle))*walk : 0;
    b.body.position.y=hip+.004*breathe+airborne*.095;
    b.body.rotation.x=hop ? .13*Math.cos(cycle)*walk : .018*walk*Math.cos(cycle*2);
    b.head.rotation.y=moving.matches ? 0 : .22*Math.sin(idle*.96)*(1-.78*walk);
    b.head.rotation.x=.041*breathe+.045*walk*Math.sin(cycle*2);
    b.head.rotation.z=.033*Math.sin(idle*1.91);
    b.tail.rotation.y=Math.sin(idle*(canine ? 9 : 3)+cycle)*((canine ? .51 : .2)+.15*walk);
    b.tail.rotation.x=.135*Math.sin(idle*3.1+cycle);
    if (b.tip) b.tip.rotation.z=(name==='cat' ? .30 : .115)*Math.sin(idle*3.2+cycle);
    // A dog offers a paw. The market cat washes a cheek. The weight-bearing
    // feet stay planted and the driver's collision envelope is unchanged.
    const rest=moving.matches ? 0 : 1-walk;
    const sniff=rest*Math.max(0,Math.sin(idle*1.16))**3;
    if (rest) {
      if (canine) {
        b.head.rotation.z+=.28*rest*Math.tanh(3*Math.sin(idle*1.2));
        b.tail.rotation.y*=1+.32*sniff;
      } else if(name==='cat') {
        b.eyes.scale.y*=1-.91*sniff;
        b.tip.rotation.z+=.52*rest*Math.sin(idle*2.14);
        b.head.rotation.x+=.44*sniff;
        b.head.rotation.y+=.22*sniff;
      } else if(hop) {
        b.head.rotation.x+=.31*sniff+.048*rest*Math.sin(idle*17);
      } else if(isDeer) {
        b.head.rotation.x+=.48*sniff;
      } else if(name==='fox') {
        b.head.rotation.z-=.27*sniff;
        b.tail.rotation.y+=.36*rest*Math.sin(idle*1.36);
      } else if(name==='raccoon') {
        b.head.rotation.x+=.35*sniff;
        b.head.rotation.y+=.30*sniff*Math.sin(idle*7);
      }
    }
    for (const side of ['L','R']) {
      const s=side==='L'?-1:1;
      const twitch=moving.matches ? 0 : Math.pow(Math.max(0,Math.cos(idle*1.47+s)),26);
      b['ear'+side].rotation.z=-s*(.21*twitch+.027*breathe);
      if (hop) b['ear'+side].rotation.x=-.34*airborne-(s<0 ? .34*sniff : 0);
      for (const limb of ['fore','hind']) {
        const rear=limb==='hind';
        const phase=hop ? cycle+(rear ? Math.PI : .52) : cycle+((s<0)!==rear ? Math.PI : 0);
        const hipBone=b[limb+side], lower=b[limb+'Lower'+side];
        const paw=b[limb+'Paw'+side];
        const lift=walk*Math.max(0,-Math.sin(phase));
        // Flex the knee on the forward swing. Counter-rotate at the ankle
        // and compensate at the hip to plant the other foot on the turf.
        const bend=(rear ? .39 : -.45)*lift;
        const angle=-(hop ? .28 : .4)*walk*Math.cos(phase)-bend*.48;
        const pitch=b.body.rotation.x;
        hipBone.rotation.x=angle;
        lower.rotation.x=bend;
        paw.rotation.x=-pitch-angle-bend+.13*lift;
        hipBone.position.y=(reach(lower.position,pitch+angle)+reach(paw.position,pitch+angle+bend)
          + hipBone.position.z*Math.sin(pitch) + (isDeer ? .089 : .038)*lift-.004*breathe) / Math.cos(pitch);
        if (!rear && s>0 && sniff>0 && (canine || name==='cat')) {
          hipBone.rotation.x-=sniff*(canine ? 1.04 : 1.29);
          lower.rotation.x-=sniff*(canine ? .06 : .75);
          paw.rotation.x+=sniff*(canine ? 1.26 : 1.12);
        }
      }
    }
  }

  let studio;
  function portrait(id) {
    if (portraits.has(id)) return portraits.get(id);
    if (!studio) {
      let renderer;
      try {
        renderer=new THREE.WebGLRenderer({alpha:true, antialias:true});
      } catch (_) { return ''; }
      renderer.setSize(512,512,false);
      renderer.outputEncoding=THREE.sRGBEncoding;
      const scene=new THREE.Scene();
      const camera=new THREE.OrthographicCamera(-1,1,1,-1,.1,20);
      const key=new THREE.DirectionalLight(0xfff5e3,.96);
      const rim=new THREE.DirectionalLight(0xffe9c6,.84);
      key.position.set(-3,5,4);
      rim.position.set(2,4,-4);
      scene.add(new THREE.HemisphereLight(0xe1eeff,0xffdfd2,.66),key,rim);
      studio={renderer,scene,camera};
    }
    const {renderer,scene,camera}=studio;
    const actor=create(id);
    const {joints,name}=actor.userData.critter;
    const facing=({deer:.68,rabbit:.54,fox:.62,raccoon:.59,snowOwl:.34})[name] || .76;
    joints.head.rotation.y=facing*.5;
    joints.head.rotation.z=name==='snowOwl' ? -.15 : -.06;
    scene.add(actor);
    camera.position.set(6*Math.sin(facing),1.22,6*Math.cos(facing));
    camera.lookAt(0,0,0);
    camera.updateMatrixWorld(true);
    actor.updateMatrixWorld(true);
    const mesh=actor.children[0];
    const bounds=new THREE.Box3();
    const p = new THREE.Vector3();
    for (let i=0; i<mesh.geometry.attributes.position.count; i++) {
      mesh.boneTransform(i,p);
      bounds.expandByPoint(p.applyMatrix4(camera.matrixWorldInverse));
    }
    const center=bounds.getCenter(p);
    const span=Math.max(bounds.max.x-bounds.min.x,bounds.max.y-bounds.min.y)*.545;
    Object.assign(camera,{left:center.x-span,right:center.x+span,top:center.y+span,bottom:center.y-span});
    camera.updateProjectionMatrix();
    renderer.render(scene,camera);
    const result=renderer.domElement.toDataURL('image/png');
    scene.remove(actor);
    mesh.skeleton.dispose();
    portraits.set(id,result);
    return result;
  }
  return {create,animate,portrait,radius,walk};
})();
