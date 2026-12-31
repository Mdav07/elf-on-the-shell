#!/usr/bin/env bash
# Schedules the nightly run on the Sprite. It starts paused; rerunning replaces it and pauses it again.
# Settings, all optional: SPRITE, FLY_ORG, NIGHT_CRON, ELF_TIME_ZONE (use the same one as deploy.sh)
set -euo pipefail
FLY="$(command -v fly || echo "$HOME/.fly/bin/fly")"
SPRITE="${SPRITE:-elf-house}"
ORG=(${FLY_ORG:+-o "$FLY_ORG"})
"$FLY" sprites automations create ${ORG[@]+"${ORG[@]}"} -s "$SPRITE" night --paused \
  --cron "${NIGHT_CRON:-0 3 * * *}" --timezone "${ELF_TIME_ZONE:-America/Chicago}" \
  --timeout 45m --after sleep_if_woken --exec -- bash /home/sprite/elf/run.sh night
echo "Try it now:  fly sprites automations run -s $SPRITE night"
echo "Turn it on:  fly sprites automations resume -s $SPRITE night"
