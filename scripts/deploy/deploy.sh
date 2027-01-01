#!/usr/bin/env bash
# Deploys the current commit to the Sprite. Safe to rerun: the database is kept.
# Usage: scripts/deploy/deploy.sh [--public]
#   --public also opens the house URL to everyone. Without it, the URL stays as it is (private at first).
# Settings, all optional: SPRITE, FLY_ORG, DISCORD_CHANNEL_ID, MAIL_ALLOWED, CLAUDE_MODEL, OPENROUTER_MODEL, ELF_REPO (owner/name), ELF_TIME_ZONE,
#   ELF_NIGHTS_PER_DAY (20), ELF_REST_MINUTES (5)
# For your own Google Calendar: GOOGLE_CALENDAR_ACCOUNT (the Composio connected account id), with SPRITE set to a name of your own.
#   Then the page must be private, and --public is refused.
# For your own Todoist next to it: TODOIST_ACCOUNT (its Composio connected account id).
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"

FLY="$(command -v fly || echo "$HOME/.fly/bin/fly")"
SPRITE="${SPRITE:-elf-house}"
ORG=(${FLY_ORG:+-o "$FLY_ORG"})
PUBLIC=false
[[ "${1:-}" == "--public" ]] && PUBLIC=true

"$FLY" auth whoami >/dev/null 2>&1 || { echo "Sign in first: $FLY auth login" >&2; exit 1; }
[[ -z "$(git status --porcelain)" ]] || { echo "Commit your changes first: only committed files are deployed." >&2; exit 1; }

CALENDAR="${GOOGLE_CALENDAR_ACCOUNT:-}"
if [[ -n "${TODOIST_ACCOUNT:-}" && -z "$CALENDAR" ]]; then echo "Stopped: TODOIST_ACCOUNT works only together with GOOGLE_CALENDAR_ACCOUNT." >&2; exit 1; fi
# Anyone who can open the page can read the letters and press the buttons, so a real calendar needs a private page.
# Only the exact answer "sprite" means private. Anything else, including no answer, stops the deploy.
require_private() {
  [[ -n "$CALENDAR" ]] || return 0
  local auth
  auth="$("$FLY" sprites info ${ORG[@]+"${ORG[@]}"} "$SPRITE" --json 2>/dev/null \
    | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{console.log(JSON.parse(s).url_settings.auth??"")}catch{console.log("")}})')" || auth=""
  case "$auth" in
    sprite) ;;
    public) echo "Stopped: the page of $SPRITE is open to everyone, so it can't use your real calendar. Close it with: fly sprites config update $SPRITE --url-auth sprite" >&2; exit 1 ;;
    *) echo "Stopped: couldn't confirm that the page of $SPRITE is private, so your calendar was not connected." >&2; exit 1 ;;
  esac
}
if [[ -n "$CALENDAR" ]]; then
  if $PUBLIC; then echo "Stopped: a house with your real calendar can't be public. Leave out --public." >&2; exit 1; fi
  # Connectors are shared by name prefix, so a name that overlaps elf-house could give the public house your calendar.
  if [[ "$SPRITE" == elf-* || elf-house == "$SPRITE"* ]]; then
    echo "Stopped: choose another Sprite name for your real calendar, such as SPRITE=my-elf. Names like $SPRITE can share connectors with elf-house." >&2; exit 1
  fi
fi

on_sprite() { "$FLY" sprites exec ${ORG[@]+"${ORG[@]}"} -s "$SPRITE" --no-port-forward -- bash -lc "$1"; }

if ! "$FLY" sprites info ${ORG[@]+"${ORG[@]}"} "$SPRITE" >/dev/null 2>&1; then
  echo "Creating Sprite $SPRITE"
  "$FLY" sprites create ${ORG[@]+"${ORG[@]}"} --skip-console "$SPRITE"
fi
require_private

# Prints a connector's gateway address, or nothing if this Sprite can't use it.
gateway_url() {
  "$FLY" sprites connectors find ${ORG[@]+"${ORG[@]}"} -s "$SPRITE" --json "$1" \
    | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const r=JSON.parse(s),c=r.connector;console.log(r.match==="connected"&&c?.provider===process.argv[1]&&c.gateway_base_url||"")})' "$1"
}
if [[ -n "$CALENDAR" ]]; then
  COMPOSIO_URL="$(gateway_url composio)" || COMPOSIO_URL=""
  [[ -n "$COMPOSIO_URL" ]] || { echo "Stopped: $SPRITE can't use the Composio Tools connector yet. Add it in the Fly dashboard with the name prefix $SPRITE, then deploy again." >&2; exit 1; }
fi

on_sprite 'node -e "const [a,b]=process.versions.node.split(\".\").map(Number); process.exit(a>22||(a===22&&b>=13)?0:1)"' \
  || { echo "The Sprite needs Node 22.13 or newer." >&2; exit 1; }

# The sandbox for the demo repo's tests. Without it those tests refuse to run, and everything else still works.
on_sprite 'command -v bwrap >/dev/null || { sudo -n apt-get update -qq && sudo -n apt-get install -y -qq bubblewrap; }
  bwrap --unshare-user --ro-bind / / true' \
  || echo "Warning: the test sandbox (bubblewrap) doesn't work here, so the elf will ask before opening pull requests." >&2

COMMIT="$(git rev-parse --short HEAD)"
APP="/home/sprite/elf/releases/$COMMIT"
ARCHIVE="$(mktemp -d)/elf.tgz"
git archive --format=tar.gz -o "$ARCHIVE" HEAD
"$FLY" sprites file push ${ORG[@]+"${ORG[@]}"} -s "$SPRITE" "$ARCHIVE" /tmp/elf.tgz
echo "Building $COMMIT"
on_sprite "set -e; mkdir -p '$APP' /home/sprite/elf/data; tar -xzf /tmp/elf.tgz -C '$APP'; cd '$APP'; npm ci --no-audit --no-fund; npm run build"

# These URLs are not secrets: the gateway holds the credentials.
# The server and the nightly run read the same file, so they always use the same settings.
SETTINGS="$(dirname "$ARCHIVE")/elf.env"
setting() { printf '%s=%q\n' "$1" "$2" >> "$SETTINGS"; }
setting PORT 8080
# A real calendar gets its own database, so its letters never show up in a sample house, and sample letters never show up here.
if [[ -n "$CALENDAR" ]]; then setting DB_PATH /home/sprite/elf/data/calendar.db; else setting DB_PATH /home/sprite/elf/data/elf.db; fi
setting MAIL_ALLOWED "${MAIL_ALLOWED:-}"
setting CLAUDE_MODEL "${CLAUDE_MODEL:-}"
setting OPENROUTER_MODEL "${OPENROUTER_MODEL:-}"
setting ELF_REPO "${ELF_REPO:-}"
setting ELF_TIME_ZONE "${ELF_TIME_ZONE:-America/Chicago}"
setting ELF_NIGHTS_PER_DAY "${ELF_NIGHTS_PER_DAY:-}"
setting ELF_REST_MINUTES "${ELF_REST_MINUTES:-}"
setting ELF_ON_SPRITE 1
HOUSE_URL="$("$FLY" sprites url ${ORG[@]+"${ORG[@]}"} -s "$SPRITE" | grep -oE 'https://[^[:space:]]+' | head -1 || true)"
setting HOUSE_URL "$HOUSE_URL"
for pair in github:GITHUB openrouter:OPENROUTER claude:CLAUDE discord:DISCORD deepgram:DEEPGRAM; do
  name="${pair%%:*}"
  url="$("$FLY" sprites connectors find ${ORG[@]+"${ORG[@]}"} -s "$SPRITE" --json "$name" \
    | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const r=JSON.parse(s);console.log(r.match==="connected"&&r.connector?.gateway_base_url||"")})')" || url=""
  if [[ "$name" == discord && -n "$url" && -z "${DISCORD_CHANNEL_ID:-}" ]]; then
    echo "discord: connected, but DISCORD_CHANNEL_ID is not set, so it stays off"
  elif [[ -n "$url" ]]; then
    echo "$name: connected"
    setting "${pair##*:}_GATEWAY_URL" "$url"
    if [[ "$name" == discord ]]; then setting DISCORD_CHANNEL_ID "$DISCORD_CHANNEL_ID"; fi
  else
    echo "$name: not connected, sample version stays in use"
  fi
done

if [[ -n "$CALENDAR" ]]; then
  # The build takes a while, so check again right before the calendar is switched on.
  require_private
  setting COMPOSIO_GATEWAY_URL "$COMPOSIO_URL"
  setting GOOGLE_CALENDAR_ACCOUNT "$CALENDAR"
  setting ELF_PRIVATE 1
  echo "Google Calendar: on, and the page is private"
  if [[ -n "${TODOIST_ACCOUNT:-}" ]]; then setting TODOIST_ACCOUNT "$TODOIST_ACCOUNT"; echo "Todoist: on"; fi
fi

cat > "$(dirname "$ARCHIVE")/run.sh" <<'RUN'
#!/usr/bin/env bash
# Runs an npm script of the current release with the shared settings.
set -euo pipefail
set -a; . /home/sprite/elf/elf.env; set +a
cd /home/sprite/elf/current
exec npm run "$1"
RUN
"$FLY" sprites file push ${ORG[@]+"${ORG[@]}"} -s "$SPRITE" "$SETTINGS" "$(dirname "$ARCHIVE")/run.sh" /home/sprite/elf/
on_sprite "ln -sfn '$APP' /home/sprite/elf/current"
"$FLY" sprites services register ${ORG[@]+"${ORG[@]}"} -s "$SPRITE" http --port 8080 -- bash /home/sprite/elf/run.sh start
# On a redeploy the old version may still be running, and it would pass the health check below.
"$FLY" sprites services restart --yes ${ORG[@]+"${ORG[@]}"} -s "$SPRITE" http
# The restart is only requested above, so give the old version a moment to stop.
on_sprite 'sleep 3; for i in $(seq 30); do curl -fsS http://localhost:8080/api/health && exit 0; sleep 1; done; exit 1' \
  || { "$FLY" sprites services logs ${ORG[@]+"${ORG[@]}"} -s "$SPRITE" --no-tail http; echo "The server did not start." >&2; exit 1; }
echo
if $PUBLIC; then "$FLY" sprites config update ${ORG[@]+"${ORG[@]}"} "$SPRITE" --url-auth public; fi
"$FLY" sprites url ${ORG[@]+"${ORG[@]}"} -s "$SPRITE"
