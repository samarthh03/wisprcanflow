"""Build the static landing page data and publish it to frontend/out.

The landing page (frontend/public/studio.html + studio.css + studio.js) is plain
HTML, CSS and JS, so it works without the React rebuild. This script:
  1. writes frontend/public/landing-data.json from locales.json and the condition packs,
  2. copies the landing files and the 404 page into frontend/out (what the server serves),
  3. refreshes Preview.html so the double-click preview matches.
Run: python scripts/build_landing.py
"""
import json, shutil, sys, hashlib
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from backend import conditions as cond  # noqa: E402

PUBLIC = ROOT / 'frontend' / 'public'
OUT = ROOT / 'frontend' / 'out'
ORDER = ['hi-IN', 'bn-IN', 'mr-IN', 'te-IN', 'en-IN']  # languages offered in the app (LANGS)
NAMES = {'hi-IN': 'Hindi', 'bn-IN': 'Bengali', 'mr-IN': 'Marathi', 'te-IN': 'Telugu', 'en-IN': 'English', 'ta-IN': 'Tamil'}


def data():
    loc = json.loads((ROOT / 'frontend/src/locales.json').read_text(encoding='utf-8'))
    langs = {}
    for code in ORDER:
        L = loc[code]
        langs[code] = {
            'name': L['name'], 'english': NAMES[code], 'start': L['start'], 'greeting': L['greeting'],
            'baseline': L['baseline'], 'loudness': L['loudness'], 'noise': L['noise'], 'silence': L['silence'],
            'review': L['review'], 'skip': L['skip'], 'end': L['end'],
            'packs': {c: cond.pack(code, c) for c in cond.CONDITIONS},
            'feedback': {c: cond.feedback(code, c) for c in cond.CONDITIONS},
        }
    return {'languages': langs, 'order': ORDER, 'conditions': cond.public()}


START, END = '<script id="landing-data" type="application/json">', '</script><!--/landing-data-->'


def main():
    page = PUBLIC / 'studio.html'
    html = page.read_text(encoding='utf-8')
    a, b = html.index(START) + len(START), html.index(END)
    blob = json.dumps(data(), ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')
    html = html[:a] + blob + html[b:]
    page.write_text(html, encoding='utf-8')
    OUT.mkdir(exist_ok=True)
    for name in ['studio.html', 'studio.css', 'responsive.css', 'polish.css', 'interface-i18n.js', 'studio.js', 'workspace.css', 'workspace.js', '404.html', 'voice-orb.webp']:
        shutil.copy2(PUBLIC / name, OUT / name)
    # Ship translation in the document so it cannot be omitted or mixed with an
    # older separately cached catalogue. Version every mutable landing asset.
    translation = (PUBLIC / 'interface-i18n.js').read_text(encoding='utf-8').replace('</', '<\\/')
    built = html.replace('<script src="interface-i18n.js"></script>', '<script>' + translation + '</script>')
    for asset in ['studio.css', 'workspace.css', 'responsive.css', 'polish.css', 'studio.js', 'workspace.js']:
        digest = hashlib.sha256((PUBLIC / asset).read_bytes()).hexdigest()[:12]
        built = built.replace('"' + asset + '"', '"' + asset + '?v=' + digest + '"')
    (OUT / 'studio.html').write_text(built, encoding='utf-8')
    fonts = OUT / 'fonts'
    fonts.mkdir(exist_ok=True)
    for f in (PUBLIC / 'fonts').iterdir():
        shutil.copy2(f, fonts / f.name)
    # Double-click preview from the project root: point assets at frontend/public.
    prev = html
    for asset in ['studio.css', 'responsive.css', 'polish.css', 'interface-i18n.js', 'studio.js', 'workspace.css', 'workspace.js', 'voice-orb.webp']:
        prev = prev.replace(f'"{asset}"', f'"frontend/public/{asset}"')
    prev = prev.replace('<head>', '<head><base href="./">', 1)
    (ROOT / 'Preview.html').write_text(prev, encoding='utf-8')
    css = (PUBLIC / 'polish.css').read_text(encoding='utf-8')
    assert 'url("fonts/' in css, 'studio.css font paths changed'
    print('Landing page published to', OUT)


if __name__ == '__main__':
    main()
