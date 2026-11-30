import os, tempfile, json, secrets
os.environ['DATA_DIR'] = tempfile.mkdtemp(prefix='e2e-tests-')
os.environ['DEMO_MODE'] = 'true'
os.environ['SARVAM_API_KEY'] = ''

from fastapi.testclient import TestClient
from backend.app import app, db
from tests.test_backend import wav, therapist


def test_end_to_end_patient_therapist_and_delete():
    # 1. Therapist issues an invite
    t = therapist()
    code = t.post('/api/invites').json()['code']

    # 2. Patient joins with invite
    p = TestClient(app)
    login_name = 'e2e_' + secrets.token_hex(4)
    assert p.post('/api/join', json={
        'name': 'Kavita',
        'code': code,
        'language': 'hi-IN',
        'condition': 'parkinsons',
        'consent': True,
        'caregiver': True,
        'login': login_name,
        'password': 'StrongPassword123!',
    }).status_code == 200
    me = p.get('/api/me').json()
    pid = me['id']

    # 3. Patient records baseline
    sid = p.post('/api/sessions').json()['id']
    b = p.post('/score', data={
        'language': 'hi-IN',
        'target_phrase': '',
        'session_id': sid,
        'kind': 'baseline',
        'metrics': json.dumps({'db': -34, 'noise': -60, 'duration': 3.0, 'voiced': 2.5, 'pauses': 0}),
        'request_id': secrets.token_hex(8),
    }, files={'audio': ('base.wav', wav(), 'audio/wav')})
    assert b.status_code == 200 and b.json()['baseline'] == -34

    # 4. Patient completes one scored attempt using device transcript (client_transcript)
    phrase = me['pack'][0]['text']
    a = p.post('/score', data={
        'language': 'hi-IN',
        'target_phrase': phrase,
        'session_id': sid,
        'kind': 'sentence',
        'client_transcript': phrase,
        'metrics': json.dumps({'db': -26, 'noise': -60, 'duration': 2.5, 'voiced': 2.0, 'pauses': 0, 'first': 0.2, 'last': 2.2, 'spoken': 2.0}),
        'request_id': secrets.token_hex(8),
    }, files={'audio': ('att.wav', wav(), 'audio/wav')})
    assert a.status_code == 200
    attempt = a.json()
    assert attempt['source'] == 'device' and attempt['recognition'] == 100 and attempt['color'] == 'green'
    assert p.post(f"/api/attempts/{attempt['id']}/confirm", json={'accepted': True}).json()['status'] == 'accepted'
    assert p.post(f'/api/sessions/{sid}/end').status_code == 200

    # 5. Therapist sees the attempt in patient detail and clinical report
    detail = t.get(f'/api/patients/{pid}').json()
    assert any(x['id'] == attempt['id'] and x['status'] == 'accepted' for x in detail['attempts'])
    rep = t.get(f'/api/patients/{pid}/report', params={'format': 'csv'})
    assert rep.status_code == 200 and 'device' in rep.text

    # 6. Patient deletes all data and is logged out
    assert p.delete('/api/my-data').status_code == 200
    assert p.get('/api/me').status_code == 401
    with db() as c:
        assert c.execute('SELECT 1 FROM users WHERE id=?', (pid,)).fetchone() is None
