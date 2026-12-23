"""After building, run with Playwright Chromium installed. No saved user data needed."""
from pathlib import Path
from playwright.sync_api import sync_playwright
from world_start import unbox_if_needed

BUILD = Path(__file__).resolve().parents[1] / 'index.html'


def test_dock():
    with sync_playwright() as pw:
        browser = pw.chromium.launch(headless=True, args=['--enable-unsafe-swiftshader'])
        page = browser.new_page(viewport={'width': 1280, 'height': 800}, reduced_motion='reduce', offline=True)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.set_default_timeout(8000)
        page.add_init_script("""window.requestAnimationFrame=()=>0;
            addEventListener('DOMContentLoaded',()=>{renderer.render=()=>{}})""")
        page.add_init_script(path=Path(__file__).with_name('clock.js'))
        page.goto(BUILD.as_uri())
        page.locator('#startBtn').click()
        page.evaluate('__step(1600,50)')
        unbox_if_needed(page)
        assert page.evaluate("phase !== 'intro' && !uiLock && !flight")
        assert page.evaluate("""Dock.status()==='docked' && Math.abs(robot.position.y -
            groundH(DOCK.x,DOCK.z) - (PAD_SURFACE.height-ROVER_TRACKS.bottom+ROVER_TRACKS.lug)*WORLD_RIG_SCALE)<.002""")
        page.keyboard.down('w')
        page.evaluate('__step(920,40)')
        page.keyboard.up('w')
        page.evaluate('__step(560,40); bat.v = 32')
        assert page.evaluate("robotState.x < DOCK.x-5 && Dock.status()==='idle' && !startCharge()")
        page.locator('#dockBtn').click()
        page.evaluate('__step(480,40)')
        assert page.evaluate('batReturn && !bat.charging')
        page.keyboard.down('a')
        page.evaluate('__step(200,40)')
        page.keyboard.up('a')
        assert page.evaluate("Dock.status()==='idle' && !batReturn")
        page.locator('#dockBtn').click()
        page.evaluate('__step(13000,40)')
        assert page.evaluate("Dock.status()==='charging' || Dock.status()==='docked'")
        assert page.evaluate('Math.abs(robotState.x - DOCK.x)<.04 && Math.abs(robotState.z - DOCK.z)<.04')
        page.evaluate('bat.v=52; startCharge(); tickRobot(.016); Town.frame(100)')
        page.locator('#dockBtn').click()
        paused = page.evaluate('bat.v')
        page.evaluate('__step(400,40)')
        assert page.evaluate("Dock.status()==='docked' && !bat.charging && bat.v") == paused
        page.locator('#dockBtn').click()
        page.evaluate('__step(5800,40)')
        assert page.evaluate("bat.v===100 && Dock.status()==='docked'")
        print('Open World, undock, cancel, return, pause and resume passed')

        # Simulate the automatic low-battery takeover and every mission spawn.
        # Steering and collisions run through the same code as a live frame.
        routes = page.evaluate("""() => Object.entries(FREE_START).map(([mode, pose],i) => {
          Dock.cancel();
          const [x,z,heading]=pose;
          Object.assign(robotState,{x,z,heading,speed:0});
          bat.v=i?42:19; bat.low=false;
          if(i)Dock.request();
          const trace=[];
          let maxStep=0,wrongCharge=false;
          for(let t=0;t<1800;t++){
            const px=robotState.x,pz=robotState.z;
            tickRobot(.05);
            const state=Dock.status();
            if(trace.at(-1)!==state)trace.push(state);
            const {x,z,heading}=robotState;
            maxStep=Math.max(maxStep,Math.hypot(x-px,z-pz));
            if(bat.charging&&(Math.hypot(x-DOCK.x,z-DOCK.z)>.12||Math.abs(wrapA(heading-Math.PI))>.07))wrongCharge=true;
            if(state==='docked')break;
          }
          return {mode, trace, maxStep, wrongCharge, battery:bat.v};
        })""")
        for route in routes:
            assert route['trace'][-5:] == ['returning','aligning','reversing','charging','docked'], route
            assert not route['wrongCharge'] and route['battery'] == 100 and route['maxStep'] < 1, route
        print('Automatic takeover and all starting areas reached the coil')

        # The snow head fits alongside this wall, but swinging it directly
        # toward the dock catches the back of a track on the first turn.
        clearance_route = page.evaluate("""() => {
          const s=robotState;
          Dock.cancel();
          setModule('snow');
          Object.assign(s,{x:-128.08,z:-97,heading:Math.PI/2,speed:0});
          bat.v=55;bat.low=false;
          if(!Drive.fits(s.x,s.z,s.heading)||!Dock.afterWork())throw Error('Bad return start');
          for(let n=0;n<1800 && Dock.status()!=='docked';n++){
            const {x,z}=s;
            tickRobot(.05);
            if(Math.hypot(x-s.x,z-s.z)>.81)throw Error('Unexpected teleport');
            if(n<60&&!Drive.fits(s.x,s.z,s.heading))throw Error('Hit the wall');
          }
          setModule('mower');
          return [Dock.status(),bat.v];
        }""")
        assert clearance_route == ['docked', 100], clearance_route
        print('Narrow winter departure passed')

        # Check the leading and trailing contact patches on both tracks,
        # including the visible attachment throughout a module swap.
        clearance = page.evaluate("""() => {
          const {toe,head,half,height}=PAD_SURFACE;
          const v=new THREE.Vector3(), mat=new THREE.Matrix4(), tracks=[];
          robot.traverseVisible(o=>{if(o.name==='track')tracks.push(o)});
          if(tracks.length!==2 || !tracks.every(o=>o.isGroup))
            throw Error('Expected two track groups');
          const base=groundH(DOCK.x,DOCK.z);
          function gaps(part,track){
            const result=track?[Infinity,Infinity]:[Infinity];
            part.traverseVisible(mesh=>{
              if(!mesh.isMesh)return;
              const vertices=mesh.geometry.attributes.position;
              for(let k=0;k<(mesh.isInstancedMesh?mesh.count:1);k++){
                if(mesh.isInstancedMesh){
                  mesh.getMatrixAt(k,mat);
                  mat.premultiply(mesh.matrixWorld);
                } else mat.copy(mesh.matrixWorld);
                for(let i=0;i<vertices.count;i++){
                  v.fromBufferAttribute(vertices,i).applyMatrix4(mat);
                  const x=(v.x-DOCK.x)/WORLD_RIG_SCALE, z=(v.z-DOCK.z)/WORLD_RIG_SCALE;
                  const onPad=x>=toe && x<=head && Math.abs(z)<=half;
                  if(track && !onPad)throw Error('Track outside charging surface');
                  if(track && Math.abs(x)<.4)continue;
                  const end=track&&x>0?1:0;
                  result[end]=Math.min(result[end],v.y-base-(onPad?height*WORLD_RIG_SCALE:0));
                }
              }
            });
            if(!result.every(Number.isFinite))throw Error('Missing contact geometry');
            return result;
          }
          return ['snow','blower','mower'].map(key=>{
            trySwap(key);
            if(robotState.module!==key)throw Error('Could not fit '+key);
            let min=Infinity,max=-Infinity,tool=Infinity;
            for(let j=0;j<14;j++){
              tickRobot(.04);
              robot.updateMatrixWorld(true);
              for(const track of tracks){
                const ends=gaps(track,true);
                min=Math.min(min,...ends);
                max=Math.max(max,...ends);
              }
              tool=Math.min(tool,...gaps(moduleMeshes[key],false));
            }
            return {key,min,max,tool};
          });
        }""")
        for module in clearance:
            assert module['min'] >= -.002 and module['max'] < .012, module
            assert module['tool'] >= -.002, module
        print('Both tracks seated during every swap', clearance)
        assert not errors, errors
        browser.close()


if __name__ == '__main__':
    test_dock()
