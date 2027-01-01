# Setup: steps that need the account owner

Do these in order. Never paste a key or token into chat, the repo or a terminal command: type it only into the page named in the step.

1. **Sign in to the Fly CLI.** Run `fly auth login` and approve it in the browser.
2. **Choose the Google route.** Fly has not enabled the Google Workspace connector for this account. The options are:
   - Sample calendar, sheet and to-dos stored on the Sprite. This is ready soonest.
   - Ask support@fly.io to enable the connector. It may not arrive before the deadline.
3. **Create a small demo repo on GitHub** for the elf to fix, with a few planted issues labeled `elf`.
   Prefer a separate GitHub account that can reach only that repo. The connector gets the permissions of whoever approves it. Our code refuses other repos, but a separate account limits the damage if that code is ever bypassed.
4. **Add the connectors** in the [Fly dashboard](https://fly.io/dashboard) under **Sprites → Connectors → Add connector**. For each one, set **Name prefix** to `elf-`. With no prefix and no labels, no Sprite can use it, not even the elf's. If you already deployed, deploy again afterwards.
   - **GitHub:** approve with the account from step 3.
   - **Claude:** link your Claude organization or enter an API key. Set a monthly spend cap if you link it.
   - **OpenRouter, instead of Claude:** turn on the one managed by Fly. It runs the same Claude model, needs no other account, and its use goes on your Fly bill, so set a spending limit. If both are connected, the elf uses OpenRouter. A Claude subscription can't be linked: the Claude connector needs API credit or an API key.
   - **Discord:** create a bot in the [Discord Developer Portal](https://discord.com/developers/applications), add it to a server you own with only View Channel and Send Messages, then enter its token in the Fly form.
   - **Deepgram, for the elf's voice:** paste a Deepgram API key into the Fly form. The letter then has a "Read it to me" button. Each version of a letter is paid for once, then replayed from the house.
5. **Copy the Discord channel ID.** In Discord, turn on Developer Mode, right-click the channel and choose Copy Channel ID. This is not a secret, so it is fine to share with the agents.
6. **Consider adding a card on Fly.** The account has $1 of credit. A card gives $5 of usage a month, but use beyond that is billed.

## Deploying

    DISCORD_CHANNEL_ID=123 MAIL_ALLOWED=ivy@example.com scripts/deploy/deploy.sh

This creates a Sprite named `elf-house` if needed, builds the current commit, and connects whatever is set up in step 4. The rest keeps using sample data. The URL stays private until you add `--public`.

To run the elf every night at 3 AM Central, after the first deploy:

    ELF_TIME_ZONE=America/Chicago scripts/deploy/schedule.sh

Use the same `ELF_TIME_ZONE` for both scripts; each falls back to Central time. Finish the elf's setup on the page first, because until then its nights do nothing.

It saves the schedule paused, so you can try one run before turning it on. The script prints both commands.

## Before submitting (due January 1, 11:59 PM Pacific)

1. Make the GitHub repo public.
2. Run the deploy with `--public` and open the link in a private window.
3. Post a short demo on X, Bluesky, LinkedIn or Reddit and tag @flydotio.
4. Send the [submission form](https://docs.google.com/forms/d/e/1FAIpQLSfyfa0GMCBakU0rt54H54aFKYaVroS7R0yL96fNtbItREuRxg/viewform).
