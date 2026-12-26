# -*- coding: utf-8 -*-
"""Krypto sprava - lokalni server pro PC (jen standardni knihovna Pythonu).
Obsluhuje web/ , uklada stav do data/state.json a predava HTTP dotazy na povolene API (Koios, Binance, CNB).
"""
import json, os, re, sys, io, hashlib, zipfile, shutil, subprocess, tempfile, threading, time, webbrowser, urllib.request, urllib.error, ssl, socket, hmac
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from urllib.parse import urlparse

VERSION = '0.6.15'
REPO = 'michalnet17/krypto-sprava'
PORT = int(os.environ.get('ADA_DANE_PORT', '8765'))
BASE = os.path.dirname(os.path.abspath(__file__))
WEB = os.path.join(BASE, 'web')
DATA = os.path.join(BASE, 'data')
STATE = os.path.join(DATA, 'state.json')
ZAL = os.path.join(DATA, 'zalohy')                # automaticke zalohy stavu (jen na tomhle PC)
ZAL_RE = re.compile(r'^state-(\d{4}-\d{2}-\d{2})(?:_(\d{6}))?\.json$')
ZAL_DAYS, ZAL_MONTHS = 14, 12                     # poslednich 14 dni + posledni zaloha z kazdeho mesice rok zpet
SYNC_CFG = os.path.join(DATA, 'sync.json')        # token pro mobil (jen otisk tajneho klice - data jsou sifrovana v appce)
SYNC_OUT = os.path.join(DATA, 'sync_outbox.json')  # sifrovane nastaveni z PC pro mobil
SYNC_IN = os.path.join(DATA, 'sync_inbox.json')    # sifrovane nastaveni z mobilu pro PC
SYNC_DATA = os.path.join(DATA, 'sync_data.json')   # sifrovana stazena data (blockchain, ceny) z PC pro mobil
SYNC_PORT = int(os.environ.get('ADA_DANE_SYNC_PORT', str(PORT + 1)))
SYNC_MAX = 50 * 1024 * 1024
ALLOWED = {'api.koios.rest', 'data-api.binance.vision', 'api.binance.com', 'www.cnb.cz', 'api.coingecko.com', 'mempool.space', 'eth.blockscout.com', 'api.mainnet.solana.com', 'api.mainnet-beta.solana.com', 'blockstream.info', 'api.github.com', 'raw.githubusercontent.com', 'lite-api.jup.ag'}
os.makedirs(DATA, exist_ok=True)


def _ssl_context():
    """Aktualni sada certifikatu z certifi (pokud je), jinak systemova."""
    try:
        import certifi
        return ssl.create_default_context(cafile=certifi.where()), 'certifi'
    except Exception:
        return ssl.create_default_context(), 'system'


SSL_CTX, SSL_SRC = _ssl_context()


# ---------- automaticke zalohy ----------
_zal_lock = threading.Lock()


def zalohy():
    try:
        return sorted((f for f in os.listdir(ZAL) if ZAL_RE.match(f)), reverse=True)
    except OSError:
        return []


def _zal_kopie(name):
    dst = os.path.join(ZAL, name)
    if os.path.exists(dst):
        return False
    os.makedirs(ZAL, exist_ok=True)
    shutil.copyfile(STATE, dst + '.tmp')
    os.replace(dst + '.tmp', dst)
    return True


def _zal_uklid():
    days, months = [], []
    for f in zalohy():
        d = ZAL_RE.match(f).group(1)
        if d in days:
            continue
        if len(days) < ZAL_DAYS:
            days.append(d)
            continue
        if d[:7] not in [m[:7] for m in months] and len(months) < ZAL_MONTHS:
            months.append(d)
    keep = set(days) | set(months)
    for f in zalohy():
        if ZAL_RE.match(f).group(1) not in keep:
            os.remove(os.path.join(ZAL, f))


def denni_zaloha():
    """Pred prvnim ulozenim v novem dni schova stav, jak zustal minuly den. Chyba zalohy nesmi zabranit ulozeni."""
    with _zal_lock:
        try:
            day = time.strftime('%Y-%m-%d', time.localtime(os.path.getmtime(STATE)))
            if day != time.strftime('%Y-%m-%d') and _zal_kopie('state-%s.json' % day):
                _zal_uklid()
        except OSError:
            pass


def zaloha_ted():
    """Zaloha na pozadani (pred obnovou starsi zalohy), aby slo obnovu vratit."""
    with _zal_lock:
        if not os.path.exists(STATE):
            return None
        name = 'state-%s.json' % time.strftime('%Y-%m-%d_%H%M%S')
        _zal_kopie(name)
        return name


def _is_ssl_error(e):
    return isinstance(e, ssl.SSLError) or isinstance(getattr(e, 'reason', None), ssl.SSLError)


def fetch_urllib(method, url, body, headers):
    r = urllib.request.Request(url, data=body.encode('utf-8') if body is not None else None,
                               headers=headers, method=method)
    try:
        with urllib.request.urlopen(r, timeout=30, context=SSL_CTX) as resp:
            return resp.status, resp.read(), resp.headers.get('Content-Type', '') or '', 'python-' + SSL_SRC
    except urllib.error.HTTPError as e:
        return e.code, e.read(), e.headers.get('Content-Type', '') or '', 'python-' + SSL_SRC


def fetch_curl(method, url, body, headers):
    """Zalozni cesta pres curl (ve Windows curl.exe se systemovym overenim certifikatu)."""
    exe = shutil.which('curl.exe') or shutil.which('curl')
    if not exe:
        raise RuntimeError('curl neni k dispozici')
    fd, tmp = tempfile.mkstemp(prefix='adadane_')
    os.close(fd)
    try:
        cmd = [exe, '-sSL', '--max-time', '300', '-X', method, '-o', tmp, '-w', '%{http_code}']
        for k, v in headers.items():
            cmd += ['-H', '%s: %s' % (k, v)]
        if body is not None:
            cmd += ['--data-binary', '@-']
        cmd.append(url)
        flags = 0x08000000 if os.name == 'nt' else 0  # CREATE_NO_WINDOW
        p = subprocess.run(cmd, input=body.encode('utf-8') if body is not None else None,
                           capture_output=True, timeout=90, creationflags=flags)
        code = int((p.stdout or b'0').decode('ascii', 'ignore').strip() or 0)
        if code == 0:
            raise RuntimeError('curl: ' + p.stderr.decode('utf-8', 'replace').strip()[:300])
        with open(tmp, 'rb') as f:
            raw = f.read()
        return code, raw, '', 'curl'
    finally:
        try:
            os.remove(tmp)
        except OSError:
            pass


def fetch(method, url, body, headers):
    try:
        return fetch_urllib(method, url, body, headers)
    except Exception as e:
        if not _is_ssl_error(e):
            raise
        try:
            return fetch_curl(method, url, body, headers)
        except Exception as e2:
            raise RuntimeError('%s | zalozne curl: %s' % (e, e2))


class H(SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=WEB, **kw)

    def log_message(self, fmt, *args):
        pass

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def _json(self, code, obj):
        b = json.dumps(obj, ensure_ascii=False).encode('utf-8')
        self.send_response(code)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(b)))
        self.end_headers()
        self.wfile.write(b)

    def _body(self):
        n = int(self.headers.get('Content-Length') or 0)
        return self.rfile.read(n) if n else b''

    def do_GET(self):
        if self.path == '/api/state':
            if os.path.exists(STATE):
                with open(STATE, 'r', encoding='utf-8') as f:
                    txt = f.read()
            else:
                txt = 'null'
            b = txt.encode('utf-8')
            self.send_response(200)
            self.send_header('Content-Type', 'application/json; charset=utf-8')
            self.send_header('Content-Length', str(len(b)))
            self.end_headers()
            self.wfile.write(b)
            return
        if self.path == '/api/ping':
            return self._json(200, {'ok': True, 'platform': 'pc', 'version': VERSION, 'ssl': SSL_SRC, 'python': sys.version.split()[0], 'selfUpdate': True})
        if self.path == '/api/backups':
            out = []
            for f in zalohy():
                m = ZAL_RE.match(f)
                out.append({'name': f, 'day': m.group(1), 'time': m.group(2) or '', 'size': os.path.getsize(os.path.join(ZAL, f))})
            return self._json(200, {'ok': True, 'list': out, 'dir': ZAL})
        if self.path.startswith('/api/backups/'):
            name = self.path.rsplit('/', 1)[1]
            txt = _read(os.path.join(ZAL, name)) if ZAL_RE.match(name) else None
            if txt is None:
                return self._json(404, {'ok': False})
            b = txt.encode('utf-8')
            self.send_response(200)
            self.send_header('Content-Type', 'application/json; charset=utf-8')
            self.send_header('Content-Length', str(len(b)))
            self.end_headers()
            self.wfile.write(b)
            return
        if self.path == '/api/sync/info':
            return self._json(200, sync_info())
        if self.path == '/api/sync/inbox':
            txt = _read(SYNC_IN)
            if txt is None:
                return self._json(200, {'ok': True, 'blob': None})
            return self._json(200, {'ok': True, 'blob': txt})
        return super().do_GET()

    def do_POST(self):
        if self.path == '/api/state':
            data = self._body()
            json.loads(data.decode('utf-8'))  # validace
            if os.path.exists(STATE):
                denni_zaloha()
                shutil.copyfile(STATE, STATE + '.bak')
            tmp = STATE + '.tmp'
            with open(tmp, 'wb') as f:
                f.write(data)
            os.replace(tmp, STATE)
            return self._json(200, {'ok': True})
        if self.path == '/api/http':
            req = json.loads(self._body().decode('utf-8'))
            url = req.get('url', '')
            host = urlparse(url).hostname or ''
            if host not in ALLOWED:
                return self._json(403, {'ok': False, 'status': 403, 'body': 'host neni povolen: ' + host})
            body = req.get('body')
            headers = {'User-Agent': 'ada-dane/' + VERSION, 'Accept': 'application/json, text/plain, */*'}
            headers.update(req.get('headers') or {})
            try:
                code, raw, ctype, via = fetch(req.get('method', 'GET'), url, body, headers)
            except Exception as e:
                return self._json(200, {'ok': False, 'status': 0, 'body': str(e)})
            enc = 'windows-1250' if 'cnb.cz' in host and 'utf' not in ctype.lower() else 'utf-8'
            try:
                txt = raw.decode(enc)
            except UnicodeDecodeError:
                txt = raw.decode('latin-1')
            if code >= 400:
                txt = txt[:2000]
            return self._json(200, {'ok': 200 <= code < 400, 'status': code, 'body': txt, 'via': via})
        if self.path == '/api/update':
            try:
                r = self_update()
            except Exception as e:
                return self._json(200, {'ok': False, 'error': str(e)[:400]})
            self._json(200, r)
            if r.get('ok') and not r.get('same'):
                restart_later()
            return
        if self.path == '/api/backups/now':
            return self._json(200, {'ok': True, 'name': zaloha_ted()})
        if self.path == '/api/sync/setup':
            req = json.loads(self._body().decode('utf-8') or '{}')
            return self._json(200, sync_setup(req))
        if self.path == '/api/sync/outbox':
            data = self._body()
            if len(data) > SYNC_MAX:
                return self._json(413, {'ok': False})
            _write(SYNC_OUT, data)
            return self._json(200, {'ok': True})
        if self.path == '/api/sync/data':
            data = self._body()
            if len(data) > SYNC_MAX:
                return self._json(413, {'ok': False})
            _write(SYNC_DATA, data)
            return self._json(200, {'ok': True})
        if self.path == '/api/sync/inbox/clear':
            try:
                os.remove(SYNC_IN)
            except OSError:
                pass
            return self._json(200, {'ok': True})
        if self.path.startswith('/api/save?name='):
            name = os.path.basename(urllib.request.unquote(self.path.split('=', 1)[1]))
            out = os.path.join(BASE, 'exporty')
            os.makedirs(out, exist_ok=True)
            p = os.path.join(out, name)
            with open(p, 'wb') as f:
                f.write(self._body())
            return self._json(200, {'ok': True, 'path': p})
        self._json(404, {'ok': False})


def _old_server_version():
    try:
        with urllib.request.urlopen('http://127.0.0.1:%d/api/ping' % PORT, timeout=3) as r:
            return json.loads(r.read().decode('utf-8')).get('version') or 'stara'
    except Exception:
        return None


def _kill_old_server():
    """Na portu bezi starsi verze teto appky - ukonci ji (Windows: netstat + taskkill, Linux/Mac: lsof/fuser/ss + kill)."""
    if os.name != 'nt':
        return _kill_old_server_posix()
    try:
        out = subprocess.run(['netstat', '-ano', '-p', 'TCP'], capture_output=True, text=True, timeout=10,
                             creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0)).stdout
        # naslouchajici socket: lokalni 127.0.0.1:PORT, vzdalena 0.0.0.0:0 (stav je v ceskych Windows "NASLOUCHÁNÍ")
        pids = set()
        for ln in out.splitlines():
            p = ln.split()
            if len(p) >= 5 and p[1] == '127.0.0.1:%d' % PORT and p[2] == '0.0.0.0:0':
                pids.add(p[-1])
        for pid in pids:
            if pid.isdigit() and int(pid) != os.getpid():
                subprocess.run(['taskkill', '/PID', pid, '/F'], capture_output=True, timeout=10,
                               creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
        time.sleep(1)
        return bool(pids)
    except Exception:
        return False


def _kill_old_server_posix():
    import signal
    pids = set()
    cmds = [['lsof', '-t', '-iTCP:%d' % PORT, '-sTCP:LISTEN'], ['fuser', '%d/tcp' % PORT], ['ss', '-ltnpH', 'sport = :%d' % PORT]]
    for c in cmds:
        if not shutil.which(c[0]):
            continue
        try:
            p = subprocess.run(c, capture_output=True, text=True, timeout=10)
            txt = p.stdout + ' ' + (p.stderr if c[0] == 'fuser' else '')
            if c[0] == 'ss':
                import re
                pids |= set(re.findall(r'pid=(\d+)', txt))
            else:
                pids |= {w for w in txt.replace(str(PORT) + '/tcp:', ' ').split() if w.isdigit()}
        except Exception:
            pass
        if pids:
            break
    pids.discard(str(os.getpid()))
    for pid in pids:
        try:
            os.kill(int(pid), signal.SIGTERM)
        except Exception:
            pass
    if pids:
        time.sleep(1)
    return bool(pids)


# ---------- synchronizace s mobilem (lokalni sit) ----------
# Na sit (0.0.0.0:SYNC_PORT) se vystavuji JEN tyto dva endpointy, vzdy s tokenem.
# Obsah je sifrovany AES-GCM klicem, ktery zna jen PC a sparovany mobil (z QR kodu) - server ho nema.
_sync = {'srv': None, 'error': None, 'last': None}


def _read(p):
    try:
        with open(p, 'r', encoding='utf-8') as f:
            return f.read()
    except OSError:
        return None


def _write(p, data):
    tmp = p + '.tmp'
    with open(tmp, 'wb') as f:
        f.write(data)
    os.replace(tmp, p)


def _sync_cfg():
    try:
        return json.loads(_read(SYNC_CFG) or 'null') or {}
    except ValueError:
        return {}


def lan_ips():
    ips = []
    try:  # adresa rozhrani s vychozi trasou (nic se neposila)
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(('192.0.2.1', 9))
        ips.append(s.getsockname()[0])
        s.close()
    except OSError:
        pass
    try:
        for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            ips.append(info[4][0])
    except OSError:
        pass
    out = []
    for ip in ips:
        if ip.startswith('127.') or ip in out:
            continue
        a = [int(x) for x in ip.split('.')]
        if a[0] == 10 or (a[0] == 172 and 16 <= a[1] <= 31) or (a[0] == 192 and a[1] == 168):
            out.append(ip)
    return out


class SyncH(SimpleHTTPRequestHandler):
    def log_message(self, fmt, *args):
        pass

    def _json(self, code, obj):
        b = json.dumps(obj).encode('utf-8')
        self.send_response(code)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(b)))
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
        self.wfile.write(b)

    def _auth(self):
        tok = _sync_cfg().get('token') or ''
        got = self.headers.get('X-Sync-Token') or ''
        if tok and hmac.compare_digest(tok.encode(), got.encode()):
            _sync['last'] = int(time.time() * 1000)
            return True
        time.sleep(0.5)
        self._json(403, {'ok': False})
        return False

    def do_GET(self):
        if self.path == '/sync/blob':
            if not self._auth():
                return
            return self._json(200, {'ok': True, 'app': 'krypto-sprava', 'version': VERSION, 'blob': _read(SYNC_OUT)})
        if self.path == '/sync/data':
            if not self._auth():
                return
            return self._json(200, {'ok': True, 'blob': _read(SYNC_DATA)})
        self._json(404, {'ok': False})

    def do_POST(self):
        if self.path == '/sync/push':
            if not self._auth():
                return
            n = int(self.headers.get('Content-Length') or 0)
            if n <= 0 or n > SYNC_MAX:
                return self._json(413, {'ok': False})
            _write(SYNC_IN, self.rfile.read(n))
            return self._json(200, {'ok': True})
        self._json(404, {'ok': False})


def sync_start():
    if _sync['srv'] is not None:
        return
    try:
        srv = ThreadingHTTPServer(('0.0.0.0', SYNC_PORT), SyncH)
    except OSError as e:
        _sync['error'] = 'port %d: %s' % (SYNC_PORT, e)
        return
    _sync['srv'], _sync['error'] = srv, None
    threading.Thread(target=srv.serve_forever, daemon=True).start()


def sync_stop():
    srv, _sync['srv'] = _sync['srv'], None
    if srv is not None:
        threading.Thread(target=lambda: (srv.shutdown(), srv.server_close()), daemon=True).start()


def sync_info():
    c = _sync_cfg()
    return {'ok': True, 'enabled': bool(c.get('token')), 'running': _sync['srv'] is not None, 'error': _sync['error'],
            'ips': lan_ips(), 'port': SYNC_PORT, 'lastPhone': _sync['last'], 'inbox': os.path.exists(SYNC_IN),
            'exe': sys.executable, 'win': os.name == 'nt'}


def sync_setup(req):
    tok = str(req.get('token') or '')
    if tok:
        if len(tok) < 32:
            return {'ok': False, 'error': 'kratky token'}
        _write(SYNC_CFG, json.dumps({'token': tok}).encode('utf-8'))
        sync_start()
    else:
        for p in (SYNC_CFG, SYNC_OUT, SYNC_IN, SYNC_DATA):
            try:
                os.remove(p)
            except OSError:
                pass
        sync_stop()
    return sync_info()


# ---------------- aktualizace z GitHubu ----------------
# Stahuje se jen z vydani repa REPO, otisk SHA-256 musi sedet s udajem GitHubu.
# Prepisuje se jen web/, server.py, README.txt a NAVOD.pdf. data/, exporty/, python/ a spoustece (.bat/.sh/.command)
# se nemeni (spousteci skript prave bezi a jeho prepsani za behu by ho rozbilo).
UPDATE_FILES = {'server.py', 'README.txt', 'NAVOD.pdf'}
_main = {'srv': None}


def _vnum(v):
    return tuple(int(x) for x in re.findall(r'\d+', str(v))[:4])


def self_update():
    plat = 'Windows' if os.name == 'nt' else ('Mac' if sys.platform == 'darwin' else 'Linux')
    hdr = {'User-Agent': 'krypto-sprava/' + VERSION, 'Accept': 'application/vnd.github+json'}
    code, raw, _, _ = fetch('GET', 'https://api.github.com/repos/%s/releases/latest' % REPO, None, hdr)
    if code != 200:
        raise RuntimeError('GitHub neodpovídá (HTTP %s)' % code)
    rel = json.loads(raw.decode('utf-8'))
    ver = str(rel.get('tag_name') or '').lstrip('vV')
    if not re.fullmatch(r'\d+(\.\d+){1,3}', ver):
        raise RuntimeError('neplatné číslo verze: ' + ver[:20])
    if _vnum(ver) <= _vnum(VERSION):
        return {'ok': True, 'same': True, 'version': VERSION}
    name = 'Krypto-sprava-%s-%s.zip' % (ver, plat)
    a = next((x for x in rel.get('assets') or [] if x.get('name') == name), None)
    if not a:
        raise RuntimeError('ve vydání chybí ' + name)
    dig = str(a.get('digest') or '')
    url = str(a.get('browser_download_url') or '')
    if not dig.startswith('sha256:'):
        raise RuntimeError('vydání nemá otisk SHA-256')
    if not url.lower().startswith('https://github.com/%s/releases/download/' % REPO.lower()):
        raise RuntimeError('neplatná adresa ke stažení')
    code, data, _, _ = fetch('GET', url, None, {'User-Agent': 'krypto-sprava/' + VERSION, 'Accept': 'application/octet-stream'})
    if code != 200:
        raise RuntimeError('stažení selhalo (HTTP %s)' % code)
    if hashlib.sha256(data).hexdigest() != dig[7:].lower():
        raise RuntimeError('otisk SHA-256 staženého souboru nesedí – nic se nezměnilo')
    z = zipfile.ZipFile(io.BytesIO(data))
    pref, plan = 'Krypto-sprava/', []
    for n in z.namelist():
        if not n.startswith(pref) or n.endswith('/'):
            continue
        rel_ = n[len(pref):]
        parts = rel_.split('/')
        if any(p in ('', '.', '..') for p in parts) or '\\' in rel_ or ':' in rel_:
            raise RuntimeError('podezřelá cesta v balíčku: ' + rel_[:80])
        if parts[0] == 'web' or rel_ in UPDATE_FILES:
            plan.append((n, rel_))
    have = {r for _, r in plan}
    if not {'server.py', 'web/index.html', 'web/core.js', 'web/app.js'} <= have:
        raise RuntimeError('balíček je neúplný')
    # nejdriv vse rozbalit vedle (.new), teprve pak prepnout – pri chybe zustane stara verze cela
    staged = []
    try:
        for n, r in plan:
            dst = os.path.join(BASE, *r.split('/'))
            os.makedirs(os.path.dirname(dst), exist_ok=True)
            with open(dst + '.new', 'wb') as f:
                f.write(z.read(n))
            staged.append(dst)
    except Exception:
        for d in staged:
            try:
                os.remove(d + '.new')
            except OSError:
                pass
        raise
    skipped = []
    for d in staged:
        try:
            os.replace(d + '.new', d)
        except OSError:
            skipped.append(os.path.relpath(d, BASE))  # napr. otevrene PDF
            try:
                os.remove(d + '.new')
            except OSError:
                pass
    return {'ok': True, 'version': ver, 'files': len(staged) - len(skipped), 'skipped': skipped}


def restart_later():
    """Spusti novy server (ten pocka, az se uvolni port) a tento ukonci."""
    def go():
        time.sleep(0.7)  # at odejde odpoved
        _main['restarting'] = True  # main() po skonceni serve_forever pocka, nez se spusti nova verze
        try:  # nejdriv uvolnit porty, aby je nova verze hned dostala
            s = _sync['srv']
            _sync['srv'] = None
            if s is not None:
                s.shutdown()
                s.server_close()
            m = _main['srv']
            if m is not None:
                m.shutdown()
                m.server_close()
        except Exception:
            pass
        env = dict(os.environ, KS_RESTART='1')
        kw = {'cwd': BASE, 'env': env}
        if os.name == 'nt':
            kw['creationflags'] = subprocess.CREATE_NEW_CONSOLE
        else:
            kw['start_new_session'] = True
        try:
            subprocess.Popen([sys.executable, os.path.join(BASE, 'server.py')], **kw)
            print('Aktualizovano - nova verze bezi v novem okne, toto okno se zavre.')
            time.sleep(0.5)
        except Exception as e:
            print('Restart se nepovedl: %s - spust appku znovu rucne.' % e)
            time.sleep(8)
        os._exit(0)
    threading.Thread(target=go, daemon=True).start()


def _bind_main(restarted):
    """Po aktualizaci ceka az 15 s, nez stara verze uvolni port."""
    tries = 60 if restarted else 1
    for i in range(tries):
        try:
            return ThreadingHTTPServer(('127.0.0.1', PORT), H)
        except OSError:
            if i == tries - 1:
                raise
            time.sleep(0.25)


def main():
    restarted = os.environ.pop('KS_RESTART', '') == '1'
    try:
        srv = _bind_main(restarted)
    except OSError:
        old = _old_server_version()
        if old and old != VERSION and _kill_old_server():
            print('Ukoncena stara verze serveru (%s), spoustim %s.' % (old, VERSION))
            try:
                srv = ThreadingHTTPServer(('127.0.0.1', PORT), H)
            except OSError:
                srv = None
        else:
            srv = None
        if srv is None:
            if old and old != VERSION:
                print('Na portu %d bezi STARA verze appky (%s). Zavri jeji okno (terminal) a spust appku znovu.' % (PORT, old))
            else:
                print('Port %d je obsazeny - appka asi uz bezi. Oteviram prohlizec.' % PORT)
            webbrowser.open('http://127.0.0.1:%d/' % PORT)
            return
    _main['srv'] = srv
    url = 'http://127.0.0.1:%d/' % PORT
    if _sync_cfg().get('token'):
        sync_start()
    print('Krypto sprava bezi na ' + url)
    print('Data: ' + STATE)
    print('Okno nezaviraj, dokud appku pouzivas. Ukonceni: Ctrl+C nebo zavri okno.')
    if not restarted:  # po aktualizaci je stranka uz otevrena a sama se obnovi
        threading.Timer(0.8, lambda: webbrowser.open(url)).start()
    try:
        denni_zaloha()
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
    if _main.get('restarting'):
        time.sleep(30)  # restart_later() proces ukonci sam


if __name__ == '__main__':
    main()
