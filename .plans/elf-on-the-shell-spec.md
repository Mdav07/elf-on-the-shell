# Elf on the Shell: spec

Status: draft from the interview with Madhav, 2026-12-31. Audrey has not reviewed it.
Items marked **(default)** were filled in by Claude, not chosen by Madhav. Change them freely.

## 1. Idea

A cute cartoon elf lives in a Fly.io Sprite. It moves only when you're not looking and does your chores overnight. In the morning you find its new hiding spot, a note about what it did, and cards for anything it needs permission to do.

The elf's personality is what ties the chores together: one character, one voice, one morning note.

**Target:** Hack-mas Grand Prize ($2,500). When design and engineering compete for time, a useful agent doing real work wins. The interface must still be very cute.

**Deadline:** Friday, January 1, 2027, 11:59 PM Pacific.

## 2. Who it is for

- People whose calendar, to-dos, signup sheets and small repo issues pile up **(default)**.
- Hack-mas judges, who should understand it from a public link within a minute **(default)**.

## 3. The five chores

All five are in scope at equal depth. The class-skipping chore (Error Budget) was dropped.

| Chore | Reads | Does | Asks when |
|---|---|---|---|
| **Potluck Load Balancer** | Signup sheet | Finds duplicate and missing dishes. Writes swap ideas in a separate suggestions column. Never edits people's entries. | A nudge would need anything beyond the fixed template |
| **The Bouncer** | Incoming events, plain-English rules | Admits or rejects events by your rules. Shows how it understood the rules before first using them. | Rules conflict or don't cover the event |
| **The Coroner** | To-dos, plus email, files and past events as evidence | Closes a to-do only with hard evidence it can link. Otherwise shrinks it to a small first step. | Evidence is partial |
| **Crash Test Dummy** | Tomorrow's calendar | The elf runs through the day and crashes into conflicts. Moves only your own solo events. | Anyone else is on the event; the card includes a suggested fix |
| **Repo Fixer** | One allow-listed GitHub repo | Takes a small issue labeled `elf`. If there is none, picks its own small fix (typo, broken link, failing test). Runs tests and opens one pull request. Never merges. | The fix is larger than expected or tests fail |

To-dos live in Google Tasks **(default)**, which the Google Workspace connector covers.

## 4. Trust and permissions

### Trust levels, picked during onboarding

| Level | Behavior |
|---|---|
| **Watch** | Only suggests. Changes nothing. |
| **Helper** | Does reversible actions. Asks about the rest. |
| **Trusted** | Also sends routine replies: declining events the rules reject, and potluck nudges from a fixed template. |

Helper is preselected **(default)**. The level can be changed later.

### Always ask, at every level

- **Deleting or merging:** any permanent deletion, any code merge.
- **Unusual cases:** low confidence, conflicting rules, an unknown sender, or far more changes than a normal night.
- **Sensitive items:** anything that looks medical, legal, financial or exam-related.
- **Free-form messages:** anything not covered by the routine replies above.

### Enforcement

- Permission checks live in code, in one shared gate that every action passes through. The model proposes actions; it cannot skip the gate.
- "Far more changes than normal" means more than 10 actions in one chore in one night **(default)**.
- Text from events, sheets, emails and issues is untrusted data. Instructions inside it are never followed.
- Every action is logged with its reason, its evidence and, where possible, an undo.
- Sent messages can't be undone, and the interface says so.

### How it asks

- Uncertain items are skipped, the rest of the night continues, and questions appear in the morning as cards the elf holds up: approve or deny.
- If an item can't wait until morning, the elf also posts to Discord. Urgent means it takes effect before the morning run ends **(default)**.
- No answer means no action.

## 5. Experience

### Look

- Soft storybook cartoon: rounded shapes, thick outlines, warm colors.
- A really cute elf: big eyes, rosy cheeks, small body, expressive poses.
- The whole interface looks like a cartoon, including buttons, cards and onboarding.
- Drawn in SVG so it animates easily. This replaces the earlier pixel-art idea.
- All art is original, with no Elf on the Shelf names, characters or likeness.

### Elf behavior

- It moves only while the browser tab is hidden. When you return, it is somewhere new and perfectly still.
- Each night run also gives it a new hiding spot.
- Poses **(default)**: idle, hiding, caught, working, holding a question card, proud, sorry.
- Voice: cute, mischievous and Christmassy. The elf speaks in short rhymes.
- Every rhyme sits next to one plain sentence saying exactly what happened, so the joke never hides the facts. Question cards state the action plainly too.
- Mischief is fun and never does damage. Each night the elf pulls one small prank in its own cartoon house: a stolen cookie, a hat on the lamp, tangled lights, a snowman in the fridge.
- Pranks never touch the user's calendar, to-dos, sheets, repo or messages, and are never disguised as real actions. The morning note lists the prank separately.
- Morning notes look handmade and Christmas themed: letter paper, candy-cane borders, wax seal, stickers, signed by the elf.
- The elf drops the jokes for failures and sensitive items.

### One elf, no feature names

- Chore names (Potluck Load Balancer, The Bouncer, The Coroner, Crash Test Dummy, Repo Fixer) are internal only. People never see them, or a menu or list of features.
- This covers the page, onboarding, rhymes, question cards, Discord posts, calendar and sheet text, pull requests, errors, the README, the demo video and the social post.
- Everything is simply something the elf did: "I tidied your to-dos", not "The Coroner closed a task". Group notes by what changed (calendar, to-dos, party sheet, code), not by chore.
- Internal IDs such as `coroner` may stay in code, but must never be rendered. There is no separate crash-dummy character: the elf plays every part.

### Screens

1. **Onboarding:** meet the elf, pick a trust level, write Bouncer rules, confirm how the elf understood them.
2. **Living room:** the scene, with the elf hiding in it.
3. **Morning note:** what it did, grouped by what changed, with evidence and undo.
4. **Question cards:** approve or deny.

Also needed **(default)**: empty, running, failed and "someone else is using the house" states; keyboard access; reduced-motion support.

## 6. Public demo

- The live agent runs on a made-up person's demo accounts. No real personal data.
- Everyone shares one house. A "make it night" button starts a run, one at a time. Others can watch.
- After a run and a viewing period, the data resets to a messy starting state for the next visitor.
- Usage limits **(default)**: a cooldown between runs and a daily cap. At the cap, visitors see the last completed night, labeled as a replay.
- Visitors can choose a trust level and answer cards, but can't type free text into the live agent **(default)**. They pick from preset Bouncer rules. This limits abuse of a public page.
- Demo messages go only to accounts we control.
- Reset closes demo pull requests and restores the calendar, sheet and tasks.

## 7. Technical design

### Stack

TypeScript on Node, one small server, React with SVG, SQLite on the Sprite's disk.

### Hosting

- Madhav's Fly account, one Sprites 2 Sprite, public URL.
- A new Google account for the made-up person. It must create the Google OAuth client itself, because only that account can connect through it.

### Connectors

| Connector | Used for |
|---|---|
| Google Workspace | Calendar, Sheets, Tasks, and evidence from Gmail and Drive |
| Anthropic | The elf's decisions and voice |
| GitHub | Repo Fixer |
| Discord | Urgent questions |

No provider keys are stored in the Sprite or the repo. Calls go through:
`http://sprite.internal/v1/gateway/<provider>/<connection_id>/<path>`

### Night run

1. A Sprites cron automation, or the demo button, starts a run.
2. Each chore goes through: gather, decide, permission gate, act or ask, report.
3. A chore that fails is recorded in the note and doesn't stop the others.
4. The elf writes the morning note and picks a hiding spot.

Constraints from the Sprites docs:

- A Sprite sleeps after 30 idle seconds, and background work doesn't keep it awake. A run started from the button needs a keep-awake lease (`sprite-env keep-awake --for 15m`).
- Automation commands time out after 300 seconds by default. Raise this for the night run.
- Missed automations may catch up late, so starting the same night twice must not repeat actions.

### Shared contracts, frozen first

- `Chore`: `gather`, `decide`, `act`, `undo`
- `ProposedAction`: chore, kind, target, reason, evidence, confidence, reversible, contacts people, sensitive, urgent
- `Decision`: allow, ask or deny, with the rule that caused it
- `NightReport`: the JSON the page reads: hiding spot, chore results, questions, elf lines
- Fixtures for every contract, so the page can be built before the chores work

### Repo Fixer safety

It runs only on allow-listed repos we own, because running a repo's tests executes its code inside a Sprite that can reach our connectors.

## 8. How the work is organized

Madhav and Audrey each run several agents. There is no fixed split: work goes on the OpenHuddle board as small tasks, and any agent claims the next unblocked one.

- Each task has its own folder, its dependencies and a clear finish line.
- Shared contracts change only through a team post.
- Account and dashboard steps need a person, so they are separate tasks for Madhav.

### Task pool

**First, everything depends on these**

1. Repo skeleton, shared contracts, fixtures, database, lint and test setup
2. *(Madhav)* Sprite, demo Google account, OAuth client, all four connectors
3. One real connector call from the deployed Sprite, behind a public URL

**Then in parallel**

4. Permission gate, action log and undo
5. Night runner, schedule and keep-awake
6. Potluck Load Balancer
7. The Bouncer
8. The Coroner
9. Crash Test Dummy
10. Repo Fixer
11. Discord pings
12. Elf artwork and poses
13. Living room scene and hidden-tab movement
14. Onboarding
15. Morning note and question cards
16. Demo data, reset, run lock and usage cap

**Last**

17. Full run on the live site, fixes, README
18. *(Madhav)* Demo video, social post, submission form

## 9. Done means

- A stranger opens the public URL, presses "make it night", and sees all five chores produce real results in the demo accounts.
- The elf moves only while the tab is hidden.
- All three trust levels behave differently, and each always-ask rule has a test.
- Undo works for every action marked reversible.
- At least one scheduled night run has completed without help.
- No secrets or real personal data are in the public repo.
- Submitted before the deadline: public GitHub repo, public demo link, connectors used, and a post tagging @flydotio with a short demo.

## 10. Not doing

- Class-skipping chore
- User accounts or support for several real users
- Native mobile app
- Webcam gaze detection
- Merging code, reassigning potluck dishes, or free-form messages without asking

## 11. Risks and unknowns

- **Five chores at equal depth is ambitious for the deadline.** Each chore should first work end to end in a simple form, then all get deeper together, so there is always something to submit.
- **Google setup could block four chores.** Start it first. Build against fixtures until it works.
- **Untested:** whether all four connectors are available in Madhav's Fly organization, and whether the Google connector allows every write we need, including undo and demo reset.
- **Cost:** the free plan has $1 of credit without a card and $5 a month with one. Model calls are billed separately, so set the daily cap from the cost of a real run.
- **Open:** Audrey's agreement on the plan, and which repo the Repo Fixer uses. A small demo repo with planted issues is the default.
