"""Run against the self-contained game with python qa/test_wildlife.py [--render]."""
from argparse import ArgumentParser
from pathlib import Path
from struct import unpack

from playwright.sync_api import expect, sync_playwright
from world_start import unbox_if_needed


def run(browser, game, size, render):
    width, height = size
    touch = width < 900
    page = browser.new_page(
        viewport={"width": width, "height": height}, has_touch=touch,
        is_mobile=touch, reduced_motion="reduce"
    )
    errors = []
    page.set_default_timeout(30000)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    if not render:
        # Keep wildlife animation, card artwork and the portrait renderer active.
        page.add_init_script("addEventListener('DOMContentLoaded',()=>{renderer.render=()=>{}})")
    page.add_init_script(path=Path(__file__).with_name('clock.js'))
    page.goto(game.resolve().as_uri())
    loc, evaluate = page.locator, page.evaluate
    album = loc("#wildAlbum")

    def press(selector):
        control = loc(selector)
        control.tap() if touch else control.click()

    def start():
        press("#startBtn")
        evaluate("__step(2000,50)")
        unbox_if_needed(page, touch)
        assert evaluate("phase==='roam' && !flight && !uiLock")

    def guide():
        press("#driveTools")
        press("#wildlifeBtn")
        expect(album).to_be_visible()
        expect(loc("#wildChoices button")).to_have_count(9)
        assert album.evaluate("d=>d.scrollWidth<=d.clientWidth")

    def find(species):
        press(f'[data-animal="{species}"]')
        expect(loc("#wildSave")).to_be_disabled()
        press("#wildGo")
        expect(album).to_be_hidden()
        evaluate("__step(2100,50)")
        assert not evaluate("id=>save.dex.animal.includes(id)", species)
        # Use the game's normal steering and collision handling for the last few metres.
        page.keyboard.down("w")
        evaluate("__step(2100,50)")
        page.keyboard.up("w")
        evaluate("__step(500,50)")
        assert evaluate("id=>save.dex.animal.includes(id)", species), species
        expect(loc("#wildFind")).to_be_visible()
        press("#wildFind")
        expect(loc(f'[data-animal="{species}"]')).to_have_attribute("aria-pressed", "true")
        expect(loc("#wildSave")).to_be_enabled()

    assert not errors, errors
    start()
    guide()
    expect(loc("#wildCount")).to_have_text("0 / 9")
    press('[data-animal="whiteDeer"]')
    expect(loc("#wildGo")).to_be_disabled()
    expect(loc("#wildArea")).to_contain_text("05:00")
    press('[data-animal="snowFox"]')
    expect(loc("#wildGo")).to_be_enabled()
    assert album.evaluate("d=>d.scrollHeight<=d.clientHeight")
    before = evaluate("save.coins")
    find("snowFox")
    assert evaluate("save.coins") == before + 15
    expect(loc("#wildSight")).to_contain_text("Rare")
    expect(loc("#wildCard")).to_have_attribute("role", "img")
    first = evaluate("save.wildSightings.snowFox")
    assert first["place"] == "Lake Ada" and first["day"] == 1
    with page.expect_download() as download:
        press("#wildSave")
    card = download.value
    assert card.suggested_filename == "Maple-Hollow-snowFox.png"
    data = card.path().read_bytes()
    assert data[:8] == b"\x89PNG\r\n\x1a\n" and unpack(">II", data[16:24]) == (800, 1000)
    assert len(data) > 30000
    press("#wildClose")
    evaluate("__step(2000,50)")
    assert evaluate("save.coins") == before + 15
    guide()
    find("snowOwl")
    expect(loc("#wildSight")).to_contain_text("Rare")
    expect(loc("#wildArea")).to_contain_text("Lantern Pier")
    assert evaluate("save.wildSightings.snowOwl.place") == "Lantern Pier"
    assert album.evaluate("d=>d.scrollHeight<=d.clientHeight")
    press("#wildClose")
    if not touch:
        page.emulate_media(reduced_motion="no-preference")
        assert evaluate("""() => {
          const owl=world.getObjectByName('snowOwl');
          let peak=0;
          for(let i=0;i<180;i++) {
            Wildlife.tick(.05,i*.05);
            peak=Math.max(peak,owl.position.y);
          }
          return peak>3 && Math.abs(owl.position.x-293)<.01 && Math.abs(owl.position.y-1.74)<.01;
        }""")
        page.emulate_media(reduced_motion="reduce")
        # Check the other habitats, including a morning herd and a nocturnal visitor.
        for species, hour in [("dog", 11), ("cat", 12), ("rabbit", 13), ("fox", 14),
                              ("raccoon", 21), ("whiteDeer", 7), ("deer", 8)]:
            evaluate("h=>{setWorldTime(2,h*60); __step(200,50)}", hour)
            guide()
            find(species)
            press("#wildClose")
        assert evaluate("new Set(save.dex.animal).size===9")
        # Simulate a pre-album save with older SAM patrol records.
        evaluate("delete save.wildSightings.cat; persist()")
    page.reload()
    assert evaluate("save.wildSightings.snowFox") == first
    start()
    press("#shopBtn")
    press('[data-book="animal"]')
    press("#juicePanel button:has-text('Open wildlife cards')")
    expect(album).to_be_visible()
    if not touch:
        expect(loc("#wildCount")).to_have_text("9 / 9")
        press('[data-animal="cat"]')
        expect(loc("#wildSave")).to_be_enabled()
        assert "EARLIER SIGHTING" in loc("#wildCard").get_attribute("aria-label")
    page.keyboard.press("Escape")
    expect(album).to_be_hidden()
    assert not errors, errors
    print("Wildlife cards passed", width, height)
    page.close()


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--game", type=Path, default=Path(__file__).resolve().parents[1] / "index.html")
    parser.add_argument("--render", action="store_true")
    args = parser.parse_args()
    with sync_playwright() as p:
        chromium = p.chromium.launch(args=["--enable-unsafe-swiftshader"])
        for viewport in [(1280, 800), (375, 667), (667, 375)]:
            run(chromium, args.game, viewport, args.render)
        chromium.close()
