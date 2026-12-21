#!/usr/bin/env bash
# Kontrola osobních dat: adresy všech běžných sítí, xpub/xprv, privátní klíče, state.json, exporty z burz.
# Povolené jsou jen donate adresy z donate.json a veřejné konstanty z tools/private-allow.txt.
# Nalezené údaje se vypisují zkráceně.
# Použití:
#   tools/check-private.sh            soubory v gitu (git ls-files)
#   tools/check-private.sh --staged   soubory připravené ke commitu (pro pre-commit hook)
#   tools/check-private.sh dist       obsah všech .zip a .apk v adresáři dist
set -uo pipefail
cd "$(dirname "$0")/.."

ALLOW=$( { grep -oE '(addr1|bc1)[0-9a-z]+' donate.json 2>/dev/null; grep -vE '^\s*(#|$)' tools/private-allow.txt 2>/dev/null; } | tr -d '\r' | sort -u)
B58='1-9A-HJ-NP-Za-km-z'
# 1) jednoznačné vzory:
#    bech32 adresy všech sítí (addr1, stake1, bc1, ltc1, cosmos1, osmo1 …), EVM 0x…,
#    rozšířené klíče xpub/ypub/zpub i xprv/yprv/zprv, privátní klíče PEM/PGP/OpenSSH
PAT="(^|[^0-9a-z])[a-z]{2,10}1[02-9ac-hj-np-z]{38,}|(^|[^0-9a-zA-Z])0x[0-9a-fA-F]{40}([^0-9a-zA-Z]|$)|[xyztuvXYZ](pub|prv)[$B58]{100,}|BEGIN [A-Z ]*PRIVATE KEY"
# 2) base58 adresy a klíče (SOL, BTC/LTC/DOGE starého typu, XRP, TRX, DOT, WIF klíče …):
#    25–60 znaků base58, aspoň 2 číslice, 2 velká a 2 malá písmena
B58PAT="(^|[^0-9A-Za-z])[$B58]{25,60}([^0-9A-Za-z]|$)"
BADNAME='(^|/)(data|exporty|files)/|(^|/)(state|sync)[^/]*\.json$|\.(csv|xlsx|xls|asc|gpg|pgp|jks|keystore|p12|pfx|pem|key)$|(^|/)id_(rsa|ed25519|ecdsa)|bitwarden|proton_recovery|seed|mnemonic|wallet\.dat'
# soubory, které spouští AI agenti / editory samy (útoky typu Shai-Hulud / „AI Hulud“) – v repu nemají co dělat
AGENTPAT='(^|/)\.(claude|gemini|cursor|windsurf|continue)/|(^|/)\.vscode/tasks\.json$|(^|/)\.mcp\.json$|(^|/)(CLAUDE|GEMINI|AGENTS)\.md$|^\.github/.*\.(js|mjs|cjs|ts)$'

found() { # vypíše podezřelé řetězce v souboru $1
  { grep -IoE "$PAT" "$1" 2>/dev/null
    grep -IoE "$B58PAT" "$1" 2>/dev/null | awk '{d=gsub(/[0-9]/,"&");u=gsub(/[A-Z]/,"&");l=gsub(/[a-z]/,"&"); if(d>=2&&u>=2&&l>=2)print}'
  } | sed -E 's/^[^0-9A-Za-z]+//; s/[^0-9A-Za-z]+$//' | sort -u | grep -vxF -f <(printf '%s\n' "$ALLOW") || true
}

scan() { # $1 = kořen, na vstupu seznam relativních cest
  local root=$1 bad=0 f hits
  while IFS= read -r f; do
    [ -n "$f" ] || continue
    case "$f" in tools/private-allow.txt) continue;; esac
    if printf '%s\n' "$f" | grep -qiE "$BADNAME"; then echo "ZAKÁZANÝ SOUBOR: $f"; bad=1; fi
    if printf '%s\n' "$f" | grep -qE "$AGENTPAT"; then echo "SOUBOR PRO AI AGENTA / EDITOR (možný útok): $f"; bad=1; fi
    case "$f" in .github/workflows/*.yml|.github/workflows/*.yaml)
      if [ -f "$root/$f" ]; then
        if grep -nE '\|\|[[:space:]]*true|deploy-pipeline-action|pipeline optimization' "$root/$f" >/dev/null; then echo "PODEZŘELÝ KROK ve $f: $(grep -nE '\|\|[[:space:]]*true|deploy-pipeline-action|pipeline optimization' "$root/$f" | head -3 | tr '\n' ' ')"; bad=1; fi
        if grep -nE '^[[:space:]-]*uses:[[:space:]]*[^ ]+@' "$root/$f" | grep -vE '@[0-9a-f]{40}([[:space:]]|$)' >/dev/null; then echo "AKCE NENÍ PŘIPNUTÁ NA SHA ve $f: $(grep -nE '^[[:space:]-]*uses:' "$root/$f" | grep -vE '@[0-9a-f]{40}' | head -3 | tr '\n' ' ')"; bad=1; fi
      fi;;
    esac
    [ -f "$root/$f" ] || continue
    hits=$(found "$root/$f")
    if [ -n "$hits" ]; then
      echo "OSOBNÍ ÚDAJ? $f: $(printf '%s\n' "$hits" | cut -c1-10 | sed 's/$/…/' | tr '\n' ' ')"; bad=1
    fi
  done
  return $bad
}

rc=0
if [ $# -eq 0 ]; then
  scan . < <(git ls-files) || rc=1
elif [ "$1" = "--staged" ]; then
  scan . < <(git diff --cached --name-only --diff-filter=ACMR) || rc=1
else
  n=0
  for a in "$1"/*.zip "$1"/*.apk; do
    [ -f "$a" ] || continue
    n=$((n+1)); t=$(mktemp -d)
    unzip -qq -o "$a" -d "$t"
    echo "== $(basename "$a")"
    scan "$t" < <(cd "$t" && find . -type f | sed 's|^\./||') || rc=1
    rm -rf "$t"
  done
  [ $n -gt 0 ] || { echo "CHYBA: v $1 není žádný .zip ani .apk" >&2; rc=1; }
fi

if [ $rc -ne 0 ]; then echo "CHYBA: nalezena možná osobní data nebo podezřelé soubory – zastaveno." >&2; else echo "Kontrola osobních dat: OK"; fi
exit $rc
