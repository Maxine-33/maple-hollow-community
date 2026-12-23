"""Static, single-file Christmas release. Use only reviewed inputs."""
import base64
import hashlib
import re
from pathlib import Path


SRC = Path(__file__).resolve().parents[1] / 'src'
ROOT = SRC.parent
HTML = 'yard neighbors town wildlife first_yard'.split()
SCRIPTS = """
rover dock blower_surface pier game_a_v3 people_model people wildlife_model
critters drive game_b blower_motion game_time game_life game_juice village sky neighbors
yard_scene yard checkpoint hud town wildlife lawn_logic delivery first_yard holiday_life winter_story
""".split()


def read(name):
    return (SRC / name).read_text(encoding='utf-8')


def b64(data):
    return base64.b64encode(data).decode('ascii')


def code(name):
    return read(name + '.js')


def make_site():
    page = read('head.html').replace('<!-- yard-menu -->', '\n'.join(read(f+'.html') for f in HTML))
    licenses = [read('../LICENSE').split('------', 1)[0].strip(), read('vendor/three-LICENSE.txt')]
    for font in ['lilita-one-latin-400-normal', 'nunito-latin-wght-normal']:
        key = 'fonts/' + font + '.woff2'
        page = page.replace(key, 'data:font/woff2;base64,' + b64((SRC/key).read_bytes()))
    licenses.extend(p.read_text() for p in sorted((SRC/'fonts').glob('*-LICENSE.txt')))
    if len(licenses) != 4 or 'url(fonts/' in page:
        raise ValueError('Review font files and licenses')
    page = re.sub(r'/\*.*?\*/', '', page, flags=re.S)
    page += '\n<!-- The project MIT license covers code only. No rights to trademarks, logos or 3D artwork are granted here. -->'
    page += ''.join('\n<!-- ' + value + ' -->' for value in licenses)
    game = '\n'.join(map(code, SCRIPTS))
    hashes = []
    for script in [read('three.min.js'), game]:
        if '</script' in script.lower():
            raise ValueError('Unexpected script end')
        hashes.append("'sha256-" + b64(hashlib.sha256(script.encode()).digest()) + "'")
        page += '\n<script>' + script + '</script>\n'
    page = page.replace("script-src 'unsafe-inline'", "script-src " + ' '.join(hashes))
    if page.count('<script>') != 2 or "connect-src 'none'" not in page or "script-src 'unsafe-inline'" in page:
        raise ValueError('Unexpected scripts or policy')
    return page


if __name__ == '__main__':
    html = make_site().encode('utf-8')
    target = ROOT / 'index.html'
    if target.is_symlink():
        raise ValueError('Refusing to overwrite a symbolic link')
    target.write_bytes(html)
    print(f'Wrote index.html ({len(html):,} bytes)')
