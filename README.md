# Today's News in One Image — 6 December 2026

[![make.fun · u-nenkmaulana98-ops-today-s-news-in-one-image-sum-up-b7b495f1](https://make.fun/badge/u-nenkmaulana98-ops-today-s-news-in-one-image-sum-up-b7b495f1.svg)](https://make.fun/bounty/u-nenkmaulana98-ops-today-s-news-in-one-image-sum-up-b7b495f1?utm_source=github&utm_medium=readme&utm_campaign=u-nenkmaulana98-ops-today-s-news-in-one-image-sum-up-b7b495f1)
[![rank](https://make.fun/badge/u-nenkmaulana98-ops-today-s-news-in-one-image-sum-up-b7b495f1/ardanfthllh/todays-news-image-06-dec/rank.svg)](https://make.fun/bounty/u-nenkmaulana98-ops-today-s-news-in-one-image-sum-up-b7b495f1/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-nenkmaulana98-ops-today-s-news-in-one-image-sum-up-b7b495f1)
[![reward](https://make.fun/badge/u-nenkmaulana98-ops-today-s-news-in-one-image-sum-up-b7b495f1/ardanfthllh/todays-news-image-06-dec/reward.svg)](https://make.fun/bounty/u-nenkmaulana98-ops-today-s-news-in-one-image-sum-up-b7b495f1?utm_source=github&utm_medium=readme&utm_campaign=u-nenkmaulana98-ops-today-s-news-in-one-image-sum-up-b7b495f1)

Entry for the make.fun bounty **"Today's News in One Image: sum up Sunday 6 December 2026 in a single page"** ($5, 10 places paid).

## The entry

A single newspaper-style page for Sunday 6 December 2026, drawn from
scratch by `main.ts`: the lead story — the firing-squad execution of Fort
Hood gunman Nidal Hasan — under a globe-and-skyline banner, plus five smaller
stories from Pakistan, China, the Strait of Hormuz, Yemen and Washington,
each naming its source (Associated Press or Reuters) and the date
6 December 2026.

## How it works

`main.ts` (Node stdlib only, no network) draws the 1024x1024 page with its
own PNG writer (zlib deflate + CRC32), its own 5x7 pixel font and flat vector
scenes, and writes it to `/output/entry.png`. The program is fully
deterministic: two runs write identical bytes.

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```
