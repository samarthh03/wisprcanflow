"""Screenshots for visual checks, using the installed Edge in headless mode.
Usage: python scripts/shoot.py http://127.0.0.1:PORT
Writes PNGs to ./shots. Uses Edge's DevTools protocol through a tiny websocket client
(standard library only) so it can scroll, open the workspace and sign in to the demo."""
import base64, json, os, socket, struct, subprocess, sys, tempfile, time, urllib.request
from pathlib import Path

BASE = (sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8130').rstrip('/')
OUT = Path(__file__).resolve().parent.parent / 'shots'; OUT.mkdir(exist_ok=True)
EDGE = next(p for p in [r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe', r'C:\Program Files\Microsoft\Edge\Application\msedge.exe'] if os.path.exists(p))
PORT = 9333


class WS:
    def __init__(self, url):
        host, rest = url[5:].split('/', 1); h, p = host.split(':')
        self.s = socket.create_connection((h, int(p)), timeout=30)
        key = base64.b64encode(os.urandom(16)).decode()
        self.s.send(f'GET /{rest} HTTP/1.1\r\nHost: {host}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: {key}\r\nSec-WebSocket-Version: 13\r\n\r\n'.encode())
        buf = b''
        while b'\r\n\r\n' not in buf: buf += self.s.recv(1)
        self.n = 0

    def _send(self, text):
        data = text.encode(); hdr = bytearray([0x81]); mask = os.urandom(4); L = len(data)
        if L < 126: hdr.append(0x80 | L)
        elif L < 65536: hdr += bytes([0x80 | 126]) + struct.pack('>H', L)
        else: hdr += bytes([0x80 | 127]) + struct.pack('>Q', L)
        self.s.send(bytes(hdr) + mask + bytes(b ^ mask[i % 4] for i, b in enumerate(data)))

    def _recv_exact(self, n):
        b = b''
        while len(b) < n: b += self.s.recv(n - len(b))
        return b

    def _recv(self):
        h = self._recv_exact(2); L = h[1] & 0x7f
        if L == 126: L = struct.unpack('>H', self._recv_exact(2))[0]
        elif L == 127: L = struct.unpack('>Q', self._recv_exact(8))[0]
        return self._recv_exact(L).decode('utf-8', 'replace')

    def call(self, method, **params):
        self.n += 1; self._send(json.dumps({'id': self.n, 'method': method, 'params': params}))
        while True:
            m = json.loads(self._recv())
            if m.get('id') == self.n: return m.get('result', m)


def main():
    prof = tempfile.mkdtemp(prefix='edge-cdp-')
    proc = subprocess.Popen([EDGE, '--headless=new', '--disable-gpu', '--no-first-run', '--hide-scrollbars', f'--remote-debugging-port={PORT}', f'--user-data-dir={prof}', 'about:blank'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        for _ in range(50):
            try: tabs = json.load(urllib.request.urlopen(f'http://127.0.0.1:{PORT}/json')); break
            except Exception: time.sleep(0.2)
        ws = WS(next(t for t in tabs if t['type'] == 'page')['webSocketDebuggerUrl'])
        ws.call('Page.enable'); ws.call('Runtime.enable')
        ev = lambda js: ws.call('Runtime.evaluate', expression=js, awaitPromise=True, returnByValue=True).get('result', {}).get('value')

        def size(w, h, mobile=False): ws.call('Emulation.setDeviceMetricsOverride', width=w, height=h, deviceScaleFactor=1, mobile=mobile)
        def go(url, wait=2.5): ws.call('Page.navigate', url=url); time.sleep(wait)
        def shot(name):
            data = ws.call('Page.captureScreenshot', format='png')['data']
            (OUT / f'{name}.png').write_bytes(base64.b64decode(data)); print('shot', name)

        size(1440, 900); go(BASE + '/studio.html', 3)
        ev("dispatchEvent(new PointerEvent('pointermove',{clientX:1180,clientY:260,pointerType:'mouse'}))"); time.sleep(0.8)
        shot('1-hero')
        ev("scrollTo(0, innerHeight*0.7)"); time.sleep(1.2); shot('2-sheet-rising')
        ev("document.getElementById('therapists').scrollIntoView()"); time.sleep(1.8); shot('3-therapist-section')
        ev("document.getElementById('openWs').click()"); time.sleep(1.6); shot('4-workspace-overview')
        ev("document.getElementById('t-review').click()"); time.sleep(0.9); shot('5-workspace-review')
        ev("document.getElementById('t-plan').click()"); time.sleep(0.9); shot('6-workspace-plan')
        info = ev("JSON.stringify({open:!document.getElementById('ws').hidden, pts:document.querySelectorAll('.ws-pt').length, kpis:document.querySelectorAll('.ws-kpi').length, chartPts:document.querySelectorAll('#wsSvg .pt').length, queue:document.querySelectorAll('.ws-item').length, phr:document.querySelectorAll('#wsPhr input').length, chips:document.querySelectorAll('.chip').length, words:document.querySelectorAll('#words .word').length, overflowX: document.documentElement.scrollWidth > innerWidth})")
        print('state', info)
        ev("document.querySelector('[data-ws-close].ws-x').click()"); time.sleep(0.8)
        closed = ev("document.getElementById('ws').hidden && document.documentElement.style.overflow===''")
        print('closed', closed)
        size(390, 844, True); go(BASE + '/studio.html', 3); shot('7-phone-hero')
        print('phone-overflow', ev("document.documentElement.scrollWidth > innerWidth"))
        size(1440, 900)
        ok = ev("fetch('/api/demo?language=hi-IN',{method:'POST'}).then(r=>r.status)")
        print('demo-login', ok)
        go(BASE + '/?practice=1#patient', 5); shot('8-patient')
        ev("scrollTo(0, 700)"); time.sleep(1); shot('9-patient-lower')
        size(390, 844, True); go(BASE + '/?practice=2#patient', 5); shot('10-patient-phone')
        print('patient-phone-overflow', ev("document.documentElement.scrollWidth > innerWidth"))
        errs = ev("JSON.stringify(window.__errs||[])")
        print('errors', errs)
    finally:
        proc.kill()


if __name__ == '__main__':
    main()
