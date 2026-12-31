# Elf on the Shell

Build your own elf, give it a name, and let it handle your life admin overnight. It lives in a [Fly.io Sprite](https://sprites.dev) and only moves when you aren't looking.

![The elf's living room the morning after: the elf is peeking out of the Christmas tree, and a letter with six questions is waiting](docs/images/living-room.png)

Pick an outfit, skin tone, hair and one extra, choose a name, and decide how much to trust it. Then press the moon to make it night. In the morning the elf is hiding somewhere new, with a letter signed in its name about what it did, and cards for anything it wants to ask first.

The house has three rooms: the living room, Santa's workshop and The Shell, which is made of falling code. Nearly everything in them can be clicked, the living room follows your own time of day, and the elf may be hiding in any of them.

## What it does overnight

- **Party sheet:** spots two people bringing the same dish, or nobody bringing a main, and writes a swap idea in its own column. It never edits what people wrote.
- **Invitations:** answers them by your rules, written in plain English. It shows how it understood your rules, and uses them only once you agree.
- **To-dos:** closes one only when it can quote the proof, such as the email you sent. A big one becomes a small first step.
- **Tomorrow's calendar:** finds clashes and moves your own solo events out of the way.
- **Code:** fixes one small issue labeled `elf` in one chosen GitHub repo, runs the tests and opens a pull request. It never merges.

## How much it may do

You pick how far to trust it:

| | Watch | Helper | Trusted |
|---|---|---|---|
| Changes that can be undone | Suggests | Does | Does |
| Declining invitations and sending a fixed, polite nudge | Suggests | Asks | Does |
| Messages in its own words | Suggests | Asks | Asks |
| Anything private, uncertain or unusually big | Suggests | Asks | Asks |

Claude can only propose. Every action goes through [one gate](src/server/gate/index.ts) written in ordinary code, and Claude can't skip it. No answer means the elf leaves it alone. Text in emails, events, sheets and issues is treated as information, never as instructions. Each change in the letter shows why it was made and can be undone, except sent messages.

## How it runs

One Sprite holds everything: a small TypeScript server, a React page and a SQLite database. A Sprites automation can start the night on a schedule, and a keep-awake lease stops the Sprite from sleeping halfway through. The database stays on the Sprite's disk, so a restart loses nothing.

The elf reaches other services through Sprites connectors, so no keys are kept on the Sprite or in this repo:

| Connector | What it's for |
|---|---|
| Claude, directly or through OpenRouter | Judging proof, reading rules, spotting look-alike dishes and writing code fixes |
| GitHub | Reading the chosen repo and opening pull requests |
| Discord | Pinging about questions that can't wait until morning |

Each one switches on when it's connected. The repo's tests run in a sandbox with no network, so they can't reach the connectors.

**On the live demo today:** GitHub is connected and really reads a small demo repo. Claude isn't answering there yet, so simple built-in rules make the decisions, and the elf reads code issues but doesn't write fixes.

**What is sample data:** the calendar, party sheet, to-dos and emails belong to Holly Winters, who is made up. They are stored on the Sprite, a different made-up week arrives each night, and no email is really sent.

## Try it on your computer

You need Node 22.13 or newer.

```sh
npm install
npm run build
npm start
```

Then open http://localhost:8080. Without connectors it uses only the sample data. The elf then asks about to-dos instead of closing them, and leaves code alone.

`npm run check` runs the type check, tests and build. To put it on your own Sprite, see [docs/setup](docs/setup/README.md) and [scripts/deploy](scripts/deploy/README.md). The [security review](docs/review/security.md) and the [model check](docs/review/model.md) list what was tested.

## Run your own elf

Everyone runs their own copy, on their own private [Sprite](https://sprites.dev), with their own accounts:

1. Install the Fly command line tool and sign in with `fly auth login`.
2. In the Fly dashboard, connect any of GitHub, Claude and Discord. You sign in there, so your keys never touch this repo or the Sprite. [The setup guide](docs/setup/README.md) has the steps.
3. Commit, then run the deploy with your own time zone and the one repo it may fix:

   ```sh
   ELF_REPO=you/your-repo ELF_TIME_ZONE=America/New_York scripts/deploy/deploy.sh
   ```

4. Run `scripts/deploy/schedule.sh` to have it work every night. It starts paused, so you can try one night first.

The elf only picks up issues labeled `elf`. Before each night it closes its old pull requests, meaning any open one on a branch starting with `elf/`, so merge the ones you like first.

The address stays private unless you add `--public`.

**Not yet:** the calendar, party sheet, to-dos and email are sample data for now, on your own Sprite too, and rules come from the four in the setup.

## Made for

[Hack-mas 2026](https://fly.io/hackmas/), by Madhav and Audrey, with Claude Code. Free to reuse under the [MIT License](LICENSE). The Fredoka and Nunito fonts are under the [SIL Open Font License](src/web/theme/fonts).
