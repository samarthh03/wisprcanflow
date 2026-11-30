import os,tempfile,io,wave,struct,math,json,secrets
os.environ['DATA_DIR']=tempfile.mkdtemp(prefix='voice-tests-')
os.environ['DEMO_MODE']='true'
os.environ['SARVAM_API_KEY']=''
from fastapi.testclient import TestClient
from backend.app import app,db
from backend.scoring import align,classify
client=TestClient(app)
def wav():
    f=io.BytesIO()
    with wave.open(f,'wb') as w:
        w.setnchannels(1);w.setsampwidth(2);w.setframerate(16000);w.writeframes(b''.join(struct.pack('<h',int(math.sin(i*.1)*6000)) for i in range(32000)))
    return f.getvalue()
def patient():
    c=TestClient(app);assert c.post('/api/demo').status_code==200;return c
def session(c):return c.post('/api/sessions').json()['id']
def attempt(c,s,**overrides):
    values={'language':'hi-IN','target_phrase':'मुझे एक ग्लास पानी चाहिए।','session_id':s,'kind':'sentence','metrics':json.dumps({'db':-27,'noise':-55,'duration':2,'voiced':1.5,'pauses':1}),'request_id':secrets.token_hex(8)};values.update(overrides)
    return c.post('/score',data=values,files={'audio':('a.wav',wav(),'audio/wav')})
def therapist():
    c=TestClient(app);assert c.post('/api/login',json={'login':'therapist','password':'DemoVoice2026!'}).status_code==200;return c
def test_auth():
    assert client.get('/api/patients').status_code==401
    assert patient().get('/api/patients').status_code==403
    assert len(therapist().get('/api/patients').json())==3
    assert patient().get('/api/patients/demo-1').status_code==403
    assert client.post('/api/demo',headers={'Origin':'https://evil.example'}).status_code==403

def test_match_script_and_repetition():
    assert align('मुझे एक ग्लास पानी चाहिए।','मुझे एक glass पानी चाहिए')['recognition']==100
    assert align('phone phone doctor','फोन doctor')['recognition']==67
    assert align('one two','two one')['recognition']==50
    assert align('','')['recognition'] is None
    assert classify(85,6,6)=='green'
    assert classify(40,6,6)=='red'
    assert classify(70,4,6)=='amber'
    assert classify(None,6,6)=='review'
def test_mock_confirmation_and_private_playback():
    c=patient();s=session(c);r=attempt(c,s).json()
    assert r['simulated'] and r['source']=='simulated' and r['status']=='pending' and r['color']=='review' and r['recognition'] is None
    assert client.get('/api/audio/'+r['id']).status_code==401
    dt=TestClient(app);assert dt.post('/api/demo/therapist').status_code==200
    assert dt.get('/api/audio/'+r['id']).status_code==403
    pid=c.get('/api/me').json()['id']
    assert c.post('/api/attempts/'+r['id']+'/confirm',json={'accepted':False}).json()['status']=='rejected'
    assert c.post('/api/demo/therapist').status_code==200
    assert c.get('/api/audio/'+r['id']).status_code==200
    d=c.get('/api/patients/'+pid).json();a=next(a for a in d['attempts'] if a['id']==r['id']);assert a['confirmed']==0

def test_client_transcript_fallback_and_rate_limit(monkeypatch):
    import backend.app as module
    c=patient();s=session(c)
    r=attempt(c,s,client_transcript='मुझे एक glass पानी चाहिए').json()
    assert r['source']=='device' and not r['simulated'] and r['recognition']==100
    monkeypatch.setenv('TRUST_PROXY','true')
    monkeypatch.setenv('SCORE_RATE_LIMIT','2')
    module.score_hits.clear()
    hdr={'X-Forwarded-For':'203.0.113.5, 10.0.0.1'}
    assert c.post('/score',headers=hdr,data={'language':'hi-IN','target_phrase':'मुझे चाय चाहिए।','session_id':s,'kind':'sentence','metrics':json.dumps({'db':-27,'noise':-55,'duration':2,'voiced':1.5,'pauses':0}),'request_id':secrets.token_hex(8)},files={'audio':('a.wav',wav(),'audio/wav')}).status_code==200
    assert c.post('/score',headers=hdr,data={'language':'hi-IN','target_phrase':'मुझे चाय चाहिए।','session_id':s,'kind':'sentence','metrics':json.dumps({'db':-27,'noise':-55,'duration':2,'voiced':1.5,'pauses':0}),'request_id':secrets.token_hex(8)},files={'audio':('a.wav',wav(),'audio/wav')}).status_code==200
    assert c.post('/score',headers=hdr,data={'language':'hi-IN','target_phrase':'मुझे चाय चाहिए।','session_id':s,'kind':'sentence','metrics':json.dumps({'db':-27,'noise':-55,'duration':2,'voiced':1.5,'pauses':0}),'request_id':secrets.token_hex(8)},files={'audio':('a.wav',wav(),'audio/wav')}).status_code==429
    module.score_hits.clear()

def test_silence_noise_and_invalid_audio():
    c=patient();s=session(c)
    for level,noise,voiced,state in [(-90,-95,0,'silence'),(-30,-35,1,'noise')]:
        r=attempt(c,s,metrics=json.dumps({'db':level,'noise':noise,'duration':2,'voiced':voiced,'pauses':0})).json()
        assert r['status']==state and r['recognition'] is None
    assert attempt(c,s,metrics='{}').status_code==400
    assert attempt(c,s,language='xx').status_code==400
    assert attempt(c,'someone-elses-session').status_code==403

def test_baseline_and_idempotency():
    c=patient();s=session(c);rid=secrets.token_hex(8)
    first=attempt(c,s,kind='baseline',request_id=rid).json();second=attempt(c,s,kind='baseline',request_id=rid).json()
    assert first['id']==second['id'] and first['baseline']==-27
    assert c.get('/api/me').json()['baseline']==-27

def test_deferred_is_review():
    c=patient();r=attempt(c,session(c),deferred='true').json()
    assert r['status']=='review' and r['reason']=='offline_unconfirmed'

def test_two_low_matches_flagged():
    c=patient();s=session(c)
    for i in range(2):
        r=attempt(c,s).json()
        with db() as d:
            payload=r.copy();payload['recognition']=30
            d.execute('UPDATE attempts SET payload=? WHERE id=?',(json.dumps(payload),r['id']))
        status=c.post('/api/attempts/'+r['id']+'/confirm',json={'accepted':True}).json()['status']
        assert status==('accepted' if i==0 else 'review')

def test_invite_consent_access_and_delete():
    t=therapist();code=t.post('/api/invites').json()['code'];c=TestClient(app)
    body={'name':'Test','code':code,'language':'en-IN','consent':True,'caregiver':False,'login':secrets.token_hex(6),'password':'Averylongpass123'}
    assert c.post('/api/join',json={**body,'consent':False}).status_code==400
    assert c.post('/api/join',json=body).status_code==200
    assert client.post('/api/join',json={**body,'login':'otherperson'}).status_code==400
    pid=c.get('/api/me').json()['id'];assert t.get('/api/patients/'+pid).status_code==200
    assert c.get('/api/patients/'+pid+'/summary').status_code==403
    c.patch('/api/consent',json={'consent':False,'caregiver':False})
    assert c.post('/api/sessions').status_code==403
    assert c.delete('/api/my-data').status_code==200

def test_therapist_pack_and_notes():
    t=therapist();p=t.get('/api/patients/demo-patient').json()['patient']
    assert t.patch('/api/patients/demo-patient',json={'target':5,'pack':p['pack']}).status_code==200
    assert t.patch('/api/patients/demo-patient',json={'target':50,'pack':p['pack']}).status_code==422
    assert t.post('/api/patients/demo-patient/notes',data={'text':'आराम से अभ्यास करें।'}).status_code==200
    assert t.post('/api/patients/demo-patient/notes',files={'audio':('note.wav',wav(),'audio/wav')}).status_code==200
    assert patient().post('/api/patients/demo-patient/notes',data={'text':'forbidden'}).status_code==403

def test_api_failure_no_fake_transcript(monkeypatch):
    import backend.app as module
    import httpx
    monkeypatch.setattr(module,'KEY','fake')
    async def fail(*args,**kwargs):raise httpx.ConnectError('test failure')
    monkeypatch.setattr(httpx.AsyncClient,'post',fail)
    c=patient();r=attempt(c,session(c)).json()
    assert r['status']=='review' and r['recognition'] is None and not r['simulated']

def test_live_provider_request_and_response(monkeypatch):
    import backend.app as module
    import httpx
    monkeypatch.setattr(module,'KEY','test-key')
    calls=[]
    async def response(self,url,**kw):
        calls.append(kw)
        return httpx.Response(200,json={'transcript':'मुझे एक glass पानी चाहिए'},request=httpx.Request('POST',url))
    monkeypatch.setattr(httpx.AsyncClient,'post',response)
    c=patient();r=attempt(c,session(c)).json()
    assert r['recognition']==100 and not r['simulated'] and r['source']=='sarvam' and r['status']=='pending'
    assert calls[0]['data']['mode']=='codemix' and calls[0]['data']['language_code']=='hi-IN'
    assert 'target_phrase' not in calls[0]['data']

def test_other_therapist_cannot_access_recordings():
    from backend.app import digest,cookie
    from fastapi import Response
    uid=secrets.token_hex(8);salt='test-salt'
    with db() as c:
        c.execute('INSERT INTO users VALUES(?,?,?,?,?,?)',(uid,'therapist','Other',uid,salt,digest('AnotherLongPassword!',salt)))
    other=TestClient(app);other.post('/api/login',json={'login':uid,'password':'AnotherLongPassword!'})
    p=patient();r=attempt(p,session(p)).json()
    assert other.get('/api/audio/'+r['id']).status_code==403
    assert other.get('/api/patients/demo-patient').status_code==403
    assert other.get('/api/patients').json()==[]

def test_malformed_recording_rejected():
    c=patient();s=session(c)
    r=c.post('/score',data={'session_id':s,'kind':'sentence','language':'hi-IN','target_phrase':'मुझे चाय चाहिए','request_id':secrets.token_hex(8),'metrics':json.dumps({'db':-30,'noise':-55,'duration':2,'voiced':1,'pauses':0})},files={'audio':('bad.wav',b'not an audio file','audio/wav')})
    assert r.status_code==400

def test_demo_workspace_entry_and_profile_activity():
    c=TestClient(app)
    assert c.post('/api/demo/therapist').status_code==200
    assert c.get('/api/me').json()['role']=='therapist'
    p=patient().get('/api/me').json()
    assert p['practice_days'] and p['therapist_name']=='Dr. Aditi Sharma'
    assert p['demo_history'] is True

def test_demo_workspace_disabled_in_non_demo_mode(monkeypatch):
    import backend.app as module
    monkeypatch.setattr(module,'DEMO',False)
    assert TestClient(app).post('/api/demo/therapist').status_code==404

def test_demo_workspace_respects_custom_therapist_password():
    from backend.app import digest
    with db() as c:
        row=c.execute("SELECT salt,hash FROM users WHERE id='therapist'").fetchone()
        c.execute("UPDATE users SET hash=? WHERE id='therapist'",(digest('PrivatePassword2026!',row['salt']),))
    try:
        assert TestClient(app).post('/api/demo/therapist').status_code==403
    finally:
        with db() as c:c.execute("UPDATE users SET hash=? WHERE id='therapist'",(row['hash'],))

def test_english_provider_language_and_confirmation(monkeypatch):
    import backend.app as module
    import httpx
    c = TestClient(app)
    assert c.post('/api/demo?language=en-IN').status_code == 200
    phrase = c.get('/api/me').json()['pack'][0]['text']
    async def transcribe(self, url, **kwargs):
        assert kwargs['data']['language_code'] == 'en-IN'
        assert kwargs['data']['mode'] == 'codemix'
        return httpx.Response(200, json={'transcript': phrase}, request=httpx.Request('POST', url))
    monkeypatch.setattr(module, 'KEY', 'test-key')
    monkeypatch.setattr(httpx.AsyncClient, 'post', transcribe)
    result = attempt(c, session(c), language='en-IN', target_phrase=phrase).json()
    assert result['status'] == 'pending' and result['recognition'] == 100
    assert c.post('/api/attempts/'+result['id']+'/confirm', json={'accepted': True}).json()['status'] == 'accepted'


def test_tamil_removed_from_pack_and_demo():
    assert therapist().get('/api/conditions/parkinsons/pack', params={'language': 'ta-IN'}).status_code == 400
    assert TestClient(app).post('/api/demo?language=ta-IN').status_code == 400


def test_personal_phrases_access_control_and_scenarios():
    t = therapist(); code = t.post('/api/invites').json()['code']; p1 = TestClient(app)
    assert p1.post('/api/join', json={'name': 'P1', 'code': code, 'language': 'en-IN', 'consent': True, 'caregiver': False, 'login': 'p1_' + secrets.token_hex(4), 'password': 'Averylongpass123'}).status_code == 200
    pid = p1.get('/api/me').json()['id']
    assert len(p1.get('/api/me').json()['scenarios']) == 6
    # Private by default: therapist cannot read or approve until shared=True
    row = p1.post('/api/my-phrases', json={'text': 'Please open the window.', 'roman': '', 'shared': False}).json()
    assert row['shared'] == 0 and row['approved'] == 0
    assert t.get('/api/my-phrases', params={'patient_id': pid}).json() == []
    assert t.patch('/api/my-phrases/' + row['id'], json={'approved': True}).status_code == 403
    # Patient cannot self-approve
    assert p1.patch('/api/my-phrases/' + row['id'], json={'approved': True}).status_code == 403
    # Another patient cannot touch it
    p2 = patient()
    assert p2.patch('/api/my-phrases/' + row['id'], json={'shared': True}).status_code == 403
    # Patient shares -> therapist sees and approves into pack
    assert p1.patch('/api/my-phrases/' + row['id'], json={'shared': True}).json()['shared'] == 1
    assert len(t.get('/api/my-phrases', params={'patient_id': pid}).json()) == 1
    assert t.patch('/api/my-phrases/' + row['id'], json={'approved': True}).json()['approved'] == 1
    assert any(x['text'] == 'Please open the window.' for x in t.get('/api/patients/' + pid).json()['patient']['pack'])
    assert p1.delete('/api/my-data').status_code == 200


def test_demo_isolation_therapist_scope_and_delete():
    c1, c2 = patient(), patient()
    id1, id2 = c1.get('/api/me').json()['id'], c2.get('/api/me').json()['id']
    assert id1 != id2 and id1.startswith('demo-') and id2.startswith('demo-')
    assert c1.delete('/api/my-data').status_code == 200
    assert c1.get('/api/me').status_code == 401
    assert c2.get('/api/me').status_code == 200
    # Real invited patient is hidden from /api/demo/therapist
    t = therapist(); code = t.post('/api/invites').json()['code']; real = TestClient(app)
    assert real.post('/api/join', json={'name': 'Real', 'code': code, 'language': 'en-IN', 'consent': True, 'caregiver': False, 'login': 'real_' + secrets.token_hex(4), 'password': 'Averylongpass123'}).status_code == 200
    real_id = real.get('/api/me').json()['id']
    dt = TestClient(app); assert dt.post('/api/demo/therapist').status_code == 200
    demo_ids = {p['id'] for p in dt.get('/api/patients').json()}
    assert real_id not in demo_ids
    assert dt.get('/api/patients/' + real_id).status_code == 403


def test_guardian_consent_and_retention_cleanup():
    from datetime import datetime, timezone, timedelta
    from backend.app import cleanup_expired
    t = therapist(); code = t.post('/api/invites').json()['code']; c = TestClient(app)
    base = {'name': 'Child', 'code': code, 'language': 'en-IN', 'consent': True, 'caregiver': False, 'login': 'child_' + secrets.token_hex(4), 'password': 'Averylongpass123', 'condition': 'apraxia'}
    assert c.post('/api/join', json=base).status_code == 400
    assert c.post('/api/join', json={**base, 'guardian_name': 'Meera', 'guardian_consent': False}).status_code == 400
    assert c.post('/api/join', json={**base, 'guardian_name': 'Meera', 'guardian_consent': True}).status_code == 200
    pid = c.get('/api/me').json()['id']
    assert t.get('/api/patients/' + pid).json()['patient']['guardian_name'] == 'Meera'
    # Contact IP is hashed and 90-day-old messages + 24h-old demos are cleaned up
    assert c.post('/api/contact', json={'name': 'A', 'email': 'a@example.com', 'topic': 'general', 'message': 'Hello this is a retention test.'}).status_code == 200
    old_demo = patient().get('/api/me').json()['id']
    with db() as d:
        row = d.execute("SELECT ip FROM messages WHERE email='a@example.com'").fetchone()
        assert row['ip'] != 'testclient' and len(row['ip']) == 64
        d.execute("UPDATE messages SET created=? WHERE email='a@example.com'", ((datetime.now(timezone.utc) - timedelta(days=91)).isoformat(),))
        d.execute('UPDATE patients SET created_at=? WHERE id=?', ((datetime.now(timezone.utc) - timedelta(hours=25)).isoformat(), old_demo))
        cleanup_expired(d)
        assert d.execute("SELECT 1 FROM messages WHERE email='a@example.com'").fetchone() is None
        assert d.execute('SELECT 1 FROM patients WHERE id=?', (old_demo,)).fetchone() is None
    assert c.delete('/api/my-data').status_code == 200


def test_dictate_queue_and_digest(monkeypatch):
    import backend.app as app_mod
    monkeypatch.setattr(app_mod, 'WISPR_KEY', '')
    monkeypatch.setattr(app_mod, 'GROQ_KEY', '')
    monkeypatch.setattr(app_mod, 'KEY', '')
    p = TestClient(app)
    assert p.post('/api/demo?language=hi-IN&condition=parkinsons').status_code == 200
    pid = p.get('/api/me').json()['id']
    r = p.post('/api/dictate', files={'audio': ('d.wav', wav(), 'audio/wav')}, data={'language': 'hi-IN', 'client_transcript': 'नमस्ते'})
    assert r.status_code == 200
    assert r.json()['transcript'] == 'नमस्ते'
    assert r.json()['source'] == 'device'
    assert p.post('/api/demo/therapist').status_code == 200
    q = p.get('/api/therapist/queue')
    assert q.status_code == 200 and 'items' in q.json()
    dg = p.get(f'/api/patients/{pid}/digest')
    assert dg.status_code == 200 and 'digest_text' in dg.json()


def test_encrypted_audio_demo_isolation_and_approve_all():
    import backend.app as app_mod
    p = TestClient(app)
    assert p.post('/api/demo?language=hi-IN&condition=parkinsons').status_code == 200
    pid = p.get('/api/me').json()['id']
    sid = p.post('/api/sessions').json()['id']
    sc = p.post('/score', files={'audio': ('a.wav', wav(), 'audio/wav')}, data={
        'language': 'hi-IN', 'target_phrase': 'मुझे पानी चाहिए', 'session_id': sid,
        'kind': 'sentence', 'metrics': json.dumps({'db': -28, 'noise': -60, 'duration': 2.0, 'voiced': 1.2, 'pauses': 0}),
        'request_id': secrets.token_hex(8), 'client_transcript': 'मुझे पानी चाहिए'
    })
    assert sc.status_code == 200
    aid = sc.json()['id']
    raw_disk = (app_mod.DATA / (aid + '.wav')).read_bytes()
    assert raw_disk.startswith(b'SL1')
    dl = p.get('/api/audio/' + aid)
    assert dl.status_code == 200 and dl.content[:4] == b'RIFF'
    ph = p.post('/api/my-phrases', json={'text': 'चाय दीजिए', 'roman': '', 'shared': True})
    assert ph.status_code == 200
    # Second visitor with demo-therapist CANNOT read visitor 1's patient details or audio
    t2 = TestClient(app)
    assert t2.post('/api/demo/therapist').status_code == 200
    assert pid not in {x['id'] for x in t2.get('/api/patients').json()}
    assert t2.get(f'/api/patients/{pid}').status_code == 403
    assert t2.get(f'/api/audio/{aid}').status_code == 403
    # Visitor 1 switching to demo-therapist CAN access their own demo patient and approve phrases
    assert p.post('/api/demo/therapist').status_code == 200
    pts = [x['id'] for x in p.get('/api/patients').json()]
    assert set(pts).issubset({'demo-patient', 'demo-1', 'demo-2', pid})
    ap = p.post(f'/api/patients/{pid}/approve-phrases')
    assert ap.status_code == 200 and ap.json()['approved'] >= 1


def test_simulated_disabled_when_demo_mode_false(monkeypatch):
    import backend.app as app_mod
    t = therapist(); code = t.post('/api/invites').json()['code']; p = TestClient(app)
    assert p.post('/api/join', json={'name': 'RealUser', 'code': code, 'language': 'en-IN', 'consent': True, 'caregiver': False, 'login': 'ru_' + secrets.token_hex(4), 'password': 'Averylongpass123'}).status_code == 200
    sid = p.post('/api/sessions').json()['id']
    monkeypatch.setattr(app_mod, 'DEMO', False)
    monkeypatch.setattr(app_mod, 'KEY', '')
    sc = p.post('/score', files={'audio': ('r.wav', wav(), 'audio/wav')}, data={
        'language': 'en-IN', 'target_phrase': 'Good morning', 'session_id': sid,
        'kind': 'sentence', 'metrics': json.dumps({'db': -28, 'noise': -60, 'duration': 2.0, 'voiced': 1.2, 'pauses': 0}),
        'request_id': secrets.token_hex(8)
    })
    assert sc.status_code == 200
    body = sc.json()
    assert body['simulated'] is False
    assert body['status'] == 'review'
