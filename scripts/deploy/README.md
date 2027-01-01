# Deploying and checking the house

For Madhav, who owns the accounts. Do [docs/setup](../../docs/setup/README.md) first. Never paste a key here or into a command: keys go only into the Fly dashboard. The calendar, to-dos, reminders and evidence use sample data.

1. **Deploy.** Commit first, then:

       ELF_REPO=owner/name DISCORD_CHANNEL_ID=123 scripts/deploy/deploy.sh

2. **Install the test sandbox.** Needed once per Sprite. Without it the elf never runs the repo's tests, and asks instead of opening a fix by itself:

       fly sprites exec -s elf-house -- sudo apt-get update
       fly sprites exec -s elf-house -- sudo apt-get install -y bubblewrap

   The sandbox has no network, so the repo's tests must run without installing packages.

3. **Check it.** This only reads. It prints states and status codes, never settings:

       scripts/deploy/smoke.sh

   `FAIL` needs fixing. `note` is something not set up yet, such as the nightly run.

4. **Schedule the night** with `scripts/deploy/schedule.sh`. It starts paused and prints the commands to try it and turn it on.
5. **Open it to everyone** by running step 1 again with `--public`, then repeat step 3.

Set `SPRITE` or `FLY_ORG` in front of any script to use another Sprite or organization.

## Going back to an earlier version

Every deploy stays on the Sprite in `/home/sprite/elf/releases/<commit>`, already built, so going back needs no new build. Don't do it during a night. The site is down for a few seconds.

These steps return to `6dc73d0`, the version before the party sheet was replaced. Its settings and database were saved in `data/before-9cf0558`, just before the next version went live. (`data/before-6dc73d0` is one step older and lacks the night that opened pull request #5.)

1. Stop the server:

       fly sprites services stop -s elf-house http

2. Keep the current data, then put the old version, settings and database back:

       fly sprites exec -s elf-house --no-port-forward -- bash -c 'set -e; cd /home/sprite/elf
         test -d releases/6dc73d0; test -f data/before-9cf0558/elf.db
         keep=data/before-rollback-$(date +%m%d-%H%M%S); mkdir "$keep"; cp elf.env "$keep"/; mv data/elf.db* "$keep"/
         cp data/before-9cf0558/elf.db data/elf.db; cp data/before-9cf0558/elf.env elf.env
         ln -sfn /home/sprite/elf/releases/6dc73d0 current; readlink current; ls "$keep"'

3. Start it and check it:

       fly sprites services start -s elf-house http
       scripts/deploy/smoke.sh

To undo the rollback, do the same with the folder that step 2 printed and the newer commit.

Connectors removed or added since then are not in the old settings. If one changed, check out the old commit and run `deploy.sh` instead.
