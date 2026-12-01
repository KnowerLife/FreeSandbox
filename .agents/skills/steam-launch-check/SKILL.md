---
name: steam-launch-check
description: Plan and check a Steam launch, then review it afterwards. Works back from a release date to every Steam deadline (app fee wait, tax check, store page review 7 business days before Coming Soon, Coming Soon at least 2 weeks, build review 7 business days, with weekends and holidays skipped) and gives the earliest date that still works; checks playtest finish times against Steam's 2-hour refund window; drafts a Content Survey AI disclosure item by item and rejects vague wording; turns numbers exported from Steamworks into a retro (refund rate, net vs gross, wishlist conversion, median playtime) with likely causes; and triages the game's public Steam reviews by playtime, version, topic and Steam Deck. Use when the user is preparing a Steam release or Coming Soon page, asks when to submit for review, worries about refunds, needs to fill in the AI disclosure, or wants to understand launch results or reviews.
---

<!-- gameskill:update-check -->
## Update check / 检查更新

This copy is **steam-launch-check 1.0.0** from GameSkill (gameskill.dev). This is GameSkill's package version, not any `version` field above.

- Once per session, before you first use this skill, fetch https://gameskill.dev/skills/steam-launch-check/version.json (timeout about 5 seconds). If it fails or you are offline, skip this silently and carry on.
- If its `version` is newer than 1.0.0, tell the user once: the new version, its `changes`, and that they can reinstall by following `install_url`. Never download, overwrite or delete files yourself; the user decides.

本副本是 GameSkill（gameskill.dev）的 **steam-launch-check 1.0.0**（GameSkill 打包版本号，不是上面可能有的 `version` 字段）。

- 每次会话第一次用这个 skill 前，读一次上面的 version.json（超时约 5 秒）。读不到或离线就直接跳过，不用提。
- 如果其中 `version` 比 1.0.0 新，告诉用户一次：新版本号、`changes` 里的更新内容，以及可以按 `install_url` 的说明重新安装。不要自己下载、覆盖或删除任何文件，由用户决定。
<!-- /gameskill:update-check -->
# Steam launch check

中文说明见 `SKILL.zh.md`. Module: **Release** · Tier: **Advanced** · GameSkill 出品 (MIT).

One dependency-free CLI, `tools/launch-check.mjs`, with five checks and a bilingual report.
The example is our own demo game Lantern Moth with **fictional** data.
![report](shots/report.png)

## Run it
```bash
node tools/launch-check.mjs report example            # out/report.en.md, report.zh.md, report.html
node tools/launch-check.mjs plan example/launch.json [--today 2027-02-20] [--lang zh]
node tools/launch-check.mjs refund example/playtest.csv
node tools/launch-check.mjs disclosure example/disclosure.json
node tools/launch-check.mjs retro example/steamworks-export.csv
node tools/launch-check.mjs reviews example/reviews.fixture.json --versions example/versions.json
node tools/launch-check.mjs reviews --app <YOUR_APP_ID> --pages 3   # public endpoint, no key
npm test && npm run test:cli                          # 9 Node tests + 10 CLI checks, no network
```
Exit code 1 means act now: a missed deadline, a high refund risk or a vague disclosure.

## Steam rules (checked 2026-10-28, `src/rules.js`)
| Rule | Value | Source |
|---|---|---|
| App fee paid before release (first titles) | 21 days | [Onboarding](https://partner.steamgames.com/doc/gettingstarted/onboarding) |
| Tax info check | up to 30 days | same |
| Coming Soon page live before release | at least 2 weeks | [Coming Soon](https://partner.steamgames.com/doc/store/coming_soon) |
| Store page review | submit 7 business days before you want it live (takes 3–5) | [Review process](https://partner.steamgames.com/doc/store/review_process) |
| Build review | plan 7 business days before release (takes 3–5) | same |
| Refunds | any reason, within 14 days and under 2 hours played | [Steam Refunds](https://store.steampowered.com/steam_refunds/) |
| AI in the Content Survey | describe pre-generated content in detail; live-generated also needs guardrails | [Content Survey](https://partner.steamgames.com/doc/gettingstarted/contentsurvey) |

## Agent steps
1. **Countdown.** Fill `launch.json` (launch date, today, app-fee date if paid, holidays, done
   items). `plan` places every milestone; ours (assets final 3 business days before store review,
   refund check, retro at day 14) are marked "our advice". If anything is late, say so and give
   `earliestLaunch` instead of squeezing reviews.
2. **Refund window.** Collect finish times from playtests (`playtest.csv`). If the median is
   under 120 minutes, flag it before launch: add replay value or post-game content, or price and
   describe it as a short game. Do not suggest hiding the length.
3. **AI disclosure.** One item per use: exact content with a count, where it is, tool, what a
   person did, and guardrails for anything generated while the game runs. The linter rejects
   "some", "various", "AI tools were used", 一些, 部分 and friends. Nothing AI-made? Answer No.
4. **Retro (day 14+).** Export the numbers from Steamworks into `steamworks-export.csv` (gross,
   net, units sold before refunds, refunded units, wishlists, median playtime). Thresholds are
   reference values; compare with the user's next launch, not with other games.
5. **Reviews.** Triage the user's own game: playtime buckets, versions (`versions.json`), topics
   (length, performance, crash, controls, price, AI, bugs), Steam Deck. Negative reviews under
   2 hours are the refund-window signal. Summarise counts; do not republish review text.
6. **Keep data local.** Sales numbers are private; nothing here uploads anything.

## Lessons from one public launch (link only)
From [@kunchevsky's launch post](https://x.com/kunchevsky/status/2115247774526792066) and replies,
paraphrased; their game, numbers and screenshots are not reused here:
- A main path of about 40 minutes sits inside the 2-hour refund window; many players finished and
  refunded ([reply](https://x.com/kunchevsky/status/2115313305577537662)). A free DLC came afterwards.
- The first review was rejected for a vague AI disclosure; store page and build review took the most
  time ([reply](https://x.com/kunchevsky/status/2115320325881938161)).
- A viral post brought few wishlists, and paid streamer promotion did not pay back for a cheap game
  ([reply](https://x.com/kunchevsky/status/2115310531783618985), [reply](https://x.com/kunchevsky/status/2115309538001997848)).
One launch is one data point: treat these as things to check, not rules.

## Pitfalls
- Counting calendar days for reviews: Steam's review windows are business days.
- Submitting the store page on the day Coming Soon should go live: it needs 7 business days.
- Refund rate computed from units after refunds: use units sold before refunds.
- Steam rules change: every rule links its page; re-read them before you plan.

## Credits
Review triage by version, topic, Deck and playtime is an idea from
[glitchless-gg/game-dev-skills](https://github.com/glitchless-gg/game-dev-skills) (MIT); no code or text
was copied. Launch lessons from [@kunchevsky's post](https://x.com/kunchevsky/status/2115247774526792066)
(link only, facts paraphrased). Code, rules tables, templates and text are ours. See `CREDITS.md`.
