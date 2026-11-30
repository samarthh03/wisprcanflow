import os, tempfile, json, secrets, sqlite3
os.environ['DATA_DIR'] = tempfile.mkdtemp(prefix='condition-tests-')
os.environ['DEMO_MODE'] = 'true'
os.environ['SARVAM_API_KEY'] = ''
from fastapi.testclient import TestClient
from backend.app import app, db, default_pack
from backend import conditions as cond
from tests.test_backend import wav


def therapist():
    c = TestClient(app)
    assert c.post('/api/login', json={'login': 'therapist', 'password': 'DemoVoice2026!'}).status_code == 200
    return c


def test_conditions_listed_and_demo_patients_stay_parkinsons():
    ids = [c['id'] for c in TestClient(app).get('/api/conditions').json()]
    assert ids == ['parkinsons', 'stuttering', 'apraxia', 'aphasia']
    assert TestClient(app).get('/api/config').json()['conditions'] == ids
    conds = {p['id']: p['condition'] for p in therapist().get('/api/patients').json()}
    assert conds.get('demo-patient') == 'parkinsons'
    assert conds.get('demo-1') == 'stuttering'
    assert conds.get('demo-2') == 'aphasia'


def test_therapist_report_csv_and_html_excludes_mock():
    t = therapist()
    csv_res = t.get('/api/patients/demo-patient/report', params={'format': 'csv'})
    html_res = t.get('/api/patients/demo-patient/report', params={'format': 'html'})
    assert csv_res.status_code == 200 and 'created,kind,target' in csv_res.text
    assert html_res.status_code == 200 and 'Progress Report' in html_res.text


def test_join_with_condition_gets_condition_pack():
    t = therapist(); code = t.post('/api/invites').json()['code']; c = TestClient(app)
    body = {'name': 'Asha', 'code': code, 'language': 'hi-IN', 'consent': True, 'caregiver': True,
            'login': 'asha' + secrets.token_hex(3), 'password': 'Averylongpass123', 'condition': 'stuttering'}
    assert c.post('/api/join', json={**body, 'condition': 'unknown'}).status_code == 400
    assert c.post('/api/join', json=body).status_code == 200
    me = c.get('/api/me').json()
    assert me['condition'] == 'stuttering' and me['pack'] == cond.PACKS['stuttering']['hi-IN']
    assert me['condition_info']['focus'] == 'Pace and fluency'
    assert me['feedback']['amber'] == cond.FEEDBACK['stuttering']['hi-IN']['amber']


def test_stuttering_scoring_uses_pace_not_loudness():
    c = TestClient(app)
    assert c.post('/api/demo', params={'language': 'hi-IN', 'condition': 'stuttering'}).status_code == 200
    s = c.post('/api/sessions').json()['id']; phrase = default_pack('hi-IN', 'stuttering')[2]['text']
    # 5 words over 3s voiced span = 100 wpm (even if total duration is 6s), inside 70-130, so green.
    r = c.post('/score', data={'language': 'hi-IN', 'target_phrase': phrase, 'session_id': s, 'kind': 'paced',
               'client_transcript': phrase,
               'metrics': json.dumps({'db': -30, 'noise': -60, 'duration': 6, 'voiced': 2, 'pauses': 1, 'first': 1.0, 'last': 4.0, 'spoken': 3.0}),
               'request_id': secrets.token_hex(8)}, files={'audio': ('a.wav', wav(), 'audio/wav')}).json()
    assert r['condition'] == 'stuttering' and r['pace'] == 100 and r['color'] == 'green' and r['source'] == 'device'
    assert cond.classify_for('stuttering', 85, None, 6, 200) == 'amber'
    assert cond.classify_for('stuttering', 60, None, 6, 200) == 'red'
    assert cond.classify_for('stuttering', 30, None, 6, 220) == 'red'
    assert cond.classify_for('aphasia', 70, None, 6) == 'green'
    assert cond.classify_for('apraxia', 49, None, 6) == 'red'
    assert cond.classify_for('parkinsons', 85, 6, 6) == 'green'
    assert cond.classify_for('parkinsons', 85, 0, 6) == 'amber'


def test_char_similarity_and_configurable_thresholds():
    from backend.scoring import align
    assert align('pa ta ka', 'pataka', kind='syllable')['recognition'] == 100
    assert align('चाय', 'चाय।', kind='naming')['recognition'] == 100
    t = therapist()
    p = t.get('/api/patients/demo-1').json()['patient']
    assert t.patch('/api/patients/demo-1', json={'target': 6, 'pack': p['pack'], 'pace_min': 140, 'pace_max': 100}).status_code == 400
    assert t.patch('/api/patients/demo-1', json={'target': 6, 'pack': p['pack'], 'green_cutoff': 50, 'amber_cutoff': 60}).status_code == 400
    assert t.patch('/api/patients/demo-1', json={'target': 6, 'pack': p['pack'], 'pace_min': 60, 'pace_max': 110, 'green_cutoff': 75, 'amber_cutoff': 45}).status_code == 200
    q = t.get('/api/patients/demo-1').json()['patient']
    assert (q['pace_min'], q['pace_max'], q['green_cutoff'], q['amber_cutoff']) == (60, 110, 75, 45)


def test_therapist_sets_condition_goals_and_reads_packs():
    t = therapist(); p = t.get('/api/patients/demo-1').json()['patient']
    assert t.patch('/api/patients/demo-1', json={'target': 6, 'pack': p['pack'], 'condition': 'aphasia', 'goals': 'Name 5 objects'}).status_code == 200
    q = t.get('/api/patients/demo-1').json()['patient']
    assert q['condition'] == 'aphasia' and q['goals'] == 'Name 5 objects'
    assert t.patch('/api/patients/demo-1', json={'target': 6, 'pack': p['pack'], 'condition': 'nope'}).status_code == 400
    t.patch('/api/patients/demo-1', json={'target': 6, 'pack': p['pack'], 'condition': 'parkinsons'})
    assert t.get('/api/conditions/aphasia/pack', params={'language': 'hi-IN'}).json()['pack'][0]['cue']
    assert TestClient(app).get('/api/conditions/aphasia/pack', params={'language': 'hi-IN'}).status_code == 401


def test_contact_saved_validated_and_rate_limited():
    c = TestClient(app); ok = {'name': 'Ravi', 'email': 'ravi@example.com', 'topic': 'therapist', 'message': 'I would like a demo for my clinic.'}
    assert c.post('/api/contact', json={**ok, 'email': 'not-an-email'}).status_code == 400
    assert c.post('/api/contact', json={**ok, 'message': 'short'}).status_code == 422
    assert c.post('/api/contact', json=ok).status_code == 200
    with db() as d:
        assert d.execute('SELECT COUNT(*) FROM messages WHERE email=?', ('ravi@example.com',)).fetchone()[0] == 1
    for _ in range(4): c.post('/api/contact', json=ok)
    assert c.post('/api/contact', json=ok).status_code == 429


def test_migration_adds_condition_to_old_database(tmp_path):
    """An older database without the new columns gains them with Parkinson's as the default."""
    import importlib, backend.app as module
    old = tmp_path / 'app.sqlite3'
    con = sqlite3.connect(old)
    con.executescript("CREATE TABLE patients(id TEXT PRIMARY KEY,therapist TEXT,language TEXT,target REAL DEFAULT 6,baseline REAL,baseline_at TEXT,consent INTEGER,caregiver INTEGER DEFAULT 0,pack TEXT);"
                      "INSERT INTO patients VALUES('old','therapist','hi-IN',6,NULL,NULL,1,0,'[]');")
    con.commit(); con.close()
    previous = module.DB
    try:
        module.DB = old; module.init()
        con = sqlite3.connect(old)
        assert con.execute("SELECT condition, goals FROM patients WHERE id='old'").fetchone() == ('parkinsons', '')
        con.close()
    finally:
        module.DB = previous
