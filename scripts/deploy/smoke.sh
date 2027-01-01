#!/usr/bin/env bash
# Checks a deployed house without changing anything. Prints states and status codes only, never settings or answers.
# It wakes the Sprite if it is asleep. Exits 1 if something that should work doesn't.
# Settings, all optional: SPRITE, FLY_ORG
set -euo pipefail
FLY="$(command -v fly || echo "$HOME/.fly/bin/fly")"
SPRITE="${SPRITE:-elf-house}"
ORG=(${FLY_ORG:+-o "$FLY_ORG"})

FAILED=0
ok() { echo "ok    $*"; }
note() { echo "note  $*"; }
bad() { echo "FAIL  $*"; FAILED=1; }
# Prints one field of a JSON object from stdin, such as "automation.enabled".
field() { node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{console.log(process.argv[1].split(".").reduce((o,k)=>o?.[k],JSON.parse(s))??"")}catch{console.log("")}})' "$1"; }

"$FLY" auth whoami >/dev/null 2>&1 || { echo "Sign in first: $FLY auth login" >&2; exit 1; }
"$FLY" sprites info ${ORG[@]+"${ORG[@]}"} "$SPRITE" >/dev/null 2>&1 || { echo "There is no Sprite named $SPRITE" >&2; exit 1; }
ok "Sprite $SPRITE exists"

# From outside, the way a visitor sees it.
URL="$("$FLY" sprites url ${ORG[@]+"${ORG[@]}"} -s "$SPRITE" 2>/dev/null | grep -oE 'https://[^[:space:]]+' | head -1 || true)"
if [[ -z "$URL" ]]; then bad "no URL found"; else
  CODE="$(curl -sS -o /dev/null -m 90 -w '%{http_code}' -H 'accept: application/json' "${URL%/}/api/health" 2>/dev/null || true)"
  case "$CODE" in
    200) ok "the house answers at $URL" ;;
    302|401) note "the URL is private" ;;
    *) bad "the house answered ${CODE:-nothing} at $URL" ;;
  esac
fi

for name in github openrouter claude discord; do
  MATCH="$("$FLY" sprites connectors find ${ORG[@]+"${ORG[@]}"} -s "$SPRITE" --json "$name" 2>/dev/null | field match || true)"
  if [[ "$MATCH" == connected ]]; then ok "$name connector: connected"; else note "$name connector: ${MATCH:-unknown}"; fi
done

STATE="$("$FLY" sprites automations get ${ORG[@]+"${ORG[@]}"} -s "$SPRITE" night --json 2>/dev/null || true)"
if [[ -z "$STATE" ]]; then note "nightly run: not scheduled"; else
  note "nightly run: enabled=$(field automation.enabled <<<"$STATE") last exit code=$(field automation.last_exit_code <<<"$STATE")"
fi

# From inside, where the connectors work. Only GET requests, and only their status codes come back.
read -r -d '' INSIDE <<'REMOTE' || true
set -u
ENV_FILE=/home/sprite/elf/elf.env
[ -r "$ENV_FILE" ] || { echo "bad the settings file is missing"; exit 0; }
set -a; . "$ENV_FILE"; set +a
if [ -n "${GOOGLE_CALENDAR_ACCOUNT:-}" ]; then
  echo "calendar on"
  [ "${ELF_PRIVATE:-}" = 1 ] && [ -n "${COMPOSIO_GATEWAY_URL:-}" ] && echo "ok the real calendar is set up" || echo "bad the real calendar is only half set up: deploy again"
fi
[ -f "${DB_PATH:-/none}" ] && echo "ok the database exists" || echo "bad the database is missing"
check() { # name, address, extra curl options
  local name="$1" url="$2"; shift 2
  code=$(curl -sS -o /dev/null -m 20 -w "%{http_code}" "$@" "$url" 2>/dev/null)
  [ "$code" = 200 ] && echo "ok $name answers through the gateway" || echo "bad $name answered ${code:-nothing}"
}
if [ -n "${GITHUB_GATEWAY_URL:-}" ]; then
  if [ -n "${ELF_REPO:-}" ]; then check "the GitHub repo" "$GITHUB_GATEWAY_URL/repos/$ELF_REPO"
  else echo "note GitHub is connected but no repo is chosen: deploy with ELF_REPO"; fi
fi
if [ -n "${OPENROUTER_GATEWAY_URL:-}" ]; then
  # Claude goes through OpenRouter. Its key page needs a working credential and costs nothing.
  code=404
  for prefix in /v1 "" /api/v1; do
    [ "$code" = 404 ] && code=$(curl -sS -o /dev/null -m 20 -w "%{http_code}" "$OPENROUTER_GATEWAY_URL$prefix/key" 2>/dev/null)
  done
  [ "$code" = 200 ] && echo "ok OpenRouter answers through the gateway" || echo "bad OpenRouter answered ${code:-nothing}"
fi
[ -n "${OPENROUTER_GATEWAY_URL:-}" ] || [ -z "${CLAUDE_GATEWAY_URL:-}" ] || check Claude "$CLAUDE_GATEWAY_URL/v1/models" -H "anthropic-version: 2023-06-01"
[ -z "${DISCORD_GATEWAY_URL:-}" ] || check "the Discord channel" "$DISCORD_GATEWAY_URL/channels/${DISCORD_CHANNEL_ID:-}"
# The repo's tests must not be able to reach the gateway.
box() { bwrap --unshare-all --unshare-user --die-with-parent --ro-bind / / --dev /dev "$@" 2>/dev/null; }
if ! command -v bwrap >/dev/null; then echo "bad the test sandbox is missing: install bubblewrap"
elif ! box true; then echo "bad the test sandbox does not start"
elif box curl -s -o /dev/null -m 5 http://sprite.internal/v1/gateway/list; then echo "bad the test sandbox can reach the gateway"
else echo "ok the test sandbox starts and cannot reach the gateway"; fi
REMOTE

RESULTS="$("$FLY" sprites exec ${ORG[@]+"${ORG[@]}"} -s "$SPRITE" --no-port-forward --timeout 3m -- bash -lc "$INSIDE" </dev/null 2>/dev/null || true)"
[[ -n "$RESULTS" ]] || bad "could not run checks inside the Sprite"
while read -r kind text; do
  case "$kind" in ok) ok "$text" ;; note) note "$text" ;; bad) bad "$text" ;;
    calendar) case "${CODE:-}" in 302|401) ok "the page with your real calendar is private" ;; *) bad "your real calendar is on, and the page is not clearly private: fly sprites config update $SPRITE --url-auth sprite" ;; esac ;;
  esac
done <<<"$RESULTS"

if [[ $FAILED == 0 ]]; then echo "Everything checked is working."; else echo "Some checks failed." >&2; exit 1; fi
