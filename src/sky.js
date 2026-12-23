// Cumulus volume shared by the driving, title, portrait and survey cameras.
// Integrate light along world-space rays in a bounded layer, before rendering
// the landscape. The volume target contains premultiplied color and opacity.
const CloudSky = (() => {
  // Pack two successive Z slices into RG. Hardware filtering gives a smooth
  // 3D sample with one 2D lookup, including on WebGL 1 and mobile devices.
  function noiseTable(){
    let seed=932627;
    const side=256, pixels=new Uint8Array(side*side*4);
    for(let i=0;i<pixels.length;i+=4){
      seed=(Math.imul(1664525,seed)+1013904223)>>>0;
      pixels[i]=seed>>>24;
      pixels[i+3]=255;
    }
    for(let y=0;y<side;y++)for(let x=0;x<side;x++){
      pixels[4*(y*side+x)+1]=pixels[4*(((y+71)&255)*side+((x+37)&255))];
    }
    const map=new THREE.DataTexture(pixels,side,side,THREE.RGBAFormat);
    map.minFilter=map.magFilter=THREE.LinearFilter;
    map.wrapS=map.wrapT=THREE.RepeatWrapping;
    map.needsUpdate=true;
    return map;
  }
  const uniforms={
    noiseMap:{value:noiseTable()},
    eye:{value:new THREE.Vector3()},
    rays:{value:new THREE.Matrix4()},
    wind:{value:0}, solar:{value:new THREE.Vector3()},
    lightTint:{value:new THREE.Color()},ambientTint:{value:new THREE.Color()},
    horizon:{value:new THREE.Color()},
    survey:{value:0}, overhead:{value:0}
  };
  const vertex=`
    uniform mat4 rays;
    varying vec3 sight;
    varying vec2 tex;
    void main(){
      tex=uv;
      sight=(rays * vec4(position.xy,1.,1.)).xyz;
      gl_Position=vec4(position.xy,0.,1.);
    }`;
  const volume=new THREE.ShaderMaterial({
    uniforms, depthTest:false,depthWrite:false,
    vertexShader:vertex,
    fragmentShader:`
    varying vec3 sight;
    varying vec2 tex;
    uniform sampler2D noiseMap;
    uniform vec3 eye,solar,lightTint,ambientTint,horizon;
    uniform float wind,survey,overhead;
    const float floorY=48.;
    const float roofY=120.;
    float noise3(vec3 pos){
      vec3 i=floor(pos), f=fract(pos);
      f=f*f*(3.-2.*f);
      vec2 coord=i.xy+vec2(37.,71.)*i.z+f.xy;
      vec2 rg=texture2D(noiseMap,(coord+.5)/256.).rg;
      return mix(rg.x,rg.y,f.z);
    }
    float mass(vec3 p){
      float h=(p.y-floorY)/(roofY-floorY);
      // The ground warms a broad, flat cloud base. Narrow towers grow above it.
      float lower=.30*(1.-smoothstep(0.,.24,h));
      float upper=.32*smoothstep(.26,1.02,h);
      vec3 q=(p-vec3(wind,0.,.31*wind))*vec3(.0148,.018,.0165)+vec3(3.79,7.3,2.51);
      float bank=noise3(q)*.58+noise3(q*2.13+vec3(.7,1.6,2.1))*.29+.065;
      // A westward bank above the ridge puts a broken cloud in the
      // opening descent. It drifts with the other formations after landing.
      float ridge=length((p.xz-vec2(201.,113.)-vec2(wind,.31*wind))/vec2(61.,45.));
      return bank-.53-lower-upper+.228*(1.-smoothstep(.10,1.,ridge));
    }
    float density(vec3 p){
      float base=mass(p);
      if(base<-.21)return 0.;
      vec3 q=(p-vec3(wind*1.03,0.,wind*.32))*.065;
      float folds=noise3(q)*.21+noise3(q*2.17+5.3)*.10+noise3(q*5.12)*.056;
      float h=(p.y-floorY)/(roofY-floorY);
      return smoothstep(-.033,.139,base+folds-.183)*smoothstep(0.,.13,h)*(1.-smoothstep(.76,1.,h));
    }
    void main(){
      vec3 dir=normalize(sight);
      if((eye.y<=floorY && dir.y<=0.) || (eye.y>=roofY && dir.y>=0.)){
        gl_FragColor=vec4(0.);return;
      }
      float vy=abs(dir.y)<.0001?.0001:dir.y;
      float a=(floorY-eye.y)/vy,b=(roofY-eye.y)/vy;
      float start=max(0.,min(a,b)), end=min(1150.,max(a,b));
      if(start>=end){gl_FragColor=vec4(0.);return;}
      float span=end-start;
      // Fine samples around the camera, wider steps out on the horizon.
      // Low-discrepancy spatial sampling keeps the noise fixed between frames.
      float jitter=fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)));
      jitter=fract(jitter*52.982+.20*texture2D(noiseMap,gl_FragCoord.xy/256.).r);
      float mu=clamp(dot(dir,solar),0.,1.);
      float lining=pow(mu,9.)*.36+pow(mu,64.)*.8;
      vec4 cloud=vec4(0.);
      for(int i=0;i<40;i++){
        float u=(float(i)+jitter)/40.;
        float depth=start+span*u*(.30+.70*u);
        float stepSize=span*(.30+1.4*u)/40.;
        vec3 p=eye+dir*depth;
        float d=density(p);
        if(d>.001){
          float height=clamp((p.y-floorY)/(roofY-floorY),0.,1.);
          // Approximate optical depth towards the sun. Turrets cast soft shade
          // on the cloud below, with a brighter scattering edge facing the sun.
          float occlusion=1.5*density(p+solar*4.)+2.8*density(p+solar*12.)+
            3.*smoothstep(-.065,.145,mass(p+solar*24.));
          float direct=exp(-occlusion*.67);
          vec3 shade=ambientTint*(.84+.32*height);
          vec3 color=mix(shade,lightTint,clamp(.08+direct*.79+.18*height,0.,1.));
          color+=lightTint*(lining*direct+.045*height)*(1.-d*.63);
          color=mix(color,horizon,smoothstep(140.,710.,depth)*.87);
          float alpha=1.-exp(-d*min(14.,stepSize)*.108);
          cloud+=vec4(color,1.)*(alpha*(1.-cloud.a));
          if(cloud.a>.991)break;
        }
      }
      // Fade clouds into distant haze. Keep the center of the survey readable.
      float edge=smoothstep(.23,.64,length(tex-.5));
      cloud*=1.-smoothstep(270.,960.,start);
      cloud*=mix(1.,edge*.46,survey)*(1.-overhead);
      gl_FragColor=cloud;
    }`
  });
  const target=new THREE.WebGLRenderTarget(1,1,{
    minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,
    depthBuffer:false,stencilBuffer:false,generateMipmaps:false
  });
  const quad=new THREE.PlaneGeometry(2,2);
  const pass=new THREE.Scene(), screen=new THREE.OrthographicCamera(-1,1,1,-1,0,1);
  const integrate=new THREE.Mesh(quad,volume);
  integrate.frustumCulled=false;
  pass.add(integrate);
  // Under the layer, only blend into empty sky pixels. Once the camera is
  // inside or above it, every terrain fragment lies behind the local volume.
  const composite=new THREE.ShaderMaterial({
    uniforms:{clouds:{value:target.texture},texel:{value:new THREE.Vector2()}},
    transparent:true,premultipliedAlpha:true,depthWrite:false,
    vertexShader:`varying vec2 tex;
      void main(){tex=uv;gl_Position=vec4(position.xy,1.,1.);}`,
    fragmentShader:`varying vec2 tex;
      uniform sampler2D clouds;
      uniform vec2 texel;
      void main(){
        // Nine neighboring samples reconstructed by four bilinear reads.
        vec2 d=texel*.68;
        gl_FragColor=.25*(texture2D(clouds,tex+d)+texture2D(clouds,tex-d)
                        +texture2D(clouds,tex+vec2(d.x,-d.y))+texture2D(clouds,tex+vec2(-d.x,d.y)));
      }`
  });
  const layer=new THREE.Mesh(quad,composite);
  layer.name='Maple Hollow · cumulus';
  layer.frustumCulled=false;
  layer.renderOrder=15;
  scene.add(layer);
  const coarse=matchMedia('(pointer:coarse)');
  let elapsed=0;
  const matrix=new THREE.Matrix4();
  const blue=new THREE.Color(.49,.60,.78);
  const white=new THREE.Color(1.,1.,1.);
  const smooth=(lo,hi,x)=>sm01(clamp((x-lo)/(hi-lo),0,1));
  function tick(dt){ if(!REDUCED)elapsed+=dt; }
  function draw(lens){
    lens.updateMatrixWorld();
    const y=lens.position.y;
    const chart=lens===camera && (earthMode || flight?.survey);
    uniforms.survey.value=chart?smooth(142,251,y):0;
    // Manual zoom can reach the same height as Survey. Fade out the cloud
    // layer before it crosses the lens in a top-down view of the job.
    const overview=lens===camera && phase!=='intro' ? smooth(28,48,y)*smooth(.55,1,cam.pitch) : 0;
    uniforms.overhead.value=Math.max(chart?overheadBlend():0,overview);
    layer.visible=uniforms.overhead.value<.999;
    if(layer.visible){
      // Change resolution once above the cloud bank, so the GPU never
      // has to reallocate a texture every frame of the climb.
      const maxPixels=(coarse.matches?102400:210000)*(uniforms.survey.value > .92 ? .42 : 1);
      const ratio=Math.min(1,Math.sqrt(maxPixels/(innerWidth*innerHeight)));
      target.setSize(Math.max(1,Math.round(innerWidth*ratio)),Math.max(1,Math.round(innerHeight*ratio)));
      composite.uniforms.texel.value.set(1/target.width,1/target.height);
      uniforms.eye.value.copy(lens.position);
      matrix.copy(lens.matrixWorld).setPosition(0,0,0);
      uniforms.rays.value.multiplyMatrices(matrix,lens.projectionMatrixInverse);
      uniforms.wind.value=elapsed*1.55;
      uniforms.solar.value.copy(sunOffset.v).normalize();
      const day=smooth(.09,1.1,sun.intensity);

      uniforms.horizon.value.copy(skyUniforms.bottom.value);
      uniforms.lightTint.value.copy(sun.color).lerp(white,.83*day).multiplyScalar(.34+.72*day);
      uniforms.ambientTint.value.copy(blue).lerp(skyUniforms.bottom.value,.13).multiplyScalar(.24+.76*day);
      composite.depthTest=y<48;
      const previous=renderer.getRenderTarget();
      renderer.setRenderTarget(target);
      try{renderer.render(pass,screen);}
      finally{renderer.setRenderTarget(previous);}
    }
    // Change the visible range only during this draw. Game time and seasons
    // keep owning the ground fog, including while the map is open.
    const fog=scene.fog, near=fog.near, far=fog.far;
    const lift=smooth(15,240,y);
    fog.near=near+lift*384;
    fog.far=far+lift*810;
    try{renderer.render(scene,lens);}
    finally{fog.near=near;fog.far=far;}
  }
  return {layer,draw,tick};
})();
