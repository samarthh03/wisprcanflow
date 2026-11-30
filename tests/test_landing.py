import os, tempfile, json, re
os.environ['DATA_DIR'] = tempfile.mkdtemp(prefix='landing-tests-')
os.environ['DEMO_MODE'] = 'true'
os.environ['SARVAM_API_KEY'] = ''
from pathlib import Path
from fastapi.testclient import TestClient
from backend.app import app, LANGS

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'frontend' / 'out'


def test_landing_served_to_visitors_with_embedded_data():
    c = TestClient(app)
    r = c.get('/')
    assert r.status_code == 200 and 'id="joinForm"' in r.text and 'id="contactForm"' in r.text
    data = json.loads(re.search(r'<script id="landing-data" type="application/json">(.*?)</script>', r.text, re.S).group(1))
    assert data['order'] == LANGS or set(data['order']) == set(LANGS)
    assert [x['id'] for x in data['conditions']] == ['parkinsons', 'stuttering', 'apraxia', 'aphasia']
    assert data['languages']['hi-IN']['packs']['parkinsons'][0]['roman'] == 'Mujhe ek glass paani chahiye.'
    for asset in ['/studio.css', '/studio.js', '/voice-orb.webp', '/fonts/Poppins-Regular.ttf']:
        assert c.get(asset).status_code == 200, asset


def test_unknown_page_returns_custom_404():
    r = TestClient(app).get('/no-such-page')
    assert r.status_code == 404 and 'We could not find that page' in r.text
    assert TestClient(app).get('/api/nothing-here').status_code == 404


def test_every_element_id_used_by_script_exists():
    html = (OUT / 'studio.html').read_text(encoding='utf-8')
    js = (OUT / 'studio.js').read_text(encoding='utf-8')
    ids = set(re.findall(r'id="([^"]+)"', html))
    used = set(re.findall(r"(?<!\$)\$\('([A-Za-z][\w-]*)'\)", js))  # $('id'), not $$('selector')
    dynamic = {'err-language', 'err-condition', 'err-name', 'err-code', 'err-login', 'err-password', 'err-consent'}
    assert not (used - ids), f'missing ids: {used - ids}'
    assert dynamic <= ids


def test_landing_translation_is_bundled_and_assets_are_versioned():
    import hashlib
    page = TestClient(app).get('/').text
    assert 'window.INTERFACE_COPY =' in page
    assert '<script src="interface-i18n.js"' not in page
    for asset in ['studio.js', 'workspace.js', 'studio.css', 'polish.css']:
        digest = hashlib.sha256((OUT / asset).read_bytes()).hexdigest()[:12]
        assert f'{asset}?v={digest}' in page
    catalogue = json.loads((ROOT / 'frontend/src/interface.json').read_text())
    assert catalogue['Practise speaking']['mr-IN'] == 'बोलण्याचा सराव करा'
    assert all(catalogue['Practise speaking'][code] for code in ['hi-IN','bn-IN','mr-IN','te-IN'])


def test_mutable_landing_assets_do_not_reuse_stale_browser_cache():
    client = TestClient(app)
    for path in ['/', '/studio.html', '/studio.js', '/polish.css', '/sw.js']:
        response = client.get(path)
        assert response.status_code == 200
        assert response.headers['cache-control'] == 'no-store'
