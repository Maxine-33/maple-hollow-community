"""Drive the built rover and check its tracks, lights, attachments and discharge."""
from pathlib import Path

from playwright.sync_api import sync_playwright

GAME = Path(__file__).resolve().parents[1] / 'index.html'


def test_rover():
    with sync_playwright() as pw:
        browser = pw.chromium.launch(args=['--enable-unsafe-swiftshader', '--disable-background-networking'])
        page = browser.new_page(viewport={'width': 960, 'height': 600}, offline=True, reduced_motion='reduce')
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.add_init_script('window.requestAnimationFrame=()=>0')
        page.add_init_script(path=Path(__file__).with_name('clock.js'))
        page.goto(GAME.as_uri())
        ev = page.evaluate
        # Draw just the mounted tool checks at low resolution. Keep all
        # simulation ticks, including animation, collisions and particle work.
        ev("""()=>{
            save.delivery='ready';
            renderer.shadowMap.enabled=false;
            renderer.setSize(240,150,false);
            const draw=renderer.render.bind(renderer);
            renderer.render=(...args)=>{if(window.drawTool)draw(...args)};
            $('startBtn').click(); __step(1500,50);
        }""")
        assert ev("""()=>{
            const led=robot.userData.led;
            const sides=activeBelts.map(b=>robot.worldToLocal(b.getWorldPosition(new THREE.Vector3())).z);
            return robot.parent===world && robot.visible && Dock.status()==='docked' &&
                led?.visible && led.material.emissive.getHex()!==0 && !revLight.visible &&
                sides.length===2 && sides[0]*sides[1]<0;
        }""")

        for key, name in [('2', 'snow'), ('3', 'blower'), ('1', 'mower')]:
            page.keyboard.press(key)
            assert ev("""name=>{
                const tool=moduleMeshes[name], drawn=new Set();
                const watch=m=>{if(m.isMesh)m.onAfterRender=()=>drawn.add(m)};
                tool.traverse(watch); activeBelts.forEach(watch);
                window.drawTool=true; __step(1200,50); window.drawTool=false;
                const gl=renderer.getContext();
                if(gl.isContextLost()||gl.getError()!==gl.NO_ERROR)throw Error('WebGL failed');
                return robotState.module===name && tool.parent===robot &&
                    Object.keys(moduleMeshes).every(k=>moduleMeshes[k].visible===(k===name) &&
                        rackModules[k].visible===(k!==name)) &&
                    activeBelts.every(b=>drawn.has(b)) && [...drawn].some(m=>!activeBelts.includes(m));
            }""", name), name

        # Compare the instance transforms themselves. Moving the entire
        # chassis with two static tracks must not pass the driving check.
        for key, sign in [('ArrowUp', 1), ('ArrowDown', -1)]:
            page.keyboard.down(key)
            assert ev("""sign=>{
                const before=activeBelts.map(b=>b.instanceMatrix.array.slice()), phase=trackPhase;
                __step(300,50);
                return sign*robotState.speed>0 && sign*(trackPhase-phase)>0 &&
                    revLight.visible===(sign<0) && activeBelts.every((b,i)=>{
                        const now=b.instanceMatrix.array;
                        return now.every(Number.isFinite) && now.some((v,j)=>v!==before[i][j]);
                    });
            }""", sign), key
            page.keyboard.up(key)
            assert ev("""()=>{
                __step(650,50);
                const phase=trackPhase;
                __step(200,50);
                return robotState.speed===0 && !revLight.visible && trackPhase===phase;
            }""")

        for job in ('snow', 'leaf'):
            ev('job=>{startFree(job); __step(1500,50)}', job)
            page.keyboard.down('ArrowUp')
            assert ev("""job=>{
                __step(1300,50);
                const snow=job==='snow', tool=moduleMeshes[snow?'snow':'blower'];
                const tip=tool.getObjectByName('outlet').getWorldPosition(new THREE.Vector3());
                const bounds=new THREE.Box3().setFromObject(tool);
                const size=bounds.getSize(new THREE.Vector3()).length();
                if(!tool.visible || !mission.zone.done || !Number.isFinite(size) || size<=0 ||
                    !(bounds.distanceToPoint(tip)<size*.1))throw Error('Outlet detached from '+job);
                const fx=world.getObjectByName(snow?'Snow discharge':'Blown maple leaves');
                if(!fx?.visible)return false;
                const points=fx.geometry.attributes.position, p=new THREE.Vector3(), m=new THREE.Matrix4();
                const count=snow?fx.geometry.drawRange.count:fx.count;
                let nearest=Infinity;
                for(let i=0;i<count;i++){
                    if(snow)p.fromBufferAttribute(points,i);
                    else {fx.getMatrixAt(i,m);p.setFromMatrixPosition(m);}
                    nearest=Math.min(nearest,p.distanceTo(tip));
                }
                return nearest<size*(snow?.5:2);
            }""", job), job
            page.keyboard.up('ArrowUp')
        assert not errors, errors
        print('Dual tracks, reverse light, three mounted tools and both live discharge effects passed.')
        browser.close()


if __name__ == '__main__':
    test_rover()
