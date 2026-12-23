# Christmas in Maple Hollow

[**Play in your browser**](https://maple-hollow-christmas.vercel.app/) · [简体中文](README.zh-CN.md) · [Contributing](CONTRIBUTING.md) · [Assets](ASSETS.md) · [Security](SECURITY.md)

It snowed overnight in Maple Hollow. Open the gift at the dock, fit a snow blower to Pip and draw a path across the courtyard. Once Pip is home, find Nell under the Christmas lights to help her guide the last ferry home.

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

1. Choose **First Delivery** and tap the gift. Select **Attach snow blower**, **Pair with dock** and **Draw first map**.
2. Tap three or more corners to outline the snow, or choose **Try sample**. Use **No-go zone** to protect a spot. Keep the striped dock approach clear. **Rotate rows** changes the direction of the passes.
3. Select **Start clearing** to save and run the blue route, or **Save map** for later. Select **Winter Lights** to help Nell at the porch.
4. Returning players can choose **Modes → Christmas at Home**. Use **Auto route · My map** to repeat the route in fresh snow, or **Edit map** to adjust it. **Summer Mowing** keeps a separate lawn map. Margaret’s winter driveway and Dave’s leaf job have their own routes.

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
