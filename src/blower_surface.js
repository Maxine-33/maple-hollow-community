// Snow and leaf cover are independent of the 2 m reward grid. A filtered
// distance field forms the union of the real passes, even through a U-turn.
// Only the snow surface has a second channel, for the two compressed tracks.
class BlowerSurface {
  constructor(zone, kind) {
    this.zone = zone;
    this.snow = kind === 'snow';
    this.scale = this.snow ? (matchMedia('(pointer:coarse)').matches ? 8 : 10) : 6;
    this.stride = this.snow ? 2 : 1;
    this.radius = this.snow ? 1.63 : 3.12;
    this.cols = zone.w * this.scale;
    this.rows = zone.d * this.scale;
    this.data = new Uint8Array(this.cols * this.rows * this.stride);
    const gl2 = renderer.capabilities.isWebGL2;
    const format = this.snow ? (gl2 ? THREE.RGFormat : THREE.LuminanceAlphaFormat)
                             : (gl2 ? THREE.RedFormat : THREE.LuminanceFormat);
    const tex = this.tex = new THREE.DataTexture(this.data, this.cols, this.rows, format);
    tex.minFilter = tex.magFilter = THREE.LinearFilter;
    if (this.snow && gl2) tex.internalFormat = "RG8"; // Three r128 lacks automatic RG8 selection.
    tex.unpackAlignment = 1;
    tex.needsUpdate = true;
    this.enabled = {value: 0};
    this.lights = {value: new THREE.Vector4(0,0,0,0)};
    this.last = null;
    this.cover = 0;
    this.trail = '';
    if (this.snow) this.installSnow(gl2);
    else this.installTurf();
  }

  reset(covered = false) {
    if (this.cover) {
      this.data.fill(0);
      this.tex.needsUpdate = true;
    }
    this.last = null;
    this.zone.load = 0;
    this.infill = 0;
    this.trail = '';
    this.anchor = this.before = null;
    this.cover = this.enabled.value = covered ? 1 : 0;
    if (!this.snow && covered && !this.leaves) this.leaves = fallenMaples(this);
    if (this.leaves) this.leaves.visible = covered;
  }

  // Two 16-bit coordinates per point, at 2 cm resolution. The high bit of
  // X starts a new stroke. Keep snapshots small enough for page-exit sync.
  record(u, v) {
    if (this.trail === null) return;
    const a = this.anchor, b = this.before;
    if (a && (a.u-u)**2 + (a.v-v)**2 < .22**2) return;
    // Collapse straight runs to save room for bends on a full-yard job.
    // Never replace a corner on a reversal, or span a gap in the trail.
    if (b && (u-b.u)**2+(v-b.v)**2 < 1.4**2 &&
        (a.u-b.u)*(u-a.u)+(a.v-b.v)*(v-a.v)>0 &&
        Math.abs((a.u-b.u)*(v-a.v)-(a.v-b.v)*(u-a.u)) < .002) {
      this.trail = this.trail.slice(0,-4);
    } else this.before = a;
    if (this.trail.length >= 9600) { this.trail = null; return; }
    this.anchor = {u,v};
    const x = Math.round((u+5)*50), z = Math.round((v+5)*50);
    this.trail += String.fromCharCode((x>>8) | (a ? 0 : 128), x&255, z>>8, z&255);
  }

  pack() { return this.trail ? btoa(this.trail) : ''; }

  restore(packed) {
    this.reset(true);
    const z = this.zone;
    if (typeof packed === 'string' && packed && packed.length <= 12800) {
      let raw;
      try { raw = atob(packed); } catch (_) {}
      if (raw && raw.length % 4 === 0 && (raw.charCodeAt(0) & 128)) {
        const read = i => ((raw.charCodeAt(i)&127)*256+raw.charCodeAt(i+1))/50-5;
        for (let i=0; i<raw.length; i+=4) {
          if (raw.charCodeAt(i) & 128) this.last = null;
          this.trace(read(i),read(i+2),false);
        }
        this.trail = raw;
        this.last = null;
        return;
      }
    }
    // A legacy checkpoint knows only cell centres. Round their joins without
    // calling WorkZone.stamp, which would award extra coverage on every load.
    for (let i=0; i<z.grid.length; i++) if (z.grid[i]===2) {
      this.last = null;
      this.trace((i%z.gw+.5)*z.cell,(Math.floor(i/z.gw)+.5)*z.cell,false,1.85);
    }
    this.last = null;
    if (z.done) this.trail = null;
  }

  sweep(x,z,h,eligible) {
    // The blower pushes a front of leaves ahead of the nozzle. The scoop picks up
    // snow at the front edge of the bucket, not at the robot's centre.
    const offset = this.snow ? .37 : 1.24;
    return this.trace(x-this.zone.minX+Math.cos(h)*offset,
                      z-this.zone.minZ-Math.sin(h)*offset,true,undefined,eligible);
  }

  trace(u,v,live,legacyRadius,eligible) {
    if (!this.cover) return 0;
    const {cols,rows,scale:s,stride,data,zone} = this;
    const r = legacyRadius || this.radius;
    const prev = this.last;
    let dx = prev ? u-prev.u : 0, dz = prev ? v-prev.v : 0;
    const start = !prev || dx*dx+dz*dz > 1.6*1.6;
    if (start) {
      dx = dz = 0;
      this.anchor = this.before = null;
    }
    const len = Math.hypot(dx,dz);
    const run = start ? 0 : prev.run+len;
    this.last = {u,v,run};
    if (!start && len < .00001) return 0;
    const left = Math.max(0,Math.floor((u-Math.max(0,dx)-r)*s));
    const right = Math.min(cols,Math.ceil((u-Math.min(0,dx)+r)*s));
    const top = Math.max(0,Math.floor((v-Math.max(0,dz)-r)*s));
    const bottom = Math.min(rows,Math.ceil((v-Math.min(0,dz)+r)*s));
    let removed = 0, dirty = false;
    for (let j=top; j<bottom; j++) for (let i=left; i<right; i++) {
      const x = (i+.5)/s-u, y = (j+.5)/s-v;
      const t = len ? clamp(-(x*dx+y*dz)/(len*len),0,1) : 0;
      const d = Math.sqrt((x+dx*t)**2 + (y+dz*t)**2);
      if (d >= r) continue;
      // The bucket can sweep past the boundary while pivoting. Clip both
      // the cleared channel and the tread impressions to the player's map.
      if (eligible && !eligible(zone.minX+(i+.5)/s,zone.minZ+(j+.5)/s)) continue;
      const k = (j*cols+i)*stride;
      const level = Math.round(255*(1-d/r));
      // The driveway is clipped once by its base texture. Leaves are
      // distributed only on eligible ground, including around the garage.
      if (level > data[k]) {
        if (!this.snow && !zone.maskFn(zone.minX+x+u,zone.minZ+y+v)) continue;
        removed += Math.min(100,level) - Math.min(100,data[k]);
        data[k] = level;
        dirty = true;
      }
      if (!this.snow || !len || t===0 || t===1 || data[k+1] || Math.abs(d-.59)>.19) continue;
      // Two shallow, alternating chevrons in the dusting left on the drive.
      // Use arc length so changing frame rate doesn't change tread spacing.
      const edge = sm01((.19-Math.abs(d-.59))/.075);
      const rib = Math.cos((run-t*len-Math.abs(d-.59)*.68)*TAU/.295);
      const print = Math.round(edge*(160+94*rib));
      if (print>data[k+1]) { data[k+1]=print; dirty=true; }
    }
    if (dirty) {
      if (live) this.record(u,v);
      this.tex.needsUpdate = true;
    }
    return clamp(removed/(100*s*s*2*r*.78*Math.max(.045,len)),0,1);
  }

  // Soft infill in free roam only. Never repaint in 2 m blocks.
  settle(fraction) {
    if (!this.cover || fraction<=0) return;
    this.infill += fraction*255;
    const amount = Math.floor(this.infill);
    if (!amount) return;
    this.infill -= amount;
    const depth = this.data;
    for (let i=0; i<depth.length; i++) depth[i] = Math.max(0,depth[i]-amount);
    this.tex.needsUpdate = true;
    this.trail = null;
    this.last = null;
  }

  installTurf() {
    const mat = this.zone.mat;
    mat.customProgramCacheKey = () => 'maple-lawn';
    mat.onBeforeCompile = shader => {
      shader.uniforms.turfDetail = {value:new THREE.CanvasTexture(turfTile)};
      const tile = shader.uniforms.turfDetail.value;
      tile.wrapS=tile.wrapT=THREE.RepeatWrapping;
      tile.anisotropy = 4;
      shader.uniforms.leafCover = this.enabled;
      shader.fragmentShader = 'uniform sampler2D turfDetail;\nuniform float leafCover;\n' +
        shader.fragmentShader.replace('#include <map_fragment>',`
          #include <map_fragment>
          vec2 metres = vUv*vec2(${this.zone.w.toFixed(1)},${this.zone.d.toFixed(1)});
          vec3 tips = texture2D(turfDetail,metres/8.).rgb;
          diffuseColor.rgb *= mix(vec3(1.),(.67+tips*.45)*vec3(1.,1.045,1.04),leafCover);
        `);
    };
  }

  installSnow(gl2) {
    const {zone} = this;
    const g = zone.courtyard
      ? new THREE.PlaneGeometry(zone.w,zone.d,zone.w*4,zone.d*4).rotateX(-Math.PI/2).translate(0,.09,0)
      : drivewayMesh(zone);
    zone.mesh.geometry.dispose();
    zone.mesh.geometry = g;
    const mat = zone.mat;
    mat.alphaTest = .01;
    if(zone.courtyard)mat.transparent=true;
    mat.customProgramCacheKey = () => 'snow-'+zone.w+'x'+zone.d;
    mat.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, {
        driveMap:{value:this.tex}, snowDepth:this.enabled, headlamps:this.lights,
        snowNoise:{value:blowerNoise()}
      });
      const common = 'uniform sampler2D driveMap;\nuniform float snowDepth;\n';
      if (renderer.capabilities.vertexTextures) {
        shader.vertexShader = common + shader.vertexShader.replace('#include <begin_vertex>', `
          #include <begin_vertex>
          float channel = texture2D(driveMap,vec2(uv.x,1.-uv.y)).r;
          float lip = 1. - smoothstep(0.,.14,abs(channel-.14));
          transformed.y += snowDepth*(.122*(1.-smoothstep(.12,.36,channel))+.068*lip);
        `);
      }
      shader.fragmentShader = common + 'uniform sampler2D snowNoise;\nuniform vec4 headlamps;\n' +
        shader.fragmentShader.replace('#include <map_fragment>',`
          #include <map_fragment>
          vec2 lawnUV = vec2(vUv.x, 1.-vUv.y);
          vec2 metres = lawnUV*vec2(${zone.w.toFixed(1)},${zone.d.toFixed(1)});
          vec4 tracks = texture2D(driveMap,lawnUV);
          vec3 body = texture2D(snowNoise,metres/9.).rgb-.5;
          vec3 grit = texture2D(snowNoise,metres/3.73).rgb-.5;
          float fleck = body.b*.72+grit.b*.5;
          float drift = body.r*.11 + grit.g*.07 + fleck*.085;
          float channel = tracks.r + drift;
          float cleared = smoothstep(.145,.345,channel);
          float bank = 1.-smoothstep(.015,.125,abs(channel-.128));
          float crust = 1.-smoothstep(.01,.135,abs(channel-.235));
          float frost = smoothstep(-.25,.39,body.r*.53+body.g*.36+grit.g*.29+fleck*.37);
          float lug = tracks.${gl2?'g':'a'};
          vec3 powder = vec3(.81,.88,.95) * (1.+body.r*.13+grit.g*.072+fleck*.18);
          powder *= 1.+.26*bank-.24*crust;
          vec3 paving = vec3(.106,.133,.163)*(1.+body.r*.36+body.g*.24+fleck*.38);
          vec3 scraped = mix(paving,vec3(.556,.64,.737),.082+frost*.60);
          scraped *= 1. - .55*lug;
          scraped += vec3(.13,.15,.16) * (1.-smoothstep(.26,.46,channel));
          vec3 winterRoad = mix(powder,scraped,cleared);
          ${zone.courtyard ? `
          // Feather the perimeter into the village snow, keeping the
          // scraped channel and the two ridges fully visible.
          vec2 rim = min(lawnUV,1.-lawnUV)*vec2(${zone.w.toFixed(1)},${zone.d.toFixed(1)});
          float softEdge = smoothstep(.02,1.35,min(rim.x,rim.y)+drift*3.);
          diffuseColor.a *= max(softEdge,max(cleared,bank));
          ` : ''}
          vec2 delta = metres - headlamps.xy;
          float along = dot(delta,headlamps.zw);
          float across = abs(dot(delta,vec2(-headlamps.w,headlamps.z)));
          float beam = smoothstep(1.45,2.3,along)*(1.-smoothstep(2.3,8.,along));
          beam *= 1.-smoothstep(.05,.34+.24*max(along,0.),abs(across-.44));
          winterRoad += vec3(.60,.59,.48)*beam;
          diffuseColor.rgb = mix(diffuseColor.rgb*(1.+fleck*.32),winterRoad,snowDepth);
        `);
    };
  }
}

// Only subdivide the driveway. Build a 25 cm grid around each bend and
// reuse shared corners, so the snow lip can deform without tessellating
// the rest of the neighbourhood or needing a 32-bit index buffer.
function drivewayMesh(zone) {
  const across=zone.w*4, down=zone.d*4, row=across+1;
  const pos=[], uv=[], normals=[], indices=[];
  const corners=new Uint16Array(row*(down+1));
  function vertex(i,j) {
    const id=i+j*row;
    if (!corners[id]) {
      pos.push(i/4-zone.w/2,.09,j/4-zone.d/2);
      normals.push(0,1,0);
      uv.push(i/across,1-j/down);
      corners[id]=pos.length/3;
    }
    return corners[id]-1;
  }
  const pad = MAR_PAD, margin = MAR_W/2+1;
  for (let j=0; j<down; j++) {
    const z=zone.minZ+(j+.5)/4;
    let left=zone.maxX, right=zone.minX;
    if (z>pad.z1-1 && z<pad.z2+1) { left=pad.x1-1; right=pad.x2+1; }
    for (let k=1; k<MAR_PTS.length; k++) {
      const [ax,az]=MAR_PTS[k-1], [bx,bz]=MAR_PTS[k];
      if (z<Math.min(az,bz)-margin || z>Math.max(az,bz)+margin) continue;
      if (bz===az) {
        left=Math.min(left,ax-margin,bx-margin);
        right=Math.max(right,ax+margin,bx+margin);
        continue;
      }
      const x=lerp(ax,bx,clamp((z-az)/(bz-az),0,1));
      const reach=margin*Math.hypot(1,(bx-ax)/(bz-az));
      left=Math.min(left,x-reach);
      right=Math.max(right,x+reach);
    }
    for (let i=Math.max(0,Math.floor((left-zone.minX)*4)); i<Math.min(across,(right-zone.minX)*4); i++) {
      const a=vertex(i,j), b=vertex(i,j+1), c=vertex(i+1,j), d=vertex(i+1,j+1);
      indices.push(a,b,c,b,d,c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setIndex(indices);
  return g;
}

// A tileable, seeded set of coarse drifts, crushed ice and fine crystals.
// Mipmapping lets the driveway keep quiet detail right up to the horizon.
let snowGrain;
function blowerNoise() {
  if (snowGrain) return snowGrain;
  const size=256, data=new Uint8Array(size*size*4);
  let state=11903;
  for (const [channel,n] of [[0,6],[1,40],[2,size]]) {
    const rand=()=> (state = Math.imul(state,1664525)+1013904223>>>0)>>>24;
    const tile=Uint8Array.from({length:n*n},rand);
    const at=(x,y)=>tile[(y%n)*n+x%n];
    for(let j=0; j<size; j++) for(let i=0; i<size; i++) {
      const a=i*n/size,b=j*n/size,x=Math.floor(a),y=Math.floor(b),f=sm01(a-x);
      data[(j*size+i)*4+channel]=lerp(lerp(at(x,y),at(x+1,y),f),lerp(at(x,y+1),at(x+1,y+1),f),sm01(b-y));
    }
  }
  snowGrain=new THREE.DataTexture(data,size,size);
  snowGrain.wrapS=snowGrain.wrapT=THREE.RepeatWrapping;
  snowGrain.generateMipmaps=true;
  snowGrain.minFilter=THREE.LinearMipMapLinearFilter;
  snowGrain.magFilter=THREE.LinearFilter;
  snowGrain.needsUpdate=true;
  return snowGrain;
}

// The same folded leaves are used on the lawn and in flight. A stable
// scatter under the maples keeps the leaf bed still when the camera moves.
// The fringe bunches up on the live edge of the gust and across its sides.
function fallenMaples(surface) {
  const {zone} = surface, group = new THREE.Group();
  let seed=63488;
  const random=()=> (seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
  const count = matchMedia('(pointer:coarse)').matches ? 6700 : 9900;
  const clumps = [[-130,50],[-112,40],[-98,22],[-76,58],[-70,26],[-129,30],[-117,29]];
  for (let i=0; i<72; i++) clumps.push([zone.minX+random()*zone.w,zone.minZ+random()*zone.d]);
  const colors=[0xe48829,0xe6a432,0xb94017,0xcd551c,0xa84b23,0xffbe34,0xe37124].map(ccol);
  const autumn = new THREE.InstancedMesh(BlowerMotion.maple(),
    new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide}),count);
  const shade = new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2),
    new THREE.MeshBasicMaterial({color:0x301911,map:softDiscTex(),transparent:true,
      depthWrite:false,opacity:.53}),count);
  autumn.name='Maple litter';
  shade.name='Maple litter shadows';
  const tmp=new THREE.Object3D(), tint=new THREE.Color();
  for (let i=0; i<count; i++) {
    let x=zone.minX+random()*zone.w, z=zone.minZ+random()*zone.d;
    if (random()<.59) {
      const cluster=clumps[i%clumps.length], a=random()*TAU, r=random()**.68*4.8;
      x=cluster[0]+Math.cos(a)*r;
      z=cluster[1]+Math.sin(a)*r*.72;
    }
    if (!zone.contains(x,z)) { i--; continue; }
    const size=.072+random()**.75*.127;
    tmp.position.set(x,.107+random()*.037,z);
    tmp.rotation.set((random()-.5)*.28,random()*TAU,(random()-.5)*.28);
    tmp.scale.set(size,size*(.64+random()),size*(.57+.41*random()));
    tmp.updateMatrix();
    autumn.setMatrixAt(i,tmp.matrix);
    autumn.setColorAt(i,tint.copy(colors[Math.floor(random()*colors.length)]).multiplyScalar(.77+.39*random()));
    tmp.matrix.makeScale(size*3.5,1,size*3.2).setPosition(x+.025,.096,z+.015);
    shade.setMatrixAt(i,tmp.matrix);
  }
  for (const m of [autumn,shade]) {
    m.frustumCulled=false;
    m.material.customProgramCacheKey=()=>m===shade?'maple-shade':'maple-litter';
    m.material.onBeforeCompile=shader=>{
      shader.uniforms.windPath={value:surface.tex};
      shader.vertexShader='uniform sampler2D windPath;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>',`
          #include <begin_vertex>
          vec2 root = instanceMatrix[3].xz;
          vec2 yard = (root - vec2(${zone.minX.toFixed(1)},${zone.minZ.toFixed(1)}))
                    / vec2(${zone.w.toFixed(1)},${zone.d.toFixed(1)});
          float field = texture2D(windPath,yard).r;
          float n = fract(dot(root,vec2(2.371,6.16)));
          float edge = .085 + .21*n;
          float ridge = smoothstep(.0,edge,field);
          float remain = 1.-smoothstep(edge,edge+.072,field);
          transformed *= remain*(1.+.42*ridge);
          ${m===shade?'':'transformed.y += ridge*remain*(.12+.52*n);'}
        `);
    };
    group.add(m);
  }
  world.add(group);
  return group;
}
