// Local u runs from shore to the lake. Both the visible planks and the
// contact samples use the same piecewise-linear cross sections.
const LanternPier = (() => {
  const x0=255, z0=-180, yaw=Math.atan2(1.3,2), c=Math.cos(yaw), sn=Math.sin(yaw);
  const start=-1.3, crest=4, end=13.2, top=.56, half=2.75, rail=.28;
  const count=18, spacing=(crest-start)/count;
  const along=(x,z)=>c*(x-x0)-sn*(z-z0);
  const across=(x,z)=>sn*(x-x0)+c*(z-z0);
  const point=(u,v)=>({x:x0+c*u+sn*v,z:z0-sn*u+c*v});
  const heights=Array.from({length:count+1},(_,i)=>{
    const t=i/count;
    return .006+(top-.006)*t*t*(3-2*t);
  });
  function height(u){
    if(u>=crest)return top;
    if(u<=start)return heights[0];
    const n=(u-start)/spacing, i=Math.min(count-1,Math.floor(n));
    return heights[i]+(heights[i+1]-heights[i])*(n-i);
  }
  function covers(x,z,pad=0){
    if(Math.abs(x-x0)>16+pad || Math.abs(z-z0)>12+pad)return false;
    const u=along(x,z);
    return u>=start-pad && u<=end+pad && Math.abs(across(x,z))<=half+pad;
  }
  function surface(x,z,clearance=0){
    return covers(x,z)?height(along(x,z))+clearance:groundH(x,z);
  }
  // The deck is bounded by two continuous curbs and a stop at the lake.
  // The existing sweep handles glancing hits, pivots and the front tool.
  function build(){
    const deck=new THREE.Group();
    deck.name='Lantern Pier';deck.position.set(x0,0,z0);deck.rotation.y=yaw;
    world.add(deck);
    const boards=[],wood=[],trim=[],brass=[],bolts=[];
    function plank(list,a,b,v,width,base,thickness){
      const geo=new THREE.BoxGeometry(b-a,thickness,width);
      geo.translate((a+b)*.5,base+thickness*.5,v);
      const p=geo.attributes.position;
      for(let i=0;i<p.count;i++)p.setY(i,p.getY(i)+height(p.getX(i)));
      geo.computeVertexNormals();
      list.push(geo);
    }
    function beam(list,u,y,v,length,h,w){
      list.push(new THREE.BoxGeometry(length,h,w).translate(u,y,v));
    }
    function add(list,color,name){
      const mesh=new THREE.Mesh(mergeGeoms(list),stdMat(color));
      mesh.name=name;mesh.castShadow=mesh.receiveShadow=true;deck.add(mesh);
    }
    const edges=Array.from({length:count+1},(_,i)=>start+i*spacing);
    for(let i=1;i<=27;i++)edges.push(crest+(end-crest)*i/27);
    for(let i=1;i<edges.length;i++){
      const a=edges[i-1], b=edges[i];
      plank(boards,a,b,0,2*(half-rail+.008),-.19,.19);
      // Thin seams over a continuous deck keep the ramp solid at every joint.
      if(i>1)plank(trim,a,a+.013,0,half*2,.001,.002);
      for(const side of [-1,1]){
        plank(wood,a,b,side*(half-rail*.5),rail,-.24,.42);
        plank(trim,a,b,side*(half-rail*.5),rail-.025,.18,.034);
        const u=(a+b)*.5;
        bolts.push(new THREE.CylinderGeometry(.027,.027,.006,8).translate(u,height(u)+.003,side*(half-.44)));
      }
    }
    function barrier(u,v,hu,hv){
      const p=point(u,v);
      addRectCol(p.x,p.z,hu,hv,yaw);
    }
    for(const side of [-1,1]){
      const v=side*(half-rail*.5);
      barrier((start+end)*.5,v,(end-start)*.5,rail*.5);
      for(const u of [start+.16,1.45,crest,7,10,end-.16]){
        const y=height(u);
        beam(wood,u,(y-1)*.5,v,.27,y+2,.27);
        beam(brass,u,y+.34,v,.278,.064,.278);
        beam(trim,u,y+.5,v,.278,.066,.278);
      }
    }
    beam(wood,end-rail*.5,top-.01,0,rail,.44,2*(half-rail));
    beam(trim,end-rail*.5,top+.221,0,rail,.03,2*(half-rail));
    barrier(end-rail*.5,0,rail*.5,half);
    add(boards,0xb38351,'Lantern Pier deck');
    add(wood,0x855235,'Pier beams');
    add(trim,0x60422d,'Pier edging');
    add(brass,0xffbd42,'Pier post bands');
    add(bolts,0x6b5748,'Pier bolts');
  }
  function arrival(p,module){
    if(!covers(p.x,p.z,2.5)||Drive.fits(p.x,p.z,p.heading,module))return p;
    // A save from before the curbs existed may straddle a new rail.
    return {...point(start-3,0),heading:yaw};
  }
  function departure(s){
    const u=along(s.x,s.z), v=across(s.x,s.z);
    if(u<start-2.4 || u>end || Math.abs(v)>half-rail)return null;
    // Leave by the same lane before joining the town planner on dry land.
    // Face the nearer heading so a nose against the end stop can back out.
    return {...point(start-6.5,v), reverse:Math.cos(s.heading-yaw)>0};
  }
  return {build,covers,surface,arrival,departure};
})();
