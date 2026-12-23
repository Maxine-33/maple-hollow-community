/* Discharge follows the material lifted by the tool. Once airborne every
   particle moves in world space, independent of the next turn or stop. */
const BlowerMotion = (() => {
  const mobile = matchMedia('(pointer: coarse)').matches;
  const density = (mobile ? .72 : 1) * (REDUCED ? .52 : 1);
  const V = THREE.Vector3, tip = new V(), previous = new V();
  let kind, fed = false, continuous = false, carry = 0, order = 0, snow, leaves;
  // Cosmetic randomness must not change the next mission or animal roll.
  let seed = 52841;
  function range(a, b) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return a + (b - a) * seed / 4294967296;
  }

  const yaw = Pip.outletAngle;

  // A single soft, irregular texture with a gritty center and a fringe
  // of ice crystals. The same sprite is used at three distinct scales.
  function powderMap() {
    const side = 128, bytes = new Uint8Array(side * side * 4);
    for (let j = 0, k = 0; j < side; j++) for (let i = 0; i < side; i++) {
      const x = (i + .5) / 64 - 1, y = (j + .5) / 64 - 1;
      const r = Math.hypot(x,y);
      const grain = range(0,1);
      const noise = Math.sin(12*x + 3*y) * Math.cos(10*y - 6*x)
        + .45 * Math.sin(23*x - 17*y) * Math.cos(27*y + 8*x);
      const a = sm01((.87 - r + .17 * noise + .26 * (grain-.5)) / .64);
      bytes[k++] = 255; bytes[k++] = 255; bytes[k++] = 255;
      bytes[k++] = 255 * a * (.33 + .67 * grain);
    }
    const tex = new THREE.DataTexture(bytes,side,side,THREE.RGBAFormat);
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = tex.needsUpdate = true;
    return tex;
  }

  // Compact live particles into the front of a fixed pool, skipping
  // uploads and draw calls altogether when the discharge has settled.
  function batch(capacity, meshes, update, flush) {
    const pool = Array.from({length:capacity}, () => ({}));
    let count = 0;
    for (const mesh of meshes) {
      world.add(mesh);
      mesh.frustumCulled = false;
      mesh.visible = false;
    }
    return {
      add() { return count < capacity ? pool[count++] : null; },
      clear() { count = 0; for (const m of meshes) m.visible = false; },
      tick(dt) {
        if (!count) return;
        for (let i = 0; i < count;) {
          const p = pool[i];
          const step = dt * p.step;
          p.step = 1;
          p.age += step;
          if (update(p, step, i)) i++;
          else { pool[i] = pool[--count]; pool[count] = p; }
        }
        for (const m of meshes) m.visible = count > 0;
        if (count) flush(count);
      }
    };
  }

  function snowBatch() {
    const capacity = Math.ceil(1120 * density);
    const geo = new THREE.BufferGeometry();
    const dynamic = () => new THREE.BufferAttribute(new Float32Array(capacity*3),3)
      .setUsage(THREE.DynamicDrawUsage);
    const pos = dynamic(), spray = dynamic();
    geo.setAttribute('position',pos);
    geo.setAttribute('spray',spray);
    const mat = new THREE.ShaderMaterial({
      transparent:true, depthWrite:false,
      uniforms:{ flakes:{value:powderMap()}, pixels:{value:0} },
      vertexShader:`
        attribute vec3 spray;
        uniform float pixels;
        varying vec2 tint;
        void main() {
          vec4 v = modelViewMatrix * vec4(position,1.);
          gl_Position = projectionMatrix * v;
          gl_PointSize = max(1., spray.x * pixels * projectionMatrix[1][1] / max(.1,-v.z));
          tint = vec2(spray.y * smoothstep(.3,1.6,-v.z),spray.z);
        }`,
      fragmentShader:`
        uniform sampler2D flakes;
        varying vec2 tint;
        void main() {
          float a = texture2D(flakes,gl_PointCoord).a * tint.x;
          vec3 ice = mix(vec3(.36,.52,.77),vec3(.97,.99,1.),tint.y);
          gl_FragColor = vec4(ice,a);
          #include <encodings_fragment>
        }`
    });
    const mesh = new THREE.Points(geo,mat);
    mesh.name = 'Snow discharge';
    mesh.renderOrder = 3;
    return batch(capacity,[mesh],(p,dt,i) => {
      if (p.age >= p.end) return false;
      const decay = Math.exp(-p.drag*dt);
      p.vx *= decay; p.vz *= decay;
      p.x += p.vx*dt; p.z += p.vz*dt;
      p.y += (p.vy - .5*p.gravity*dt)*dt;
      p.vy -= p.gravity*dt;
      if (p.y <= .1 && p.gravity > 0) {
        if (!p.puff) return false;
        // A low, slower veil of powder thrown up at the landing site.
        p.y = .11; p.vy = range(.45,1.15); p.gravity = 0;
        p.vx *= .23; p.vz *= .23; p.drag = 2.8;
        p.size = .45; p.growth = 1.9; p.opacity = .42;
        p.age = 0; p.end = range(.35,.62);
      }
      // The narrow column breaks into windblown snow near the crest.
      const fade = sm01((p.end - p.age) / .38) * (1 - p.breakup * sm01((p.age-.27)/.53));
      pos.setXYZ(i,p.x,p.y,p.z);
      spray.setXYZ(i,p.size+p.growth*p.age,p.opacity*fade,p.tint);
      return true;
    },count=>{
      mat.uniforms.pixels.value = renderer.domElement.height * .5;
      geo.setDrawRange(0,count);
      pos.needsUpdate = spray.needsUpdate = true;
    });
  }

  function shoot(p, h, speed, power) {
    // Dense stream, broad floating mist, and individually visible clumps.
    const stream = order++ % 4 === 0, mist = !stream && range(0,1) < .18;
    const spread = stream ? .103 : mist ? .19 : .245;
    const theta = h + yaw + range(-spread,spread);
    // Keep the crest in view on a portrait phone, where the follow
    // camera has very little horizontal space on either side of the rig.
    const scale = (.84 + .16*power) * (REDUCED ? .8 : clamp(.57 + .5*camera.aspect,.78,1));
    const v = (6.45 + range(-spread,spread)*6) * scale;
    p.y += range(-.052,.052);
    p.x += range(-.046,.046); p.z += range(-.046,.046);
    p.vx = v * Math.cos(theta) + speed * Math.cos(h);
    p.vz = -v * Math.sin(theta) - speed * Math.sin(h);
    p.vy = (7.35 + range(-spread,spread)*7) * scale;
    p.drag = stream ? range(.13,.86) : mist ? 1.17 : range(.22,.8);
    p.gravity = mist ? 11.5 : range(12.5,14.5);
    p.tint = stream ? range(.44,.94) : range(.54,1);
    p.size = stream ? range(.22,.32) : mist ? .29 : range(.033,.118);
    p.growth = stream ? .87 : mist ? 1.75 : 0;
    p.opacity = stream ? 1.25 : mist ? .26 : 1.5;
    p.breakup = stream ? .84 : mist ? .65 : .28;
    p.puff = stream && range(0,1)<.34;
    p.end = mist ? range(.69,1.35) : 1.8;
  }

  // Lobes curl up around the midrib. Slight facet-to-facet color shifts
  // keep the fold readable even when the underside flashes past the lens.
  function maple() {
    const edge = [[-.58,0],[-.74,.53],[-.38,.42],[-.36,.82],[.18,1],
      [.1,.62],[.5,.52],[.26,.31],[.8,.32],[.69,.16],[1.15,0]];
    const rim = edge.concat(edge.slice(1,-1).reverse().map(([x,z])=>[x,-z]));
    const positions = [], colors = [];
    function vertex(x,y,z,c) {
      positions.push(x,y,z);
      colors.push(c,c,c);
    }
    const geo = new THREE.BufferGeometry();
    for (let i=0; i<rim.length; i++) {
      const a = rim[i], b = rim[(i+1)%rim.length];
      const shade = .84 + .12*a[1];
      vertex(-.28,0,0,shade*.84);
      for (const [x,z] of [a,b]) vertex(x,.31*Math.abs(z)+.07*x*x,z,shade);
    }
    vertex(-.5,0,-.065,.47); vertex(-.5,0,.065,.47); vertex(-1.2,.03,0,.4);
    geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    return geo;
  }

  function leafBatch() {
    const capacity = Math.ceil(256*density);
    const foliage = new THREE.InstancedMesh(maple(),new THREE.MeshBasicMaterial({
      vertexColors:true, side:THREE.DoubleSide
    }),capacity);
    const shadows = new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2),
      new THREE.MeshBasicMaterial({
        color:0x3f2515, map:softDiscTex(), transparent:true, opacity:.48, depthWrite:false
      }),capacity);
    foliage.name = 'Blown maple leaves';
    shadows.name = 'Leaf contact';
    shadows.renderOrder = 2;
    for (const m of [foliage,shadows]) m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const transform = new THREE.Object3D(), ink = new THREE.Color();
    return batch(capacity,[foliage,shadows],(p,dt,i)=>{
      if (p.age >= p.end) return false;
      const wave = Math.sin(p.phase + p.age*12);
      const drag = Math.exp(-p.drag*dt);
      p.vx = p.vx*drag + wave*p.sideX*dt;
      p.vz = p.vz*drag + wave*p.sideZ*dt;
      p.x += p.vx*dt; p.z += p.vz*dt;
      p.vy += (wave*2.4 - 8.5)*dt;
      p.y += p.vy*dt;
      if (p.y < .112) {
        p.y = .112;
        p.vy = p.vy < -.47 ? -p.vy*.38 : 0;
        p.drag = 3.7;
      }
      const lift = sm01((p.y-.11)/.25);
      const size = p.size * sm01((p.end-p.age)/.4);
      p.angle += p.spin*dt*(.14 + lift);
      transform.position.set(p.x,p.y,p.z);
      transform.rotation.set(lift*wave*1.35,p.angle,lift*(p.angle + .3*wave),'YXZ');
      transform.scale.set(size,size,size*.85);
      transform.updateMatrix();
      foliage.setMatrixAt(i,transform.matrix);
      foliage.setColorAt(i,ink.copy(p.color).multiplyScalar(.91 + lift*.18 + wave*lift*.16));
      const footprint = size * 3.8 * (1-sm01((p.y-.1)/.88));
      transform.matrix.makeScale(footprint,1,footprint);
      transform.matrix.setPosition(p.x+.08*p.y,.098,p.z+.04*p.y);
      shadows.setMatrixAt(i,transform.matrix);
      return true;
    },count=>{
      foliage.count = shadows.count = count;
      foliage.instanceMatrix.needsUpdate = foliage.instanceColor.needsUpdate = shadows.instanceMatrix.needsUpdate = true;
    });
  }

  const colors = [0xff9b21,0xdf421d,0xee6a1c,0xffcd37,0xb83418,0xcf6925,0xf37429].map(ccol);
  function toss(p, h, speed, power) {
    const x = Math.cos(h), z = -Math.sin(h);
    const side = range(-1,1), distance = range(.85,3.15);
    const lateral = side * (.43 + distance*.58);
    p.x += x*distance - z*lateral;
    p.z += z*distance + x*lateral;
    p.y = range(.12,.18);
    const gust = (.72 + .28*power) * (REDUCED ? .72 : 1);
    const forward = Math.max(0,speed) + range(4.2,7.5)*gust;
    const outward = Math.sign(side)*(range(3.2,5.4) + Math.abs(side)*1.95)*gust;
    p.vx = x*forward - z*outward;
    p.vz = z*forward + x*outward;
    p.sideX = -z*6; p.sideZ = x*6;
    p.vy = (range(0,1) < .17 ? range(3.9,5.5) : range(1.55,3.18))*gust;
    p.size = range(.092,.182);
    p.color = colors[range(0,colors.length)|0];
    p.angle = range(-Math.PI,Math.PI);
    p.spin = range(-12,12)*gust;
    p.drag = range(1.38,2);
    p.phase = range(0,TAU);
    p.end = range(1.35,2.1);
  }

  function feed(mode,dt,amount) {
    if (kind !== mode) {
      clear();
      kind = mode;
    }
    const winter = mode === 'snow';
    const module = moduleMeshes[winter?'snow':'blower'];
    module.getObjectByName('outlet').getWorldPosition(tip);
    const power = clamp(amount,0,1);
    if (!continuous || previous.distanceToSquared(tip)>2.25) previous.copy(tip);
    if (power > 0 && dt > 0) {
      const batch = winter ? (snow ||= snowBatch()) : (leaves ||= leafBatch());
      const rate = (winter ? 680 : 124) * density * Math.sqrt(power);
      const total = carry + dt*rate;
      // Position and launch time are interpolated separately. A low frame
      // rate must not turn the stream into a string of isolated bursts.
      for (let n = 1; n <= total; n++) {
        const p = batch.add();
        if (!p) break;
        const t = (n-carry)/(dt*rate);
        p.age = 0;
        p.step = 1-t;
        p.x = lerp(previous.x,tip.x,t);
        p.y = lerp(previous.y,tip.y,t);
        p.z = lerp(previous.z,tip.z,t);
        (winter?shoot:toss)(p, robotState.heading, robotState.speed, power);
      }
      carry = total % 1;
    }
    previous.copy(tip);
    fed = true;
  }

  function tick(dt) {
    snow?.tick(dt);
    leaves?.tick(dt);
    continuous = fed;
    fed = false;
  }

  function clear() {
    snow?.clear();
    leaves?.clear();
    fed = continuous = false;
    carry = order = 0;
    kind = null;
  }

  return { feed, tick, clear, maple };
})();
