# Security and privacy review

Reviewed December 31, 2026. It covers the code on `main` at 32d1c43 plus the test runner on `t3-google-deploy` (2471e1d).
I read the code and sent hostile requests to a local server. The live Sprite, real connectors and real Claude calls were not available, so they are not covered.

**Result:** nothing found in the code or history that should stop the repo from going public. Before the demo goes public, set a spending cap and do the checks under "Before going public".

## Fixed in this review

| Problem | Fix |
|---|---|
| Extra spaces or repeated lines in preset rules were saved as new entries each time, so a stranger could keep growing the database. | Rules are tidied before they are checked, read and saved. |
| Pages sent no browser security headers. | Added a content security policy, a ban on framing, and related headers. |
| The nightly limits could only be changed in code. | `ELF_NIGHTS_PER_DAY` and `ELF_REST_MINUTES` set them. A bad value stops the server. |
| The permission gate didn't check the repo, which chore was acting, the message template or missing evidence, and raw errors could reach the page. | Fixed on `main` in 7371836, with tests. |

## What I checked

- **Secrets and personal details:** a pattern scan of all branches' history found no keys, tokens, private addresses, phone numbers or home folder paths. Commits use GitHub no-reply addresses.
- **Dependencies:** `npm audit` reports no known problems.
- **Requests from strangers:** custom rule text, made-up rule readings, unknown trust levels, broken or oversized JSON, form posts from other sites, path tricks and a second night during the rest period were all refused.
- **Hostile text:** outside text is passed to Claude separately, marked as data. Code checks every answer: a to-do closes only if the quoted proof really is in the email. The page and `/sample` pages escape text.
- **GitHub:** the repo is checked in the gate, the chore and the connector. There is no merge function, and commits to the default branch are refused.
- **Email:** only listed addresses can receive it. In the sample house, mail is saved and never sent.
- **Discord:** posts go to one fixed channel and can't ping anyone.
- **Repo tests:** they run with no network, no server settings and no view of the elf's files. If that sandbox is missing, nothing runs.

## Accepted for a shared demo

- **Anyone can change the trust level and rules, answer cards and undo things between nights.** This only affects sample data and the demo repo. A visitor could approve an oversized fix, which opens a pull request that the next demo night closes.
- **One person can use up the day's nights.** At 20 nights with 5-minute rests, that takes under two hours. Later visitors then see a labeled replay until midnight UTC. Limiting each visitor would need accounts or addresses, so the choices are a longer rest or a higher cap.

## Cost of demo nights

Opus 5.6 costs $4 per million input tokens and $20 per million output tokens. Sonnet 5.6 costs half that.

| | One night | 20 nights |
|---|---|---|
| Rough guess for a normal night on Opus 5.6 | $0.15 | $3 |
| Rough upper limit if every call retries at full length | $7 | $140 |

These are estimates, not measurements. Check the real cost of one night in the Claude Console, then set the cap from it. `CLAUDE_MODEL=claude-sonnet-5-6` halves the price, but test its answers first.

## Before going public

1. Set a monthly spending cap on the Claude account. This is the only hard limit on cost.
2. Decide whether `.plans/` should be public. It holds the planning notes, with Madhav's and Audrey's first names, and no contact details.
3. Choose a license. Without one, others can read the code but have no clear right to reuse it.
4. On the Sprite, confirm that `bwrap` works, and that `dirname $(dirname $(readlink -f $(which node)))` is not a home folder. The sandbox shares that folder with the repo's tests, so a home folder would expose the elf's files.
5. Use a GitHub account that can reach only the demo repo.
6. Recheck the finished morning note: links should open only `https://` or `/sample/` addresses.
