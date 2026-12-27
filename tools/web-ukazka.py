#!/usr/bin/env python3
"""Živá ukázka na webu (docs/demo): obnoví ji z aktuální appky (web/). Spustit před každým vydáním.

Ukázka jsou stejné soubory jako web/, jen místo serveru má ukazka.js a vymyšlené portfolio v ukazka.json.
Tyhle dva soubory zůstávají. S přepínačem --check jen vypíše, co je jiné, a nic nemění."""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WEB, DEMO = ROOT / 'web', ROOT / 'docs' / 'demo'
VLASTNI = {'ukazka.js', 'ukazka.json'}   # jen v ukázce
NE = {'logo.ico'}                        # na webu není potřeba


def stranka():
    s = (WEB / 'index.html').read_text(encoding='utf-8')
    for co, cim in (('<script src="core.js"></script>', '<script src="ukazka.js"></script>\n<script src="core.js"></script>'),
                    ('<title>Krypto správa</title>', '<title>Krypto správa – živá ukázka</title>\n<meta name="robots" content="noindex">')):
        if s.count(co) != 1:
            sys.exit(f'web/index.html: nenašel jsem právě jednou {co}')
        s = s.replace(co, cim)
    return s.encode('utf-8')


def main():
    nove = {p.relative_to(WEB).as_posix(): p.read_bytes() for p in WEB.rglob('*') if p.is_file() and p.name not in NE}
    nove['index.html'] = stranka()
    stare = {p.relative_to(DEMO).as_posix(): p.read_bytes() for p in DEMO.rglob('*') if p.is_file()} if DEMO.exists() else {}
    zmeny = sorted(f for f, b in nove.items() if stare.get(f) != b)
    navic = sorted(f for f in stare if f not in nove and f not in VLASTNI)
    for f in zmeny:
        print('jiné:', f)
    for f in navic:
        print('navíc:', f)
    if '--check' in sys.argv[1:]:
        sys.exit(1 if zmeny or navic else 0)
    for f in zmeny:
        (DEMO / f).parent.mkdir(parents=True, exist_ok=True)
        (DEMO / f).write_bytes(nove[f])
    for f in navic:
        (DEMO / f).unlink()
    for f in VLASTNI:
        if not (DEMO / f).exists():
            sys.exit(f'chybí docs/demo/{f}')
    print('Ukázka odpovídá appce.' if not zmeny and not navic else f'Obnoveno souborů: {len(zmeny)}, smazáno: {len(navic)}.')


if __name__ == '__main__':
    main()
