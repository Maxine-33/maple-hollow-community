"""The summer mowing map must drive Auto route even after a reload."""
from pathlib import Path
import sys

from playwright.sync_api import expect, sync_playwright

GAME = Path(__file__).resolve().parents[1] / 'index.html'


def check_return(page, mobile):
    """Observe the live return from the last waypoint, without requesting it."""
    result = page.evaluate("""dt=>{
        const s=robotState, z=zoneMow, grid=z.grid.slice(), depth=z.cuts.depth.slice();
        const done=z.done, coins=save.coins, earned=save.coinsTotal, trace=[];
        let maxStep=0;
        for(let i=0;i<=120/dt;i++){
            const state=Dock.status();
            if(trace.at(-1)!==state)trace.push(state);
            if(FirstYard.active() || autoMode)throw Error('Mowing resumed on the way home');
            if(z.done!==done || save.coins!==coins || save.coinsTotal!==earned)
                throw Error('Unexpected credit while '+state+' at '+[s.x,s.z]+
                    ' · tiles '+[done,z.done]+' · coins '+[coins,save.coins]+' · '+$('toast').textContent);
            if(state==='charging' && (!bat.charging || Math.hypot(s.x-DOCK.x,s.z-DOCK.z)>.12 ||
                Math.abs(wrapA(s.heading-Math.PI))>.07))throw Error('Charging away from the coil');
            if(state==='docked' || (state==='idle' && i>1/dt))break;
            const x=s.x, y=s.z;
            frame(dt,perfNow+1000*dt,false);
            maxStep=Math.max(maxStep,Math.hypot(s.x-x,s.z-y));
        }
        if(grid.some((v,i)=>v!==z.grid[i]) || depth.some((v,i)=>v!==z.cuts.depth[i]))
            throw Error('Mowing grid or visible cut marks changed on the way home');
        return {trace,maxStep,battery:bat.v,parked:!batReturn&&!bat.charging&&s.speed===0&&
            Math.hypot(s.x-DOCK.x,s.z-DOCK.z)<.12,toast:$('toast').textContent};
    }""", 1/60 if mobile else .05)
    assert result['trace'] == ['returning', 'aligning', 'reversing', 'charging', 'docked'], result
    assert result['battery'] == 100 and result['parked'] and result['maxStep'] < 1, result
    print('Returned and recharged without mowing or earning points', mobile, result)


def check(browser, game, mobile):
    size = dict(width=390, height=844) if mobile else dict(width=1240, height=800)
    page = browser.new_page(viewport=size, is_mobile=mobile, has_touch=mobile,
                            reduced_motion='reduce', offline=True)
    page.set_default_timeout(6000)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.add_init_script("""window.requestAnimationFrame=()=>0;
        addEventListener('DOMContentLoaded',()=>{renderer.render=()=>{}})""")
    page.add_init_script(path=Path(__file__).with_name('clock.js'))
    page.goto(game.as_uri())
    ev, loc = page.evaluate, page.locator

    def press(selector):
        loc(selector).tap() if mobile else loc(selector).click()

    def mark(x, z):
        box = loc('#lawnCanvas').bounding_box()
        px = box['x'] + (x - 16) * box['width'] / 88
        py = box['y'] + (z - 12) * box['height'] / 48
        page.touchscreen.tap(px, py) if mobile else page.mouse.click(px, py)

    def mode(name):
        press('#modeBtn')
        press(f'#modeGrid [data-mode="{name}"]')
        ev('__step(1500,50)')
        assert ev("phase==='work' && !uiLock && !autoMode && !FirstYard.active()")
        assert ev('mission.id') == name
        expect(loc('#autoBtn')).to_be_visible()

    expect(loc('#startBtn')).to_contain_text('First Delivery')
    press('#startBtn')
    ev('__step(1500,50)')
    press('#parcelOpen')
    for _ in range(3):
        press('#deliveryGo')
    expect(loc('#lawnEditor')).to_be_visible()

    press('#lawnSample')
    press('#lawnSave')
    snow = ev('save.snowMap')
    assert snow and not ev('save.lawnMap')
    ev("startFree('roam');__step(1500,50)")
    press('#mapShortcut')
    expect(loc('#lawnTitle')).to_have_text('Map your lawn')

    # An empty patch east of the house, deliberately far from the default
    # starting point and sample route. Save only, without running the preview.
    for point in [(76, 37), (98, 37), (98, 56), (76, 56)]:
        mark(*point)
    press('#lawnExclude')
    mark(87, 46.5)
    press('#lawnTurn')
    expect(loc('#lawnSave')).to_be_enabled()
    length = int(loc('#lawnLength').inner_text().split()[0])
    press('#lawnSave')
    saved = ev('save.lawnMap')
    assert len(saved['outline']) == 4 and len(saved['holes']) == 1 and saved['vertical'], saved
    page.reload()
    press('#startBtn')
    ev('__step(1500,50)')
    assert ev('save.lawnMap') == saved
    assert ev('save.snowMap') == snow
    if mobile:
        ev("startFree('roam');__step(1500,50)")
        # The same shortcut must work during Robert's story job.
        press('#shortcut')
        ev("""()=>{__step(900,50);
            for(let i=0;i<8&&dlgQueue;i++){__step(2000,50);advanceDialogue()}
            __step(1900,50);
        }""")
        assert ev("mission?.id==='mow' && phase==='work' && !freeMode && !autoMode")
    else:
        mode('mow')
    press('#autoBtn')
    assert ev('FirstYard.active() && !autoMode'), 'Auto route ignored the saved lawn'
    expect(loc('#guidePanel')).to_be_visible()

    # Sample every physics step from the first row through the final pivot.
    # Check actual mower position, visible grass cuts AND mission credit.
    result = ev("""dt=>{
        const s=robotState, zone=zoneMow, {outline,holes:[[hx,hz]]}=save.lawnMap;
        const allowed=(x,z)=>LawnPlanner.inside([x,z],outline) && Math.hypot(x-hx,z-hz)>=2.8;
        const x0=s.x;
        let length=0, closest=Infinity, east=false, west=false;
        for(let i=0;i<150/dt && FirstYard.active();i++){
            const x=s.x, z=s.z;
            frame(dt,perfNow+1000*dt,false);
            length+=Math.hypot(s.x-x,s.z-z);
            if(length<5 && Math.abs(s.x-x0)>.01)throw Error('First row was not vertical');
            if(!allowed(s.x,s.z)||!allowed(s.x+TOOL_REACH*Math.cos(s.heading),s.z-TOOL_REACH*Math.sin(s.heading)))
                throw Error('Left mapped area at '+[s.x,s.z]);
            closest=Math.min(closest,rigClearance(hx,hz)-2.8);
            if(Math.abs(s.z-hz)<.5){east ||= s.x>hx; west ||= s.x<hx;}
            if(autoMode)throw Error('Whole-estate pilot took over');
        }
        const message=$('toast').textContent, done=zone.done;
        for(let i=0;i<zone.grid.length;i++)if(zone.grid[i]===2 && !allowed(
            zone.minX+(i%zone.gw+.5)*zone.cell,zone.minZ+(Math.floor(i/zone.gw)+.5)*zone.cell))
            throw Error('Credited mowing outside saved lawn');
        const {depth,cols,scale}=zone.cuts;
        if(!depth.some(Boolean)||depth.some((v,i)=>v&&!allowed(
            zone.minX+(i%cols+.5)/scale,zone.minZ+(Math.floor(i/cols)+.5)/scale)))
            throw Error('Missing or out-of-bounds grass cuts');
        return {message,length,closest,east,west,done,finished:!FirstYard.active()&&!autoMode};
    }""", 1/60 if mobile else .05)
    assert result['message'].startswith('Route complete') and result['finished'], result
    assert result['east'] and result['west'] and result['closest'] >= 0, result
    assert abs(result['length'] - length) < 1 and result['done'] > 0, result
    check_return(page, mobile)
    assert ev('save.lawnMap') == saved

    # Ending the same route manually must leave the machine where it stopped.
    ev('__step(150,50)')
    press('#autoBtn') if mobile else page.keyboard.press('f')
    ev('__step(1800,50)')
    assert ev('FirstYard.active() && !autoMode && robotState.x>76')
    press('#guideStop') if mobile else page.keyboard.press('f')
    assert ev("""()=>{
        const {x,z}=robotState;
        __step(4000,50);
        return !FirstYard.active() && !autoMode && !batReturn && Dock.status()==='idle' &&
            robotState.x===x && robotState.z===z && robotState.speed===0;
    }"""), 'Manual stop initiated a return'

    for job in ('snow', 'leaf'):
        mode(job)
        press('#autoBtn')
        ev('__step(5000,50)')
        assert ev('autoMode && !FirstYard.active() && mission.zone.done>0'), job
        press('#autoBtn')
        assert ev("!autoMode && !FirstYard.active() && !batReturn && Dock.status()==='idle'")
        assert ev('save.lawnMap') == saved
    press('#modeBtn')
    press('#modeGrid [data-mode="christmas"]')
    ev('__step(1500,50)')
    assert ev('save.lawnMap') == saved and ev('save.snowMap') == snow
    press('#autoBtn')
    ev('__step(3100,50)')
    assert ev("FirstYard.active() && homeSnow.done>0 && robotState.module==='snow'")
    assert not errors, errors
    print(size['width'], 'Saved route respected, snow and leaves unaffected', result)
    page.close()


if __name__ == '__main__':
    build = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else GAME
    with sync_playwright() as pw:
        browser = pw.chromium.launch(args=['--enable-unsafe-swiftshader', '--disable-background-networking'])
        for mobile in (False, True):
            check(browser, build, mobile)
        browser.close()
