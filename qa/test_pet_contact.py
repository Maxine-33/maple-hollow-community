"""Check that animals yield to the robot and never pull it along on reverse."""
from argparse import ArgumentParser
from pathlib import Path

from playwright.sync_api import sync_playwright


def check(browser, game, mobile):
    width, height = (390, 844) if mobile else (1280, 800)
    page = browser.new_page(viewport=dict(width=width, height=height),
                            is_mobile=mobile, has_touch=mobile, reduced_motion="reduce")
    errors = []
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.add_init_script("window.requestAnimationFrame = () => 1")
    page.goto(game.resolve().as_uri())
    assert not errors, errors
    page.evaluate("""mobile => {
        Yard.leave(); beginGame(); Checkpoint.restore();
        const s = robotState, d = dogState, r = Critters.radius('dog');
        const {x, z} = d;
        const dt = mobile ? 1/60 : .05;
        let now = 0;
        function drive(seconds, throttle, check) {
            keys.w = !mobile && throttle > 0;
            keys.s = !mobile && throttle < 0;
            joyState.active = mobile;
            joyState.dy = -throttle;
            for (let i = 0; i < Math.round(seconds/dt); i++) {
                frame(dt, now += dt*1000, false);
                if (check) check();
            }
        }
        // Pat walks the black dog along the road in the morning.
        setWorldTime(2, 420);
        Object.assign(s, {x:154, z:-2.5, heading:0, speed:0});
        drive(8, 0);
        const pat = LIFE.npcs.pat;
        if (rigClearance(pat.x, pat.z) < .75 || pat.speedNow !== 0)
            throw Error('Pedestrian crossed the parked mower');
        // Put Pat across the lane, with the dog still on the other side.
        Object.assign(pat, {x:158, z:-2.5, heading:Math.PI/2});
        let closest = Infinity;
        drive(2, 0, () => {
            const pet = world.getObjectByName('blackDog');
            if (pet?.visible) closest = Math.min(closest, rigClearance(pet.position.x,pet.position.z));
        });
        if (LIFE.err || closest < r-.001 || closest > r+.5 || s.x !== 154 || s.z !== -2.5)
            throw Error('Unexpected contact while Pat walks the dog, clearance '+closest);

        // The previous pursuit target was four metres behind the mower.
        // Backing up used to drag the yard dog along at reversing speed.
        setWorldTime(2, 660);
        Object.assign(d, {x, z});
        Object.assign(s, {x:x-7, z, heading:0, speed:0});
        function watching() {
            if (d.x !== x || d.z !== z || dog.position.x !== x || dog.position.z !== z)
                throw Error('The dog moved with the driver');
            if (rigClearance(x,z) < r || s.z !== z)
                throw Error('Contact or sideways displacement at the dog');
        }
        drive(1.5, 1, watching);
        if (s.speed !== 0 || rigClearance(x,z) > r+.25) throw Error('Did not brake at the dog');
        if (!save.dex.animal.includes('dog')) throw Error('Dog sighting was lost');
        const stop = s.x;
        drive(.6, 1, watching);
        if (s.x !== stop) throw Error('Pushed through the stop');
        drive(1.7, -1, watching);
        if (s.x > stop-6) throw Error('Could not reverse away');
        drive(.5, 0, watching);
        const parked = s.x;
        drive(5, 0);
        if (Math.hypot(d.x-x, d.z-z) < .5 || d.z <= zoneMow.maxZ || s.x !== parked)
            throw Error('The dog failed to resume the back lawn patrol independently');

        // A checkpoint can load where a dog is currently wandering.
        Object.assign(s, {x:d.x, z:d.z, heading:.63, speed:0});
        const px = s.x, pz = s.z;
        drive(1.5, 0);
        if (rigClearance(d.x,d.z) < r-.001 || s.x !== px || s.z !== pz)
            throw Error('Overlapping pet did not clear the stationary tracks');
    }""", mobile)
    assert not errors, errors
    page.close()
    print(f"{width}x{height} pet contact, reverse, patrol and sighting checks passed")


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--game", type=Path, default=Path(__file__).resolve().parents[1] / "index.html")
    args = parser.parse_args()
    with sync_playwright() as p:
        browser = p.chromium.launch(args=["--enable-unsafe-swiftshader"])
        for touch in (False, True):
            check(browser, args.game, touch)
        browser.close()
