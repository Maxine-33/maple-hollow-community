# Christmas in Maple Hollow · Asset guide

The [MIT license](LICENSE) covers the project source code. Keep the license and its copyright notice with copies of the code. Artwork, models, logos and trademarks fall outside that grant. No third-party endorsement is implied.

## Pip

Pip is a fictional black-and-yellow rover designed for the game. It has two tracks and three interchangeable front-mounted modules. [`src/rover.js`](src/rover.js) builds Pip and its Mower, Snow Blower and Leaf Blower modules from shaped contours and Three.js primitives. The styling references public product photographs. The vehicle uses invented scene dimensions and a simplified coupling. No product photographs, production meshes or engineering files are bundled. Review product design rights and asset permissions before distribution. The MIT license applies to the construction code. It grants no separate license to extracted artwork or models.

## Other game models

| Asset | File | Scope |
| --- | --- | --- |
| Town residents | `src/people_model.js` | No permission to sublicense the resident models is granted here. |
| Animals | `src/wildlife_model.js` | No permission to sublicense the animal models is granted here. |

A JavaScript file can contain embedded art. Before sharing a build or reusing these models, confirm that you have the necessary permissions or replace the assets with ones you may distribute.

## Bundled dependencies

| Item | File | License |
| --- | --- | --- |
| Three.js | `src/three.min.js` | [MIT](src/vendor/three-LICENSE.txt) |
| Lilita One | `src/fonts/lilita-one-latin-400-normal.woff2` | [SIL Open Font License 1.1](src/fonts/lilita-LICENSE.txt) |
| Nunito | `src/fonts/nunito-latin-wght-normal.woff2` | [SIL Open Font License 1.1](src/fonts/nunito-LICENSE.txt) |

Preserve these notices when redistributing the corresponding files. For new assets, document the permission to share them and include required credits.
