# Christmas in Maple Hollow

[简体中文](README.zh-CN.md) · [Contributing](CONTRIBUTING.md) · [Assets](ASSETS.md) · [Security](SECURITY.md)

A single-player browser game about a little town getting ready for Christmas. Unbox Pip, a fictional black-and-yellow rover that runs on two tracks. Swap between three front-mounted modules to help the neighbors. Use the **Mower** for summer lawns, the **Leaf Blower** for fallen leaves and the **Snow Blower** for snowy driveways.

## Build and play offline

From the project root, run these commands with Python 3.9 or newer.

```sh
python3 tools/build.py
python3 tools/check.py
```

Open the generated `index.html` in a WebGL-capable browser. The build uses local files. Keep the generated page out of Git.

Play without an account. Progress stays in this browser when local storage is available. Moving the file, changing browsers or clearing site data can make a save unavailable.

## Take Pip for a spin

1. Choose **First Delivery** and tap the parcel. Select **Attach mower**, **Pair with dock** and **Draw first map**.
2. Tap at least three corners to outline a lawn, or choose **Try sample**. Mark flower beds with **No-go zone**. Check the blue route and use **Rotate rows** to change direction.
3. Choose **Start mowing** to save and run the route, or **Save map** to keep it for later.
4. On your next visit, choose **Resume World**. In **Summer Mowing**, use **Auto route · My map** to run your saved route or **Edit map** to adjust the boundary. Snow and leaf jobs have separate routes.

Pip returns to the dock to charge after completing an automatic job. Take over during a route or on the way home with the on-screen joystick or arrow keys. Drag to look around. Use **Tools → Follow camera** or press **C** to follow Pip again.

## Test your changes

Build first. The route tests use Node.js. The browser tests require Python Playwright and its Chromium browser.

```sh
node qa/lawn_logic.test.js
python3 qa/test_christmas.py
python3 qa/test_saved_route.py
python3 qa/test_map_recovery.py
python3 qa/test_auto_dock.py
python3 qa/test_rover.py
python3 qa/test_dock_browser.py
```

## Code and artwork

[`src/rover.js`](src/rover.js) builds Pip and its three modules with Three.js. Public product photos informed the silhouette. The panel profiles, attachment points and motion are game approximations in scene units. This game cannot control real equipment. No third-party endorsement is implied.

The [MIT license](LICENSE) covers the project code. Read [ASSETS.md](ASSETS.md) for separate terms covering artwork, including resident and animal models, before sharing a build.
