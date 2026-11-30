import os, sqlite3, json, secrets, hashlib, hmac, time, io, wave, math, struct, base64
from contextlib import contextmanager
from pathlib import Path
from datetime import datetime, timezone, timedelta
from fastapi import FastAPI, Request, Response, HTTPException, UploadFile, File, Form
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
import httpx
from .scoring import align, classify, tokens
from . import conditions as cond
ROOT=Path(__file__).resolve().parent.parent
if (ROOT/'.env').exists():
    for _line in (ROOT/'.env').read_text(encoding='utf-8').splitlines():
        _s=_line.strip()
        if _s and not _s.startswith('#') and '=' in _s:
            _k,_v=_s.split('=',1); os.environ.setdefault(_k.strip(),_v.strip())
TEXT_KINDS=['sentence','paced','syllable','naming']  # scored against a target phrase
PRACTICE_KINDS=['loudness',*TEXT_KINDS]
DATA=Path(os.getenv('DATA_DIR',str(ROOT/'data'))); DATA.mkdir(parents=True,exist_ok=True)
DB=DATA/'app.sqlite3'
LANGS=['en-IN', 'hi-IN', 'bn-IN', 'mr-IN', 'te-IN']
DEMO=os.getenv('DEMO_MODE','true').lower()=='true'
KEY=os.getenv('SARVAM_API_KEY','')
WISPR_KEY=os.getenv('WISPR_API_KEY','')
WISPR_URL=os.getenv('WISPR_API_URL','https://platform-api.wisprflow.ai/api/v1/dash/api')
GROQ_KEY=os.getenv('GROQ_API_KEY','')
AUDIO_RETENTION_DAYS=max(1,int(os.getenv('AUDIO_RETENTION_DAYS','90')))
def _audio_key():
    raw=os.getenv('AUDIO_ENCRYPTION_KEY','')
    if raw: return hashlib.sha256(raw.encode()).digest()
    kf=DATA/'.audio.key'
    if not kf.exists(): kf.write_bytes(secrets.token_bytes(32))
    return hashlib.sha256(kf.read_bytes()).digest()
def encrypt_audio(data:bytes)->bytes:
    key=_audio_key(); nonce=secrets.token_bytes(16); out=bytearray(len(data))
    for off in range(0,len(data),32):
        blk=hashlib.sha256(key+nonce+off.to_bytes(4,'big')).digest()
        chunk=data[off:off+32]
        for i,b in enumerate(chunk): out[off+i]=b^blk[i]
    tag=hmac.new(key,b'SL1'+nonce+bytes(out),hashlib.sha256).digest()
    return b'SL1'+nonce+tag+bytes(out)
def decrypt_audio(blob:bytes)->bytes:
    if blob[:4]==b'RIFF' or not blob.startswith(b'SL1') or len(blob)<51: return blob
    key=_audio_key(); nonce=blob[3:19]; tag=blob[19:51]; ct=blob[51:]
    if not hmac.compare_digest(tag,hmac.new(key,b'SL1'+nonce+ct,hashlib.sha256).digest()):
        raise HTTPException(500,'Audio integrity check failed')
    out=bytearray(len(ct))
    for off in range(0,len(ct),32):
        blk=hashlib.sha256(key+nonce+off.to_bytes(4,'big')).digest()
        chunk=ct[off:off+32]
        for i,b in enumerate(chunk): out[off+i]=b^blk[i]
    return bytes(out)
app=FastAPI(title='SpeechLoop',version='1.0.0')
def now(): return datetime.now(timezone.utc).isoformat()
@contextmanager
def db():
    c=sqlite3.connect(DB); c.row_factory=sqlite3.Row; c.execute('PRAGMA foreign_keys=ON')
    try:
        with c: yield c
    finally: c.close()
def digest(p,s): return hashlib.pbkdf2_hmac('sha256',p.encode(),s.encode(),210000).hex()
def init():
    with db() as c:
        c.executescript('''
        CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY, role TEXT, name TEXT, login TEXT UNIQUE, salt TEXT, hash TEXT);
        CREATE TABLE IF NOT EXISTS auth(token TEXT PRIMARY KEY,user_id TEXT REFERENCES users(id),expires REAL);
        CREATE TABLE IF NOT EXISTS patients(id TEXT PRIMARY KEY REFERENCES users(id),therapist TEXT REFERENCES users(id),language TEXT,target REAL DEFAULT 6,baseline REAL,baseline_at TEXT,consent INTEGER,caregiver INTEGER DEFAULT 0,pack TEXT);
        CREATE TABLE IF NOT EXISTS invites(code TEXT PRIMARY KEY,therapist TEXT REFERENCES users(id),used INTEGER DEFAULT 0);
        CREATE TABLE IF NOT EXISTS sessions(id TEXT PRIMARY KEY,patient TEXT REFERENCES patients(id),created TEXT,ended TEXT);
        CREATE TABLE IF NOT EXISTS attempts(id TEXT PRIMARY KEY,session TEXT REFERENCES sessions(id),patient TEXT REFERENCES patients(id),created TEXT,kind TEXT,target TEXT,transcript TEXT,payload TEXT,audio TEXT,status TEXT,confirmed INTEGER DEFAULT 0,mock INTEGER DEFAULT 0,request_id TEXT UNIQUE);
        CREATE TABLE IF NOT EXISTS notes(id TEXT PRIMARY KEY,patient TEXT REFERENCES patients(id),created TEXT,text TEXT,audio TEXT);
        CREATE TABLE IF NOT EXISTS messages(id TEXT PRIMARY KEY,created TEXT,name TEXT,email TEXT,topic TEXT,message TEXT,ip TEXT);
        CREATE TABLE IF NOT EXISTS personal_phrases(id TEXT PRIMARY KEY,patient TEXT REFERENCES patients(id),text TEXT,roman TEXT DEFAULT '',shared INTEGER DEFAULT 0,approved INTEGER DEFAULT 0,created TEXT);
        ''')
        # Additive migration: existing databases keep their rows; new columns get safe defaults.
        cols={r[1] for r in c.execute('PRAGMA table_info(patients)')}
        if 'condition' not in cols: c.execute(f"ALTER TABLE patients ADD COLUMN condition TEXT DEFAULT '{cond.DEFAULT}'")
        if 'goals' not in cols: c.execute("ALTER TABLE patients ADD COLUMN goals TEXT DEFAULT ''")
        if 'pace_min' not in cols: c.execute('ALTER TABLE patients ADD COLUMN pace_min INTEGER DEFAULT 70')
        if 'pace_max' not in cols: c.execute('ALTER TABLE patients ADD COLUMN pace_max INTEGER DEFAULT 130')
        if 'green_cutoff' not in cols: c.execute('ALTER TABLE patients ADD COLUMN green_cutoff INTEGER DEFAULT 80')
        if 'amber_cutoff' not in cols: c.execute('ALTER TABLE patients ADD COLUMN amber_cutoff INTEGER DEFAULT 50')
        if 'under_18' not in cols: c.execute('ALTER TABLE patients ADD COLUMN under_18 INTEGER DEFAULT 0')
        if 'guardian_name' not in cols: c.execute("ALTER TABLE patients ADD COLUMN guardian_name TEXT DEFAULT ''")
        if 'guardian_consent' not in cols: c.execute('ALTER TABLE patients ADD COLUMN guardian_consent INTEGER DEFAULT 0')
        if 'created_at' not in cols: c.execute("ALTER TABLE patients ADD COLUMN created_at TEXT DEFAULT ''")
        if not DEMO and c.execute("SELECT 1 FROM users WHERE id='demo-patient'").fetchone(): raise RuntimeError('Use a fresh DATA_DIR when disabling demo mode')
        if not c.execute('SELECT 1 FROM users WHERE id=?',('therapist',)).fetchone():
            password=os.getenv('THERAPIST_PASSWORD') or ('DemoVoice2026!' if DEMO else '')
            if not password: raise RuntimeError('Set THERAPIST_PASSWORD when DEMO_MODE=false')
            s=secrets.token_hex(16); c.execute('INSERT INTO users VALUES(?,?,?,?,?,?)',('therapist','therapist','Dr. Aditi Sharma','therapist',s,digest(password,s)))
            if DEMO: c.execute('INSERT INTO invites VALUES(?,?,0)',('VOICE2026','therapist'))
        if DEMO and not c.execute("SELECT 1 FROM users WHERE id='demo-therapist'").fetchone():
            s=secrets.token_hex(16); c.execute('INSERT INTO users VALUES(?,?,?,?,?,?)',('demo-therapist','therapist','Dr. Aditi Sharma',None,s,digest(secrets.token_hex(16),s)))
        if DEMO and not c.execute("SELECT 1 FROM patients WHERE id='demo-patient'").fetchone():
            seeded = [
                ('demo-patient', 'Ramesh Mehta', 'hi-IN', 'parkinsons'),
                ('demo-1', 'Meena Rao', 'bn-IN', 'stuttering'),
                ('demo-2', 'Suresh Nair', 'te-IN', 'aphasia'),
            ]
            for n, (pid, name, lang_code, cond_id) in enumerate(seeded):
                _seed_demo_patient(c, pid, name, lang_code, cond_id, n)
        cleanup_expired(c)
PCOLS='id,therapist,language,target,baseline,baseline_at,consent,caregiver,pack,condition,goals,pace_min,pace_max,green_cutoff,amber_cutoff,under_18,guardian_name,guardian_consent,created_at'
def _seed_demo_patient(c,pid,name,language,condition=cond.DEFAULT,n=0,therapist_id='therapist'):
    c.execute('INSERT OR IGNORE INTO users VALUES(?,?,?,?,?,?)',(pid,'patient',name,None,None,None))
    c.execute(f'INSERT OR IGNORE INTO patients({PCOLS}) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',(pid,therapist_id,language,6,-36,now(),1,1,json.dumps(default_pack(language,condition),ensure_ascii=False),condition,'Louder, clearer everyday requests at home.' if condition==cond.DEFAULT else cond.CONDITIONS[condition]['focus'],70,130,80,50,0,'',0,now()))
    sample_phrase=(default_pack(language,condition)[0] or {}).get('text','')
    for day in range(14):
        stamp=(datetime.now(timezone.utc)-timedelta(days=13-day)).isoformat(); sid=secrets.token_hex(12)
        c.execute('INSERT INTO sessions VALUES(?,?,?,?)',(sid,pid,stamp,stamp))
        payload={'recognition':min(96,57+day*2+n*3),'delta':round(2+day*.25+n*.2,1),'pace':94+day,'pauses':2,'matched_words':[],'color':'amber','simulated':True,'source':'simulated'}
        c.execute('INSERT INTO attempts VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)',(secrets.token_hex(12),sid,pid,stamp,'sentence',sample_phrase,sample_phrase,json.dumps(payload),'','review' if day in [10,12] else 'accepted',1,1,None))
def cleanup_expired(c):
    cutoff_demo=(datetime.now(timezone.utc)-timedelta(hours=24)).isoformat()
    old_demos=[r[0] for r in c.execute("SELECT id FROM patients WHERE id LIKE 'demo-%' AND id NOT IN ('demo-patient','demo-1','demo-2') AND created_at<>'' AND created_at<?",(cutoff_demo,))]
    for pid in old_demos:
        for r in list(c.execute('SELECT audio FROM attempts WHERE patient=?',(pid,)))+list(c.execute('SELECT audio FROM notes WHERE patient=?',(pid,))):
            if r['audio']: (DATA/r['audio']).unlink(missing_ok=True)
        for tbl in ('attempts','notes','sessions'): c.execute(f'DELETE FROM {tbl} WHERE patient=?',(pid,))
        c.execute('DELETE FROM auth WHERE user_id=?',(pid,))
        c.execute('DELETE FROM patients WHERE id=?',(pid,))
        c.execute('DELETE FROM users WHERE id=?',(pid,))
    cutoff_msg=(datetime.now(timezone.utc)-timedelta(days=90)).isoformat()
    c.execute('DELETE FROM messages WHERE created<?',(cutoff_msg,))
    cutoff_audio=(datetime.now(timezone.utc)-timedelta(days=AUDIO_RETENTION_DAYS)).isoformat()
    for r in c.execute("SELECT id,audio FROM attempts WHERE audio<>'' AND created<?",(cutoff_audio,)).fetchall():
        (DATA/r['audio']).unlink(missing_ok=True)
        c.execute("UPDATE attempts SET audio='' WHERE id=?",(r['id'],))
def default_pack(lang,condition=cond.DEFAULT):
    return cond.pack(lang,condition)
init()
@app.middleware('http')
async def safety(request:Request,call_next):
    # Same-origin cookie authentication; no cross-origin mutation requests.
    if request.method not in ['GET','HEAD','OPTIONS']:
        origin=request.headers.get('origin')
        if origin and origin.split('://')[-1]!=request.headers.get('host'):
            return Response('Cross-origin request blocked',403)
    r=await call_next(request); r.headers['X-Content-Type-Options']='nosniff'; r.headers['Referrer-Policy']='same-origin'
    if request.url.path.startswith(('/api','/score')) or request.url.path.endswith(('.html','.js','.css')) or request.url.path == '/': r.headers['Cache-Control']='no-store'
    return r
def user(req,role=None):
    with db() as c: u=c.execute('SELECT u.* FROM users u JOIN auth a ON u.id=a.user_id WHERE a.token=? AND a.expires>?',(req.cookies.get('session',''),time.time())).fetchone()
    if not u: raise HTTPException(401,'Please sign in')
    if role and u['role']!=role: raise HTTPException(403,'Access denied')
    return dict(u)
def patient(req,pid=None):
    u=user(req); pid=pid or u['id']
    with db() as c: p=c.execute('SELECT p.*,u.name FROM patients p JOIN users u ON p.id=u.id WHERE p.id=?',(pid,)).fetchone()
    if u['id']=='demo-therapist':
        allowed_demo={'demo-patient','demo-1','demo-2'}
        demo_pid=req.cookies.get('demo_pid','')
        if demo_pid: allowed_demo.add(demo_pid)
        if not p or pid not in allowed_demo: raise HTTPException(403,'Demo therapist may only access your own demo patient and sample patients')
        return dict(p)
    if not p or not ((u['role']=='patient' and u['id']==pid) or (u['role']=='therapist' and p['therapist']==u['id'])): raise HTTPException(403,'Not linked to this patient')
    return dict(p)
def _cookie_secure(request:Request|None=None):
    env=os.getenv('COOKIE_SECURE')
    if env is not None: return env.lower()=='true'
    host=(request.url.hostname if request else '') or ''
    return host not in ('localhost','127.0.0.1','::1','testserver','')
def cookie(resp,uid,request:Request|None=None):
    t=secrets.token_urlsafe(32)
    with db() as c: c.execute('INSERT INTO auth VALUES(?,?,?)',(t,uid,time.time()+86400))
    resp.set_cookie('session',t,httponly=True,samesite='strict',secure=_cookie_secure(request),max_age=86400)
class Login(BaseModel):
    login:str; password:str
failures={}
@app.post('/api/login')
def login(body:Login,request:Request,response:Response):
    ip=request.client.host; attempts=failures.get(ip,[]); attempts=[t for t in attempts if t>time.time()-300]
    if len(attempts)>=10: raise HTTPException(429,'Please wait five minutes')
    with db() as c: u=c.execute('SELECT * FROM users WHERE login=?',(body.login,)).fetchone()
    if not u or not u['salt'] or not hmac.compare_digest(digest(body.password,u['salt']),u['hash']):
        failures[ip]=attempts+[time.time()]; raise HTTPException(401,'Invalid sign-in')
    cookie(response,u['id'],request); return {'ok':True}
@app.post('/api/demo')
def demo(request:Request,response:Response,language:str='hi-IN',condition:str=cond.DEFAULT):
    if not DEMO: raise HTTPException(404)
    if language not in LANGS: raise HTTPException(400,'Unsupported language')
    if not cond.valid(condition): raise HTTPException(400,'Unsupported condition')
    pid=f'demo-{secrets.token_hex(6)}'
    label=cond.CONDITIONS[condition]['name']
    with db() as c:
        _seed_demo_patient(c,pid,f'Demo ({label})',language,condition,0,'demo-therapist')
    cookie(response,pid,request); response.set_cookie('demo_pid',pid,httponly=True,samesite='lax',secure=_cookie_secure(request)); return {'ok':True,'id':pid}
@app.post('/api/demo/therapist')
def demo_therapist(request:Request,response:Response):
    if not DEMO: raise HTTPException(404)
    with db() as c:
        t=c.execute("SELECT * FROM users WHERE id='therapist'").fetchone()
        u=c.execute("SELECT * FROM users WHERE id='demo-therapist'").fetchone()
    if not t or not u or not t['salt'] or not hmac.compare_digest(digest('DemoVoice2026!',t['salt']),t['hash']):
        raise HTTPException(403,'Use your therapist login for this installation')
    cookie(response,'demo-therapist',request); return {'ok':True}
@app.post('/api/logout')
def logout(request:Request,response:Response):
    with db() as c: c.execute('DELETE FROM auth WHERE token=?',(request.cookies.get('session',''),))
    response.delete_cookie('session'); return {'ok':True}
@app.get('/api/config')
def config(): return {'demo':DEMO,'scorer':'sarvam' if KEY else 'mock','sarvam':bool(KEY),'wispr':bool(WISPR_KEY or GROQ_KEY),'languages':LANGS,'conditions':[c['id'] for c in cond.public()]}
@app.get('/api/conditions')
def conditions(): return cond.public()
class Join(BaseModel):
    name:str=Field(min_length=1,max_length=100); code:str=Field(min_length=1,max_length=100); language:str; consent:bool; caregiver:bool=False; login:str=Field(min_length=3,max_length=100); password:str=Field(min_length=12,max_length=200); condition:str=cond.DEFAULT
    under_18:bool=False; guardian_name:str=Field('',max_length=100); guardian_consent:bool=False
@app.post('/api/join')
def join(b:Join,request:Request,response:Response):
    if not b.consent or b.language not in LANGS: raise HTTPException(400,'Consent and supported language required')
    if not cond.valid(b.condition): raise HTTPException(400,'Choose a supported practice focus')
    if (b.condition=='apraxia' or b.under_18) and (not b.guardian_name.strip() or not b.guardian_consent):
        raise HTTPException(400,'Parent or legal guardian name and consent required')
    with db() as c:
        invite=c.execute('SELECT * FROM invites WHERE code=? AND used=0',(b.code,)).fetchone()
        if not invite: raise HTTPException(400,'Invalid or used invite')
        uid=secrets.token_hex(12); s=secrets.token_hex(16)
        try:
            c.execute('INSERT INTO users VALUES(?,?,?,?,?,?)',(uid,'patient',b.name,b.login,s,digest(b.password,s)))
            c.execute(f'INSERT INTO patients({PCOLS}) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',(uid,invite['therapist'],b.language,6,None,None,1,int(b.caregiver),json.dumps(default_pack(b.language,b.condition),ensure_ascii=False),b.condition,'',70,130,80,50,int(b.under_18),b.guardian_name.strip(),int(b.guardian_consent),now()))
            c.execute('UPDATE invites SET used=1 WHERE code=?',(b.code,))
        except sqlite3.IntegrityError: raise HTTPException(409,'Choose a different login')
    cookie(response,uid,request); return {'ok':True}
@app.post('/api/invites')
def invite(request:Request):
    u=user(request,'therapist'); code=secrets.token_urlsafe(9)
    with db() as c: c.execute('INSERT INTO invites VALUES(?,?,0)',(code,u['id']))
    return {'code':code}
@app.get('/api/me')
def me(request:Request):
    u=user(request); result={k:u[k] for k in ['id','role','name']}
    if u['role']=='patient':
        with db() as c:
            result['practice_days']=[r[0] for r in c.execute(f"SELECT DISTINCT substr(created,1,10) FROM attempts WHERE patient=? AND kind IN ({','.join('?'*len(PRACTICE_KINDS))})",(u['id'],*PRACTICE_KINDS))]
            result['demo_history']=bool(c.execute('SELECT 1 FROM attempts WHERE patient=? AND mock=1 LIMIT 1',(u['id'],)).fetchone())
            result['therapist_name']=c.execute('SELECT u.name FROM users u JOIN patients p ON p.therapist=u.id WHERE p.id=?',(u['id'],)).fetchone()[0]
        p=patient(request); p['pack']=json.loads(p['pack']); result.update(p)
        result['condition_info']=cond.CONDITIONS.get(p.get('condition') or cond.DEFAULT); result['feedback']=cond.feedback(p['language'],p.get('condition') or cond.DEFAULT)
        result['scenarios']=cond.scenarios(p['language'])
        with db() as c:
            result['notes']=[dict(n) for n in c.execute('SELECT * FROM notes WHERE patient=? ORDER BY created DESC LIMIT 5',(u['id'],))]
            result['personal_phrases']=[dict(x) for x in c.execute('SELECT * FROM personal_phrases WHERE patient=? ORDER BY created DESC',(u['id'],))]
    return result
@app.post('/api/sessions')
def session(request:Request):
    p=patient(request)
    if not p['consent']: raise HTTPException(403,'Consent required')
    sid=secrets.token_hex(12)
    with db() as c: c.execute('INSERT INTO sessions VALUES(?,?,?,NULL)',(sid,p['id'],now()))
    return {'id':sid}
@app.post('/api/sessions/{sid}/end')
def end(sid:str,request:Request):
    p=patient(request)
    with db() as c: c.execute('UPDATE sessions SET ended=? WHERE id=? AND patient=?',(now(),sid,p['id']))
    return {'ok':True}
class Metrics(BaseModel):
    db:float=Field(ge=-120,le=0); noise:float=Field(ge=-120,le=0); duration:float=Field(gt=0,le=15); pauses:int=Field(ge=0,le=100); voiced:float=Field(ge=0,le=15)
    first:float|None=Field(None,ge=0,le=15); last:float|None=Field(None,ge=0,le=15); spoken:float|None=Field(None,ge=0,le=15)
def client_ip(request:Request)->str:
    if os.getenv('TRUST_PROXY','false').lower()=='true':
        xff=request.headers.get('x-forwarded-for','')
        if xff: return xff.split(',')[0].strip()
    return request.client.host if request.client else '?'
score_hits={}
async def wav_audio(file):
    raw=await file.read(2_000_001)
    if len(raw)>2_000_000: raise HTTPException(413,'Recording too large')
    try:
        with wave.open(io.BytesIO(raw)) as w:
            duration=w.getnframes()/w.getframerate()
            if not (0<duration<=15) or w.getnchannels()!=1 or w.getsampwidth()!=2: raise ValueError()
    except Exception: raise HTTPException(400,'Expected mono 16-bit PCM WAV under 15 seconds')
    return raw
@app.post('/score')
async def score(request:Request,audio:UploadFile=File(...),language:str=Form(...),target_phrase:str=Form(''),session_id:str=Form(...),kind:str=Form('sentence'),metrics:str=Form(...),request_id:str=Form(...),deferred:bool=Form(False),client_transcript:str=Form('')):
    p=patient(request)
    if not p['consent']: raise HTTPException(403,'Consent required')
    if language!=p['language'] or kind not in ['baseline',*PRACTICE_KINDS]: raise HTTPException(400,'Invalid language or exercise')
    if len(target_phrase)>600 or len(request_id)>100 or len(client_transcript)>600: raise HTTPException(400,'Input too long')
    ip=client_ip(request); hits=[t for t in score_hits.get(ip,[]) if t>time.time()-3600]
    if len(hits)>=int(os.getenv('SCORE_RATE_LIMIT','30')): raise HTTPException(429,'Too many practice attempts this hour. Please rest and try again later.')
    score_hits[ip]=hits+[time.time()]
    try: m=Metrics.model_validate_json(metrics)
    except Exception: raise HTTPException(400,'Invalid audio metrics')
    with db() as c:
        if not c.execute('SELECT 1 FROM sessions WHERE id=? AND patient=?',(session_id,p['id'])).fetchone(): raise HTTPException(403,'Invalid session')
        existing=c.execute('SELECT * FROM attempts WHERE request_id=?',(request_id,)).fetchone()
        if existing:
            if existing['patient']!=p['id']: raise HTTPException(409)
            return {'id':existing['id'],**json.loads(existing['payload'])}
    raw=await wav_audio(audio)
    condition=p.get('condition') or cond.DEFAULT
    base={'transcript':'','matched_words':[],'recognition':None,'delta':round(m.db-p['baseline'],1) if p['baseline'] is not None else None,'pace':None,'pauses':m.pauses,'db':m.db,'noise':m.noise,'duration':m.duration,'color':'review','simulated':False,'source':'device','kind':kind,'repetitions':0}
    if m.voiced<.25 or m.db < -65: status='silence'
    elif m.db-m.noise<10: status='noise'
    elif kind=='baseline':
        status='baseline'; base['baseline']=m.db
        with db() as c: c.execute('UPDATE patients SET baseline=?,baseline_at=? WHERE id=?',(m.db,now(),p['id']))
    elif kind=='loudness': status='measured'; base['color']='green' if base['delta'] is not None and base['delta']>=p['target'] else 'amber'
    else:
        status='pending'
        provider_failed=False
        if KEY:
            try:
                async with httpx.AsyncClient(timeout=25) as client:
                    r=await client.post('https://api.sarvam.ai/speech-to-text',headers={'api-subscription-key':KEY},files={'file':('attempt.wav',raw,'audio/wav')},data={'model':os.getenv('SARVAM_MODEL','saaras:v4'),'mode':'verbatim' if condition=='stuttering' else 'codemix','language_code':language})
                    r.raise_for_status(); base['transcript']=r.json().get('transcript','').strip()
                    if base['transcript']: base['source']='sarvam'
            except (httpx.HTTPError,ValueError):
                provider_failed=True; base['reason']='provider_unavailable'
        if not base['transcript'] and client_transcript.strip():
            base['transcript']=client_transcript.strip(); base['source']='device'; base.pop('reason',None)
        if DEMO and not base['transcript'] and not KEY and not provider_failed:
            # Demo-only simulated result: never gives fake 100% or feeds progress charts.
            base['transcript']=target_phrase; base['simulated']=True; base['source']='simulated'; base['color']='review'
        elif not base['transcript']:
            status='review'
        else:
            base.update(align(target_phrase,base['transcript'],kind=kind))
            toks=tokens(base['transcript'])
            base['repetitions']=sum(1 for i in range(1,len(toks)) if toks[i]==toks[i-1])
            span=m.spoken if (m.spoken and m.spoken>0) else ((m.last-m.first) if (m.first is not None and m.last is not None and m.last>m.first) else m.duration)
            base['pace']=round(len(toks)/max(span,0.1)*60)
            pmin=p.get('pace_min') if p.get('pace_min') is not None else 70
            pmax=p.get('pace_max') if p.get('pace_max') is not None else 130
            gcut=p.get('green_cutoff')
            acut=p.get('amber_cutoff')
            base['color']=cond.classify_for(condition,base['recognition'],base['delta'],p['target'],base['pace'],pace_range=(pmin,pmax),green_cutoff=gcut,amber_cutoff=acut)
            g_eff=80 if gcut is None else gcut
            if condition=='parkinsons' and base['recognition'] is not None and base['recognition']>=g_eff and base['delta'] is not None and base['delta']<p['target']:
                base['hint']='louder'
    base['condition']=condition
    if deferred and kind in TEXT_KINDS and status=='pending': status='review'; base['reason']='offline_unconfirmed'
    aid=secrets.token_hex(16); path=DATA/(aid+'.wav'); path.write_bytes(encrypt_audio(raw)); base['status']=status
    with db() as c: c.execute('INSERT INTO attempts VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)',(aid,session_id,p['id'],now(),kind,target_phrase,base['transcript'],json.dumps(base,ensure_ascii=False),path.name,status,0,int(base['simulated']),request_id))
    return {'id':aid,**base}
class Confirm(BaseModel):
    accepted:bool
@app.post('/api/attempts/{aid}/confirm')
def confirm(aid:str,b:Confirm,request:Request):
    p=patient(request)
    with db() as c:
        a=c.execute('SELECT * FROM attempts WHERE id=? AND patient=?',(aid,p['id'])).fetchone()
        if not a: raise HTTPException(404)
        if a['status'] not in ['pending','accepted','rejected','review']: raise HTTPException(400,'Attempt is not awaiting confirmation')
        payload=json.loads(a['payload']); status='accepted' if b.accepted else 'rejected'
        if not payload.get('transcript'): status='review'
        if b.accepted and payload.get('recognition') is not None and payload['recognition']<50:
            prev=c.execute("SELECT COUNT(*) FROM attempts WHERE session=? AND target=? AND id<>? AND confirmed=1 AND json_extract(payload,'$.recognition')<50",(a['session'],a['target'],aid)).fetchone()[0]
            if prev>=1: status='review'
        c.execute('UPDATE attempts SET confirmed=?,status=? WHERE id=?',(int(b.accepted),status,aid))
    return {'status':status}
@app.get('/api/patients')
def patients(request:Request):
    u=user(request,'therapist')
    demo_pid=request.cookies.get('demo_pid','')
    with db() as c:
        if u['id']=='demo-therapist':
            return [dict(r) for r in c.execute("SELECT p.*,u.name FROM patients p JOIN users u ON p.id=u.id WHERE p.id IN ('demo-patient','demo-1','demo-2') OR p.id=?",(demo_pid,))]
        return [dict(r) for r in c.execute('SELECT p.*,u.name FROM patients p JOIN users u ON p.id=u.id WHERE therapist=?',(u['id'],))]
@app.get('/api/patients/{pid}')
def detail(pid:str,request:Request):
    p=patient(request,pid); p['pack']=json.loads(p['pack'])
    with db() as c:
        attempts=[{**dict(a),'payload':json.loads(a['payload'])} for a in c.execute('SELECT * FROM attempts WHERE patient=? ORDER BY created DESC LIMIT 500',(pid,))]
        notes=[dict(n) for n in c.execute('SELECT * FROM notes WHERE patient=? ORDER BY created DESC',(pid,))]
    return {'patient':p,'attempts':attempts,'notes':notes}
class Settings(BaseModel):
    target:float=Field(ge=0,le=12); pack:list[dict]; condition:str|None=None; goals:str|None=Field(None,max_length=1000)
    pace_min:int|None=Field(None,ge=30,le=180); pace_max:int|None=Field(None,ge=50,le=240)
    green_cutoff:int|None=Field(None,ge=40,le=100); amber_cutoff:int|None=Field(None,ge=10,le=95)
@app.patch('/api/patients/{pid}')
def settings(pid:str,b:Settings,request:Request):
    user(request,'therapist'); p=patient(request,pid)
    if not 1<=len(b.pack)<=30 or any(not isinstance(x.get('text'),str) or not 1<=len(x['text'])<=300 or not isinstance(x.get('roman',''),str) for x in b.pack): raise HTTPException(400,'Provide 1–30 valid phrases')
    if b.condition is not None and not cond.valid(b.condition): raise HTTPException(400,'Unsupported condition')
    pmin=b.pace_min if b.pace_min is not None else (p.get('pace_min') or 70)
    pmax=b.pace_max if b.pace_max is not None else (p.get('pace_max') or 130)
    gcut=b.green_cutoff if b.green_cutoff is not None else (p.get('green_cutoff') or 80)
    acut=b.amber_cutoff if b.amber_cutoff is not None else (p.get('amber_cutoff') or 50)
    if pmin>=pmax: raise HTTPException(400,'Minimum pace must be less than maximum pace')
    if acut>=gcut: raise HTTPException(400,'Amber cutoff must be less than green cutoff')
    with db() as c:
        c.execute('UPDATE patients SET target=?,pack=?,pace_min=?,pace_max=?,green_cutoff=?,amber_cutoff=? WHERE id=?',(b.target,json.dumps(b.pack,ensure_ascii=False),pmin,pmax,gcut,acut,pid))
        if b.condition is not None: c.execute('UPDATE patients SET condition=? WHERE id=?',(b.condition,pid))
        if b.goals is not None: c.execute('UPDATE patients SET goals=? WHERE id=?',(b.goals.strip(),pid))
    return {'ok':True}
@app.get('/api/conditions/{cid}/pack')
def condition_pack(cid:str,language:str,request:Request):
    user(request,'therapist')
    if not cond.valid(cid) or language not in LANGS: raise HTTPException(400,'Unsupported condition or language')
    return {'pack':default_pack(language,cid),'feedback':cond.feedback(language,cid)}
@app.get('/api/my-attempts')
def my_attempts(request:Request):
    p=patient(request)
    with db() as c:
        rows=c.execute("SELECT id,created,kind,target,transcript,audio,status,mock,payload FROM attempts WHERE patient=? AND audio<>'' ORDER BY created DESC LIMIT 100",(p['id'],)).fetchall()
    return [{**dict(r),'payload':json.loads(r['payload'])} for r in rows]
class PersonalPhrase(BaseModel):
    text:str=Field(min_length=1,max_length=300); roman:str=Field('',max_length=300); shared:bool=False
class PersonalPhrasePatch(BaseModel):
    shared:bool|None=None; approved:bool|None=None
@app.get('/api/my-phrases')
def list_personal_phrases(request:Request,patient_id:str|None=None):
    u=user(request)
    if u['role']=='patient':
        with db() as c: return [dict(r) for r in c.execute('SELECT * FROM personal_phrases WHERE patient=? ORDER BY created DESC',(u['id'],))]
    if not patient_id: raise HTTPException(400,'patient_id required')
    patient(request,patient_id)
    with db() as c: return [dict(r) for r in c.execute('SELECT * FROM personal_phrases WHERE patient=? AND shared=1 ORDER BY created DESC',(patient_id,))]
@app.post('/api/my-phrases')
def create_personal_phrase(b:PersonalPhrase,request:Request):
    p=patient(request)
    if not b.text.strip(): raise HTTPException(400,'Phrase text required')
    pid=secrets.token_hex(12)
    with db() as c:
        c.execute('INSERT INTO personal_phrases VALUES(?,?,?,?,?,?,?)',(pid,p['id'],b.text.strip(),b.roman.strip(),int(b.shared),0,now()))
        row=dict(c.execute('SELECT * FROM personal_phrases WHERE id=?',(pid,)).fetchone())
    return row
@app.patch('/api/my-phrases/{phrase_id}')
def patch_personal_phrase(phrase_id:str,b:PersonalPhrasePatch,request:Request):
    u=user(request)
    with db() as c:
        row=c.execute('SELECT * FROM personal_phrases WHERE id=?',(phrase_id,)).fetchone()
        if not row: raise HTTPException(404)
        p=patient(request,row['patient'])
        if u['role']=='patient':
            if b.shared is not None: c.execute('UPDATE personal_phrases SET shared=? WHERE id=?',(int(b.shared),phrase_id))
            if b.approved is not None: raise HTTPException(403,'Only your therapist can approve into the shared pack')
        else:
            if not row['shared']: raise HTTPException(403,'Phrase is private')
            if b.approved is not None:
                c.execute('UPDATE personal_phrases SET approved=? WHERE id=?',(int(b.approved),phrase_id))
                if b.approved:
                    pk=json.loads(p['pack'])
                    if not any(x.get('text')==row['text'] for x in pk) and len(pk)<30:
                        pk.append({'text':row['text'],'roman':row['roman'] or ''})
                        c.execute('UPDATE patients SET pack=? WHERE id=?',(json.dumps(pk,ensure_ascii=False),p['id']))
        updated=dict(c.execute('SELECT * FROM personal_phrases WHERE id=?',(phrase_id,)).fetchone())
    return updated
@app.delete('/api/my-phrases/{phrase_id}')
def delete_personal_phrase(phrase_id:str,request:Request):
    p=patient(request)
    with db() as c:
        row=c.execute('SELECT * FROM personal_phrases WHERE id=? AND patient=?',(phrase_id,p['id'])).fetchone()
        if not row: raise HTTPException(404)
        c.execute('DELETE FROM personal_phrases WHERE id=?',(phrase_id,))
    return {'ok':True}
class Contact(BaseModel):
    name:str=Field(min_length=1,max_length=100); email:str=Field(min_length=3,max_length=200); topic:str=Field('general',max_length=40); message:str=Field(min_length=10,max_length=3000); website:str=''
contact_hits={}
@app.post('/api/contact')
def contact(b:Contact,request:Request):
    ip=request.client.host if request.client else '?'; hits=[t for t in contact_hits.get(ip,[]) if t>time.time()-3600]
    if len(hits)>=5: raise HTTPException(429,'You have sent several messages. Please try again in an hour.')
    if b.website: return {'ok':True}  # honeypot: silently accept bots
    import re
    if not re.fullmatch(r'[^@\s]+@[^@\s]+\.[^@\s]+',b.email.strip()): raise HTTPException(400,'Enter an email address like name@example.com')
    contact_hits[ip]=hits+[time.time()]
    ip_hash=hashlib.sha256((os.getenv('IP_HASH_SALT','our-solution-contact-salt')+':'+ip).encode()).hexdigest()
    with db() as c: c.execute('INSERT INTO messages VALUES(?,?,?,?,?,?,?)',(secrets.token_hex(12),now(),b.name.strip(),b.email.strip(),b.topic,b.message.strip(),ip_hash))
    return {'ok':True}
@app.post('/api/patients/{pid}/notes')
async def note(pid:str,request:Request,text:str=Form(''),audio:UploadFile|None=File(None)):
    user(request,'therapist'); patient(request,pid)
    if len(text)>2000 or (not text.strip() and audio is None): raise HTTPException(400,'Add a note')
    nid=secrets.token_hex(16); filename=''
    if audio:
        raw=await wav_audio(audio); filename=nid+'.wav'; (DATA/filename).write_bytes(raw)
    with db() as c: c.execute('INSERT INTO notes VALUES(?,?,?,?,?)',(nid,pid,now(),text,filename))
    return {'ok':True}
@app.post('/api/attempts/{aid}/review')
def review(aid:str,request:Request):
    user(request,'therapist')
    with db() as c: a=c.execute('SELECT * FROM attempts WHERE id=?',(aid,)).fetchone()
    if not a: raise HTTPException(404)
    patient(request,a['patient'])
    with db() as c: c.execute("UPDATE attempts SET status='reviewed' WHERE id=?",(aid,))
    return {'ok':True}
@app.get('/api/audio/{identifier}')
def recording(identifier:str,request:Request):
    with db() as c:
        r=c.execute('SELECT patient,audio FROM attempts WHERE id=?',(identifier,)).fetchone() or c.execute('SELECT patient,audio FROM notes WHERE id=?',(identifier,)).fetchone()
    if not r or not r['audio']: raise HTTPException(404,'No recording for this simulated entry')
    p=patient(request,r['patient'])
    if not p['consent']: raise HTTPException(403,'Consent withdrawn')
    return Response(decrypt_audio((DATA/r['audio']).read_bytes()),media_type='audio/wav')
@app.get('/api/patients/{pid}/report')
def report(pid:str,request:Request,format:str='csv'):
    user(request,'therapist')
    p=patient(request,pid)
    with db() as c:
        rows=c.execute("SELECT created,kind,target,transcript,status,payload FROM attempts WHERE patient=? AND mock=0 ORDER BY created DESC LIMIT 500",(pid,)).fetchall()
    if format=='html':
        import html as _h
        trs=''.join(
            f"<tr><td>{_h.escape(r['created'][:16])}</td><td>{_h.escape(r['kind'])}</td><td>{_h.escape(r['target'])}</td><td>{_h.escape(r['transcript'])}</td><td>{_h.escape(str(json.loads(r['payload']).get('recognition','—')))}</td><td>{_h.escape(r['status'])}</td></tr>"
            for r in rows
        )
        doc=(f"<!doctype html><html><head><meta charset='utf-8'><title>Progress report - {_h.escape(p['name'])}</title>"
             "<style>body{font-family:system-ui,sans-serif;max-width:900px;margin:24px auto;padding:0 16px}table{width:100%;border-collapse:collapse;margin-top:16px}th,td{border:1px solid #cbd5e1;padding:8px;text-align:left;font-size:14px}th{background:#f1f5f9}@media print{.no-print{display:none}}</style></head>"
             f"<body><button class='no-print' onclick='window.print()'>Print / Save PDF</button><h1>{_h.escape(p['name'])} — Progress Report</h1>"
             f"<p>Language: {_h.escape(p['language'])} | Condition: {_h.escape(p.get('condition') or cond.DEFAULT)} | Non-simulated attempts: {len(rows)}</p>"
             f"<p><small>Speech recognition can be less accurate for disordered speech. Scores are a practice aid, not a diagnosis.</small></p>"
             f"<table><thead><tr><th>Date</th><th>Kind</th><th>Target</th><th>Transcript</th><th>Recognition %</th><th>Status</th></tr></thead><tbody>{trs}</tbody></table></body></html>")
        return Response(doc,media_type='text/html; charset=utf-8')
    import csv
    buf=io.StringIO(); w=csv.writer(buf)
    w.writerow(['created','kind','target','transcript','recognition','delta_db','pace_wpm','source','status'])
    for r in rows:
        pl=json.loads(r['payload'])
        w.writerow([r['created'],r['kind'],r['target'],r['transcript'],pl.get('recognition',''),pl.get('delta',''),pl.get('pace',''),pl.get('source',''),r['status']])
    return Response(buf.getvalue(),media_type='text/csv',headers={'Content-Disposition':f'attachment; filename=report-{pid}.csv'})
@app.get('/api/patients/{pid}/summary')
def summary(pid:str,request:Request):
    p=patient(request,pid)
    if not p['caregiver']: raise HTTPException(403,'Caregiver sharing is not enabled')
    since=(datetime.now(timezone.utc)-timedelta(days=7)).isoformat()
    with db() as c:
        sessions=c.execute(f'SELECT COUNT(DISTINCT session) FROM attempts WHERE patient=? AND created>=? AND kind IN ({",".join("?"*len(PRACTICE_KINDS))})',(pid,since,*PRACTICE_KINDS)).fetchone()[0]
        a=c.execute("SELECT AVG(json_extract(payload,'$.recognition')) FROM attempts WHERE patient=? AND created>=? AND confirmed=1 AND status='accepted' AND mock=0",(pid,since)).fetchone()[0]
    templates={'en-IN':f'This week included {sessions} practice session'+('' if sessions==1 else 's')+'. Help make time for comfortable daily practice.', 'hi-IN':f'इस सप्ताह {sessions} अभ्यास सत्र हुए। रोज़ आराम से अभ्यास करने में साथ दें।','bn-IN':f'এই সপ্তাহে {sessions}টি অনুশীলন সেশন হয়েছে। প্রতিদিন স্বচ্ছন্দে অনুশীলনে সাহায্য করুন।','te-IN':f'ఈ వారం {sessions} సాధన సెషన్లు జరిగాయి. రోజూ సౌకర్యంగా సాధన చేయడానికి సహాయపడండి.','mr-IN':f'या आठवड्यात {sessions} सराव सत्रे झाली. दररोज आरामात सराव करण्यासाठी साथ द्या.'}
    return {'text':templates.get(p['language'],templates['en-IN']),'sessions':sessions,'recognition':round(a) if a is not None else None,'language':p['language']}
@app.post('/api/dictate')
async def dictate(request:Request,audio:UploadFile=File(...),language:str=Form('en-IN'),client_transcript:str=Form('')):
    user(request)
    if language not in LANGS: language='en-IN'
    raw=await wav_audio(audio)
    text=''
    source='unavailable'
    if WISPR_KEY and not WISPR_KEY.startswith('gsk_'):
        try:
            async with httpx.AsyncClient(timeout=25) as client:
                r=await client.post(WISPR_URL,headers={'Authorization':f'Bearer {WISPR_KEY}','Content-Type':'application/json'},json={'audio':base64.b64encode(raw).decode('ascii'),'language':[language.split('-')[0]]})
                r.raise_for_status()
                body=r.json()
                text=(body.get('text') or body.get('transcript') or '').strip()
                if text: source='wispr'
        except (httpx.HTTPError,ValueError):
            text=''
    if not text and GROQ_KEY:
        try:
            async with httpx.AsyncClient(timeout=25) as client:
                r=await client.post('https://api.groq.com/openai/v1/audio/transcriptions',headers={'Authorization':f'Bearer {GROQ_KEY}'},files={'file':('dictate.wav',raw,'audio/wav')},data={'model':os.getenv('GROQ_WHISPER_MODEL','whisper-large-v3-turbo'),'language':language.split('-')[0]})
                r.raise_for_status()
                text=(r.json().get('text') or '').strip()
                if text: source='whisper'
        except (httpx.HTTPError,ValueError):
            text=''
    if not text and KEY:
        try:
            async with httpx.AsyncClient(timeout=25) as client:
                r=await client.post('https://api.sarvam.ai/speech-to-text',headers={'api-subscription-key':KEY},files={'file':('dictate.wav',raw,'audio/wav')},data={'model':os.getenv('SARVAM_MODEL','saaras:v4'),'mode':'codemix','language_code':language})
                r.raise_for_status()
                text=(r.json().get('transcript') or '').strip()
                if text: source='sarvam'
        except (httpx.HTTPError,ValueError):
            text=''
    if not text and client_transcript.strip():
        text=client_transcript.strip()[:600]
        source='device'
    if not text:
        return {'transcript':'','source':'unavailable','reason':'key_not_set' if (not WISPR_KEY and not KEY) else 'no_speech'}
    return {'transcript':text,'source':source}
@app.get('/api/therapist/queue')
def therapist_queue(request:Request):
    u=user(request,'therapist')
    items=[]
    cutoff_3d=(datetime.now(timezone.utc)-timedelta(days=3)).isoformat()
    with db() as c:
        if u['id']=='demo-therapist':
            demo_pid=request.cookies.get('demo_pid','')
            pts=c.execute("SELECT p.*,u.name FROM patients p JOIN users u ON p.id=u.id WHERE p.id IN ('demo-patient','demo-1','demo-2') OR p.id=?",(demo_pid,)).fetchall()
        else:
            pts=c.execute('SELECT p.*,u.name FROM patients p JOIN users u ON p.id=u.id WHERE therapist=?',(u['id'],)).fetchall()
        for pt in pts:
            pid,pname=pt['id'],pt['name']
            unconf=c.execute("SELECT COUNT(*) FROM attempts WHERE patient=? AND status='review' AND mock=0",(pid,)).fetchone()[0]
            if unconf:
                items.append({'type':'unconfirmed','patient_id':pid,'patient_name':pname,'count':unconf,'priority':1})
            unapproved=c.execute("SELECT COUNT(*) FROM personal_phrases WHERE patient=? AND shared=1 AND approved=0",(pid,)).fetchone()[0]
            if unapproved:
                items.append({'type':'phrase_approval','patient_id':pid,'patient_name':pname,'count':unapproved,'priority':2})
            recent=c.execute("SELECT created,json_extract(payload,'$.recognition') AS rec FROM attempts WHERE patient=? AND mock=0 AND kind IN ('sentence','paced','syllable','naming') AND json_extract(payload,'$.recognition') IS NOT NULL ORDER BY created DESC LIMIT 3",(pid,)).fetchall()
            if len(recent)==3 and all(r['rec'] is not None for r in recent) and recent[0]['rec']<recent[1]['rec']<recent[2]['rec']:
                items.append({'type':'decline','patient_id':pid,'patient_name':pname,'latest':round(recent[0]['rec']),'priority':1})
            last_row=c.execute("SELECT MAX(created) AS last_at FROM attempts WHERE patient=? AND mock=0",(pid,)).fetchone()
            if last_row and last_row['last_at'] and last_row['last_at']<cutoff_3d:
                items.append({'type':'missed','patient_id':pid,'patient_name':pname,'last_at':last_row['last_at'],'priority':3})
    items.sort(key=lambda x:(x['priority'],x['patient_name']))
    return {'items':items}
@app.get('/api/patients/{pid}/digest')
def patient_digest(pid:str,request:Request):
    p=patient(request,pid)
    since=(datetime.now(timezone.utc)-timedelta(days=7)).isoformat()
    with db() as c:
        rows=c.execute("SELECT created,kind,target,status,mock,payload FROM attempts WHERE patient=? AND created>=? ORDER BY created DESC",(pid,since)).fetchall()
    real_rows=[r for r in rows if not r['mock']]
    source_rows=real_rows if real_rows else rows
    days={r['created'][:10] for r in source_rows}
    sessions=len(source_rows)
    recs=[json.loads(r['payload']).get('recognition') for r in source_rows if json.loads(r['payload']).get('recognition') is not None]
    deltas=[json.loads(r['payload']).get('delta') for r in source_rows if json.loads(r['payload']).get('delta') is not None]
    unclear={}
    for r in source_rows:
        pl=json.loads(r['payload'])
        if pl.get('color') in ('amber','red','review') and r['target']:
            unclear[r['target']]=unclear.get(r['target'],0)+1
    top_unclear=sorted(unclear.items(),key=lambda kv:-kv[1])[:3]
    avg_rec=round(sum(recs)/len(recs)) if recs else None
    avg_delta=round(sum(deltas)/len(deltas),1) if deltas else None
    is_sim=bool(rows and not real_rows)
    parts=[f"{p['name']} practised on {len(days)} day(s) this week ({sessions} attempts){' [Simulated demo data]' if is_sim else ''}."]
    if avg_rec is not None: parts.append(f"Average word match: {avg_rec}% (practice measure, not a diagnosis).")
    if avg_delta is not None: parts.append(f"Average loudness vs baseline: {'+' if avg_delta>=0 else ''}{avg_delta} dB.")
    if top_unclear: parts.append("Focus phrases next week: "+", ".join(k for k,_ in top_unclear)+".")
    return {'patient_id':pid,'patient_name':p['name'],'days':len(days),'attempts':sessions,'simulated':is_sim,'avg_recognition':avg_rec,'avg_delta':avg_delta,'top_unclear':[k for k,_ in top_unclear],'digest_text':' '.join(parts)}
@app.post('/api/patients/{pid}/approve-phrases')
def approve_all_phrases(pid:str,request:Request):
    user(request,'therapist')
    p=patient(request,pid)
    with db() as c:
        pending=c.execute('SELECT * FROM personal_phrases WHERE patient=? AND shared=1 AND approved=0',(pid,)).fetchall()
        pk=json.loads(p['pack'])
        for row in pending:
            c.execute('UPDATE personal_phrases SET approved=1 WHERE id=?',(row['id'],))
            if not any(x.get('text')==row['text'] for x in pk) and len(pk)<30:
                pk.append({'text':row['text'],'roman':row['roman'] or ''})
        c.execute('UPDATE patients SET pack=? WHERE id=?',(json.dumps(pk,ensure_ascii=False),pid))
    return {'approved':len(pending)}
class Consent(BaseModel):
    consent:bool; caregiver:bool=False
@app.patch('/api/consent')
def consent(b:Consent,request:Request):
    p=patient(request)
    with db() as c: c.execute('UPDATE patients SET consent=?,caregiver=? WHERE id=?',(int(b.consent),int(b.caregiver),p['id']))
    return {'ok':True}
@app.delete('/api/my-data')
def delete(request:Request,response:Response):
    p=patient(request)
    with db() as c:
        rows=list(c.execute('SELECT audio FROM attempts WHERE patient=?',(p['id'],)))+list(c.execute('SELECT audio FROM notes WHERE patient=?',(p['id'],)))
        for r in rows:
            if r['audio']: (DATA/r['audio']).unlink(missing_ok=True)
        for table in ['attempts','notes','sessions','personal_phrases']: c.execute(f'DELETE FROM {table} WHERE patient=?',(p['id'],))
        c.execute('DELETE FROM auth WHERE user_id=?',(p['id'],))
        c.execute('DELETE FROM patients WHERE id=?',(p['id'],))
        c.execute('DELETE FROM users WHERE id=?',(p['id'],))
    response.delete_cookie('session')
    return {'ok':True}
if (ROOT/'frontend/out').exists():
    @app.get('/')
    def home(request:Request):
        try:
            user(request)
            page='index.html'
        except HTTPException:
            page='studio.html'
        return FileResponse(ROOT/'frontend/out'/page,headers={'Cache-Control':'no-store'})

    from starlette.exceptions import HTTPException as StarletteHTTPException
    class Site(StaticFiles):
        """Static export that answers unknown addresses with the custom 404 page."""
        async def get_response(self,path,scope):
            try:
                return await super().get_response(path,scope)
            except StarletteHTTPException as e:
                page=ROOT/'frontend/out/404.html'
                if e.status_code==404 and page.exists(): return FileResponse(page,status_code=404,headers={'Cache-Control':'no-store'})
                raise
    app.mount('/',Site(directory=ROOT/'frontend/out',html=True),name='frontend')
