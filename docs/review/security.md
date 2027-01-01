# Security and privacy review

Reviewed December 31, 2026, against `main` at f025546 plus `t3-review-fixes` (ea8119c).
I read the code, sent hostile requests to a local server, and checked the Sprite read-only. Real connectors weren't set up yet.

**Updated December 31, 2026 (evening, Central)** for 9cf0558 plus the later fix that makes every bill ask first (bed4148), with the repo and the demo public and GitHub and Claude connected. I read the new server code and ran the app locally. Discord and OpenRouter have not been tested live. Deepgram was connected later that evening. The Google Calendar and Todoist code was then run against one real account of each, through Composio but not through a Sprite, changing only two test events and one test to-do.

**Result:** nothing found in the code or history that should be private. What is still open is under "Still to do".

## Fixed in this review

| Problem | Fix |
|---|---|
| Extra spaces or repeated lines in preset rules were saved as new entries each time, so a stranger could keep growing the database. | Rules are tidied before they are checked, read and saved. |
| Pages sent no browser security headers. | Added a content security policy, a ban on framing, and related headers. |
| The nightly limits could only be changed in code. | `ELF_NIGHTS_PER_DAY` and `ELF_REST_MINUTES` set them. A bad value stops the server. |
| The permission gate didn't check the repo, which chore was acting, the message template or missing evidence, and raw errors could reach the page. | Fixed on `main` in 7371836, with tests. |
| A file path containing `..` could reach another GitHub repo, or even another connector. | The connector refuses such paths (`t3-review-fixes`). The code-fixing part already did. |
| A night resumed after a crash reset the house, undoing work its note said was done. | It now keeps that work. |

## What I checked

- **Secrets and personal details:** a pattern scan of all branches' history found no keys, tokens, private addresses, phone numbers or home folder paths. Commits use GitHub no-reply addresses.
- **Dependencies:** `npm audit` reports no known problems.
- **Requests from strangers:** custom rule text, made-up rule readings, unknown trust levels, broken or oversized JSON, form posts from other sites, path tricks and a second night during the rest period were all refused.
- **Hostile text:** outside text is passed to Claude separately, marked as data. Code checks every answer: a to-do closes only if the quoted proof really is in the email. The page and `/sample` pages escape text.
- **GitHub:** the repo is checked in the gate, the chore and the connector. There is no merge function, and commits to the default branch are refused.
- **Email:** only listed addresses can receive it. In the sample house, mail is saved and never sent.
- **Links:** the morning letter opens only plain web addresses and our own sample pages. `javascript:` and disguised links stay as text.
- **Live Sprite:** public. The private file addresses I tried all return "not found". The folder it shares with the repo's tests holds only Node.
- **Discord:** posts go to one fixed channel and can't ping anyone.
- **Reminders:** found by plain code, not Claude, so an email can't talk the elf into anything. Odd sender names are left out. Bills and replies to people always wait for a yes.
- **Learning from undo:** it can only turn a yes into a question, never the other way around. Setup on the shared demo clears it.
- **Reading aloud:** the page can't choose the words, and the newest reading is saved, so replays cost nothing.
- **Repo tests:** they run with no network, no server settings and no view of the elf's files. If that sandbox is missing, nothing runs.

## Accepted for a shared demo

- **Anyone can change the trust level and rules, answer cards and undo things between nights.** This only affects sample data and the demo repo. A visitor could approve an oversized fix, which opens a pull request that the next demo night closes.
- **One person can use up the day's nights.** At 20 nights with 5-minute rests, that takes under two hours. Later visitors then see a labeled replay until midnight UTC. Limiting each visitor would need accounts or addresses, so the choices are a longer rest or a higher cap.

## Cost of demo nights

Opus 5.6 costs $4 per million input tokens and $20 per million output tokens. Sonnet 5.6 costs half that.

| | One night | 20 nights |
|---|---|---|
| One measured sample night on Opus 5.6 | about $0.05 | about $1 |
| Rough upper limit if every call retries at full length | $7 | $140 |

The measured night is one run, described in the [model check](model.md). It went through the Claude Code command line, not the live connector, and the code fix can cost more on a larger repo. The upper limit is an estimate. Check the first live night in the Claude Console, then set the cap from it. `CLAUDE_MODEL=claude-sonnet-5-6` halves the price, and the model check found its answers slightly more cautious.

## Still to do

1. Keep a spending limit on the Sprite: `fly sprites spend-limit set <sprite> <usd>`.
2. Keep a spending cap on the Claude account.
3. Use the demo repo for nothing else: each demo night closes every open pull request on an `elf/` branch. The GitHub connector uses Madhav's own account, so give it access to that repo only, if GitHub allows it.
4. Check the cost of a live night in the Claude Console.

Done: MIT license added, planning notes no longer tracked, and a live night opened [a real pull request](https://github.com/Mdav07/holly-party-kit/pull/5).
