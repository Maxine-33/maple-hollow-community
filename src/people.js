/* Residents. The mesh stores positions relative to natural joints.
   Each joint is a single draw with baked colors. All instances of a look
   share geometry and material but have their own pose and blink cycle. */
window.People = (() => {
  'use strict';
  const {palette, looks, pieces} = PEOPLE_KIT;
  const shirtRoles = new Map(Object.entries(looks).map(([k,l]) => [parseInt(l.shirt,16),k]));
  const decoded = new Map(), outfits = new Map(), portraits = new Map(), live = new Set();
  const mat = stdMat(0xffffff, {roughness:.81, metalness:0, vertexColors:true});
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  function decode(name) {
    if (decoded.has(name)) return decoded.get(name);
    const [n,b64] = pieces[name];
    const bytes = Uint8Array.from(atob(b64), ch=>ch.charCodeAt(0));
    const view = new DataView(bytes.buffer);
    const pos = new Float32Array(3*n), normals = new Int8Array(3*n);
    const dyes = new Uint8Array(n), index = new Uint16Array((bytes.length - 10*n)/2);
    for (let i=0; i<n; i++) {
      // xyz in 1/12288 m, packed signed unit normal, palette slot.
      for (let j=0; j<3; j++) {
        pos[i*3+j] = view.getInt16(10*i+2*j,true)/12288;
        normals[i*3+j] = view.getInt8(10*i+6+j);
      }
      dyes[i] = bytes[10*i+9];
    }
    for (let i=0; i<index.length; i++) index[i] = view.getUint16(n*10+i*2,true);
    const part = {n,pos,normals,dyes,index};
    decoded.set(name,part);
    return part;
  }

  function colors(style) {
    const dyes = {};
    for (const [k,v] of Object.entries(palette)) dyes[k] = new THREE.Color(parseInt(v,16));
    for (const [k,v] of Object.entries(style)) dyes[k] = new THREE.Color(v);
    // Preserve definition in silver hair under the summer directional light.
    if (dyes.hair.g > .76) dyes.hair.multiplyScalar(.92);
    for (const [k,base,color,f] of [
      ['rose','skin',0xdb503a,.34], ['skinShade','skin',0x673729,.31],
      ['nose','skin',0xe65322,.22], ['seam','cloth',0x16273c,.4],
      ['cuff','cloth',0xffefd2,.38], ['hem','denim',0xbcdaeb,.21],
      ['brow','hair',0x24171d,.38], ['hilite','hair',0xefc687,.22]
    ]) dyes[k] = dyes[base].clone().lerp(new THREE.Color(color),f);
    return Object.keys(palette).map(k=>dyes[k].convertSRGBToLinear().toArray());
  }

  function merge(dyes, parts) {
    let n=0,m=0;
    const data = parts.map(p=>{
      const [name,x=0,y=0,z=0] = Array.isArray(p) ? p : [p];
      const d = decode(name);
      n+=d.n; m+=d.index.length;
      return {d,x,y,z};
    });
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(n*3), norm = new Int8Array(n*3), rgb = new Float32Array(n*3), idx = new Uint16Array(m);
    let a=0,b=0;
    for (const {d,x,y,z} of data) {
      norm.set(d.normals,a*3);
      for (let i=0;i<d.n;i++) {
        const j=(a+i)*3;
        pos[j]=d.pos[i*3]+x;
        pos[j+1]=d.pos[i*3+1]+y;
        pos[j+2]=d.pos[i*3+2]+z;
        rgb.set(dyes[d.dyes[i]],j);
      }
      for (let i=0;i<d.index.length;i++) idx[b++]=a+d.index[i];
      a+=d.n;
    }
    geo.setAttribute('position',new THREE.BufferAttribute(pos,3));
    geo.setAttribute('normal',new THREE.BufferAttribute(norm,3,true));
    geo.setAttribute('color',new THREE.BufferAttribute(rgb,3));
    geo.setIndex(new THREE.BufferAttribute(idx,1));
    return geo;
  }

  function outfit(cfg) {
    const role = cfg.role && looks[cfg.role] ? cfg.role :
      (cfg.wheelchair ? 'margaret' : shirtRoles.get(cfg.shirt) || 'henderson');
    const look = looks[role];
    const seated = cfg.wheelchair ?? !!look.seated;
    const style = {cloth:cfg.shirt ?? parseInt(look.shirt,16), denim:cfg.pants ?? parseInt(look.pants,16),
      skin:cfg.skin ?? parseInt(look.skin,16), hair:cfg.hair ?? parseInt(look.hair,16), trim:cfg.trim ?? parseInt(look.trim,16)};
    const key = [role,seated,...Object.values(style)].join('/');
    if (outfits.has(key)) return outfits.get(key);
    const dyes = colors(style);
    const shift = seated ? -.086 : 0;
    const body = ['coat',...look.body].map(name=>[name,0,shift,0]);
    if (seated) body.push('chair',['shoe',-.124,.132,.466],['shoe',.124,.132,.466]);

    const hats = {cap:'farCap',straw:'farStraw',ranger:'farCap',knit:'farKnit',
      bun:'farBun',braids:'farLong',bob:'farLong',beard:'farBeard'};
    const distant = ['farHead',...look.head.map(h=>hats[h]).filter(Boolean)].map(h=>[h,0,1.651+shift,0]);
    distant.push(['farBody',0,shift,0],seated?'farSeated':'farLegs');
    const suit = {
      far:merge(dyes,distant),
      key,role,shift,seated,shape:look.shape,
      head:merge(dyes,['face','baseHair','brows',...look.head]),
      eyes:merge(dyes,['eyes']), body:merge(dyes,body), arm:merge(dyes,['arm']),
      leg:seated ? null : merge(dyes,['leg',['shoe',0,-.655,0]])
    };
    outfits.set(key,suit);
    return suit;
  }

  function create(cfg={}) {
    const kit=outfit(cfg), root=new THREE.LOD(), rig=new THREE.Group();
    const scale=cfg.scale ?? 1;
    root.name=kit.role;
    root.scale.set(kit.shape[0]*scale,kit.shape[1]*scale,scale);
    function joint(parent,name,geo,x,y,z) {
      const mesh = new THREE.Mesh(geo,mat);
      mesh.name=name; mesh.position.set(x,y,z);
      mesh.castShadow=true;
      parent.add(mesh);
      return mesh;
    }
    const head=joint(rig,'Head',kit.head,0,1.651+kit.shift,0);
    const eyes=joint(head,'Eyes',kit.eyes,0,-.033,0);
    const body=joint(rig,'Body',kit.body,0,0,0);
    const arms=[],legs=[];
    for (const s of [-1,1]) {
      const arm=joint(rig,'Shoulder',kit.arm,s*.301,1.141+kit.shift,0);
      arm.scale.x=s;
      if (kit.seated) arm.rotation.x=-.35;
      arms.push(arm);
      if (kit.leg) legs.push(joint(rig,'Hip',kit.leg,s*.124,.655,0));
    }
    // Renderer updates LOD from the active camera, including dialogue close-ups.
    const far = new THREE.Mesh(kit.far,mat);
    far.visible=false;
    root.addLevel(rig,0);
    root.addLevel(far,55);
    root.userData.parts={head,eyes,body,arms,legs,waveArm:arms[1]};
    root.userData.resident={config:{...cfg}, headY:head.position.y, seed:root.id*2.399963%7};
    root.addEventListener('added',()=>live.add(root));
    root.addEventListener('removed',()=>live.delete(root));
    return root;
  }

  function tick(dt,t) {
    const moving = !reduced.matches;
    for (const resident of live) {
      if (!resident.visible || resident.getCurrentLevel() !== 0) continue;
      const {head,eyes}=resident.userData.parts;
      const {seed,headY}=resident.userData.resident;
      const a=t+seed;
      const blink=Math.abs((a%(3.1+seed*.22))-.091)/.09;
      eyes.scale.y=moving ? Math.min(1, .046+blink*blink) : 1;
      const dx=robotState.x-resident.position.x, dz=robotState.z-resident.position.z;
      const distance=Math.hypot(dx,dz);
      const facing=dx*Math.sin(resident.rotation.y)+dz*Math.cos(resident.rotation.y);
      const pitch=!resident.userData.speaking && distance<9 && facing>.6*distance ? Math.atan2(.96,Math.max(3,distance)) : 0;
      head.rotation.x+=(pitch-head.rotation.x)*Math.min(1,dt*5);
      head.rotation.z=moving ? .035*Math.sin(a*1.43) : 0;
      if (moving && resident.userData.speaking) head.rotation.x=.036*Math.sin(a*5);
      head.position.y=headY+(moving ? .005*Math.sin(a*2.4) : 0);
    }
  }

  // Render once per outfit on demand. A dedicated small canvas keeps capture
  // independent of the live camera, weather, and dialogue-triggered pauses.
  let studio;
  function portrait(source) {
    const cfg = source?.userData?.resident?.config || source || {};
    const kit=outfit(cfg);
    if (portraits.has(kit.key)) return portraits.get(kit.key);
    if (studio===null) return '';
    if (!studio) {
      const scene = new THREE.Scene();
      let renderer;
      try {
        renderer = new THREE.WebGLRenderer({alpha:true, antialias:true});
      } catch (error) {
        // Keep dialogue usable when the browser refuses a second GL context.
        studio=null;
        return '';
      }
      renderer.setSize(224,224,false);
      renderer.outputEncoding=THREE.sRGBEncoding;
      const camera = new THREE.PerspectiveCamera(28,1,.1,10);
      const key = new THREE.DirectionalLight(0xfff2df,1.00);
      const rim = new THREE.DirectionalLight(0xffe1b3,1.06);
      key.position.set(-3,4,5);
      rim.position.set(3,3,-4);
      scene.add(new THREE.HemisphereLight(0xfffffd,0xffddc5,.63),key,rim);
      studio={scene,renderer,camera};
    }
    const {scene,renderer,camera}=studio;
    const actor=create({...cfg,scale:1});
    actor.rotation.y=.165;
    actor.userData.parts.head.rotation.z=-.045;
    actor.userData.parts.head.rotation.y=-.064;
    scene.add(actor);
    const y=(1.55+kit.shift)*kit.shape[1];
    camera.position.set(0,y+.14,2.83);
    camera.lookAt(0,y,0);
    renderer.render(scene,camera);
    const image=renderer.domElement.toDataURL();
    scene.remove(actor);
    portraits.set(kit.key,image);
    return image;
  }
  return {create,tick,portrait};
})();
