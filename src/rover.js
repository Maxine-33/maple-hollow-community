// Pip is a village helper built from custom shells, rubber tracks and
// three tools with the same round hitch. All dimensions are in scene units.
const Pip = (() => {
  const yellow=0xffd315, honey=0xe99910, coal=0x22252d, slate=0x383c45;
  const dark=0x0e1520, rubber=0x1a1d23, steel=0x78869a, cream=0xfff3cd;
  const ice=0x88f6ff;
  const mount=2, outletAngle=-1.15;

  // Horizontal contours of a moulded panel. Each row gives the elevation,
  // length, breadth, corner radius and optional offset and slope of the lid.
  function shell(rows){
    const p=[],f=[],steps=6,N=4*(steps+1);
    rows.forEach(([y,w,d,r,x0=0,slope=0],layer)=>{
      for(let j=0;j<4;j++){
        const a=j*Math.PI/2;
        const cx=(j===0||j===3?1:-1)*(w/2-r),cz=(j<2?1:-1)*(d/2-r);
        for(let i=0;i<=steps;i++){
          const t=a+i*Math.PI/(2*steps), x=cx+r*Math.cos(t);
          p.push(x+x0,y+slope*x,cz+r*Math.sin(t));
        }
      }
      if(!layer)return;
      for(let i=0;i<N;i++){
        const u=(layer-1)*N+i,v=(layer-1)*N+(i+1)%N;
        f.push(u,u+N,v,v,u+N,v+N);
      }
    });
    const last=(rows.length-1)*N;
    for(let i=1;i<N-1;i++)f.push(0,i,i+1,last,last+i+1,last+i);
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
    g.setIndex(f);g.computeVertexNormals();
    return g;
  }
  function rounded(w,h,d,r){
    r=Math.min(w*.495,d*.495,r);
    const b=Math.min(h*.44,r*.63),end=Math.max(.0001,r-b);
    return shell([[-h/2,w-2*b,d-2*b,end],[-h/2+b*.27,w-.53*b,d-.53*b,r-.265*b],
      [-h/2+b,w,d,r],[h/2-b,w,d,r],[h/2-b*.27,w-.53*b,d-.53*b,r-.265*b],
      [h/2,w-2*b,d-2*b,end]]);
  }
  function line(k,color,points,r,segments=18){
    const curve=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)));
    k.add(new THREE.TubeGeometry(curve,segments,r,8,false),color,0,0,0);
  }
  // Profile cut from a side panel, with a rolled edge.
  function sidePanel(k,color,x,y,z,w,h,depth,r){
    k.add(rounded(w,depth,h,r),color,x,y,z,Math.PI/2);
  }

  // Bake each fixed assembly into one draw call with a per-vertex palette.
  function kit(){
    const parts=[],colors=[];
    function add(g,color,x,y,z,rx=0,ry=0,rz=0){
      if(rx)g.rotateX(rx);
      if(ry)g.rotateY(ry);
      if(rz)g.rotateZ(rz);
      g.translate(x,y,z);
      parts.push(g);
      const c=ccol(color);
      for(let i=0;i<g.attributes.position.count;i++)colors.push(c.r,c.g,c.b);
    }
    function box(c,x,y,z,w,h,d,r=0,angle=0){
      add(r?rounded(w,h,d,r):new THREE.BoxGeometry(w,h,d),c,x,y,z,0,0,angle);
    }
    function disk(c,x,y,z,r,len,axis='y',sides=24){
      add(new THREE.CylinderGeometry(r,r,len,sides),c,x,y,z,
          axis==='z'?Math.PI/2:0,0,axis==='x'?Math.PI/2:0);
    }
    function ring(c,x,y,z,r,t,axis='y'){
      add(new THREE.TorusGeometry(r,t,7,32),c,x,y,z,
          axis==='y'?Math.PI/2:0,axis==='x'?Math.PI/2:0);
    }
    function mesh(name){
      const g=mergeGeoms(parts);
      g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
      const m=new THREE.Mesh(g,stdMat(0xffffff,{vertexColors:true,roughness:.54,metalness:.08}));
      m.castShadow=m.receiveShadow=true;
      m.name=name;
      return m;
    }
    return {add,box,disk,ring,mesh};
  }

  function lamp(parent,name,c,x,y,z,w,h,d){
    const m=new THREE.Mesh(rounded(w,h,d,Math.min(w,h,d)*.48),
      stdMat(c,{emissive:c,emissiveIntensity:.72}));
    m.position.set(x,y,z); m.name=name;
    parent.add(m);
    return m;
  }

  // Each side has a broad continuous belt, a guard and a moving set of
  // crossbars. The rounded end caps keep the contact surface uninterrupted.
  const links=32, radius=.342, run=1.54, arc=Math.PI*radius, loop=2*run+2*arc;
  function roll(bars,travel){
    const m=new THREE.Matrix4();
    for(let i=0;i<links;i++){
      const s=((i*loop/links+travel)%loop+loop)%loop;
      let x,y,angle;
      if(s<run){ x=s-run/2;y=radius;angle=0; }
      else if(s<run+arc){
        angle=(s-run)/radius;x=run/2+radius*Math.sin(angle);y=radius*Math.cos(angle);
      }else if(s<run*2+arc){ x=run/2-(s-run-arc);y=-radius;angle=Math.PI; }
      else{
        angle=Math.PI+(s-run*2-arc)/radius;x=-run/2+radius*Math.sin(angle);y=radius*Math.cos(angle);
      }
      m.makeRotationZ(-angle);m.setPosition(x,y+radius+.055,0);bars.setMatrixAt(i,m);
    }
    bars.instanceMatrix.needsUpdate=true;
  }
  function track(side) {
    const frame=new THREE.Group(), k=kit();
    frame.name='track';frame.position.z=side*.89;
    const h=radius+.055;
    sidePanel(k,dark,0,h,0,run+2*radius,.684,.37,.339);
    sidePanel(k,rubber,0,h,.18*side,2.136,.623,.041,.305);
    // Recessed chain channel and the long stone guard over the rollers.
    sidePanel(k,dark,0,h,side*.201,2.036,.576,.024,.286);
    sidePanel(k,coal,0,h,side*.216,1.97,.538,.041,.265);
    sidePanel(k,slate,0,h,side*.238,1.916,.487,.033,.242);
    for(const s of [-1,1]){
      k.box(yellow,s*.485,h,side*.256,.504,.014,.009);
      for(const q of [-1,1]){
        k.disk(dark,s*.696,h+q*.155,.256*side,.021,.012,'z',8);
        k.disk(steel,s*.696,h+q*.155,.264*side,.009,.006,'z',6);
      }
      for(let j=0;j<8;j++)k.disk(0x090b10,j*.192-.672,h+s*.31,side*.199,.024,.012,'z',8);
      // Small fork motif repeated from the crown, between two fine pinstripes.
      k.box(yellow,s*.049,h+.036,side*.257,.126,.027,.01,0,.67*s);
    }
    k.box(yellow,0,h-.047,side*.257,.029,.091,.01);
    k.ring(0x555a62,0,h,side*.254,.149,.008,'z');
    frame.add(k.mesh('running gear'));
    const cleat=[new THREE.BoxGeometry(.134,.038,.4).translate(0,-.009,0)];
    for(const s of [-1,1])cleat.push(new THREE.BoxGeometry(.059,.028,.205)
      .rotateY(s*.24).translate(.005,.016,s*.095));
    const bars=new THREE.InstancedMesh(mergeGeoms(cleat),stdMat(0x242831,{roughness:.83}),links);
    bars.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    bars.name='grousers';bars.frustumCulled=false;bars.castShadow=true;
    roll(bars,0);frame.add(bars);
    return frame;
  }

  function lens(k,x,y,z,axis,s,r){
    for(const [scale,c,t] of [[1,dark,0],[.78,0x464c57,.011],[.66,0x080b12,.017],[.38,0x163455,.022],[.18,0x96e5ff,.025]]){
      const dx=axis==='x'?s*t:0,dz=axis==='z'?s*t:0;
      k.disk(c,x+dx,y+(scale<.2?r*.13:0),z+dz,r*scale,.011,axis,16);
    }
  }

  function body(){
    const g=new THREE.Group(),k=kit();
    g.name='Pip';
    k.box(dark,0,.6,0,2.04,.65,1.30,.24);
    k.box(coal,.101,.844,0,1.92,.146,1.625,.194);
    k.add(shell([[.85,1.81,1.55,.162],[.91,1.876,1.67,.17],[1.01,1.91,1.69,.171],
      [1.04,1.85,1.6,.16]]),rubber,.121,0,0);
    // The yellow rear fairing tapers down between the two belts.
    k.add(shell([[.396,.26,.91,.104,-.935],[.44,.35,1.04,.112,-.94],
      // Return underneath the lid.
      [.935,.52,1.53,.156,-.874],[1.072,.49,1.51,.16,-.874],
      [1.095,.412,1.401,.137,-.874]]),yellow,0,0,0);
    k.box(dark,-1.111,.587,0,.117,.336,.87,.055);
    k.box(coal,-1.167,.587,0,.025,.293,.824,.012);
    for(const s of [-1,1]){
      lens(k,-1.136,.923,s*.14,'x',-1,.067);
      lamp(g,'rear lamp',0xfff8d9,-.89,.993,s*.758,.252,.05,.041);
      g.add(track(s));
    }
    // Lower seam, sloped shoulders and the raised spine of the lid.
    k.add(shell([[1.02,2.08,1.55,.2,-.04],[1.084,2.105,1.56,.20,-.04],
      // Shoulder starts to slope inward.
      [1.145,2.082,1.528,.19,-.04],[1.335,1.922,1.36,.196,.005,.061],
      [1.38,1.81,1.266,.18,.018,.057]]),coal,0,0,0);
    k.add(shell([[1.27,1.89,1.363,.18,0,.054],[1.344,1.849,1.308,.18,0,.055],
      // Crown bevel.
      [1.405,1.715,1.121,.18,0,.055],[1.411,1.66,1.054,.163,0,.055]]),slate,0,0,0);
    k.box(0x191d25,-.173,1.413,0,.993,.008,.009,0,.055);
    k.box(0xf63b24,-.91,1.308,0,.23,.114,.33,.049,.16);
    k.disk(dark,-.04,1.415,0,.105,.026);
    k.disk(0xf88730,-.04,1.442,0,.084,.034);
    k.disk(cream,-.04,1.464,0,.052,.012);
    for(const s of [-1,1]){
      k.add(shell([[.973,.799,.43,.071],[1.007,.898,.481,.087],
        // Taper to the aerial mounts.
        [1.194,.861,.465,.076],[1.232,.778,.405,.076],
        [1.241,.732,.373,.06]]),yellow,.426,0,s*.839);
      lens(k,.503,1.106,s*1.073,'z',s,.085);
      k.disk(cream,.314,1.098,s*1.076,.02,.012,'z',12);
      k.disk(cream,.244,1.098,s*1.076,.02,.012,'z',12);
      const x=.213,z=s*.925;
      k.disk(coal,x,1.252,z,.091,.062);
      k.disk(dark,x,1.405,z,.047,.292);
      k.disk(coal,x,1.682,z,.067,.297);
      k.add(new THREE.SphereGeometry(.067,14,8),coal,x,1.831,z);
      k.disk(0x393f4a,x,1.565,z,.071,.035);
      k.box(cream,.552,1.285,s*.709,.363,.034,.044,0,.054);
      for(let i=0;i<6;i++){
        k.add(new THREE.BoxGeometry(.032,.051,.145).rotateX(s*.36),
          dark,-.628+i*.077,1.346+i*.0042,s*.589,0,0,.055);
      }
      k.add(new THREE.BoxGeometry(.028,.013,.132),yellow,.624,1.452,s*.052,0,-s*.66);
    }
    k.disk(coal,-.707,1.195,-.721,.056,.161);
    k.box(yellow,.537,1.445,0,.088,.012,.03,0,.055);
    k.disk(coal,-.707,1.547,-.721,.012,.591);
    k.disk(rubber,-.707,1.854,-.721,.018,.069);
    k.box(dark,.99,.934,0,.228,.859,.914,.107);
    k.disk(steel,1.068,.68,0,.302,.25,'x');
    k.disk(dark,1.151,.68,0,.22,.14,'x');
    g.add(k.mesh('shell'));
    lamp(g,'led',0x8beadc,-1.143,.796,0,.035,.041,.326);
    return g;
  }

  function mower(k) {
    // Floating skirt, inset impact strip and a raised bonnet with a falling nose.
    k.box(dark,.036,.201,0,1.814,.141,2.128,.322);
    k.box(0x34363e,.031,.264,0,1.789,.063,2.103,.315);
    k.add(shell([[.27,1.725,2.039,.295],[.314,1.642,1.974,.277],
      [.402,1.609,1.945,.281],[.437,1.592,1.917,.274]]),rubber,.047,0,0);
    k.add(shell([[.427,1.601,1.93,.273],[.468,1.613,1.932,.273],
      // Slope toward the lights.
      [.659,1.571,1.884,.269,0,-.055],[.82,1.344,1.708,.258,-.036,-.055],
      // Upper rim.
      [.845,1.288,1.66,.244,-.036,-.055]]),slate,.043,0,0);
    k.add(shell([[.806,1.268,1.414,.24,-.076,-.066],[.851,1.244,1.388,.237,-.076,-.066],
      // Raised center shroud.
      [1.084,.986,.943,.143,-.189,-.26],[1.11,.924,.872,.131,-.193,-.26]]),coal,0,0,0);
    k.add(shell([[1.11,.922,.862,.122,-.194,-.26],[1.14,.858,.796,.111,-.194,-.26]]),slate,0,0,0);
    k.box(dark,-.695,.829,0,.36,.517,.685,.102);
    k.box(coal,-.672,1.106,0,.325,.116,.539,.062);
    k.box(0x141519,.803,.598,0,.142,.184,.363,.039,-.17);
    k.box(0x11141b,.784,.703,0,.181,.079,.324,.033,-.32);
    for(const s of [-1,1]){
      k.box(cream,.853,.535,s*.351,.033,.068,.287,.014,-.148);
      sidePanel(k,dark,0,.602,s*.946,.964,.299,.058,.062);
      for(const q of [-1,1]){
        sidePanel(k,slate,q*.238,.554,s*.975,.173,.146,.025,.026);
        k.disk(rubber,q*.238,.554,s*.99,.059,.025,'z');
        k.disk(steel,q*.238,.554,s*1.007,.029,.022,'z',6);
      }
      // The inner return of the handle stays dark in side view.
      sidePanel(k,yellow,0,.725,s*.96,1.024,.132,.131,.049);
      for(const q of [-1,1])sidePanel(k,yellow,q*.454,.605,s*.96,.118,.304,.131,.04);
      k.box(yellow,0,.757,s*.878,.95,.05,.173,.024);
      k.add(rounded(.264,.12,.242,.071),yellow,.353,.87,s*.499,0,s*.213,-.137);
      k.add(rounded(.143,.022,.133,.049),0xe7ad12,.384,.923,s*.494,0,s*.213,-.137);
      k.disk(cream,.414,.924,s*.512,.024,.012);
    }
    k.add(new THREE.TorusGeometry(.073,.009,6,24),yellow,.11,1.068,0,Math.PI/2,0,-.253);
    k.add(new THREE.BoxGeometry(.059,.018,.017),yellow,.144,1.072,0,0,0,-.253);
    k.box(yellow,-.462,1.218,0,.026,.01,.351,0,-.254);
  }

  // A bent flat ribbon on either side winds snow toward the middle.
  function auger(side,phase){
    const p=[],f=[];
    for(let i=0;i<=48;i++){
      const t=i/48,a=phase+t*Math.PI*2.46;
      for(const r of [.222,.371])for(const edge of [-1,1]){
        p.push(.323+r*Math.cos(a),.586+r*Math.sin(a),side*(.094+t*.806)+edge*.014);
      }
      if(i===0)continue;
      const o=4*(i-1);
      for(const [u,v] of [[0,1],[1,3],[3,2],[2,0]]){
        const a=o+u,b=o+v;
        if(side===1)f.push(a,b,a+4,b,b+4,a+4);
        else f.push(a,a+4,b,b,a+4,b+4);
      }
    }
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setIndex(f);
    g.computeVertexNormals();return g;
  }
  function snow(k){
    k.box(coal,-.393,.685,0,.755,1.024,1.657,.131);
    k.box(dark,-.141,.633,0,.179,.932,2.044,.06);
    k.box(rubber,.307,.172,0,1.079,.082,2.069,.045);
    k.box(steel,.82,.167,0,.092,.058,2.081,.025);
    k.box(coal,.165,1.092,0,1.246,.239,2.124,.122);
    k.box(rubber,.374,1.203,0,.582,.047,1.693,.097);
    k.box(yellow,.383,1.235,0,.353,.036,1.415,.058);
    k.disk(0x525864,.323,.586,0,.062,2.079,'z');
    k.disk(rubber,.323,.586,0,.143,.229,'z');
    k.disk(slate,.323,.586,0,.103,.141,'z');
    for(const s of [-1,1]){
      k.add(shell([[.138,1.061,.138,.03,.262],[.198,1.101,.142,.033,.26],
        // Swept cheek.
        [.52,1.018,.138,.04,.158],[1.14,1.067,.142,.039,.071]]),coal,0,0,s*.993);
      k.add(shell([[.247,.246,.049,.012,.252],[.345,.416,.056,.016,.227],
        // Yellow corner cap.
        [.824,.581,.054,.016,.109],[.913,.357,.041,.012,.021]]),yellow,0,0,s*1.066);
      k.box(cream,.788,1.079,s*.609,.038,.067,.364,.016);
      k.add(auger(s,0),0x393e47,0,0,0);
      k.add(auger(s,Math.PI),rubber,0,0,0);
      k.disk(steel,.323,.586,s*.903,.104,.054,'z');
      k.box(0x3b4149,.316,.59,s*.772,.628,.057,.043,.018,.206);
      k.disk(dark,.391,.879,s*1.068,.052,.044,'z',8);
      k.disk(steel,.391,.879,s*1.088,.023,.024,'z',6);
      k.disk(coal,.442,1.28,s*.56,.073,.129);
    }
    // Guard rail with two short uprights and a separate yellow top handle.
    line(k,slate,[[-.25,1.302,-1.025],[.537,1.302,-1.025],[.763,1.302,-.968],
      [.819,1.302,-.78],
      // Front rail.
      [.819,1.302,0],[.819,1.302,.78],[.763,1.302,.968],
      [.537,1.302,1.025],[-.25,1.302,1.025]],.064,36);
    k.disk(yellow,.442,1.348,0,.054,1.704,'z');
    for(let i=0;i<4;i++){
      const y=.228+.112*i,x=.92-.039*i;
      line(k,0x464c53,[[x-.237,y,-.976],[x-.061,y,-.93],[x,y,-.832],
        [x,y,0],[x,y,.832],[x-.061,y,.93],[x-.237,y,.976]],.012,36);
    }
    k.disk(dark,-.218,1.23,0,.339,.087);
    k.disk(slate,-.218,1.298,0,.296,.084);
    k.disk(coal,-.218,1.345,0,.267,.056);
    // Local +X is the discharge axis before the chute swivels to one side.
    const yaw=outletAngle,dx=Math.cos(yaw),dz=-Math.sin(yaw);
    k.add(shell([[1.33,.451,.464,.112],[1.59,.389,.422,.076,.056],
      // Neck.
      [1.94,.345,.414,.066,.157],[2.112,.354,.418,.056,.211]]),coal,-.218,0,0,0,yaw);
    function hood(c,u,y,w,h,d,r,tilt){
      k.add(rounded(w,h,d,r).rotateZ(tilt),c,-.218+u*dx,y,u*dz,0,yaw);
    }
    hood(0x313743,.295,2.092,.508,.344,.473,.088,.78);
    hood(0x262933,.485,2.208,.432,.348,.49,.066,.501);
    hood(0x080a0e,.68,2.315,.016,.282,.417,.006,.501);
    // Four walls extend past the recessed dark throat.
    for(const s of [-1,1]){
      hood(coal,.72-s*.077,2.338+s*.14,.168,.033,.487,.013,.501);
      const wall=rounded(.17,.315,.038,.015).rotateZ(.501).translate(0,0,s*.225);
      k.add(wall,coal,-.218+.72*dx,2.338,.72*dz,0,yaw);
    }
    hood(yellow,.469,2.408,.261,.043,.416,.026,.501);
    for(const s of [-1,1]){
      const hinge=new THREE.CylinderGeometry(.089,.089,.074,16).rotateX(Math.PI/2);
      k.add(hinge,yellow,-.218+.382*dx-s*.247*dz,2.139,.382*dz+s*.247*dx,0,yaw);
    }
    return new THREE.Vector3(-.218+.803*dx,2.382,.803*dz);
  }

  function blower(k){
    const y=1.036;
    k.box(dark,-.451,.715,0,.59,.905,1.025,.109);
    k.box(coal,-.232,.314,0,.824,.278,1.079,.117);
    k.box(slate,.109,.187,0,1.449,.105,1.61,.181);
    k.box(dark,.127,.244,0,1.357,.041,1.507,.165);
    // Scroll case, stepped inlet, separate rotor blades and a spoke guard.
    k.disk(0x22262f,-.056,y,0,.748,.638,'x',48);
    k.disk(rubber,.266,y,0,.722,.109,'x',48);
    k.disk(0x343841,.317,y,0,.671,.099,'x',48);
    k.disk(dark,.387,y,0,.546,.117,'x',48);
    k.ring(0x595e65,.448,y,0,.475,.022,'x');
    k.ring(yellow,.459,y,0,.503,.039,'x');
    k.ring(rubber,.476,y,0,.431,.027,'x');
    for(let j=0;j<14;j++){
      const a=j*Math.PI/7;
      const blade=new THREE.BoxGeometry(.064,.314,.057).rotateX(.54)
        .translate(.481,.251,0).rotateX(a);
      k.add(blade,0x2d313b,0,y,0);
      k.add(new THREE.BoxGeometry(.032,.361,.016).translate(.527,.281,0).rotateX(a),0x626670,0,y,0);
    }
    for(const r of [.278,.418])k.ring(0x4a4e57,.538,y,0,r,.012,'x');
    k.disk(rubber,.517,y,0,.156,.112,'x');
    k.disk(yellow,.587,y,0,.127,.048,'x');
    k.disk(honey,.614,y,0,.041,.011,'x',8);
    for(const s of [-1,1]){
      const points=[];
      for(let i=0;i<=8;i++){
        const a=i*.156;
        points.push([.214,y+.727*Math.sin(a),s*.727*Math.cos(a)]);
      }
      line(k,slate,points,.083);
      k.add(rounded(.075,.294,.048,.023),cream,.322,1.351,s*.665,-s*.451);
    }
    k.add(shell([[1.565,.441,.353,.069,.307],[1.698,.513,.733,.084,.296],
      // Top of the sensor cover.
      [1.801,.478,.688,.09,.298],[1.857,.359,.449,.087,.314]]),yellow,0,0,0);
    for(const s of [-1,1])lens(k,.554,1.702,s*.159,'x',1,.071);
    // Tangent outlet curls out beside the inlet just above the skid.
    const bend=[[.03,.424,.489],[.268,.421,.235],[.459,.428,-.076],
      [.553,.439,-.413],[.769,.417,-.667]];
    line(k,coal,bend,.161,28);
    const nozzle=new THREE.Vector3(.77,.417,-.667);
    const direction=new THREE.Vector3(.72,-.073,-.69).normalize();
    for(const [t,r,len,c] of [[-.05,.166,.108,slate],[.012,.149,.015,0x06080c]]){
      const edge=new THREE.CylinderGeometry(r,r,len,24);
      edge.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(
        new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),direction)));
      const p=nozzle.clone().addScaledVector(direction,t);
      k.add(edge,c,p.x,p.y,p.z);
    }
    const lip=new THREE.CylinderGeometry(.163,.168,.072,24,1,true);
    lip.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(
      new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),direction)));
    k.add(lip,rubber,.795,.414,-.691);
    return nozzle.addScaledVector(direction,.075);
  }

  function tool(name){
    const g=new THREE.Group(),k=kit();
    g.name=name;
    k.disk(coal,-.643,.68,0,.184,.785,'x');
    k.disk(yellow,-.73,.68,0,.231,.127,'x');
    const tip={mower,snow,blower}[name](k);
    g.add(k.mesh('tool'));
    if(tip){
      const outlet=new THREE.Object3D();
      outlet.name='outlet';outlet.position.copy(tip);g.add(outlet);
    }
    return g;
  }
  function pad(){
    const g=new THREE.Group(),k=kit();
    k.box(coal,0,.06,0,4,.12,3,.06);
    for(const s of [-1,1]){
      k.box(slate,0,.118,s*1.32,3.65,.028,.185,.013);
      for(let i=0;i<4;i++)k.box(yellow,-1.23+i*.82,.138,s*1.32,.56,.018,.068);
    }
    g.add(k.mesh('body'));
    const mark=new THREE.Mesh(new THREE.TorusGeometry(.725,.04,6,40),stdMat(yellow));
    mark.name='mark';mark.rotation.x=Math.PI/2;mark.position.y=.12;g.add(mark);
    lamp(g,'signal',ice,1.715,.133,0,.124,.048,.822);
    return g;
  }
  return {body,tool,pad,mount,outletAngle,roll};
})();
const makeChargePad=Pip.pad, buildModuleMesh=Pip.tool;
let trackPhase=0;
function rollTracks(distance){
  trackPhase+=distance;
  for(const belt of activeBelts)Pip.roll(belt,trackPhase);
}
