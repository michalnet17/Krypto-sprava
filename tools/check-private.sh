#!/usr/bin/env bash
# Kontrola osobních dat: adresy, xpub/ypub/zpub, state.json, exporty z burz, klíče.
# Povolené jsou jen donate adresy z donate.json. Nalezené údaje se vypisují zkráceně.
# Použití:
#   tools/check-private.sh            soubory v gitu (git ls-files)
#   tools/check-private.sh --staged   soubory připravené ke commitu (pro pre-commit hook)
#   tools/check-private.sh dist       obsah všech .zip a .apk v adresáři dist
set -uo pipefail
cd "$(dirname "$0")/.."

ALLOW=$(grep -oE '(addr1|bc1)[0-9a-z]+' donate.json 2>/dev/null | sort -u)
PAT='addr1[0-9a-z]{50,}|stake1[0-9a-z]{50,}|(bc1|ltc1|tb1)[0-9a-z]{38,}|[xyztuvXYZ]pub[1-9A-HJ-NP-Za-km-z]{100,}|(^|[^0-9a-zA-Z])0x[0-9a-fA-F]{40}([^0-9a-zA-Z]|$)'
BADNAME='(^|/)(data|exporty|files)/|(^|/)(state|sync)[^/]*\.json$|\.(csv|xlsx|xls|asc|gpg|pgp|jks|keystore|p12|pem|key)$|bitwarden|proton_recovery'

scan() { # $1 = kořen, na vstupu seznam relativních cest
  local root=$1 bad=0 f hits
  while IFS= read -r f; do
    [ -n "$f" ] || continue
    if printf '%s\n' "$f" | grep -qiE "$BADNAME"; then echo "ZAKÁZANÝ SOUBOR: $f"; bad=1; fi
    [ -f "$root/$f" ] || continue
    hits=$(grep -IoE "$PAT" "$root/$f" 2>/dev/null | sed -E 's/^[^0-9a-zA-Z]//; s/[^0-9a-zA-Z]$//' | sort -u \
           | grep -vxF -f <(printf '%s\n' "$ALLOW") || true)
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

if [ $rc -ne 0 ]; then echo "CHYBA: nalezena možná osobní data – zastaveno." >&2; else echo "Kontrola osobních dat: OK"; fi
exit $rc
