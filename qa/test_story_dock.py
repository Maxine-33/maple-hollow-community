"""A story wrap-up must wait for the actual trip home and run only once."""
from pathlib import Path
from playwright.sync_api import sync_playwright

GAME = Path(__file__).resolve().parents[1] / 'index.html'


def check(browser, job, cancel=False, seed=None):
    page = browser.new_page(viewport=dict(width=844, height=390), has_touch=True,
                            is_mobile=True, reduced_motion='reduce', offline=True)
    page.set_default_timeout(6000)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.add_init_script("""window.requestAnimationFrame=()=>0;
        addEventListener('DOMContentLoaded',()=>{renderer.render=()=>{}})""")
    if seed is not None:
        page.add_init_script(f'let qaRnd={seed}; Math.random=()=>'
                             '((qaRnd=(Math.imul(1664525,qaRnd)+1013904223)>>>0)/4294967296);')
    page.add_init_script(path=Path(__file__).with_name('clock.js'))
    page.goto(GAME.as_uri())
    ev = page.evaluate
    ev("""id=>{
        save.delivery='ready'; $('startBtn').click(); __step(1500,50);
        const m=MISSIONS.find(m=>m.id===id);
        setModule(m.module);teleportTo(FREE_START[id]);acceptMission(m);
        __step(1700,50);
        // Begin at the job site and unlock the pilot without changing coverage.
        autoUnlocked=true; __step(100,50);
    }""", job)
    page.locator('#autoBtn').tap()
    result = ev("""()=>{
        const z=mission.zone, s=robotState;
        const tick=()=>frame(.05,perfNow+50,false);
        for(let n=0;n<14000 && autoMode;n++)tick();
        if(!batReturn||!pendingFinish?.afterReturn||z.pct()<.93)
            throw Error(JSON.stringify([Dock.status(),z.pct(),phase,$('toast').textContent,s.x,s.z]));
        __step(1800,50);
        return [!!dlgQueue,!!uiLock,save.stats.missions,Dock.status(),pendingFinish?.afterReturn];
    }""")
    assert result == [False, False, 1, 'returning', True], (job, result)
    if cancel:
        page.locator('#dockBtn').tap()
    else:
        page.keyboard.press('e')
    result = ev("""()=>{
        for(let i=0;i<2200 && !dlgQueue;i++)frame(.05,perfNow+50,false);
        const state=Dock.status(), speaker=$('dlg').dataset.speaker;
        if(!dlgQueue || pendingFinish || batReturn) throw Error('Missing or overlapping outro');
        for(let i=0;i<20 && dlgQueue;i++){
            tickDialogue(10);advanceDialogue();
        }
        $('personaInner').querySelector('button').click();
        __step(11000,50);
        return {state,final:Dock.status(),speaker,count:save.stats.missions,phase,
                settled:!uiLock&&!dlgQueue&&!pendingFinish&&!batReturn,energy:bat.v};
    }""")
    assert result['speaker'] == {'mow':'henderson','leaf':'dave','snow':'margaret'}[job], result
    assert result['settled'] and result['count'] == 1, result
    if cancel:
        assert result['state'] == result['final'] == 'idle', result
    else:
        assert result['state'] == 'charging' and result['final'] == 'docked', result
        assert result['energy'] == 100, result
    assert not errors, errors
    print(job, 'cancelled' if cancel else 'returned', result)
    page.close()


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(args=['--enable-unsafe-swiftshader'])
        for name in ('mow', 'leaf', 'snow'):
            check(browser, name)
        check(browser, 'leaf', cancel=True)
        # A pedestrian beside the porch and the last reachable patch
        # outside the fence both used to strand the winter pilot.
        for seed in (19, 20, 104):
            check(browser, 'snow', seed=seed)
        browser.close()
