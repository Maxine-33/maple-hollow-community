# Contributing to Christmas in Maple Hollow

A good first change could make the map editor easier to use on a phone, help Pip steer around a flower bed or add a seasonal detail to a neighbor’s yard.

## Try a change

1. Build locally with `python3 tools/build.py` and open `index.html`. Reproduce the behavior you want to improve.
2. Work on a branch. Edit the source and rebuild. Leave the generated page out of your commit.
3. For Pip’s appearance, start in [`src/rover.js`](src/rover.js). Keep the black-and-yellow body and twin tracks easy to recognize at a distance. Check how each front module attaches and moves with Pip. Test the Mower, Snow Blower and Leaf Blower.
4. For route changes, test a new map and a saved one. Check that automatic jobs end with a return to the dock and that manual steering takes over. For controls or layout, check both phone and desktop sizes.
5. Run the [checks](README.md#test-your-changes). Describe how to reproduce the issue, what changed, what you tested and what remains unverified.

## Keep it shareable

- Preserve offline play. Avoid network requests, tracking and unnecessary dependencies.
- Use fictional examples. Exclude personal saves, credentials and identifying details from examples and screenshots.
- Contribute only work you have permission to share. Code contributions use the [MIT license](LICENSE). Check [ASSETS.md](ASSETS.md) before including art or models.
- Report possible security issues [privately](SECURITY.md).
