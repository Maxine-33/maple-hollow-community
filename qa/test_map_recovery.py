"""Offline regression checks for practice, route entry and invalid maps."""
from pathlib import Path
import sys

from playwright.sync_api import expect, sync_playwright


GAME = Path(__file__).resolve().parents[1] / 'index.html'


def check(browser, game, mobile):
    size = dict(width=844, height=390) if mobile else dict(width=1240, height=800)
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

    # Skip the parcel to exercise the regular practice controls directly.
    ev("save.delivery='ready'")
    press('#startBtn')
    ev('__step(1500,50)')
    ev("startFree('roam');__step(1200,50)")
    assert ev("FirstYard.canPractice() && !FirstYard.startSaved()")
    expect(loc('#autoBtn')).to_be_hidden()
    press('#mapShortcut')
    press('#lawnSample')
    press('#lawnSave')
    ev('__step(150,50)')
    saved = ev('save.lawnMap')
    expect(loc('#autoBtn')).to_contain_text('My map')

    # Survey and the driving shortcut should start the very same practice lane.
    press('#driveTools')
    press('#earthBtn')
    ev('__step(1500,50)')
    assert ev('earthMode')
    press('#mapStart')
    assert ev('!earthMode && !mission && FirstYard.active() && !autoMode')
    start = ev('[robotState.x,robotState.z]')
    ev('__step(1500,50)')
    assert ev('[robotState.x,robotState.z]') != start
    press('#guideStop')
    ev('__step(150,50)')
    press('#autoBtn')
    assert ev('[robotState.x,robotState.z]') == start
    ev('__step(600,50)')
    press('#guideStop')
    ev('__step(150,50)')

    # Occupy first one endpoint, then both. Never spawn on the visitor,
    # overwrite the saved map or fall back to the whole estate.
    ev("""first=>{
        const count=dynCols.length;
        const occupy=point=>dynCols.push({r:1,walker:{},get:()=>point});
        const position=()=>[robotState.x,robotState.z];
        try {
            occupy(first);
            $('autoBtn').click();
            const other=position();
            if(!FirstYard.active() || autoMode || LawnPlanner.dist(first,other)<2 ||
               !LawnPlanner.inside(other,save.lawnMap.outline))
                throw Error('Could not start safely from the opposite end');
            __step(600,50);
            $('guideStop').click(); __step(150,50);
            const parked=position();
            occupy(other);
            $('autoBtn').click();
            if(FirstYard.active() || autoMode || LawnPlanner.dist(parked,position())>0 ||
               !$('toast').textContent.includes('blocked'))
                throw Error('Both ends blocked should leave the mower parked');
        } finally { dynCols.length=count; }
    }""", start)
    assert ev('save.lawnMap') == saved

    # A saved but unusable map needs an explicit review. No-map fallback
    # should only happen when the player has never saved a boundary.
    ev("startFree('mow'); __step(1500,50)")
    for broken in (None, dict(outline=[[1, 1]], holes=[]),
                   dict(outline=[[21, 17], [35, 31], [35, 21], [21, 31]], holes=[]),
                   dict(saved, vertical='false'), dict(saved, section=999)):
        ev("value=>{save.lawnMap=value; __step(100,50)}", broken)
        press('#autoBtn')
        expect(loc('#lawnEditor')).to_be_visible()
        expect(loc('#lawnHint.bad')).to_be_visible()
        assert ev('!autoMode && !FirstYard.active()')
        assert ev('save.lawnMap') == broken
        press('#lawnClose')
    ev('delete save.lawnMap; __step(150,50)')
    press('#autoBtn')
    assert ev("autoMode && !FirstYard.active() && !$('lawnEditor').open")
    assert not errors, errors
    page.close()
    print(size['width'], 'Practice, Survey, occupied endpoints and map recovery passed')


if __name__ == '__main__':
    build = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else GAME
    with sync_playwright() as pw:
        browser = pw.chromium.launch(args=['--enable-unsafe-swiftshader', '--disable-background-networking'])
        for touch in (False, True):
            check(browser, build, touch)
        browser.close()
