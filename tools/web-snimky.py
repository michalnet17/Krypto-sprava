#!/usr/bin/env python3
"""Obrázky na web (docs/img/*.webp) z živé ukázky docs/demo, tedy jen z vymyšlených dat.

    python3 tools/web-ukazka.py                 # nejdřív obnovit ukázku z web/
    python3 tools/web-snimky.py [složka]        # výchozí složka docs/img
Potřebuje: pip install playwright pillow a Google Chrome (cesta v CHROME). Ceny se nestahují, jsou tady dole."""
import asyncio
import functools
import http.server
import json
import os
import re
import sys
import threading
import urllib.parse
from pathlib import Path

from PIL import Image
from playwright.async_api import async_playwright

DOCS = Path(__file__).resolve().parent.parent / 'docs'
OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else DOCS / 'img'
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
PC = [('pc-prehled', 'ALL-prehled'), ('pc-graf', 'ALL-prehled-graf'), ('pc-test', 'ALL-casovy'), ('pc-kalkulacka', 'BTC-prehled-kalkulacka'), ('pc-dane', 'ADA-dane'), ('pc-staking', 'ADA-odmeny')]
MOBIL = [('m-prehled', 'ALL-prehled'), ('m-graf', 'ALL-prehled-graf'), ('m-test', 'ADA-prehled'), ('m-kalkulacka', 'BTC-prehled-kalkulacka')]
CENY = {'ADA': 0.1271, 'BTC': 49858, 'ETH': 1586, 'SOL': 60.5, 'NIGHT': 0.0391}   # USD
TEHDY = {'1h': .997, '1d': .986, '7d': 1.034}                                       # cena před 1 h, 24 h a 7 dny
JINAK = {'ADA': .992, 'BTC': 1.004, 'ETH': 1.0, 'SOL': .985, 'NIGHT': 1.02}         # ať se každá mince mění trochu jinak
SKRYT = "const s=document.createElement('style');s.textContent='.ukz{display:none!important}body{padding-bottom:0!important}::-webkit-scrollbar{display:none}';document.documentElement.appendChild(s)"


async def ceny(route):
    u, h = urllib.parse.unquote(route.request.url), {'access-control-allow-origin': '*'}
    if '/ticker' not in u:
        return await route.fulfill(json=[], headers=h)
    okno, par = re.search(r'windowSize=(\w+)', u), json.loads(re.search(r'symbols=(\[.*?\])', u)[1])
    await route.fulfill(headers=h, json=[
        {'symbol': p, 'openPrice' if okno else 'price': str(CENY[p[:-4]] * (TEHDY[okno[1]] * JINAK[p[:-4]] if okno else 1))} for p in par if p[:-4] in CENY])


async def main():
    class Tiche(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Tiche, directory=str(DOCS)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    adresa = f'http://127.0.0.1:{srv.server_port}/demo/index.html#'
    OUT.mkdir(parents=True, exist_ok=True)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox', '--lang=cs-CZ'], env={**os.environ, 'LANG': 'cs_CZ.UTF-8', 'LANGUAGE': 'cs'})
        for seznam, sirka, vyska, mobil in ((PC, 1360, 820, False), (MOBIL, 390, 760, True), ([('m-telefon', 'ALL-prehled')], 390, 774, True)):
            m = await b.new_page(viewport={'width': sirka, 'height': vyska}, device_scale_factor=2, is_mobile=mobil, has_touch=mobil, locale='cs-CZ')
            await m.route(re.compile(r'https://(data-api\.binance\.vision|api\.binance\.com|api\.coingecko\.com)/'), ceny)
            for jmeno, kam in seznam:
                await m.goto('about:blank')
                await m.goto(adresa + kam)
                await m.wait_for_timeout(2600)
                await m.evaluate(SKRYT)
                await m.wait_for_timeout(500)
                png = OUT / (jmeno + '.png')
                await m.screenshot(path=str(png))
                im = Image.open(png).convert('RGB')
                im.save(OUT / (jmeno + '.webp'), quality=82, method=6)
                png.unlink()
                print(jmeno, im.size)
            await m.close()
        await b.close()
    srv.shutdown()


asyncio.run(main())
