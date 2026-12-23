"""Offline preflight for the community source, Git index and local playable page."""
import base64
import hashlib
import io
import os
from pathlib import Path
import re
import subprocess
import sys

sys.dont_write_bytecode = True
ROOT = Path(__file__).absolute().parents[1]

# Review the license and contents before replacing a bundled asset. The rover
# is editable source, so changing its shapes does not require a new file hash.
REVIEWED = {
    'docs/media/auto-mowing.gif': '2c7ca8dcd2f49116700fc952a67d87133f14a8386798db6b6209927f0a10b4ff',
    'docs/media/night-snow.gif': '1ad9c121865b7633b13a900a4cdb04e01d35488263f03933504b975e6742f3c7',
    'docs/media/winter-garage.gif': 'f47baf5c1886f0473b44c02f66c2e008b1ec78740d2ff330e2890d42c7deb3df',
    'src/three.min.js': '9274bbcec8d96168626c732b5d31c775aa8cfb7eaa0599bec0c175908a2c1ce2',
    'src/fonts/lilita-one-latin-400-normal.woff2': 'd2575d4fa3632580aafcbcdf6978b3b57e144b90cf5bd9c2c98194f28b869704',
    'src/fonts/nunito-latin-wght-normal.woff2': 'ba344451eab25b217a165363b1982048a5e5830a0daf36577973955a04cac793',
    'src/people_model.js': '7e555c1a5b41a5bc86cd1ba889d4d1e929f665fcd19a4058babf0e0e50213ad6',
    'src/wildlife_model.js': 'fe31bde32ebe6f5180f6f217254469f836769490ffa3d3e0a5c4db3536dfabd8',
}

# A new build input or QA fixture needs review before it can enter the tree.
MODULES = set("""
rover dock blower_surface pier game_a_v3 people_model people wildlife_model
critters drive game_b blower_motion game_time game_life game_juice village sky neighbors
yard_scene yard checkpoint hud town wildlife lawn_logic delivery first_yard holiday_life winter_story
""".split())
PAGES = set('yard neighbors town wildlife first_yard'.split())
TESTS = """
auto_crossings auto_dock christmas dock_browser first_yard map_recovery neighbor_clearance
overview_depth pet_contact rover saved_route story_dock wildlife winter_market
""".split()
ALLOWED = set("""
README.md README.zh-CN.md LICENSE ASSETS.md SECURITY.md CONTRIBUTING.md .gitignore .gitattributes
tools/build.py tools/check.py src/vendor/three-LICENSE.txt src/fonts/lilita-LICENSE.txt
src/fonts/nunito-LICENSE.txt qa/world_start.py qa/clock.js qa/lawn_logic.test.js
""".split())
ALLOWED.update(REVIEWED)
ALLOWED.update(f'src/{name}.js' for name in MODULES)
ALLOWED.update(f'src/{name}.html' for name in PAGES | {'head'})
ALLOWED.update(f'qa/test_{name}.py' for name in TESTS)


def require(ok, message):
    if not ok:
        raise SystemExit(message)


def check_source(name, data, original):
    if name in REVIEWED:
        require(hashlib.sha256(data).hexdigest() == REVIEWED[name], 'Review changed asset ' + name)
        return
    require(b'\0' not in data and len(data) < 512_000, 'Unexpected binary or oversized file ' + name)
    try:
        text = data.decode('utf-8')
    except UnicodeDecodeError:
        raise SystemExit('Expected UTF-8 source in ' + name)
    # The source license retains the original copyright statement.
    if name == 'LICENSE':
        text = text.replace(original.group(), '', 1)
    require(original[1].casefold() not in text.casefold() and
            not re.search(r'\bdock_(?:mesh|model)\b', text, re.I), 'Review previous product reference in ' + name)
    require(not re.search(r'-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----|\b(?:AKIA|ASIA)[A-Z0-9]{16}\b|'
                          r'\b(?:gh[pousr]_|github_pat_|glpat-)[A-Za-z0-9_-]{18,}|'
                          r'(?:/(?:Users|home)/|[A-Za-z]:[\\/]Users[\\/])[^\s/]+[\\/]|file[:]/[/]|sourceMappingURL[=]', text),
            'Review credentials, local paths or source maps in ' + name)
    # Look for accidental exports even under a reviewed file name.
    require(not re.search(r'[A-Za-z0-9+/=_-]{192,}|[-+.,\dEe\s\[\]]{512,}', text),
            'Review embedded data in ' + name)
    if name == 'src/rover.js':
        require('THREE.' in text and not re.search(
            r'\b(?:atob|btoa|base64|Blob|FileReader|TextDecoder|DataView|ArrayBuffer|Uint8Array|'
            r'\w*Loader|fromCharCode|fromCodePoint|decodeURIComponent|eval|(?-i:Function))\b|'
            r'\bdata:|<svg\b|\\(?:x[\da-f]{2}|u[\da-f]{4})|[a-z\d+/_=-]{64,}|'
            r'[-+.,\dEe\s\[\]]{112,}|(?:0x[\da-f]+\s*,\s*){12,}', text, re.I),
            'Use procedural shapes and short parameters in src/rover.js')


def check_index(original):
    # A staged blob can differ from a clean-looking file on disk.
    env = dict(os.environ, GIT_NO_LAZY_FETCH='1', GIT_OPTIONAL_LOCKS='0')
    entries = subprocess.check_output(['git', 'ls-files', '--stage', '-z'], cwd=ROOT, env=env)
    staged = []
    for entry in filter(None, entries.split(b'\0')):
        meta, path = entry.split(b'\t', 1)
        mode, oid, stage = meta.split()
        name = os.fsdecode(path)
        require(name in ALLOWED, 'Unreviewed tracked path ' + name)
        require(mode in (b'100644', b'100755') and stage == b'0', 'Unexpected Git mode or conflict ' + name)
        staged.append((oid, name))
    blobs = io.BytesIO(subprocess.check_output(['git', 'cat-file', '--batch'], cwd=ROOT, env=env,
                                               input=b''.join(oid + b'\n' for oid, _ in staged)))
    for oid, name in staged:
        meta = blobs.readline().split()
        require(len(meta) == 3 and meta[:2] == [oid, b'blob'], 'Missing Git blob ' + name)
        check_source(name, blobs.read(int(meta[2])), original)
        require(blobs.read(1) == b'\n', 'Invalid Git blob ' + name)


def check_tree():
    # Also work before git init. Never follow links, even under src/fonts.
    paths = {}
    for base, dirs, files in os.walk(ROOT):
        for entry in dirs + files:
            path = Path(base) / entry
            name = path.relative_to(ROOT).as_posix()
            require(not path.is_symlink(), 'Unexpected link ' + name)
            if entry in dirs:
                if name in {'.git', '.venv', '.pytest_cache'} or entry == '__pycache__':
                    dirs.remove(entry)
                continue
            if name in {'.git', 'index.html'} or entry == '.DS_Store':
                require(path.is_file(), 'Unexpected file type ' + name)
                continue
            require(name in ALLOWED and path.is_file(), 'Unreviewed file ' + name)
            paths[name] = path
    require('LICENSE' in paths, 'Missing license')
    original = re.search(r'^Copyright .*\((\w+) World\b.*\)$', paths['LICENSE'].read_text('utf-8'), re.M)
    require(original, 'Review the original copyright notice')
    for name, path in paths.items():
        check_source(name, path.read_bytes(), original)
    require(REVIEWED.keys() <= paths.keys(), 'Missing reviewed asset')
    if (ROOT / '.git').exists():
        check_index(original)


def check_page():
    from build import HTML, SCRIPTS, make_site
    require(set(SCRIPTS) == MODULES and set(HTML) == PAGES, 'Review changed build inputs')
    page = ROOT / 'index.html'
    require(page.is_file() and not page.is_symlink(), 'Build the local page first')
    game = page.read_bytes()
    require(game == make_site().encode('utf-8'), 'Build again with python3 tools/build.py')
    scripts = re.findall(rb'<script>(.*?)</script>', game, re.S)
    require(len(scripts) == 2 and len(re.findall(rb'<script\b', game, re.I)) == 2, 'Unexpected scripts')
    require(scripts[0] == (ROOT / 'src/three.min.js').read_bytes(), 'Unexpected library')
    require(scripts[1] == b'\n'.join((ROOT / 'src' / (s + '.js')).read_bytes() for s in SCRIPTS),
            'Unexpected code outside the reviewed modules')
    require(not re.search(rb'https?://|\b(?:fetch|eval|WebSocket|XMLHttpRequest|sendBeacon|EventSource)\s*\(', scripts[1]),
            'Check external destinations or dynamic script execution')
    hashes = [b"'sha256-" + base64.b64encode(hashlib.sha256(script).digest()) + b"'" for script in scripts]
    policy = (b"default-src 'none'; script-src " + b' '.join(hashes) +
              b"; style-src 'unsafe-inline'; font-src data:; img-src data: blob:; connect-src 'none';"
              b" object-src 'none'; base-uri 'none'; form-action 'none'")
    require(re.findall(rb'<meta http-equiv="Content-Security-Policy" content="([^"]+)">', game, re.I) == [policy],
            'Unexpected script hashes or content security policy')


if __name__ == '__main__':
    check_tree()
    check_page()
    print('Source, reviewed assets, procedural rover, local build and script policy passed.')
