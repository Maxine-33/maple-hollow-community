# Christmas in Maple Hollow

[**Play in your browser**](https://maple-hollow-christmas.vercel.app/) · [简体中文](README.zh-CN.md) · [Contributing](CONTRIBUTING.md) · [Assets](ASSETS.md) · [Security](SECURITY.md)

A parcel just arrived at your dock. Unbox Pip, a little tracked rover, and take a drive around Maple Hollow. Map a lawn and watch Pip plan a route, swap tools as the seasons change, or follow the Christmas lights to meet the neighbors.

![Pip in a Santa hat showing the mower, snow blower and leaf blower in the snowy village](docs/media/winter-garage.gif)

| Mowing a mapped lawn | Clearing a driveway at night |
| :---: | :---: |
| ![Pip mowing a strip of grass along a planned route](docs/media/auto-mowing.gif) | ![Pip blowing snow beside a house lit up for Christmas](docs/media/night-snow.gif) |

Play solo on a phone or computer. No sign-in required. Have an idea for the village? [Join the project](CONTRIBUTING.md).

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
