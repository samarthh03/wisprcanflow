import os, tempfile
os.environ['DATA_DIR'] = tempfile.mkdtemp(prefix='studio-tests-')
os.environ['DEMO_MODE'] = 'true'
os.environ['SARVAM_API_KEY'] = ''
from fastapi.testclient import TestClient
from backend.app import app, default_pack, LANGS
from backend.scoring import classify


def test_language_selection_and_summary():
    for language in LANGS:
        client = TestClient(app)
        assert client.post('/api/demo', params={'language':language}).status_code == 200
        profile = client.get('/api/me').json()
        assert profile['language'] == language
        assert profile['pack'] == default_pack(language)
        assert len(profile['pack']) == 5
        assert client.get('/api/patients/'+profile['id']+'/summary').json()['language'] == language
    assert TestClient(app).post('/api/demo?language=bad').status_code == 400


def test_feedback_boundaries():
    assert classify(80, 6, 6) == 'green'
    assert classify(79, 2, 6) == 'amber'
    assert classify(49, 3, 6) == 'amber'
    assert classify(49, 2.9, 6) == 'red'

