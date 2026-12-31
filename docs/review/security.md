# Security and privacy review

Reviewed December 31, 2026, against `main` at f025546 plus `t3-review-fixes` (ea8119c).
I read the code, sent hostile requests to a local server, and checked the private Sprite read-only. Real GitHub, Claude and Discord connectors weren't set up yet, so they are not covered.

**Result:** nothing found in the code or history that should stop the repo from going public. Before the demo goes public, set a spending cap and do the checks under "Before going public".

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
- **Live Sprite:** private, and strangers are sent to a sign-in page. The folder it shares with the repo's tests holds only Node.
- **Discord:** posts go to one fixed channel and can't ping anyone.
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

## Before going public

1. Set a monthly spending cap on the Claude account. This is the only hard limit on cost.
2. Decide whether `.plans/` should be public. It holds the planning notes, with Madhav's and Audrey's first names, and no contact details.
3. Choose a license. Without one, others can read the code but have no clear right to reuse it.
4. Set a spending limit on the Sprite too; it has none now: `fly sprites spend-limit set elf-house <usd>`.
5. Use a GitHub account that can reach only the demo repo, and use that repo for nothing else: each demo night closes every pull request on an `elf/` branch.
6. Once the connectors are set up, run one real night and check its cost, its pull request and its Discord post.
7. Keep the Fly organization name out of posts, screenshots and the video. It contains Madhav's email address.
