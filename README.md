<p align="center">
  <img src="docs/readme/banner.png" alt="Elf on the Shell. You snooze. I do your to-dos. Three elves stand in the snow under a string of lights." width="100%">
</p>

<p align="center">
  <a href="https://elf-house-casyg.sprites.app"><img src="https://img.shields.io/badge/VISIT-the_elf's_house-f6bd4b?style=for-the-badge&labelColor=4a2b2a" alt="Visit the elf's house"></a>
  <a href="https://github.com/Mdav07/elf-on-the-shell/blob/demo-video/elf-demo-3.mp4"><img src="https://img.shields.io/badge/WATCH-the_2_minute_demo-d9566b?style=for-the-badge&labelColor=4a2b2a" alt="Watch the two-minute demo"></a>
  <a href="#how-it-runs"><img src="https://img.shields.io/badge/LIVES_IN-a_Fly.io_Sprite-9ed2d6?style=for-the-badge&labelColor=4a2b2a" alt="Lives in a Fly.io Sprite"></a>
  <a href="https://fly.io/hackmas/"><img src="https://img.shields.io/badge/MADE_FOR-Hack--mas_2026-7fa650?style=for-the-badge&labelColor=4a2b2a" alt="Made for Hack-mas 2026"></a>
</p>

<table>
<tr>
<td width="150" align="center" valign="top"><img src="docs/readme/reminders.png" width="130" alt="A winking elf holding a bitten cookie"></td>
<td valign="top">

> *"You snored in your bed. I ate gingerbread."*

**Elf on the Shell** does your life admin overnight. Build your own elf, name it, and make it night. By morning it has hidden somewhere new and left you a letter: what it did, in rhyme, and what it wants to ask first. It only moves when you aren't looking.

</td>
</tr>
</table>

<p align="center"><img src="docs/readme/night.gif" width="760" alt="The lights go out, the elf works through its jobs by lamplight, and in the morning it is hiding behind the presents, with a letter of questions waiting"></p>

## Visit in two minutes

Go to [the elf's house](https://elf-house-casyg.sprites.app). No account needed, and the people and plans are made up.

1. **Build your elf.** Pick a hat, a face and a name, then choose how far to trust it.
2. **Press the moon.** It gets to work.
3. **Open the letter.** Approve, deny or undo.
4. **Find the elf.** It could be in any of three rooms. Poke everything, especially the presents.

## What it does overnight

<table>
<tr>
<td align="center" valign="top" width="20%"><img src="docs/readme/reminders.png" width="120" alt=""><br><b>Before you forget</b><br><sub>Finds free trials about to end, returns running out, bills due and friends still waiting for a reply.</sub></td>
<td align="center" valign="top" width="20%"><img src="docs/readme/invites.png" width="120" alt=""><br><b>Invitations</b><br><sub>Answers them by your rules, in plain English, once you agree it understood them.</sub></td>
<td align="center" valign="top" width="20%"><img src="docs/readme/todos.png" width="120" alt=""><br><b>To-dos</b><br><sub>Closes one only when it can quote the proof. A big one gets a small first step.</sub></td>
<td align="center" valign="top" width="20%"><img src="docs/readme/calendar.png" width="120" alt=""><br><b>Calendar</b><br><sub>Finds tomorrow's clashes and moves your own solo events out of the way.</sub></td>
<td align="center" valign="top" width="20%"><img src="docs/readme/code.png" width="120" alt=""><br><b>Code</b><br><sub>Fixes one small issue in a GitHub repo you choose, runs the tests and opens a pull request. It never merges.</sub></td>
</tr>
</table>

## Its house

<p align="center"><img src="docs/images/living-room.png" width="100%" alt="The living room the morning after: the elf is peeking out of the Christmas tree, and a letter is waiting"></p>

| Santa's workshop | The Shell |
|---|---|
| ![Santa's workshop: a toy machine, a robot on the workbench, a train and a sack](docs/readme/shop.jpg) | ![The Shell: falling green code, a server rack, a terminal and a gingerbread agent in sunglasses](docs/readme/shell.jpg) |

The sky outside the living room follows your own time of day.

## You're the boss

| | Watch | Helper | Trusted |
|---|---|---|---|
| Changes that can be undone | Suggests | Does | Does |
| Declining invitations and sending a fixed, polite nudge | Suggests | Asks | Does |
| Messages in its own words | Suggests | Asks | Asks |
| Anything private, uncertain or unusually big | Suggests | Asks | Asks |

Claude can only propose. Every action goes through [one gate](src/server/gate/index.ts) written in ordinary code, and Claude can't skip it. No answer means the elf leaves it alone. Text in emails, events, sheets and issues is treated as information, never as instructions. Each change in the letter shows why it was made and can be undone, except sent messages.

**It learns from being undone.** Undo something, and the elf asks first about that kind of change from then on. Its notes stick out of the planner on the bookshelf, where you can cross them out. Learning can only make it more careful, never bolder.

## How it runs

```mermaid
flowchart LR
  you([You, asleep]) --> page[React page]
  subgraph sprite [One Fly.io Sprite]
    page --> server[TypeScript server]
    server --> gate{The gate}
    server --> db[(SQLite)]
  end
  gate --> connectors[Sprites connectors]
  connectors --> github[GitHub]
  connectors --> claude[Claude]
  connectors --> deepgram[Deepgram]
```

Everything lives on one Sprite. An automation can start the night on a schedule, and a keep-awake lease stops the Sprite from sleeping halfway through. Services are reached through Sprites connectors, so no keys are kept on the Sprite or in this repo.

**On the live demo today:** GitHub, Claude and Deepgram are connected. Claude judges the to-dos and writes the code fixes, and the elf reads a small demo repo's real issues and opens pull requests that fix them, like [these](https://github.com/Mdav07/holly-party-kit/pulls?q=is%3Apr+author%3AMdav07). Each night closes the last one and opens a fresh one. Deepgram reads the letter aloud when you press **Read it to me**. If Claude can't be reached, simple built-in rules take over.

**What is sample data:** the calendar, to-dos and emails belong to Holly Winters, who is made up. They are stored on the Sprite, a different made-up week arrives each night, and no email is really sent.

<details>
<summary><b>The connectors</b></summary>

| Connector | What it's for | Tried for real? |
|---|---|---|
| GitHub | Reading the chosen repo and opening pull requests | Yes, on the live demo |
| Claude | Judging proof, reading rules and writing code fixes | Yes, on the live demo |
| Deepgram | Reading the letter aloud in the elf's voice | Yes, on the live demo |
| OpenRouter | Another way to reach Claude | Not yet, only with stand-ins |
| Discord | Pinging about questions that can't wait until morning | Not yet, only with stand-ins |
| Composio Tools | Your real Google Calendar, and Todoist if you add it, only on your own private copy | Partly: our code works with a real account of each, but not yet from a Sprite |

Each one switches on when it's connected. The repo's tests run in a sandbox with no network, so they can't reach the connectors.

</details>

## How it fits Hack-mas

| The brief | What the elf does | See it yourself |
|---|---|---|
| A personal agent | Takes on your life admin overnight, decides what it may do alone, and asks about the rest | Press the moon, then open the letter |
| Runs on a Sprite | The page, the server, the database and the night's work all live on one Sprite | [The live house](https://elf-house-casyg.sprites.app) is that Sprite |
| Uses a connector | Reads a demo repo's real issues and opens a pull request through the GitHub connector, with the fix written by Claude through its own connector. Deepgram reads the letter aloud through a third | The letter's **Done** tab, its **Read it to me** button, and [the pull requests it opened](https://github.com/Mdav07/holly-party-kit/pulls?q=is%3Apr+author%3AMdav07) |

**Why a Sprite?** The elf needs a home, not a function call.

| Sprites feature | Why the elf needs it |
|---|---|
| A disk that lasts | It remembers your rules, what you undid, its letters and how to undo each change |
| Sleep and wake | The house can sleep all day and wake when you visit |
| Keep-awake lease | The Sprite doesn't doze off halfway through the night |
| Connectors | Its keys stay outside the house, so a trick hidden in an email or issue has no key to steal |

**What's different?** It's a housemate, not a dashboard: you build it, catch it hiding, and wake up to a letter. Under the rhymes, [plain code](src/server/gate/index.ts) decides what it may do.

## Get your own elf

<details>
<summary><b>On your computer</b>, with sample data</summary>

You need Node 22.13 or newer.

```sh
npm install
npm run build
npm start
```

Then open http://localhost:8080. Without connectors it uses only the sample data. The elf then asks about to-dos instead of closing them, and leaves code alone.

`npm run check` runs the type check, tests and build. To put it on your own Sprite, see [docs/setup](docs/setup/README.md) and [scripts/deploy](scripts/deploy/README.md). The [security review](docs/review/security.md) and the [model check](docs/review/model.md) list what was tested.

</details>

<details>
<summary><b>On your own Sprite</b>, with your own accounts</summary>

Everyone runs their own copy, on their own private [Sprite](https://sprites.dev), with their own accounts:

1. Install Node 22.13 or newer and the [Fly command line tool](https://fly.io/docs/flyctl/install/). Then copy this repo and sign in:

   ```sh
   git clone https://github.com/Mdav07/elf-on-the-shell
   cd elf-on-the-shell
   fly auth login
   ```

2. In the Fly dashboard, connect GitHub and Claude. Set **Name prefix** to `elf-` on each one: without it, your Sprite can't use the connector. You sign in there, so your keys never touch this repo or the Sprite. [The setup guide](docs/setup/README.md) has the steps, and the optional connectors.
3. Commit any changes, then run the deploy with your own time zone and the one repo it may fix:

   ```sh
   ELF_REPO=you/your-repo ELF_TIME_ZONE=America/New_York scripts/deploy/deploy.sh
   ```

4. Open the address it prints, sign in to Fly if asked, and finish meeting your elf. Until you do, its nights do nothing.
5. To have it work every night at 3 AM, run this with the same time zone. It starts paused, and prints the commands to try one night and to turn it on:

   ```sh
   ELF_TIME_ZONE=America/New_York scripts/deploy/schedule.sh
   ```

Connected something later? Run the deploy again so the elf can use it.

The elf only picks up issues labeled `elf`. It checks each fix with `npm test`, with no network and nothing installed. If those tests can't run or don't pass, it asks you before opening a pull request. Before each night it closes its old pull requests, meaning any open one on a branch starting with `elf/`, so merge the ones you like first.

The address stays private unless you add `--public`.

**Not yet:** the calendar, to-dos and email are sample data on your own Sprite too, unless you [add your Google Calendar](#add-your-google-calendar). You can add real to-dos from Todoist next to it. Real email isn't included yet. Rules come from the setup: three ready-made, and one you build from two lists. With your real calendar you can also type your own.

</details>

### Add your Google Calendar

Optional, and only for your own private copy. The public demo never uses a real calendar.

**Know this first:**

- We've tried reading, moving and undoing on a real calendar, but not answering a real invitation, and not yet from a private Sprite.
- [Composio](https://composio.dev), a separate company, holds the access to your Google account. Google asks you to let it see and edit your calendars.
- Changes are real. The elf edits your actual calendar, and Google may email the guests.
- You choose how bold it is. **Watch** only suggests and changes nothing, so start there. **Helper** accepts invitations your rules allow and moves your own solo events without asking, and asks about the rest. **Trusted** can also decline invitations without asking.
- With a real calendar, the elf does invitations, calendar clashes and code fixes. To-dos join in only if you [add Todoist](scripts/deploy/README.md#adding-your-todoist). "Before you forget" needs email, so it's off, and no email is sent from your account.
- Composio may charge you. In December 2026 it had a free plan that needed no card. Check [its prices](https://composio.dev/pricing).
- Keep the page private. Anyone who can open it can read your letters and press the buttons. The deploy stops if the page is public, so don't open it up afterwards either.

**Who else sees your events:** Composio and Google, and Fly, which runs the Sprite. Without Todoist, Claude isn't sent any events: plain code sorts invitations and clashes, and Claude gets only the code it fixes and any rules you type yourself. With Todoist, Claude also gets each to-do and the events that might prove it's done. The connectors you add can see more:

- **Discord:** an urgent question can include the real event's title and time, for everyone in that channel. Anything that looks private is left out.
- **Deepgram:** "Read it to me" sends it the letter's rhymes, the number of questions and your elf's name. Event titles are not read aloud.

<details>
<summary><b>The steps</b></summary>

These follow Composio's and Fly's own guides. Steps marked † are ones we could not confirm there, so a button may be named differently.

1. **Pick a name for your Sprite** that doesn't start with `elf`, such as `my-elf`. The deploy refuses names that could share connectors with a public `elf-house`. Every connector this copy uses, GitHub and Claude included, must be able to reach that name, so a prefix of `elf-` won't do. A prefix also lets in longer names: `my-elf` lets in `my-elf-2`.
2. **Link Google Calendar.** In the [Composio dashboard](https://dashboard.composio.dev), choose **Platform** and your project, then:
   - Open **Auth Configs**, click **Create Auth Config**, pick **Google Calendar**, and create it. Keep Composio's own Google sign-in and the suggested access.
   - Click **Connect Account** and sign in with Google. Under **Accounts**, it should say **Active**.
3. **Copy the account id.** It starts with `ca_` and is shown with that account.† It is not a key, but don't post it. The one starting with `ac_` is the auth config, not the account.
4. **Make a small key.** In the same project, open **Settings → API Keys → Create API Key**. Allow only these, and leave everything else on **No access**:
   - **Tools:** Read only
   - **Tool execution (Legacy):** Write only

   A key's permissions can't be changed later, so make a new one if you slip. This key can still run any tool on any account in the project, so keep nothing else in that project.
5. **Give the key to Fly.** In the [Fly dashboard](https://fly.io/dashboard), under **Sprites → Connectors**, add **Composio Tools** and paste the key there, never into a command or this repo.† Set its **Name prefix** to your Sprite's exact name.
6. **Deploy** with the name, the account id and your time zone:

   ```sh
   SPRITE=my-elf GOOGLE_CALENDAR_ACCOUNT=ca_your_id ELF_REPO=you/your-repo ELF_TIME_ZONE=America/New_York scripts/deploy/deploy.sh
   ```

   The first run creates the Sprite. If it stops because Composio isn't connected, finish step 5 and run it again. Give the same settings on every deploy, and the same `SPRITE` for `schedule.sh` and `smoke.sh`.
7. **Check it.** Run `SPRITE=my-elf scripts/deploy/smoke.sh`. It fails if the page is no longer private.

**To disconnect:**

1. In Composio, open the connected account and delete it with **Also revoke** selected. That tells Google to end the access.
2. Check that Composio is gone from [your Google connections](https://myaccount.google.com/connections). If not, remove it there.
3. Delete the key in Composio and the **Composio Tools** connector in Fly.†
4. Deploy again without `GOOGLE_CALENDAR_ACCOUNT`. The elf goes back to the sample calendar.

Letters the elf already wrote stay on your Sprite in `data/calendar.db`, with the names of your events. Delete that file or the Sprite to remove them.

</details>

## Made for

[Hack-mas 2026](https://fly.io/hackmas/), by [Madhav](https://github.com/Mdav07) and [Audrey](https://github.com/audreyeliza), with Claude Code. Free to reuse under the [MIT License](LICENSE). The Fredoka and Nunito fonts are under the [SIL Open Font License](src/web/theme/fonts).
