"""Regression tests for Robert's first job and interruptions during mapped mowing."""
from pathlib import Path

from playwright.sync_api import sync_playwright
from test_saved_route import check_return

GAME = Path(__file__).resolve().parents[1] / 'index.html'


def check(browser, mobile):
    page = browser.new_page(viewport=dict(width=390, height=844) if mobile else dict(width=1200, height=750),
                            reduced_motion='reduce', is_mobile=mobile, has_touch=mobile)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.add_init_script("""window.requestAnimationFrame=()=>0;
        addEventListener('DOMContentLoaded',()=>{renderer.render=()=>{}})""")
    page.add_init_script(path=Path(__file__).with_name('clock.js'))
    page.goto(GAME.as_uri())
    ev = page.evaluate
    ev("""()=>{
        save.delivery='ready'; $('startBtn').click(); __step(1000,50);
        startFree('roam'); __step(1000,50);
        $('shortcut').click(); __step(900,50);
        for(let i=0;i<8&&dlgQueue;i++){__step(2000,50);advanceDialogue()}
        __step(1900,50);
    }""")
    assert ev("""mission.id==='mow' && phase==='work' && !autoMode && !zoneMow.done &&
        !$('autoBtn').classList.contains('hidden') && nearestNpc()==='henderson'""")
    if mobile:
        # The first preview saved RTK as locked at 0%. Resume that save
        # without asking the player to wipe their progress.
        ev("autoUnlocked=false; Checkpoint.flush()")
        page.reload()
        assert ev("save.story.active==='mow' && !save.story.autoUnlocked")
        ev("$('startBtn').click(); __step(1000,50)")
        assert ev("autoUnlocked && !autoMode && !zoneMow.done && nearestNpc()==='henderson'")
    ev("$('earthBtn').click();__step(1000,50)")
    assert ev("earthMode && $('mapStart').textContent==='Start auto route'")
    ev("$('mapStart').click(); __step(5000,50)")
    assert ev("!earthMode && autoMode && zoneMow.done>0 && !autoNav.blkN")
    print('Started auto route from Survey at 0% next to Robert', mobile, ev('zoneMow.done'))

    # During Free Play Robert crosses the sample lawn for his afternoon
    # soccer practice AFTER the survey. Previously the route died at 73 tiles.
    ev("""()=>{
        startFree('mow'); setWorldTime(1,800); missionIdx=0; refreshMarkers(); __step(900,50);
        $('mapShortcut').click(); $('lawnSample').click(); $('lawnRun').click();
    }""")
    result = ev("""dt=>{
        const s=robotState,p=LIFE.npcs.henderson;
        let n=0, stopped=0, last=null, closest=Infinity;
        for(let i=0;i<120/dt && FirstYard.active();i++){
            frame(dt,perfNow+dt*1000,false);
            closest=Math.min(closest,rigClearance(p.x,p.z)-.75);
            if(waitingFor?.walker===p){
                if(!last)n++;
                const pos=[s.x,s.z,s.heading,trackPhase,zoneMow.done];
                if(s.speed || last?.some((v,k)=>v!==pos[k]))throw Error('Moved while yielding');
                if(!$('guideTitle').textContent.includes('Waiting'))throw Error('Missing waiting feedback');
                last=pos;stopped+=dt;
            }else last=null;
        }
        return {n,stopped,closest,tiles:zoneMow.done,finished:!FirstYard.active(),
                message:$('toast').textContent,ok:!LIFE.err};
    }""", 1/60 if mobile else .05)
    assert result['ok'] and result['finished'] and result['tiles'] > 73, result
    assert result['message'].startswith('Route complete'), result
    assert result['n'] == 1 and result['stopped'] > .2 and result['closest'] > .05, result
    print('Robert walked clear, same route finished', mobile, result)
    check_return(page, mobile)

    # A temporary crossing can last longer than the fixed obstacle timeout.
    # A new fence must still stop the route; neither obstacle may cause a slide.
    assert ev("""()=>{
        startFree('mow'); __step(1000,50); $('mapShortcut').click();
        $('lawnSample').click(); $('lawnRun').click(); __step(600,50);
        const s=robotState, x=s.x, z=s.z;
        deerGroup.position.set(x+6,0,z); deerGroup.visible=true;
        const tick=n=>{for(let i=0;i<n;i++)tickRobot(.05)};
        tick(20);
        const parked=s.x, done=zoneMow.done;
        tick(60);
        if(!FirstYard.active() || s.x!==parked || s.z!==z || zoneMow.done!==done || !waitingFor?.passing)
            throw Error('Did not hold the route for deer');
        deerGroup.visible=false; tick(8);
        if(s.x<=parked || !FirstYard.active() || waitingFor)throw Error('Did not resume the row');
        addRectCol(s.x+3,z,.1,1); tick(60);
        const blockedX=s.x;
        tick(60);
        return !FirstYard.active() && !autoMode && !batReturn && Dock.status()==='idle' &&
            s.speed===0 && s.x===blockedX && s.z===z && $('toast').textContent.includes('Path blocked');
    }""")
    assert not errors, errors
    print('Long crossing and static barrier passed', mobile)
    page.close()


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(args=['--enable-unsafe-swiftshader'])
        for mobile in (False, True):
            check(browser, mobile)
        browser.close()
