"""Local-only smoke check for the Christmas single-file public candidate.

Run with <playwright-python> qa/test_christmas.py [path/to/index.html]
All remote requests are denied. Both contexts are ephemeral.
"""
from pathlib import Path
import re
import sys

from playwright.sync_api import sync_playwright, expect

INIT = r"""
window.__qaWrites = [];
window.__qaCsp = [];
addEventListener('securitypolicyviolation', e=>__qaCsp.push(e.violatedDirective));
const originalStore = Storage.prototype.setItem;
Storage.prototype.setItem = function(k,v) {
   __qaWrites.push(String(k));
   return originalStore.call(this,k,v);
};
// Run actual 50ms physics ticks at will. The released game need not expose
// its QA clock. Draw the visible frames, not 1700 intermediate frames.
(() => {
    let queue=[], now=0, count=0;
    window.requestAnimationFrame=fn=>{queue.push(fn);return ++count};
    window.__qaStep=ms=>{
        if(typeof window.__step === 'function') { window.__step(ms,50);return; }
        if(typeof frame === 'function' && typeof renderer !== 'undefined'){
            now ||= performance.now();
            for(let i=0;i<ms;i+=50)frame(.05,now+=50,i+50>=ms);
            return;
        }
        now ||= performance.now();
        const glRenderer=typeof renderer==='object'?renderer:null;
        const orig=glRenderer?.render;
        try {
            for(let i=0;i<ms;i+=50){
                if(orig)glRenderer.render=i+50<ms?()=>{}:orig;
                const batch=queue.splice(0); now+=50;
                if(!batch.length)throw Error('No render loop');
                batch.forEach(fn=>fn(now));
            }
        } finally {if(orig)glRenderer.render=orig}
    };
})();
"""

def play(browser, path, mobile):
    size = {'width':390, 'height':844} if mobile else {'width':1280, 'height':768}
    ctx = browser.new_context(viewport=size, locale='en-US', is_mobile=mobile,
                              has_touch=mobile, reduced_motion='reduce',
                              offline=True, service_workers='block')
    errors, blocked = [], []
    def route(req):
        url=req.request.url
        if url.startswith(('file:','data:','blob:','about:')):
            req.continue_()
        else:
            blocked.append(url.split('?')[0][:125])
            req.abort()
    ctx.route('**/*', route)
    ctx.on('request', lambda r: blocked.append(r.url.split('?')[0][:125]) if r.url.startswith(('http:','https:','ws:','wss:')) else None)
    page = ctx.new_page()
    page.add_init_script(INIT)
    page.set_default_timeout(20000)
    page.on('pageerror', lambda e: errors.append(str(e)[:420]))
    page.on('console', lambda m: errors.append(m.text[:360]) if m.type=='error' else None)
    page.on('websocket', lambda s: blocked.append(s.url.split('?')[0][:125]))
    loc, ev = page.locator, page.evaluate

    def step(ms):
        ev('n=>__qaStep(n)',ms)
        assert not errors, errors
    def hit(name):
        target=loc('#'+name)
        if mobile: target.tap()
        else: target.click()
    def inspect():
        assert not errors and not blocked, (errors,blocked)
        assert not ev('__qaCsp'), ev('__qaCsp')
        assert ev("typeof Trial==='undefined' && !window.__step && !window.__timeDebug")
        assert ev("!window.Market && !window.Duel && !window.CloudSave && !window.ArmBridge")
        assert ev("!document.querySelector('#trialOpen,#trialStats,#trialExport,#storeLink,#marketTravel,#duelHome,#roomQR,#roomLink,#fbBtn,#saveHome')")
        assert not ev("document.body.innerText.toLowerCase().includes('play stats')")
        keys=ev("[...new Set([...Object.keys(localStorage),...Object.keys(sessionStorage),...__qaWrites])]")
        assert all('save' in k.lower() and 'count' not in k.lower() for k in keys), keys
        assert not ev("Object.values(localStorage).some(s=>/home_views|auto_started|play_seconds|fresh_starts|played_180s/.test(s))")
        return keys

    try:
        page.goto(path.as_uri()+'#host')
        inspect()
        step(150)
        expect(loc('#startBtn')).to_contain_text('First Delivery')
        expect(loc('#startMenu button')).to_have_count(1)
        expect(loc('#startMenu #startBtn.gold')).to_be_visible()
        hit('aboutOpen')
        expect(loc('#aboutGame')).to_be_visible()
        expect(loc('#edition')).to_contain_text('CHRISTMAS EDITION')
        expect(loc('#aboutGame')).to_contain_text('Help your neighbors')
        expect(loc('#aboutGame')).to_contain_text('The hosting service may log page requests')
        expect(loc('#aboutGame')).to_contain_text('Your progress is saved in this browser')
        hit('aboutClose')
        expect(loc('#aboutGame')).to_be_hidden()
        expect(loc('#moduleLabel span')).to_have_text('Snow Blower')
        hit('startBtn');step(1500)
        assert ev("robotState.module==='snow' && seasonName==='winter' && homeSnow.mesh.visible")
        expect(loc('#parcelOffer')).to_be_visible()
        hit('parcelOpen')
        for label in ['Attach snow blower','Pair with dock','Draw first map']:
            expect(loc('#deliveryGo')).to_have_text(label)
            hit('deliveryGo')
        expect(loc('#lawnEditor')).to_be_visible()
        hit('lawnSample')
        expect(loc('#lawnRun')).to_be_enabled()
        hit('lawnRun')
        assert ev('Dock.status()!=="returning" && !homeSnow.done && robotState.x===DOCK.x')
        step(650)
        assert ev('robotState.x<DOCK.x && !homeSnow.done && FirstYard.active()')
        step(2500)
        expect(loc('#guidePanel')).to_be_visible()
        assert ev('''FirstYard.active() && robotState.module==='snow' && moduleMeshes.snow.visible &&
            robot.getObjectByName('Christmas hat').visible && homeSnow.done>0 && !zoneSnow.done &&
            !zoneMow.cuts.depth.some(Boolean) && !save.stats.missions &&
            world.getObjectByName('Snow discharge')?.geometry.drawRange.count>0''')
        hit('guidePause')
        expect(loc('#guidePause')).to_have_text('Resume')
        step(1200)
        hit('guidePause')
        expect(loc('#guidePause')).to_have_text('Pause')
        # Advance all actors, collision handling, and route progress.
        result=ev("""()=>{
            const tick=()=>frame(.05,perfNow+50,false);
            for(let i=0;i<3000 && FirstYard.active();i++)tick();
            const history=[];
            for(let i=0;i<2400;i++){
                const state=Dock.status();
                if(history.at(-1)!==state)history.push(state);
                if(state==='docked' || state==='idle')break;
                tick();
            }
            __qaStep(100);
            const canvas=document.querySelector('#gl');
            const gl=canvas.getContext('webgl2')||canvas.getContext('webgl');
            return {active:FirstYard.active(),history,energy:bat.v,
                    atPad:Math.hypot(robotState.x-DOCK.x,robotState.z-DOCK.z)<.12,
                    webgl:!!gl&&!gl.isContextLost()&&gl.getError()===0};
        }""")
        assert result['webgl'] and not result['active'] and result['atPad'] and result['energy']==100, result
        assert result['history']==['returning','aligning','reversing','charging','docked'], result
        keys=inspect()
        assert len(keys)==1, keys
        saved=ev("k=>JSON.parse(localStorage.getItem(k))",keys[0])
        assert saved['delivery']=='ready' and len(saved['snowMap']['outline'])>=3, list(saved)
        assert 'lawnMap' not in saved
        expect(loc('#shortcut')).to_have_text('Winter Lights')
        hit('shortcut')
        expect(loc('#storyChoices [data-story="winter"]')).to_have_attribute('aria-pressed','true')
        hit('atlasClose')
        hit('stories')
        expect(loc('#storyAtlas')).to_be_visible()
        expect(loc('#storyAtlas')).to_contain_text('Winter Lights')
        hit('atlasClose')
        expect(loc('#storyAtlas')).to_be_hidden()
        inspect()
        with page.expect_navigation():
            hit('returnMenu')
        step(200)
        expect(loc('#startBtn')).to_contain_text('Resume World')
        expect(loc('#startMenu button')).to_have_count(1)
        expect(loc('#startMenu #startBtn.gold')).to_be_visible()
        hit('startBtn');step(1450)
        expect(loc('#parcelOffer')).to_be_hidden()
        hit('driveTools'); hit('mapYardBtn')
        expect(loc('#lawnEditor')).to_be_visible()
        expect(loc('#lawnRun')).to_be_enabled()
        assert ev("k=>JSON.parse(localStorage.getItem(k)).snowMap",keys[0])==saved['snowMap']
        hit('lawnClose')
        assert inspect()==keys
        print('PASS',size,'First Delivery -> automated route, pause/resume, dock and charge, stories, save/reload; no stats UI/counter, CSP hits or outbound traffic.',result,keys,flush=True)
    except Exception:
        print('FAIL',size,'errors',errors,'blocked',blocked,flush=True)
        raise
    finally:
        ctx.close()

def main():
    path=(Path(sys.argv[1]) if len(sys.argv)>1 else Path(__file__).resolve().parents[1]/'index.html').expanduser().resolve(strict=True)
    body=path.read_text(encoding='utf-8')
    prohibited=['hollow_christmas_counts_v1','Trial.mark(', 'Trial.start(', 'Trial.menu(', 'id="trialOpen"', 'id="trialStats"', 'home_views', 'play_seconds', 'first_completed', '/api/duel','id="roomQR"','Play stats','freeBtn','freeEntry']
    found=[s for s in prohibited if s in body]
    assert not found, f'Removed features still in HTML: {found}'
    assert re.search(r"connect-src\s+'none'",body), 'Missing network isolation CSP'
    with sync_playwright() as pw:
        browser=pw.chromium.launch(args=['--enable-unsafe-swiftshader','--disable-background-networking'])
        try:
            for mobile in (False,True): play(browser,path,mobile)
        finally:
            browser.close()

if __name__=='__main__':
    main()
