"""Run after python3 tools/build.py. No user accounts or real machines involved."""
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

GAME = Path(__file__).resolve().parents[1] / 'index.html'


def play(browser, mobile):
    size = dict(width=390, height=844) if mobile else dict(width=1240, height=800)
    page = browser.new_page(viewport=size, is_mobile=mobile, has_touch=mobile, reduced_motion='reduce')
    page.set_default_timeout(10000)
    errors = []
    page.on('pageerror', lambda exc: errors.append(str(exc)))
    page.add_init_script("addEventListener('DOMContentLoaded',()=>{renderer.render=()=>{}})")
    page.add_init_script(path=Path(__file__).with_name('clock.js'))
    page.goto(GAME.as_uri())
    ev, loc = page.evaluate, page.locator

    def press(selector):
        loc(selector).tap() if mobile else loc(selector).click()

    def corner(x, z):
        r = loc('#lawnCanvas').bounding_box()
        point = (r['x'] + (x-172)*r['width']/22, r['y'] + (z+27)*r['height']/12)
        page.touchscreen.tap(*point) if mobile else page.mouse.click(*point)

    def start(selector='#startBtn'):
        press(selector)
        ev('__step(1450,50)')
        assert ev("!flight && robot.scale.x===WORLD_RIG_SCALE")

    def waiting():
        expect(loc('#parcelOpen')).to_be_visible()
        for selector in ('#parcelLater', '#shortcut', '#stories', '#storyAtlas', '#deliveryScene', '#dlg', '#modeSel'):
            expect(loc(selector)).to_be_hidden()
        assert ev("!save.story && !save.delivery")
        assert ev("!robot.visible && !earthMode && !mission && robotState.module==='snow' && seasonName==='winter' && weatherState.mode==='snow'")

    def open_parcel():
        # Snow in a corner of the projected button is outside the 3D mesh.
        r = loc('#parcelOpen').bounding_box()
        point = (r['x'] + 3, r['y'] + 3)
        page.touchscreen.tap(*point) if mobile else page.mouse.click(*point)
        waiting()
        # Use the 3D package's position, independent of the UI. A button in
        # the mission card would also pass a plain locator.click() test.
        x, y = ev("""()=>{
            camera.updateMatrixWorld();
            const p=new THREE.Vector3(DOCK.x,.85,DOCK.z).project(camera);
            return [(1+p.x)*innerWidth/2,(1-p.y)*innerHeight/2];
        }""")
        assert ev("([x,y])=>!!document.elementFromPoint(x,y)?.closest('#parcelOpen')", [x, y])
        page.touchscreen.tap(x, y) if mobile else page.mouse.click(x, y)

    def open_map():
        press('#driveTools')
        press('#mapYardBtn')
        expect(loc('#lawnEditor')).to_be_visible()

    expect(loc('#startMenu button')).to_have_count(1)
    start()
    # Missing the parcel, pressing Escape or using world shortcuts must
    # neither open the box nor save a checkpoint that bypasses it on reload.
    waiting()
    point = ev('[robotState.x,robotState.z]')
    page.touchscreen.tap(14, 420) if mobile else page.mouse.click(14, 400)
    for key in ('Escape', 'j', 'm', '2'):
        page.keyboard.press(key)
    page.keyboard.down('w')
    ev('__step(4100,50)')
    page.keyboard.up('w')
    waiting()
    assert ev('[robotState.x,robotState.z]') == point
    page.reload()
    start()
    waiting()
    open_parcel()
    expect(loc('#deliveryScene')).to_be_visible()
    expect(loc('#deliveryGo')).to_have_text('Attach snow blower')
    if mobile:
        press('#deliveryGo')
    else:
        focus = loc('#deliveryFocus').bounding_box()
        x, y = focus['x'] + focus['width']*.75, focus['y'] + focus['height']*.5
        page.mouse.move(x, y)
        page.mouse.down()
        page.mouse.move(x-145, y, steps=4)
        page.mouse.up()
    expect(loc('#deliveryGo')).to_have_text('Pair with dock')
    press('#deliveryGo')
    press('#deliveryGo')
    expect(loc('#lawnEditor')).to_be_visible()
    assert ev("robot.visible && save.delivery==='ready'")
    assert ev("$('lawnEditor').scrollWidth <= $('lawnEditor').clientWidth")
    expect(loc('#lawnTitle')).to_have_text('Map the courtyard')
    expect(loc('#lawnRun')).to_have_text('Start clearing')
    for co in [(172.5,-26.5), (193,-26.5), (193,-15.5), (172.5,-15.5)]:
        corner(*co)
    expect(loc('#lawnRun')).to_be_enabled()
    press('#lawnExclude')
    corner(191, -23)
    expect(loc('#lawnCount')).to_have_text('0')
    expect(loc('#lawnHint')).to_contain_text('dock')
    corner(179, -21)
    expect(loc('#lawnCount')).to_have_text('1')
    press('#lawnUndo')
    expect(loc('#lawnCount')).to_have_text('0')
    corner(179, -21)
    press('#lawnTurn')
    press('#lawnSave')
    saved = ev('save.snowMap')
    assert len(saved['outline']) == 4 and len(saved['holes']) == 1 and saved['vertical']
    page.reload()
    start()
    expect(loc('#parcelOpen')).to_be_hidden()
    expect(loc('#shortcut')).to_be_visible()
    assert ev("phase==='roam' && !uiLock")
    press('#driveTools')
    press('#deliveryBtn')
    ev('__step(300,50)')
    press('#deliveryFocus')
    expect(loc('#deliveryGo')).to_have_text('Attach snow blower')
    page.keyboard.press('Escape')
    assert ev("save.delivery==='ready' && !uiLock")
    open_map()
    assert ev('save.snowMap') == saved
    press('#lawnRun')
    assert ev("Math.hypot(robotState.x-DOCK.x,robotState.z-DOCK.z)<.12 && !homeSnow.done")
    ev('__step(4200,50)')
    assert ev('FirstYard.active() && homeSnow.surface.data.some(Boolean) && !zoneMow.cuts.depth.some(Boolean)')
    press('#guidePause')
    point = ev('[robotState.x,robotState.z]')
    ev('__step(1600,50)')
    assert ev('[robotState.x,robotState.z]') == point
    press('#guidePause')
    ev('__step(1000,50)')
    assert ev('[robotState.x,robotState.z]') != point
    page.keyboard.down('a')
    ev('__step(100,50)')
    page.keyboard.up('a')
    assert ev('!FirstYard.active() && !zoneMow.done && save.stats.missions===0')
    # A saved snow boundary drives both channels of the fine surface.
    # The bucket and the two tracks must all respect the no-go island.
    ev("startFree('christmas'); __step(1200,50)")
    press('#autoBtn')
    assert ev("""()=>{
      const surface=homeSnow.surface,s=robotState, m=save.snowMap;
      const [hx,hz]=m.holes[0];
      let nearest=Infinity;
      for(let i=0;i<1600 && FirstYard.active();i++){
        frame(.05,perfNow+50,false);
        nearest=Math.min(nearest,rigClearance(hx,hz));
      }
      if(nearest<2.8||!batReturn||!homeSnow.done||zoneSnow.done||zoneMow.done)return false;
      const trail=surface.data.slice();
      for(let k=0;k<trail.length;k+=2)if(trail[k]||trail[k+1]){
        const x=homeSnow.minX+(k/2%surface.cols+.5)/surface.scale;
        const z=homeSnow.minZ+(Math.floor(k/2/surface.cols)+.5)/surface.scale;
        if(!LawnPlanner.inside([x,z],m.outline)||Math.hypot(x-hx,z-hz)<2.8)return false;
      }
      for(let i=0;i<1000 && Dock.status()!=='docked';i++){
        frame(.05,perfNow+50,false);
        nearest=Math.min(nearest,rigClearance(hx,hz));
      }
      return nearest>=2.8 && bat.v===100 && Dock.status()==='docked' &&
        trail.every((v,i)=>v===surface.data[i]) && !save.stats.missions;
    }""")
    ev('__step(150,50)')
    open_map()
    press('#lawnSample')
    press('#lawnRun')
    ev('__step(1400,50)')
    ev("""()=>{for(let i=0;i<3500&&FirstYard.active();i++)tickRobot(.05)}""")
    assert ev("!FirstYard.active() && $('toast').textContent.includes('Route complete') && !zoneMow.done")
    ev("startFree('mow');__step(1100,50)")
    press('#mapShortcut')
    expect(loc('#lawnRun')).to_be_disabled()
    press('#lawnSample')
    press('#lawnRun')
    ev('__step(1100,50)')
    # Work zones use a separate coarse grid for rewards. Neither layer
    # may extend through a player-drawn boundary or a no-go island.
    assert ev("""()=>{
      const z=zoneMow;
      for(let i=0;i<3500&&FirstYard.active();i++)tickRobot(.05);
      if(FirstYard.active()||!z.done||z.pct()<=0)return false;
      for(let i=0;i<z.grid.length;i++)if(z.grid[i]===2){
        const x=z.minX+(i%z.gw+.5)*z.cell,y=z.minZ+(Math.floor(i/z.gw)+.5)*z.cell;
        if(Math.hypot(x-30,y-26)<2.8||!LawnPlanner.inside([x,y],save.lawnMap.outline))return false;
      }
      return !z.cuts.depth.some((v,i)=>v&&Math.hypot(
        z.minX+(i%z.cuts.cols+.5)/z.cuts.scale-30,
        z.minZ+(Math.floor(i/z.cuts.cols)+.5)/z.cuts.scale-26)<2.8);
    }""")
    ev("startFree('snow');__step(1200,50)")
    open_map()
    expect(loc('#lawnRun')).to_be_disabled()
    press('#lawnClose')
    ev("startFree('roam');__step(1200,50)")
    open_map()
    press('#lawnRun')
    ev("__step(1200,50);startFree('leaf')")
    assert ev("!FirstYard.active() && !document.body.classList.contains('guiding')")
    assert not errors, errors
    page.close()
    print(f"{size['width']}px delivery, mapping, no-go, saves, takeover and mode switching passed")


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(args=['--enable-unsafe-swiftshader'])
        for mobile in (False, True):
            play(browser, mobile)
        browser.close()
