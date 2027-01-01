# Deploying and checking the house

For whoever owns the accounts. Do [docs/setup](../../docs/setup/README.md) first. Never paste a key here or into a command: keys go only into the Fly dashboard. The calendar, to-dos, reminders and evidence use sample data, unless you [use your own calendar](#using-your-own-google-calendar).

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

## Using your own Google Calendar

Only for a private copy of your own, never for the public `elf-house`.

1. Link Google Calendar in Composio, and copy the connected account id.
2. Pick a Sprite name that doesn't start with `elf`, such as `my-elf`.
3. In the Fly dashboard, add the **Composio Tools** connector with that exact name as its **Name prefix**. Your GitHub and Claude connectors need to reach this Sprite too.
4. Deploy, with the same `SPRITE` in front of `schedule.sh` and `smoke.sh` afterwards:

       SPRITE=my-elf GOOGLE_CALENDAR_ACCOUNT=ca_123 ELF_TIME_ZONE=America/New_York scripts/deploy/deploy.sh

   The first run creates the Sprite. If it then stops because Composio isn't connected, finish step 3 and run it again.

The deploy stops if the page is public or if it can't tell. Keep it private afterwards: anyone who can open the page can read your letters. `smoke.sh` fails if the page is no longer private.

The elf then looks only at invitations, tomorrow's clashes and your repo, if you connected one. It has no mailbox, and no to-do list unless you add Todoist below. Letters are kept in `data/calendar.db`, apart from the sample data in `data/elf.db`. Give `GOOGLE_CALENDAR_ACCOUNT` on every deploy: without it, the house goes back to sample data, and your letters stay in their own file.

### Adding your Todoist

Reading, finishing, reopening and renaming a to-do work with a real account, but it hasn't been tried from a Sprite yet. Link Todoist in the same Composio account, and add `TODOIST_ACCOUNT=ca_456` to the deploy command above. It works only next to your calendar, and like the calendar it's needed on every deploy.

The elf can then finish a to-do when a past calendar event proves it's done, and add a small first step to a big one's title. Both can be undone. It never adds or deletes a to-do, and it skips repeating ones, ones with open sub-tasks, and shared projects. To judge a to-do, it sends the title, notes and matching events to Claude.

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
