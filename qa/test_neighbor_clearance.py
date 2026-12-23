"""Manual driving past and towards residents in the built Christmas world."""
from pathlib import Path
import sys

from playwright.sync_api import sync_playwright

GAME = Path(__file__).resolve().parents[1] / 'index.html'


def check(browser, game, dt):
    page = browser.new_page(reduced_motion='reduce')
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.add_init_script("""window.requestAnimationFrame=()=>0;
        addEventListener('DOMContentLoaded',()=>{renderer.render=()=>{}})""")
    page.add_init_script(path=Path(__file__).with_name('clock.js'))
    page.goto(game.as_uri())
    ev = page.evaluate
    ev("""()=>{
        save.delivery='ready'; $('startBtn').click(); __step(1000,50);
        startFree('mow'); __step(1100,50);
        if(phase!=='work' || mission?.id!=='mow' || autoMode || uiLock || FirstYard.active())
            throw Error('Expected manual summer mowing');
    }""")

    # Keep the actual actors and all their colliders at their settled positions.
    # Only advance the driving tick, so their schedules cannot move the goalposts.
    for name in ('June', 'Robert'):
        for offset in (2, -2, 0, 1.1):
            case = (name, offset, dt)
            ev("""([name,offset,dt])=>{
                const p=name==='June' ? Neighbors.focus('june').position : LIFE.npcs.henderson;
                if(p.hidden) throw Error('Resident hidden');
                const {x,z}=p, lane=z+offset;
                Object.assign(robotState,{x:x-6,z:lane,heading:0,speed:0});
                tickRobot(dt);
                window.laneTest={x,z,lane,dt};
            }""", list(case))
            page.keyboard.down('ArrowUp')
            result = ev("""()=>{
                const {x,z,lane,dt}=laneTest, s=robotState;
                if(!keys.arrowup) throw Error('Forward key ignored');
                let closest=Infinity, maxDrift=0, slow=false;
                // Independent 75 cm body envelope. Check the attachment as
                // well as the tracks, even for an off-centre approach.
                for(let i=0;i<Math.round(1.55/dt);i++){
                    tickRobot(dt);
                    closest=Math.min(closest,rigClearance(x,z)-.75);
                    maxDrift=Math.max(maxDrift,Math.abs(s.z-lane));
                    if(Math.abs(s.x-x)<2.5 && s.speed<=2) slow=true;
                }
                const parked=s.x, tread=trackPhase, speed=s.speed;
                for(let i=0;i<Math.round(.4/dt);i++)tickRobot(dt);
                return {dx:parked-x,closest,speed,slow,maxDrift,
                        still:s.x===parked && s.z===lane && s.speed===0 && tread===trackPhase};
            }""")
            page.keyboard.up('ArrowUp')
            assert result['maxDrift'] < 1e-6 and result['closest'] > .02, (case, result)
            if abs(offset) == 2:
                assert result['dx'] > 3 and result['speed'] > 2 and not result['slow'], (case, result)
            else:
                assert result['still'] and result['speed'] == 0, (case, result)
                assert result['dx'] < 0 and result['closest'] < .26, (case, result)
                page.keyboard.down('ArrowDown')
                reverse = ev("""()=>{
                    const {x,z,lane,dt}=laneTest, s=robotState, parked=s.x;
                    for(let i=0;i<Math.round(.55/dt);i++)tickRobot(dt);
                    return keys.arrowdown && s.x<parked-1 && s.z===lane &&
                           s.speed<0 && rigClearance(x,z)-.75>1;
                }""")
                page.keyboard.up('ArrowDown')
                assert reverse, ('Reverse blocked', case, result)
        print(f'{name} at {1/dt:g} Hz passed on both sides, stopped head-on and off-centre, reversed')
    assert not errors, errors
    page.close()


if __name__ == '__main__':
    build = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else GAME
    with sync_playwright() as pw:
        browser = pw.chromium.launch(args=['--enable-unsafe-swiftshader'])
        for dt in (.05, 1/60):
            check(browser, build, dt)
        browser.close()
