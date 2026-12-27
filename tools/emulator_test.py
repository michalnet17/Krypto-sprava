"""Zkouška Android appky v emulátoru: upozornění na cenu a časový test, widget, zámek.
Jen smyšlená data. Spouští .github/workflows/emulator.yml: python3 tools/emulator_test.py <apk> <složka na snímky>"""
import base64, datetime, io, json, os, re, subprocess, sys, time, urllib.request
import websocket
from PIL import Image

APK, OUT, PKG = sys.argv[1], sys.argv[2], 'cz.adadane.app'
os.makedirs(OUT, exist_ok=True)
bad, shots = [], 0


def adb(*a, raw=False, t=90):
    r = subprocess.run(['adb', *a], capture_output=True, timeout=t)
    return r.stdout if raw else (r.stdout + r.stderr).decode('utf-8', 'replace').strip()


sh = lambda *a, **k: adb('shell', *a, **k)
API = 0


def shot(name):
    global shots
    shots += 1
    png = adb('exec-out', 'screencap', '-p', raw=True)
    open(f'{OUT}/{shots:02d}-{name}.png', 'wb').write(png)
    try:   # zmenšený snímek i do výpisu, aby šel prohlédnout bez stahování příloh
        im = Image.open(io.BytesIO(png)).convert('RGB')
        b = io.BytesIO()
        im.resize((420, im.height * 420 // im.width)).save(b, 'JPEG', quality=55)
        s = base64.b64encode(b.getvalue()).decode()
        for i in range(0, len(s), 6000):
            print(f'SNIMEK {shots:02d}-{name} {s[i:i + 6000]}', flush=True)
    except Exception as e:
        print('snímek se nepovedl', name, e)


def check(name, ok, info=''):
    print(('OK    ' if ok else 'CHYBA ') + name + (f'  [{str(info)[:300]}]' if info != '' else ''), flush=True)
    if not ok:
        bad.append(name)


def private(path):
    return sh('run-as', PKG, 'cat', path)


def put(path, text):
    open('/tmp/x', 'w', encoding='utf-8').write(text)
    adb('push', '/tmp/x', '/data/local/tmp/x')
    sh('chmod', '644', '/data/local/tmp/x')
    sh('run-as', PKG, 'cp', '/data/local/tmp/x', path)


def js(code, t=20):
    """spustí JavaScript v appce (WebView přes DevTools)"""
    end = time.time() + t
    while True:
        try:
            pid = sh('pidof', PKG).split()[0]
            adb('forward', 'tcp:9222', f'localabstract:webview_devtools_remote_{pid}')
            p = [x for x in json.load(urllib.request.urlopen('http://127.0.0.1:9222/json', timeout=5)) if 'index.html' in x['url']][0]
            w = websocket.create_connection(p['webSocketDebuggerUrl'], timeout=10, suppress_origin=True)
            w.send(json.dumps({'id': 1, 'method': 'Runtime.evaluate', 'params': {'expression': code, 'returnByValue': True, 'awaitPromise': True}}))
            while True:
                m = json.loads(w.recv())
                if m.get('id') == 1:
                    break
            w.close()
            if 'exceptionDetails' in m['result']:
                return 'JS CHYBA ' + str(m['result']['exceptionDetails'].get('exception', {}).get('description'))
            return m['result']['result'].get('value')
        except Exception as e:
            if time.time() > end:
                return f'nejde se připojit: {e}'
            time.sleep(1)


def ui():
    sh('uiautomator', 'dump', '/sdcard/u.xml')
    return adb('exec-out', 'cat', '/sdcard/u.xml')


def tap_text(rx, t=12):
    """ťukne na prvek s textem (systémová okna)"""
    end = time.time() + t
    while time.time() < end:
        hit = []
        for m in re.finditer(r'<node [^>]*>', ui()):
            n = m.group(0)
            txt = re.search(r' text="([^"]*)"', n).group(1) or re.search(r'content-desc="([^"]*)"', n).group(1)
            if re.search(rx, txt, re.I):
                hit.append(('clickable="true"' in n, txt, [int(x) for x in re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', n).groups()]))
        if hit:   # nadpis okna mívá stejný text jako tlačítko → přednost má to, na co jde kliknout
            c, txt, (x0, y0, x1, y1) = sorted(hit, key=lambda h: h[0])[-1]
            sh('input', 'tap', str((x0 + x1) // 2), str((y0 + y1) // 2))
            return txt
        time.sleep(1)
    return None


def start(wait=6):
    sh('am', 'start', '-W', '-n', f'{PKG}/.MainActivity')
    time.sleep(wait)


def notes():
    d = sh('dumpsys', 'notification', '--noredact')
    d = d.split('Notification List:')[-1].split('mArchive')[0]
    out = []
    for part in d.split('NotificationRecord(')[1:]:
        if f'pkg={PKG}' in part[:200]:
            f = lambda k: (re.search(rf'android\.{k}=\w+ \((.*?)\)\n', part, re.S) or [None, ''])[1]
            out.append((f('title'), f('text')))
    return out


def pin():
    time.sleep(2)
    sh('input', 'text', '1234')
    sh('input', 'keyevent', '66')
    time.sleep(2.5)


def state():
    now = datetime.datetime.now()
    ms = lambda y, m, d: int(datetime.datetime(y, m, d, 12).timestamp() * 1000)
    days = [(now - datetime.timedelta(days=i)).strftime('%Y-%m-%d') for i in range(900)]
    ev = [('buy', ms(2021, 3, 5), 3000, 60000), ('buy', ms(now.year - 1, 5, 5), 1000, 16000), ('buy', ms(now.year, 2, 2), 500, 4500), ('withdraw', ms(now.year, 2, 3), 1e-06, 0), ('deposit', ms(now.year, 2, 4), 1e-06, 0)]
    E = [dict(date=t, kind=k, ada=a, note='', quoteCur='CZK', quoteAmt=c, source='Coinmate', file='ukazka.csv', row=i) for i, (k, t, a, c) in enumerate(ev)]
    return {'imports': [{'fileName': 'ukazka.csv', 'format': 'coinmate', 'source': 'Coinmate', 'events': E, 'skipped': 0, 'notes': [], 'coin': 'ADA', 'importedAt': 0}],
            'prices': {'ada_usd': {d: 0.4 for d in days}, 'cnb': {'USD': {d: 21.0 for d in days}, 'EUR': {d: 24.5 for d in days}}, 'coins': {}},
            'settings': {'updateCheck': False, 'priceTiles': ['ADA', 'BTC', 'SOL'], 'alerts': {'test': True, 'price': [
                {'id': 'splni', 'sym': 'ADA', 'dir': 'up', 'val': 0.5, 'cur': 'CZK'}, {'id': 'nesplni', 'sym': 'BTC', 'dir': 'down', 'val': 5, 'cur': 'CZK'}]}},
            'lastSync': int(now.timestamp() * 1000)}


API = int(sh('getprop', 'ro.build.version.sdk'))
print('Android API', API, '| WebView', re.findall(r'versionName=(\S+)', sh('dumpsys', 'package', 'com.google.android.webview'))[:1], flush=True)
print(adb('install', '-r', APK, t=240))
sh('settings', 'put', 'system', 'screen_off_timeout', '1800000')
sh('svc', 'power', 'stayon', 'true')
sh('input', 'keyevent', '82')
adb('logcat', '-c')

# --- první spuštění a data
start(8)
sh('am', 'force-stop', PKG)
put('files/state.json', json.dumps(state()))
start(9)
shot('prehled')
check('appka se načetla', 'ADA' in str(js("document.querySelector('#view').innerText")), js("document.querySelector('#status').innerText"))
time.sleep(3)
w = private('files/hlidac.json')
try:
    W = json.loads(w)
except Exception:
    W = {}
check('data pro hlídání se uložila', [c['sym'] for c in W.get('coins', [])] != [], w[:260])
check('v datech nejsou adresy', not re.search(r'stake1|addr1|0x[0-9a-f]{40}', w))
check('kontrola na pozadí je naplánovaná', f'{PKG}/.Hlidac' in sh('dumpsys', 'jobscheduler'))

# --- upozornění: bez povolení nic nepřijde a nic se neodškrtne
if API >= 33:
    sh('cmd', 'jobscheduler', 'run', '-f', PKG, '71')
    time.sleep(10)
    check('bez povolení: žádné upozornění a pořád se hlídá', not notes() and 'splni&quot;:' not in private('shared_prefs/hlidac.xml'), notes())
    js("document.querySelector('#tabs [data-tab=nastaveni]').click()")
    time.sleep(1.5)
    shot('nastaveni')
    check('appka hlásí chybějící povolení', js("!!document.querySelector('#alPerm')") is True, js("AndroidBridge.phoneInfo()+' | '+document.querySelector('#view').innerText.replace(/\\s+/g,' ').slice(0,300)"))
    js("document.querySelector('#alPerm').click()")
    time.sleep(2)
    shot('dotaz-na-povoleni')
    print('   ťuk:', tap_text(r'^(Allow|Povolit)$'))
    time.sleep(2)
    check('po povolení varování zmizí', js("!!document.querySelector('#alPerm')") is False)
sh('am', 'force-stop', PKG) if False else sh('input', 'keyevent', 'KEYCODE_HOME')
time.sleep(2)
W = json.loads(private('files/hlidac.json'))
W['test'] = [{'id': 'ADA:dnes', 'day': datetime.date.today().isoformat(), 'title': 'ADA: další mince jsou přes 3 roky', 'text': '1 000,00 ADA (teď asi 8 400 Kč) – prodej je teď bez daně.'},
             {'id': 'ADA:zitra', 'day': (datetime.date.today() + datetime.timedelta(days=2)).isoformat(), 'title': 'ZÍTRA', 'text': 'nemá přijít'}]
put('files/hlidac.json', json.dumps(W))
adb('root')
time.sleep(3)
adb('wait-for-device')
sh('settings', 'put', 'global', 'auto_time', '0')
sh('date', datetime.datetime.now().strftime('%m%d') + '1200' + datetime.datetime.now().strftime('%Y') + '.00')   # poledne (v noci se časový test neozývá)
sh('cmd', 'jobscheduler', 'run', '-f', PKG, '71')
time.sleep(14)
n = notes()
print('   upozornění:', n, '| stav:', re.sub(r'\s+', ' ', private('shared_prefs/hlidac.xml'))[:700])
check('cena nad limitem cinkla', any('ADA nad' in a and 'Kč' in b for a, b in n))
check('nesplněná cena mlčí', not any('BTC' in a for a, b in n))
check('časový test cinkl', any('přes 3 roky' in a for a, b in n))
check('zítřejší den mlčí', not any('ZÍTRA' in a for a, b in n))
sh('cmd', 'statusbar', 'expand-notifications')
time.sleep(2)
shot('upozorneni')
sh('cmd', 'statusbar', 'collapse')
sh('service', 'call', 'notification', '1')
sh('cmd', 'jobscheduler', 'run', '-f', PKG, '71')
time.sleep(10)
check('podruhé už necinká', len(notes()) <= len(n), notes())
start(5)
js("document.querySelector('#tabs [data-tab=nastaveni]').click()")
time.sleep(1.5)
check('v appce je „upozorněno“', 'upozorněno' in str(js("document.querySelector('#alertCard').innerText")), js("document.querySelector('#alertCard').innerText.replace(/\\s+/g,' ').slice(0,220)"))
shot('po-upozorneni')

# --- widget
js("document.querySelector('#phPin').click()")
time.sleep(3)
shot('pridani-widgetu')
print('   ťuk:', tap_text(r'^(Add automatically|Add to home screen|Add|Přidat.*)$'))
time.sleep(3)
sh('input', 'keyevent', 'KEYCODE_HOME')
time.sleep(3)
u = ui()
shot('widget')
txt = [t for t in re.findall(r' text="([^"]+)"', u)]
print('   plocha:', txt)
check('widget je na ploše a ukazuje hodnotu', any(re.search(r'\d.*Kč', t) for t in txt), txt)
print('   ťuk na obnovení:', tap_text(r'⟳'))
time.sleep(8)
txt2 = [t for t in re.findall(r' text="([^"]+)"', ui())]
check('po obnovení ukazuje čas a čísla', any('⟳' in t for t in txt2) and any('Kč' in t for t in txt2), txt2)
shot('widget-obnoveny')
start(4)
js("document.querySelector('#btnEye').click()")
time.sleep(3)
sh('input', 'keyevent', 'KEYCODE_HOME')
time.sleep(2)
txt = [t for t in re.findall(r' text="([^"]+)"', ui())]
check('oko skryje hodnotu i ve widgetu', '••••••' in txt, txt)
shot('widget-skryty')
start(3)
js("document.querySelector('#btnEye').click()")
time.sleep(1)
js("document.querySelector('#btnTheme').click()")
time.sleep(3)
sh('input', 'keyevent', 'KEYCODE_HOME')
time.sleep(2)
shot('widget-svetly')
check('widget se po odkrytí zase ukáže', any('Kč' in t for t in re.findall(r' text="([^"]+)"', ui())))
start(3)
js("document.querySelector('#btnTheme').click()")

# --- zámek appky
print('   PIN:', sh('locksettings', 'set-pin', '1234'))
start(3)
js("document.querySelector('#tabs [data-tab=nastaveni]').click()")
time.sleep(1.5)
js("document.querySelector('#phLock').click()")
pin()
check('zámek se zapnul až po ověření', 'name="lock" value="true"' in private('shared_prefs/telefon.xml'), private('shared_prefs/telefon.xml')[-200:])
check('v Nastavení je zapnutý', js("document.querySelector('#phLock').checked") is True)
sh('am', 'force-stop', PKG)
start(5)
shot('zamceno-dotaz')
u = ui()
for _ in range(4):   # první Zpět může jen schovat klávesnici
    if 'je zamčená' in u:
        break
    sh('input', 'keyevent', 'KEYCODE_BACK')
    time.sleep(1.5)
    u = ui()
shot('zamceno')
check('po spuštění je zamčeno', 'Odemknout' in u and 'je zamčená' in u, re.findall(r' text="([^"]+)"', u))
check('pod zámkem nejsou vidět částky', 'Kč' not in u)
print('   ťuk:', tap_text(r'^Odemknout$'))
pin()
u = ui()
check('po PINu je odemčeno', 'je zamčená' not in u)
shot('odemceno')
sh('input', 'keyevent', 'KEYCODE_HOME')
time.sleep(20)
start(3)
check('po 20 s mimo appku se neptá', 'je zamčená' not in ui())
sh('input', 'keyevent', 'KEYCODE_HOME')
time.sleep(66)
start(4)
check('po minutě mimo appku se zamkne', 'Odemknout' in ui())
shot('zamceno-po-minute')
print('   zrušení PINu:', sh('locksettings', 'clear', '--old', '1234'))
sh('am', 'force-stop', PKG)
start(6)
check('telefon bez zámku obrazovky appku nezablokuje', 'je zamčená' not in ui(), js("document.querySelector('#status').innerText"))
shot('bez-zamku-telefonu')

log = adb('logcat', '-d')
open(f'{OUT}/logcat.txt', 'w', encoding='utf-8').write(log)
crash = [l for l in log.splitlines() if ('AndroidRuntime' in l and PKG in l) or 'ANR in ' + PKG in l]   # pády jiných programů (uiautomator) nevadí
check('žádný pád appky', not crash, crash[:4])
for l in [l for l in log.splitlines() if 'AndroidRuntime' in l and ' E ' in l][:30] if crash else []:
    print('   ', l[:300])
jsx = [l for l in log.splitlines() if 'chromium' in l and 'Uncaught' in l]
check('žádná chyba JavaScriptu', not jsx, jsx[:3])
print('\nCHYBY: ' + ', '.join(bad) if bad else '\nvše v pořádku')
sys.exit(1 if bad else 0)
