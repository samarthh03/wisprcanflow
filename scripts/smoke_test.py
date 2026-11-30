"""Live smoke test against a running server. Usage: python scripts/smoke_test.py http://127.0.0.1:8130"""
import sys, json, secrets, urllib.request, urllib.error, http.cookiejar

BASE = (sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8130').rstrip('/')
results = []


def client():
    jar = http.cookiejar.CookieJar()
    return urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))


def call(op, method, path, body=None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(BASE + path, data=data, method=method, headers={'Content-Type': 'application/json'} if data else {})
    try:
        with op.open(req, timeout=15) as r:
            raw = r.read()
            return r.status, raw
    except urllib.error.HTTPError as e:
        return e.code, e.read()


def check(name, ok, info=''):
    results.append((name, ok, info))


anon = client()
s, b = call(anon, 'GET', '/'); check('GET / serves the new landing page', s == 200 and b'id="joinForm"' in b, s)
s, b = call(anon, 'GET', '/studio.js'); check('GET /studio.js', s == 200, s)
s, b = call(anon, 'GET', '/no-such-page'); check('Unknown page gives custom 404', s == 404 and b'We could not find that page' in b, s)
s, b = call(anon, 'GET', '/api/config'); cfg = json.loads(b); check('GET /api/config lists conditions', s == 200 and len(cfg['conditions']) == 4, cfg)
s, b = call(anon, 'GET', '/api/conditions'); check('GET /api/conditions', s == 200 and json.loads(b)[1]['id'] == 'stuttering', s)
s, b = call(anon, 'POST', '/api/contact', {'name': 'Smoke', 'email': 'smoke@example.com', 'topic': 'general', 'message': 'Smoke test message from the build.'}); check('POST /api/contact saves', s == 200, b[:80])
s, b = call(anon, 'POST', '/api/contact', {'name': 'Smoke', 'email': 'bad', 'message': 'Smoke test message from the build.'}); check('Contact rejects bad email', s == 400, b[:80])

t = client()
s, _ = call(t, 'POST', '/api/demo/therapist'); check('Therapist demo sign in', s == 200, s)
s, b = call(t, 'GET', '/api/patients'); pts = json.loads(b); check('Therapist sees 3 seeded patients, all Parkinson\'s', s == 200 and len(pts) >= 3 and all(p['condition'] for p in pts), [p['condition'] for p in pts][:3])
s, b = call(t, 'POST', '/api/invites'); code = json.loads(b)['code']; check('Therapist creates invite', s == 200, code)

p = client()
body = {'name': 'Smoke Patient', 'code': code, 'language': 'hi-IN', 'condition': 'stuttering', 'consent': True, 'caregiver': True, 'login': 'smoke' + secrets.token_hex(3), 'password': 'Averylongpass123'}
s, b = call(p, 'POST', '/api/join', body); check('Join with condition (5-step form payload)', s == 200, b[:80])
s, b = call(p, 'GET', '/api/me'); me = json.loads(b); check('Patient profile has condition and pack', me.get('condition') == 'stuttering' and me['condition_info']['focus'] == 'Pace and fluency', me.get('condition'))
s, b = call(p, 'GET', '/'); check('Signed-in visitor gets the React app at /', s == 200 and b'id="joinForm"' not in b, s)
s, b = call(client(), 'POST', '/api/join', {**body, 'login': 'other' + secrets.token_hex(3)}); check('Used invite is refused with a clear message', s == 400 and b'invite' in b.lower(), b[:80])

d = client()
s, _ = call(d, 'POST', '/api/demo?language=bn-IN&condition=aphasia'); s2, b = call(d, 'GET', '/api/me')
check('Demo patient per language and condition', s == 200 and json.loads(b)['condition'] == 'aphasia', s)

width = max(len(n) for n, _, _ in results)
for n, ok, info in results:
    print(('PASS ' if ok else 'FAIL ') + n.ljust(width), '' if ok else info)
print(f"{sum(ok for _, ok, _ in results)}/{len(results)} checks passed")
sys.exit(0 if all(ok for _, ok, _ in results) else 1)
