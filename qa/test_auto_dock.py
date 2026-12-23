"""Offline checks for finishing seasonal jobs and driving back to the pad."""
from pathlib import Path
import sys

from playwright.sync_api import sync_playwright


GAME = Path(__file__).resolve().parents[1] / 'index.html'


def check(browser, game):
    page = browser.new_page(viewport=dict(width=1240, height=800),
                            reduced_motion='reduce', offline=True)
    page.set_default_timeout(6000)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.add_init_script("""window.requestAnimationFrame=()=>0;
        addEventListener('DOMContentLoaded',()=>{renderer.render=()=>{}})""")
    page.add_init_script(path=Path(__file__).with_name('clock.js'))
    page.goto(game.as_uri())
    ev = page.evaluate
    ev("""()=>{
        save.delivery='ready'; $('startBtn').click(); __step(1500,50);
        // Observe mission payouts separately from discovery and tile coins.
        window.payouts=[];
        const reward=JUICE.reward;
        JUICE.reward=(kind,id)=>{
            if(kind==='mission') payouts.push(id);
            return reward(kind,id);
        };
    }""")
    expected = []

    def finish(job, automatic=True):
        # Fill distant tiles up to one tile below the job threshold. The
        # last pass uses the real tool, controls, physics and completion code.
        ev("""job=>{
            startFree(job); __step(1500,50);
            if(!freeMode || mission?.id!==job || phase!=='work' ||
               Object.hasOwn(save,'lawnMap') || FirstYard.active() || autoMode || batReturn)
                throw Error('Expected a fresh, unmapped seasonal job');
            bat.v=60; bat.low=false;
            const z=mission.zone, s=robotState, cells=[];
            for(let i=0;i<z.grid.length;i++)if(z.grid[i]===1){
                const x=z.minX+(i%z.gw+.5)*z.cell;
                const y=z.minZ+(Math.floor(i/z.gw)+.5)*z.cell;
                cells.push({i,d:Math.hypot(x-s.x,y-s.z)});
            }
            cells.sort((a,b)=>b.d-a.d);
            z.done=Math.ceil(.93*z.total)-1;
            for(const {i} of cells.slice(0,z.done))z.grid[i]=2;
            if(z.pct()>=.93)throw Error('Pre-filled too many tiles');
            updateAreaHud();
        }""", job)
        if automatic:
            page.locator('#autoBtn').click()
            assert ev('autoMode && !FirstYard.active()')
        else:
            page.keyboard.down('w')
        try:
            result = ev("""()=>{
                const z=mission.zone, before=z.done;
                for(let i=0;i<160 && mission;i++)tickRobot(.05);
                return {worked:z.done>before && z.pct()>=.93, phase, autoMode,
                        finished:!mission && !freeMode, battery:bat.v};
            }""")
        finally:
            if not automatic:
                page.keyboard.up('w')
        assert result['worked'] and result['finished'] and not result['autoMode'], (job, result)
        assert result['phase'] == 'roam' and result['battery'] > 50, (job, result)
        expected.append(job)
        assert ev('payouts') == expected, job

    def check_idle():
        ev('__step(6000,50)')
        assert ev("Dock.status()==='idle' && !batReturn && !bat.charging && !autoMode")
        assert ev('payouts') == expected

    finish('mow', automatic=False)
    check_idle()
    print('Manual completion did not start a return')

    # Wait for movement before cancelling, then check that the game leaves
    # control with the player even after the previous job has settled.
    finish('leaf')
    ev('__step(800,50)')
    assert ev("batReturn && Dock.status()==='returning'"), ev("[Dock.status(), $('toast').textContent]")
    page.locator('#dockBtn').click()
    check_idle()
    print('Cancelled automatic return stayed cancelled')

    for job in ('mow', 'leaf', 'snow'):
        finish(job)
        trace = ev("""()=>{
            const states=[], s=robotState;
            for(let i=0;i<1800;i++){
                const x=s.x,z=s.z;
                tickRobot(.05);
                if(Math.hypot(s.x-x,s.z-z)>1)throw Error('Skipped part of the return drive');
                const state=Dock.status();
                if(states.at(-1)!==state)states.push(state);
                if(bat.charging && (Math.hypot(s.x-DOCK.x,s.z-DOCK.z)>.12 ||
                   Math.abs(wrapA(s.heading-Math.PI))>.07))throw Error('Charged off the pad');
                if(state==='docked')break;
            }
            return states;
        }""")
        assert trace == ['returning', 'aligning', 'reversing', 'charging', 'docked'], (
            job, trace, ev("[robotState.x, robotState.z, bat.v, $('toast').textContent]"))
        ev('__step(2500,50)')
        assert ev("""Dock.status()==='docked' && !batReturn && !bat.charging &&
            bat.v===100 && Math.hypot(robotState.x-DOCK.x,robotState.z-DOCK.z)<.04"""), job
        assert ev('payouts') == expected, (job, ev('payouts'))
        assert ev('id=>save.dex.postcard.filter(p=>p===id).length', job) == 1
        print(job, 'returned, recharged and paid out once', trace)
    assert not errors, errors
    page.close()


if __name__ == '__main__':
    build = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else GAME
    with sync_playwright() as pw:
        browser = pw.chromium.launch(args=['--enable-unsafe-swiftshader', '--disable-background-networking'])
        check(browser, build)
        browser.close()
