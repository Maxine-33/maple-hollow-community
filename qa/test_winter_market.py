"""Run after python3 tools/build.py. Test both Winter Lights endings with the store removed."""
from pathlib import Path
from playwright.sync_api import expect, sync_playwright
from world_start import unbox_if_needed


GAME = Path(__file__).resolve().parents[1] / 'index.html'


def run(browser, width, height, blue):
    touch = width < 1000
    ctx = browser.new_context(viewport=dict(width=width, height=height),
                              has_touch=touch, is_mobile=touch, reduced_motion="reduce")
    errors, requests = [], []
    ctx.route("https://**/*", lambda r:(requests.append(r.request.url),r.abort()))
    page = ctx.new_page()
    page.set_default_timeout(10500)
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.add_init_script("addEventListener('DOMContentLoaded',()=>{renderer.render=()=>{}})")
    page.add_init_script(path=Path(__file__).with_name('clock.js'))
    page.goto(GAME.as_uri())
    loc, ev = page.locator, page.evaluate

    def hit(selector):
        button = loc(selector)
        button.tap() if touch else button.click()

    def settle():
        ev('__step(2150,50)')

    def visit():
        hit('#stories')
        hit('#storyChoices [data-story="winter"]')
        hit('#visitStory')
        settle()

    def interact():
        if touch:
            hit('#prompt')
        else:
            page.keyboard.press('e')
        ev('__step(160,40)')

    hit('#startBtn')
    settle()
    unbox_if_needed(page, touch)
    settle()
    assert ev("!window.Market && !$('marketTravel') && !$('shopFloor')")
    assert ev("!save.winterLights")
    for n, who in enumerate(['Nell', 'Ada’s lantern', 'Nell']):
        visit()
        assert ev('WinterStory.stage()') == n
        if n == 1:
            assert ev("save.dex.animal.includes('snowOwl')")
        interact()
        expect(loc('#porchSpeaker b')).to_have_text(who)
        if n == 0:
            hit('#winterClose')
            settle()
            assert ev('!save.winterLights')
            interact()
        if n == 1:
            expect(loc('#winterActions button')).to_be_disabled()
            for i in range(3):
                feather = loc('#tracing .feather').nth(i)
                if touch:
                    feather.tap()
                else:
                    feather.press('Enter')
            expect(loc('#winterActions button')).to_be_enabled()
        if n == 2:
            reward_start = ev('save.coins')
        hit('#winterActions button:last-child' if n == 2 and blue else '#winterActions button:first-child')
        ev('__step(350,50)')
        assert ev('WinterStory.stage()') == n+1
        if n == 1:
            page.reload()
            hit('#startBtn')
            settle()
            assert ev("save.trackedStory==='winter' && WinterStory.stage()===2")
    assert ev('save.coins') == reward_start + 100
    visit()
    assert ev("WinterStory.prompt()==='' && save.trackedStory===''")
    page.reload()
    assert ev("save.winterLights") == dict(step=3,blue=blue)
    assert ev('save.coins') == reward_start + 100
    assert ev("Object.keys(localStorage)") == ['hollow_christmas_save_v1']
    assert not requests and not errors, (requests,errors)
    ctx.close()
    print(f'{width}x{height} Winter Lights, reload, game-only save and one reward passed')


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(args=['--enable-unsafe-swiftshader'])
        for dims in [(1280,760,True),(375,667,False),(667,375,True)]:
            run(browser,*dims)
        browser.close()
