# Setting up your own accounts

For your own copy of the elf. Do these in order. Never paste a key or token into chat, the repo or a terminal command: type it only into the page named in the step.

1. **Sign in to the Fly CLI.** Run `fly auth login` and approve it in the browser.
2. **Choose the repo the elf may fix.** It reads only the issues labeled `elf`.
   Prefer a separate GitHub account that can reach only that repo. The connector gets the permissions of whoever approves it. Our code refuses other repos, but a separate account limits the damage if that code is ever bypassed.
3. **Add the connectors** in the [Fly dashboard](https://fly.io/dashboard) under **Sprites → Connectors → Add connector**. For each one, set **Name prefix** to `elf-`, or to your Sprite's own name if you set `SPRITE`. With no prefix and no labels, no Sprite can use it, not even the elf's. If you already deployed, deploy again afterwards.
   - **GitHub:** approve with the account from step 2.
   - **Claude:** link your Claude organization or enter an API key. Set a monthly spend cap if you link it.
   - **OpenRouter, instead of Claude:** turn on the one managed by Fly. It runs the same Claude model, needs no other account, and its use goes on your Fly bill, so set a spending limit. If both are connected, the elf uses OpenRouter. A Claude subscription can't be linked: the Claude connector needs API credit or an API key.
   - **Discord, optional:** create a bot in the [Discord Developer Portal](https://discord.com/developers/applications), add it to a server you own with only View Channel and Send Messages, then enter its token in the Fly form. You also need the channel ID: in Discord, turn on Developer Mode, right-click the channel and choose Copy Channel ID. It is not a secret.
   - **Deepgram, optional, for the elf's voice:** paste a Deepgram API key into the Fly form. The letter then has a "Read it to me" button. Each version of a letter is paid for once, then replayed from the house.
   - **Google Calendar, optional:** it goes through Composio and needs a private Sprite with its own name. Follow [Add your Google Calendar](../../README.md#add-your-google-calendar).

Fly, Claude, Composio and the others may charge you. Check their prices and set limits where you can.

## Deploying

    ELF_REPO=you/your-repo ELF_TIME_ZONE=America/New_York scripts/deploy/deploy.sh

Add `DISCORD_CHANNEL_ID=123` in front if you connected Discord. This creates a Sprite named `elf-house` if needed, or the name in `SPRITE`, builds the current commit, and connects whatever is set up in step 3. The rest keeps using sample data. The URL stays private until you add `--public`. Never do that on a copy with your real calendar.

To run the elf every night at 3 AM, after the first deploy:

    ELF_TIME_ZONE=America/New_York scripts/deploy/schedule.sh

Use the same `ELF_TIME_ZONE` and `SPRITE` for both scripts. Without them they use Central time and `elf-house`. Finish the elf's setup on the page first, because until then its nights do nothing.

It saves the schedule paused, so you can try one run before turning it on. The script prints both commands.
