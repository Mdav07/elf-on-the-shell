# Deploying and checking the house

For Madhav, who owns the accounts. Do [docs/setup](../../docs/setup/README.md) first. Never paste a key here or into a command: keys go only into the Fly dashboard. The calendar, party sheet, to-dos and evidence use sample data.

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
