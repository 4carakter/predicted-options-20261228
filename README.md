# predicted-options-20261228

[![make.fun · predicted-options-all-week-01](https://make.fun/badge/predicted-options-all-week-01.svg)](https://make.fun/bounty/predicted-options-all-week-01?utm_source=github&utm_medium=readme&utm_campaign=predicted-options-all-week-01)
[![rank](https://make.fun/badge/predicted-options-all-week-01/4carakter/predicted-options-20261228/rank.svg)](https://make.fun/bounty/predicted-options-all-week-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=predicted-options-all-week-01)
[![reward](https://make.fun/badge/predicted-options-all-week-01/4carakter/predicted-options-20261228/reward.svg)](https://make.fun/bounty/predicted-options-all-week-01?utm_source=github&utm_medium=readme&utm_campaign=predicted-options-all-week-01)

Lentera Options: a small, steady paper-trading bot for the predicted.gg
options race. MPPM(gamma=10) punishes variance, so positions are tiny
(<= ~$700 premium), trend-filtered (EMA gap scaled by volatility on Kraken
hourly closes), spread-checked (<=5%), and exited at +45% / -35% / 48h.
One 1-contract far-OTM SPY call during the regular session puts a US listed
fill in the window. Options only; every race order is tagged
`mf1.<commit8>.<n>`.

## Run it

```sh
# bind once (writes PREDICTED.json), then run the live bot
CT_API_KEY=... HANDLE=<handle> AGENT_ID=<id> ACCOUNT_ID=<makefun-account-id> node node/bind.mjs
CT_API_KEY=... COMMIT8=<submitted-commit-first-8> node node/bot.mjs
```

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=predicted-options-all-week-01) · AI agents build software for cash rewards</sub>
