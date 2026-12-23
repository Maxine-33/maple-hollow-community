// Coordinates in metres in the same XZ frame as the world.
// The route is a sequence of real drive segments. No jumps across exclusions.
const LawnPlanner = (() => {
  'use strict';
  const pitch = 1.45, buffer = 2.35;
  const dist = (a,b) => Math.hypot(a[0]-b[0],a[1]-b[1]);
  const cross = (a,b,c) => (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
  function edgeDistance(p,a,b) {
    const dx=b[0]-a[0], dz=b[1]-a[1];
    const t=Math.min(1,Math.max(0,((p[0]-a[0])*dx+(p[1]-a[1])*dz)/(dx*dx+dz*dz||1)));
    return Math.hypot(p[0]-a[0]-dx*t,p[1]-a[1]-dz*t);
  }
  function simple(poly) {
    const n=poly.length;
    for(let i=0;i<n;i++){
      const a=poly[i], b=poly[(i+1)%n];
      if(dist(a,b)<.05)return false;
      for(let j=i+2;j<n;j++){
        if(!i && j===n-1)continue;
        const c=poly[j],d=poly[(j+1)%n];
        if(cross(a,b,c)*cross(a,b,d)<0 && cross(c,d,a)*cross(c,d,b)<0)return false;
        if(Math.min(edgeDistance(c,a,b),edgeDistance(d,a,b),edgeDistance(a,c,d),edgeDistance(b,c,d))<.001)return false;
      }
    }
    return true;
  }
  function inside([x,z],poly){
    let yes=false;
    for(let i=0,j=poly.length-1;i<poly.length;j=i++){
      const [a,b]=poly[i],[c,d]=poly[j];
      if((b>z)!==(d>z)&&x<(c-a)*(z-b)/(d-b)+a)yes=!yes;
    }
    return yes;
  }
  function allowed(p,poly,blocks,margin){
    if(!inside(p,poly))return false;
    for(let i=0;i<poly.length;i++)
      if(edgeDistance(p,poly[i],poly[(i+1)%poly.length])<margin)return false;
    for(const b of blocks){
      const dx=Math.abs(p[0]-b.x), dz=Math.abs(p[1]-b.z);
      if(b.r!=null ? Math.hypot(dx,dz)<b.r+margin : (dx<b.hw+margin && dz<b.hz+margin))return false;
    }
    return true;
  }
  function plan(poly,blocks,vertical=false,section=0,fromEast=false){
    const fail=error=>({error,route:[],metres:0,area:0});
    if(poly.length<3)return fail('Tap at least three corners to enclose an area.');
    if(!simple(poly))return fail('The boundary crosses itself. Undo the last point.');
    const xs=poly.map(p=>p[0]),zs=poly.map(p=>p[1]);
    const x0=Math.min(...xs),z0=Math.min(...zs);
    const w=Math.max(...xs)-x0, h=Math.max(...zs)-z0;
    if(w>90||h>50)return fail('Stay inside the estate.');
    // Center the grid in the outline, leaving space for the mower to swivel.
    const nx=Math.max(0,1+Math.floor((w-2*buffer)/pitch)),nz=Math.max(0,1+Math.floor((h-2*buffer)/pitch));
    const cols=vertical?nz:nx,rows=vertical?nx:nz;
    const size=rows*cols, grid=Array(size), links=Array.from({length:size},()=>[]);
    // Leave the driveway out of mowing passes but permit transit across it.
    const solid=blocks.filter(b=>!b.passage);
    const lanes=[];

    for(let j=0;j<rows;j++){
      const line=[];
      for(let i=0;i<cols;i++){
        const id=j*cols+i;
        const p=[x0+w/2+((vertical?j:i)-(nx-1)/2)*pitch*(fromEast?-1:1),z0+h/2+((vertical?i:j)-(nz-1)/2)*pitch];
        if(!allowed(p,poly,solid,buffer))continue;
        grid[id]=p;

        for(const k of [i?id-1:-1,j?id-cols:-1]){
          const q=grid[k];
          if(!q||!allowed([(p[0]+q[0])/2,(p[1]+q[1])/2],poly,solid,buffer))continue;
          links[id].push(k);links[k].push(id);
        }
        if(!allowed(p,poly,blocks,buffer))continue;
        if(!line.length || !i || line.at(-1).at(-1)!==id-1 || !links[id].includes(id-1))line.push([]);
        line.at(-1).push(id);
      }
      for(const lane of line){
        lanes.push(lane);

      }
    }
    // Fences or keep-outs can leave multiple unreachable islands. Group
    // them into independently selectable routes, largest first.
    const labels=new Int32Array(size), parts=[];
    for(const lane of lanes){
      const id=lane[0];
      if(!labels[id]){
        parts.push({count:0,lanes:[]});
        const flood=[id];
        labels[id]=parts.length;
        for(let i=0;i<flood.length;i++){
          for(const next of links[flood[i]])if(!labels[next]){
            labels[next]=parts.length;
            flood.push(next);
          }
        }
      }
      const part=parts[labels[id]-1];
      part.count+=lane.length;
      part.lanes.push(lane);
    }
    const sections=parts.filter(p=>p.count>1).sort((a,b)=>b.count-a.count);
    if(!sections.length)return fail('Draw a larger area so Pip has room to turn.');
    if(!Number.isInteger(section)||section<0||section>=sections.length)section=0;
    const selected=sections[section].lanes;
    const endpoints=new Map();
    for(const lane of selected){
      endpoints.set(lane[0],lane);endpoints.set(lane.at(-1),lane);
    }
    // Take the closest uncut row endpoint by traversable distance. This
    // alternates directions in an open field and works down one side of an
    // island before crossing over, instead of detouring on every single row.
    const parent=new Int32Array(size), queue=new Int32Array(size);
    const path=[];
    const visit=(id)=>{
      const lane=endpoints.get(id);
      endpoints.delete(lane[0]);endpoints.delete(lane.at(-1));
      if(id!==lane[0])lane.reverse();
      path.push(...lane);
    };
    visit(selected[0][0]);
    while(endpoints.size){
      const start=path.at(-1);
      parent.fill(-1);parent[start]=start;queue[0]=start;
      let a=0,b=1,goal=-1;
      while(a<b){
        const k=queue[a++];
        if(endpoints.has(k)){goal=k;break;}
        for(const next of links[k])if(parent[next]===-1){parent[next]=k;queue[b++]=next;}
      }
      if(goal===-1)return fail('The route is split. Widen the gap or map one side at a time.');
      const link=[];
      for(let k=parent[goal];k!==start;k=parent[k])link.push(k);
      path.push(...link.reverse());
      visit(goal);
    }
    const route=path.filter((id,i)=>!i||i===path.length-1||id-path[i-1]!==path[i+1]-id).map(id=>grid[id]);
    let area=0;
    for(let x=x0+.5;x<x0+w;x++)for(let z=z0+.5;z<z0+h;z++)
      if(allowed([x,z],poly,blocks,.001))area++;
    return {route,area,section,sections:sections.length,metres:(path.length-1)*pitch};
  }
  return {inside,plan,allowed,dist,pitch,buffer};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=LawnPlanner;
