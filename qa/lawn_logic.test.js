const assert=require('node:assert/strict');
const {test}=require('node:test');
const planner=require('../src/lawn_logic');
const poly=[[16,12],[50,12],[50,42],[16,42]];
const blockers=[{x:31,z:25,r:3.4},{x:40,z:37,hw:1.4,hz:1.4}];

function check(plan,outline,obstacles){
  assert.ok(!plan.error,plan.error);
  assert.ok(plan.route.length>=2);
  let metres=0;
  for(let i=1;i<plan.route.length;i++){
    const [x,z]=plan.route[i-1],[u,v]=plan.route[i];
    const len=Math.hypot(u-x,v-z);
    assert.ok(len>0 && (u===x||v===z));
    metres+=len;
    for(let d=0;d<=len;d+=.1){
      const p=[x+(u-x)*d/len,z+(v-z)*d/len];
      assert.ok(planner.allowed(p,outline,obstacles,2.25),'Clearance at '+p);
    }
  }
  assert.ok(Math.abs(plan.metres-metres)<.0001);
}

test('Keeps clear of a no-go circle and building on both row axes',()=>{
  for(const v of [true,false]){
    const plan=planner.plan(poly,blockers,v);
    check(plan,poly,blockers);
    assert.deepEqual(plan,planner.plan(poly,blockers,v));
    assert.equal(plan.route[0][v?0:1],plan.route[1][v?0:1]);
    assert.equal(plan.sections,1);
  }
});
test('Concave outline uses only connected segments and never shortcuts a corner',()=>{
  const elbow=[[16,12],[50,12],[50,25],[28,25],[28,42],[16,42]];
  check(planner.plan(elbow,[]),elbow,[]);
});
test('Splits islands around solid obstacles and crosses a traversable driveway',()=>{
  const b={x:36,z:24,hw:2,hz:22};
  const left=planner.plan(poly,[b]),right=planner.plan(poly,[b],false,1);
  assert.equal(left.sections,2);assert.equal(right.sections,2);
  check(left,poly,[b]);check(right,poly,[b]);
  assert.ok(left.route.every(p=>p[0]<36)&&right.route.every(p=>p[0]>36));
  const through=planner.plan(poly,[{...b,passage:true}]);
  assert.equal(through.sections,1);
  assert.ok(through.route.some(([x])=>x<34)&&through.route.some(([x])=>x>38));
});
test('Rejects unclosed, too narrow and self-intersecting outlines',()=>{
  for(const points of [[],poly.slice(0,2),[[22,10],[25,10],[25,40],[22,40]],[poly[0],poly[2],poly[1],poly[3]]])
    assert.ok(planner.plan(points,[]).error);
});

test('Snow rows begin on the dock side and avoid the protected patch',()=>{
  const snow=[[173,-26.5],[193,-26.5],[193,-16],[173,-16]];
  for(const vertical of [true,false]){
    const free=planner.plan(snow,[],vertical,0,true);
    check(free,snow,[]);
    assert.ok(free.route[0][0]>189);
    const spots=[{x:179,z:-21,r:2.8}];
    check(planner.plan(snow,spots,vertical,0,true),snow,spots);
  }
});
