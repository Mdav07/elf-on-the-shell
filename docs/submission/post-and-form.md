# Post and form text

Drafts. Nothing here has been posted or sent. There are no blanks left. Claim a connector only after the Sprite has made a real call through it.

Form: <https://docs.google.com/forms/d/e/1FAIpQLSfyfa0GMCBakU0rt54H54aFKYaVroS7R0yL96fNtbItREuRxg/viewform>
Due before midnight Pacific, Friday January 1, 2027.

## Form

- **Code:** <https://github.com/Mdav07/elf-on-the-shell> (must be public)
- **Demo:** <https://elf-house-casyg.sprites.app> (must be public)
- **A sentence or two:**

> Elf on the Shell is a small cartoon elf on a Fly.io Sprite that does your life admin while you sleep, only moves when you aren't looking, and leaves a rhyming letter, which it can read aloud with Deepgram, that asks before anything big. The public demo handles a made-up week of invitations, to-dos, calendar clashes and things about to be forgotten, and uses Claude and GitHub, through Sprites connectors, to fix small issues in a real demo repo by opening pull requests, which it never merges.

**Connectors used:** GitHub, Anthropic (Claude) and Deepgram.

Proven on December 31 at 7:08 PM Central, in a night on the public site running 6dc73d0: Claude judged the to-dos and wrote a fix for issue #1, the tests passed, and the elf opened a pull request through the GitHub connector. Each night closes the last one and may open a new one, so link to [the full list](https://github.com/Mdav07/holly-party-kit/pulls?q=is%3Apr+author%3AMdav07), not to one number. They show Madhav's GitHub name, because the connector uses that account. Pull request #4 in that repo is from a stranger, not the elf.

Deepgram was proven the same evening on the public site: `GET /api/letter/voice` returned a 38-second MP3 with real sound.

**Anything else you'd like the judges to know:** "Built by a team of two, Madhav and Audrey." The form has only one name field, and the rules don't mention teams.

## Post

For X (under 280 characters, counting any link as 23):

> We built an elf that does your life admin while you sleep.
>
> It only moves when you aren't looking.
>
> Elf on the Shell lives on a @flydotio Sprite, tidies your to-dos overnight, and leaves a rhyming letter it reads aloud with Deepgram. #Hackmas
>
> https://elf-house-casyg.sprites.app

For Bluesky, LinkedIn or Reddit, check how Fly.io is tagged there, and add:

> It asks before anything big, and most of what it does can be undone. The demo uses made-up data, so poke everything. Especially the presents.

Attach the demo video: `elf-demo-final.mp4` once both voices are in (the `demo-recorder` branch has the page that records each person and the script that joins them), or the captioned `elf-demo-3.mp4`, where only the elf speaks, from the `demo-video` branch, or three screenshots: the night scene, the elf hiding, and a question card.

## Before sending

- [x] Both repos are public: `elf-on-the-shell` and `holly-party-kit`
- [x] The demo URL opens signed out at laptop and phone sizes
- [x] A night runs on the public site, signed out, from setup to undo
- [x] At least one Sprites connector has made a real call, and only working ones are named
- [ ] The post includes the demo and tags Fly.io
