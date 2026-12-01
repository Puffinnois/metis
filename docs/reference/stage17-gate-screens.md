# Stage 17 gate, the screens side (2026-11-30)

The screens worker's record of the gate (Plan, Stage 17 gate; the data side is in `what-was-measured.md`). Driven at 1280 px, light and dark, on the built app at `main` 0c56920 (#167). Nothing of the app was changed. No PR of mine.

**Where the shots are** (WSL):

- `~/project/metis-highs/.claude/hs/gate17/`: 190 shots, named below.
- `~/project/metis-highs/.claude/hs/gate17-old/`: the old step files' shots.
- Drive outputs: `g6.out` (first pass), `g7.out` and `g8.out` (second pass), `old-stage13-every-screen.out`, in `~/project/metis-highs/.claude/hs/`.

## Set-up

| What                    | Detail                                                                                                                                                                                                                                                                                                    |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Builds                  | `main` at 0c56920 in the worktree `~/project/metis-gate17-screens`; `v1.3.0` in `~/project/metis-v130` (node_modules hard-linked, `package-lock.json` unchanged between them)                                                                                                                             |
| Copy `gate17-screens-a` | 14 GB, `cp` of gate13c's four league files, `links.duckdb` and `metis.db`. gate13c was never opened through the app                                                                                                                                                                                       |
| A 1.3.0 user's state    | Before the upgrade, with downloads off, the 1.3.0 build saved three views and starred 12 favourites, through the app's own IPC (`g3-v130-saved`, no app error)                                                                                                                                            |
| The views               | "Gate 1.3: NBA, every scorer" (qualified off), "Gate 1.3: WNBA scorers", "Gate 1.3: NCAA Women scorers"                                                                                                                                                                                                   |
| The favourites          | Dončić, Gilgeous-Alexander, Lakers; Wilson, Mitchell, Aces; Dior Johnson, Murauskas, UCF; Hidalgo, Watkins, Notre Dame                                                                                                                                                                                    |
| The refresh             | Downloads on, then `main`'s launch refresh of all four leagues (`g4-refreshed`). The NBA: 212 files, then 19.1 minutes to idle. The WNBA (season complete), NCAA Men and NCAA Women were idle when the NBA settled. All four built, data through Nov 29 (the WNBA's Oct 29), no failed file, no app error |
| After the refresh       | Downloads turned off in the copy, so no drive refreshed. The four stats files' times stayed at 15:23 to 15:41 through every drive                                                                                                                                                                         |
| `gate17-screens-b`      | A clean profile, not a copy. **My stage16-wnba-load ran there from 15:32 to 15:38, overlapping the statistics worker's measured runs, and was stopped on the manager's word at 809 MB.** It holds a partial WNBA file                                                                                     |

## The items

D = driven, N = not driven, F = fault (numbers below). Shot names drop the `.png`.

### 1. Filters (T1701)

| League     | Players board: personal + numeric                                                                                                        | Saved view reopened                                                 | Teams board                   | Explore                                                                   | Shots                                                                                                 |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- | ----------------------------- | ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| NBA        | D: birth country Canada and wingspan ≥ 86 in → 1 row (Zach Edey); "8 players in scope left out: no value for Birth country or Wingspan." | D: chips cleared (50 rows), view reopened with both chips and 1 row | D: conference east → 15 of 30 | D: age ≤ 23 → 41 of 183 dots                                              | `nba-f01`…`f06`, `x-nba-f03-conference-dark`                                                          |
| WNBA       | D: listed country none of USA → 37 of 37, "3 players in scope left out"; age ≤ 25 → 50 of 52                                             | D                                                                   | D: conference west → 8 of 15  | D: height ≥ 74 in → 28 of 70                                              | `wnba-f01`…`f06`, `x-wnba-f01-country-light`, `x-wnba-f02-country-dark`, `x-wnba-f03-conference-dark` |
| NCAA Men   | D: class Fr. and height ≥ 82 in → 83 rows                                                                                                | D                                                                   | D: SEC → 16                   | D: hometown contains ", TX" → 88 of 1,492, "14 players in scope left out" | `ncaam-f01`…`f06`                                                                                     |
| NCAA Women | D: class Sr. and height ≥ 75 in → 107 rows                                                                                               | D                                                                   | D: Big Ten → 18               | D: class Fr. → 203 of 1,476                                               | `ncaaw-f01`…`f06`                                                                                     |

- Filter items listed: NBA 1,827 (3 greyed), WNBA 966 (19 greyed), each college 752 (28 greyed).
- The chip of a metric filter reads in points: "Relative true shooting percentage at least 2 pts", in all four leagues (`*-z02-rts-filter-chip-dark`, `*-z03-…-light`).
- **Observation (wording):** the NBA's and WNBA's conference values are lower case as stored: the chip reads "Conference is any of west" and "east", where the colleges read "SEC" and "Big Ten".

### 2. Categories (T1702)

| What                                        | NBA                                       | WNBA                | NCAA Men             | NCAA Women           | Shots                                                 |
| ------------------------------------------- | ----------------------------------------- | ------------------- | -------------------- | -------------------- | ----------------------------------------------------- |
| Players board, every category tab           | D: 15 tabs, each with its chips and heads | D: 13               | D: 12                | D: 12                | `*-c-players-0/4/8/12-light`, `*-c-players-last-dark` |
| Teams board, every tab                      | D: 12                                     | D: 11               | D: 10                | D: 10                | `*-c-teams-1/6/11-dark`, `*-c-teams-last-light`       |
| Column picker by category (players)         | D: 15 categories, 89 groups               | D: 13, 54           | D: 12, 51            | D: 12, 51            | `*-c-picker-dark`                                     |
| Column picker (teams)                       | D: 12, 67 groups                          | D: 11, 58           | D: 10, 55            | D: 10, 55            | `*-c-teams-picker-dark`                               |
| Player page, every category tab             | D: 14 (LeBron James)                      | D: 12 (A'ja Wilson) | D: 11 (Dior Johnson) | D: 11 (JuJu Watkins) | `*-p01`…`p07`                                         |
| Team page, chosen by typing; every category | D: Lakers                                 | D: Aces             | D: UCF               | D: Notre Dame        | `*-t01-team-chosen-dark`, `*-t02-team-category-light` |
| Glossary by category                        | D: 74 sections                            | D                   | D                    | D                    | `*-g01-glossary-light`, `*-g02-glossary-dark`         |

- The player page's count lines read, e.g., "11 of 12 have a value here; the rest are not recorded for this league or scope, each with its reason."
- A team's Impact category has no Key stats chip in any league, only "Box-score models", "Box-score composites" and "Individual ratings". It is the same in all four, so likely as designed.
- **F3**, the college Glossary: see below.

### 3. What this stage added that nobody had driven

| What                                           | Result                                                                                                                                                                                                                                                                                                                                                                                                  | Shots                                                                        |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| WNBA and NCAA Women throughout                 | D: every row above and below                                                                                                                                                                                                                                                                                                                                                                            | as listed                                                                    |
| #163 on the player page                        | D: rTS% "+0.7 pts" (LeBron), "+6.5 pts" (Wilson), "+10.1 pts" (Dior Johnson), "+6.1 pts" (Watkins); reFG% likewise; TS Add and FG Add plain counts                                                                                                                                                                                                                                                      | `*-p01-shooting-relative-light`, `*-p02-…-dark`                              |
| #163 shares                                    | D: share of team minutes and of games show no bar and no note in all four: LeBron 67.3 % and 76.2 %, Wilson 79.7 % and 93.2 %, Johnson 85.2 % and 100.0 %, Watkins 72.8 % and 100.0 %                                                                                                                                                                                                                   | `*-p03-playing-time-dark`, `*-p04-…-light`                                   |
| #165 play counts                               | D: game winners, buzzer-beating game winners, go-ahead baskets; the colleges' situation columns (transition, half court, fast break, off turnovers, paint, putbacks). **F2** below                                                                                                                                                                                                                      | `*-p05-scoring-light`                                                        |
| #166 on-off rates                              | D: Impact › Team rates on and off: 17 "on less off" lines, every one with a value, in all four                                                                                                                                                                                                                                                                                                          | `*-p06-impact-light`, `*-p07-impact-dark`                                    |
| #169 stints                                    | D: Stints, AVG stint and Longest stint as board columns (Playing time) in all four, and on the player page: LeBron 4.3 stints, 7.5 minutes average                                                                                                                                                                                                                                                      | `*-c-players-*`, `*-p03`                                                     |
| Minutes on court, from plays                   | D: Dior Johnson 34.6 against 34.6 box minutes, now that the refreshed file has the plays of his sixth game                                                                                                                                                                                                                                                                                              | `ncaam-p03-playing-time-dark`                                                |
| Z-scores, players boards                       | D in all four, with hovers such as "Z-score +3.69: mean 4.3, standard deviation 2.6, among 104 qualified forwards"                                                                                                                                                                                                                                                                                      | `*-z01-players-z-dark`                                                       |
| Z-scores, team boards                          | D in all four, e.g. "Z-score +1.47: mean 49.8%, standard deviation 21.2%, among 30 qualified teams"                                                                                                                                                                                                                                                                                                     | `*-z04-teams-z-light`, `*-z05-…-dark`                                        |
| rTS% column, value and z-score hover in points | D: Dončić "+4.1 pts"; z "+0.74: mean +0.4 pts, standard deviation 4.9 pts, among 68 qualified forwards". WNBA, NCAA Men and NCAA Women likewise (Hidalgo "+13.5 pts", z "+1.63: mean +0.4 pts, standard deviation 8.0 pts, among 1,064 qualified guards")                                                                                                                                               | `x-*-z01-rts-column-light`, `x-*-z02-rts-z-light`, `x-*-z03-rts-column-dark` |
| The CSV head in points                         | **N**: the export opens the system's Save dialog, which `drive.mjs` cannot reach. Covered by `statsLeaderboard.test.ts` only                                                                                                                                                                                                                                                                            | —                                                                            |
| The Highs tab                                  | D in all four: LeBron (career 61, Mar 3, 2014; career 10+ streak 1,297), Wilson, Johnson, Watkins                                                                                                                                                                                                                                                                                                       | `*-p10-highs-light`, `*-p11-highs-dark`                                      |
| Team chooser in NCAA Women                     | D: "houston" lists Houston Christian, Houston and Sam Houston, and picks HOU; "notre" picks ND                                                                                                                                                                                                                                                                                                          | `ncaaw-t01-team-chosen-dark`, `x-ncaaw-t01…`                                 |
| Rating-history chart                           | D: NBA, LeBron "Expected impact (SportsDataverse) · Published through 2025-26". WNBA: "Not published for the WNBA: SportsDataverse's current-impact file covers the NBA alone." The colleges have no player Predictive tab                                                                                                                                                                              | `nba-p08`, `nba-p09`, `wnba-p08`, `wnba-p09`                                 |
| On/off tab                                     | D: player and team On/off in all four (no note there, by design)                                                                                                                                                                                                                                                                                                                                        | `*-p12-on-off-dark`, `x-*-t01-onoff-notes-dark`                              |
| Notes where the play by play is incomplete     | D on the team's Lineups › From possessions, the teams found by a read-only count of games with a box score and no plays: Minnesota "One game with a box score has no play by play, so it is not counted here."; UNLV the same; Houston (women) "2 games with a box score have no play by play…". The Aces show none in the regular season (their game without plays is not in that scope). **F1** below | `x-nba-t03/t04-lineups-notes`, `x-ncaam-…`, `x-ncaaw-…`, `x-wnba-…`          |
| A player's with-or-without note                | N                                                                                                                                                                                                                                                                                                                                                                                                       | —                                                                            |

### 4. Old views, favourites and step files

| What                            | Result                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Shots                                            |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| 1.3.0 saved views on this build | D: all three reopen. NBA "every scorer" with qualified off, 50 of 484                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | `nba-v01-view-130-dark`, `wnba-v01`, `ncaaw-v01` |
| Gate 17's own saved views       | D: one a league, reopened with their chips                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | `*-f02-view-reopened-light`                      |
| Favourites                      | D: the stars on the boards and the rail; the page with four sections, "Games of Nov 29, 2026 · data through Nov 29, 2026, not live", Dončić's line, "WNBA data through Oct 29, 2026", both themes. First paint 1,095 ms, one open, measured while nothing else of mine ran but not as a timing run (Stage 16: 392 to 639 ms)                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | `fav-01-light`, `fav-02-dark`                    |
| `stage13-every-screen`          | **D, the whole file, 19:30 to 19:46: 112 OK, 32 MISMATCH, 80 shots.** The mismatches are listed below the table: every one comes from the old steps, my copy's set-up, or F3                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | `gate17-old/stage13-every-screen/`               |
| `stage16-upgrade`               | **D, 19:46 to 19:54.** See below the table                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | `gate17-old/stage16-upgrade/` (8 shots)          |
| `stage16-again`                 | **D.** The same marks and filters, each league on screen; the page 496 ms, 492 a second time                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | `gate17-old/stage16-again/` (5 shots)            |
| `stage16-past64`                | **D.** 70 NBA players starred through the IPC (the last six from Washington); Nov 28's 5 games filtered to 2, "ORL @ WAS" kept, which only the last six bring in; "the filter 1,501 ms" is the step's own 1,500 ms sleep (see (a) below); the page 541 and 530 ms                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | `gate17-old/stage16-past64/`                     |
| `stage16-reads`                 | **D**, three runs each, against Stage 16 (in brackets). These are not measured runs: another session's checks were running                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | —                                                |
| `stage16-heavy`                 | **D.** 125 NBA, 11 WNBA, 58 NCAA Men and 15 NCAA Women players and 33 teams; the favourites read 14 ms; the page 608 ms. Games' filter over Nov 29's 10 games, 10 kept: "9,513 ms", the step's own waits, not the app (see (a) below)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | `gate17-old/stage16-heavy/`                      |
| `stage16-wnba-load`             | **D, rerun in full 2026-12-01** on `main` 82ef169 (#170 in), on a fresh profile `~/.cache/metis-dev/gate17-screens-wnba-clean2` (not a copy), after the measured runs ended. **5 OK, 0 MISMATCH:** the clean profile asks; the WNBA alone is ticked and starts loading; it loads and builds from nothing in **7.1 minutes** (files 266 s, building to idle by 424 s), 1,492 of 1,492 files across 37 releases, 308 MB downloaded, a **905 MB** file, no failure, plus the paired college file (6 of 6); the Data panel reads "On · 1,498 of 1,498 files · 863 MB on disk". Stage 16: 6.2 minutes, 1,492 files, 308 MB, an 854 MB file; the extra minute and the 51 MB are Stage 17's tables. The first attempt, stopped at 20:12 on 2026-11-30 after 3 OK, is left on `gate17-screens-wnba-clean` | `gate17-old/stage16-wnba-load/` (2 shots)        |
| `stage16-wnba-favourites`       | **D, the same profile.** A'ja Wilson starred on her page, Kelsey Mitchell on her board row, the Aces on their page. The mark is on the home boards (7), both boards, standings, roster, game card, box score and the chart's dot. The filtered ranks equal the unfiltered (1, 2), the chart's 70 dots go to 2, Games' 2 games on Oct 9 to 1. The page opens on Oct 9, "data through Oct 29, 2026", in **151 ms** (Stage 16: 152 ms). No app error                                                                                                                                                                                                                                                                                                                                                 | `gate17-old/stage16-wnba-favourites/` (3 shots)  |
| `stage16-v12-views`             | N: written for the 1.2.0 build; the 1.3.0 step above stands in for it                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | —                                                |

**`stage16-upgrade`'s results:**

- **Kept:** the four leagues' views (including the 1.3.0 ones and two older "T1302.9" ones in the colleges), every league idle with its data through Nov 29 (the WNBA's Oct 29), the 1.3.0 favourites, no app error.
- **Starred through the app** in all four leagues, on the player page, the board row and the team page. The NBA: Dončić, Gilgeous-Alexander, Lakers. The WNBA: Wilson, Mitchell, Aces. NCAA Men: Jake Hall, Dior Johnson, New Mexico. NCAA Women: Hidalgo, Pauldo, Notre Dame.
- **The mark** is on the players board, standings, roster, game card, box score and chart dot in every league. Home boards: 3 marks in the NBA, 7 WNBA, 0 NCAA Men, 1 NCAA Women.
- **NCAA Men's teams board** reads "absent" for New Mexico, in this run and in "again". The cause is the step, not the app (see (c) below).
- **The filters:** the boards' filtered ranks are equal to the unfiltered boards'. The chart's 183, 70, 1,492 and 1,476 dots go to 2, 2, 3 and 3. Games keeps the favourites' games.
- **The four-league page:** first paint 574 ms (sections 231 to 566 ms), "Games of Nov 29, 2026 · data through Nov 29, 2026, not live", and the WNBA behind ("WNBA data through Oct 29, 2026").

**`stage16-reads`, three runs each:**

| Read                                         | Now (ms)   | Stage 16 (ms) |
| -------------------------------------------- | ---------- | ------------- |
| The favourites with a linked player          | 11 to 12   | 10 to 15      |
| An NCAA Men board                            | 122 to 125 | 111 to 127    |
| `places` for a player 3,001st (Carson Smith) | 70 to 73   | 61 to 69      |
| Games' player teams                          | 26         | 21 to 24      |
| The page's NBA section (990 rows)            | 96 to 110  | 91 to 104     |
| The injury report's listings                 | 126 to 133 | 112 to 121    |

**`stage13-every-screen`'s 32 mismatches, by cause:**

- **Steps written before the categories (T1702), 8:** the WNBA "Shots" tab; the NBA board's "Box-score ratings" view; Jokić's Tracking, Play types and Matchups tabs; the NBA shot note; "every metric family on the board" in both college leagues (families 0: the chips are categories now); the college "Shots" tab, twice.
- **Steps written before the team chooser (T1705), 6:** Las Vegas's coach, shots and lineups, and the Portland Fire's coach (the page stayed on Connecticut, `t1301i-18-wnba-team-overview`); BYU's and Notre Dame's 2025-26 pages (they stayed on Miami (OH) and UConn).
- **My copy's set-up, 1:** the Data panel expects four leagues on, and I had turned their downloads off so no drive refreshed ("Off: kept, not refreshed").
- **The player link and its strip, 15:** Cooper Flagg's NBA page, the hint, the league menu's move both ways and Back, and the same for Paige Bueckers, with NCAA Men's search. The steps' search did not open the player: the page stayed on Jokić and A'ja Wilson. **The cause is the steps, not the app** (see (b) below): on the built app both are found by search and open from a board, and Cooper Flagg's NBA page shows his college season in the strip.
- **F3, 2:** both college Glossaries list "Source: The NBA's season matchups".
- **Observation (wording), 2:** both college Explore charts list "Fantasy points (NBA scoring)" and "(WNBA scoring)" among the metrics. These are fantasy scoring systems named after the leagues, not NBA data, but the old step counts them as NBA words.

### 5. The app's recent errors

None after any league: NBA, WNBA, NCAA Men and NCAA Women in the first pass, all four in the second and third, and none after the Favourites page.

## Faults, with their numbers (as found; their rulings and fixes follow)

**F1, wording: "1 groups".** On a team's Lineups › From possessions, the count line reads "1 groups" when one unit passes the minimum: UNLV (NCAA Men, 2026-27, Five, 50+ possessions) and Houston (NCAA Women, same). "6 groups" and "7 groups" read right. Shots `x-ncaam-t04-lineups-notes-light`, `x-ncaaw-t03-lineups-notes-dark`. Fixed in #172.

**F2, a count most players have at zero reads as the worst percentile beside a rank.** The play-by-play counts tie nearly every player at 0, so the bar is a red "0" while the rank beside it is high:

| Player                    | Metric                             | Value | Bar    | Rank  |
| ------------------------- | ---------------------------------- | ----- | ------ | ----- |
| A'ja Wilson (WNBA)        | Game winners                       | 0.0   | 0, red | 1st   |
| A'ja Wilson               | Buzzer-beating game winners        | 0.0   | 0, red | 1st   |
| LeBron James (NBA)        | Game winners                       | 0.0   | 0      | 7th   |
| LeBron James              | Buzzer-beating game winners        | 0.0   | 0      | 3rd   |
| JuJu Watkins (NCAA Women) | Go-ahead baskets, last two minutes | 0.0   | 0, red | 93rd  |
| JuJu Watkins              | Game winners                       | 0.0   | 0, red | 27th  |
| JuJu Watkins              | Buzzer-beating game winners        | 0.0   | 0, red | 9th   |
| Dior Johnson (NCAA Men)   | Putbacks made                      | 0.0   | 0      | 970th |

It is the same kind of tie that GP% had (#167, `unranked`), with a rank kept. Shots `wnba-p05-scoring-light`, `nba-p05-scoring-light`, `ncaaw-p05-scoring-light`, `ncaam-p05-scoring-light`. The four late-game counts are fixed in #172; the general rule for ties is deferred to Stage 18 (below).

**F3, the college Glossary lists metrics the league can never have** (reported earlier):

- NCAA Men and NCAA Women each list 840 of 1,800 metrics (629 player, 211 team) that their sources never give: play types 234, league dashboards 142, tracking 138, no shot type 90, hustle 34, matchups 26 and others.
- The NBA and the WNBA list 144 college-only metrics as "Not recorded for the NBA." / "for the WNBA."
- Each is a full card with the source where it exists ("Source: The NBA's season matchups"); the reason is only on the Since line. They count in the header ("1012 player metrics").
- Shots `x-ncaam-g01-glossary-matchups-light` (20 matchup entries), `x-ncaam-g02-glossary-all-dark`.
- No one-line fix exists, because the renderer cannot tell "never" from "not built yet". Count script: `~/project/metis-highs/.claude/hs/glossary-count.cjs`.

## The manager's rulings (2026-11-30), and where each went

All three fixes are merged in #172 (`main` cd88c5e), driven on the built app below.

- **F1, fixed:** one unit reads "1 group".
- **F2:**
  - **Fixed for the release:** the four late-game counts (go-ahead baskets, game winners, buzzer-beaters, buzzer-beating game winners) take `unranked` for players, teams and opponents. No bar, no shading on the boards, no percentile in the hover; the value and rank stay.
  - **Deferred to Stage 18:** a general rule for ties in a percentile. Counts that most rows have at 0, which were there before this stage, still read as a low percentile beside a high rank. The examples seen:
    - Dior Johnson's putbacks made: 0.0, the 0th percentile, ranked 970th (NCAA Men, 2026-27);
    - the rest of NCAA Women's "Points by situation", where a 0 is common;
    - the team boards' rare-event columns (flagrants, ejections, technicals) in every league.
- **F3, deferred to Stage 18**, as it was before this stage and has no small fix.
  - **What the Glossary lists:** NCAA Men and NCAA Women each list 840 of 1,800 metrics (629 player, 211 team) that their sources never give. The NBA and the WNBA each list 144 college-only metrics as "Not recorded for the NBA/WNBA."
  - **Only the Glossary.** The board's column picker, the category tabs and their sub-group chips, the player and team pages' category sections, and Explore's and Trends' metric lists all leave every unavailable metric out (`pickable`, `leaderboard.ts`). The filter popover greys the attributes a league lacks, 28 in each college league.
- **(d), fixed:** the NBA's and WNBA's conferences read titled in the filter's chip and its value buttons ("West"), as the team chooser writes them. The filter still matches the stored value.

**#172 on the built app** (2026-12-01, the branch on `main` 82ef169, `gate17-screens-a`, 1280 px):

- **F1:** UNLV's Lineups › From possessions reads "1 group" (`fx01` light, `fx02` dark).
- **F2, player pages:** A'ja Wilson reads go-ahead baskets "0.1 · 1st", game winners "0.0 · 1st", buzzer-beaters "0.0 · 2nd" and buzzer-beating game winners "0.0 · 1st", each with no bar (`fx03`, `fx04`). JuJu Watkins reads them ranked 93rd, 27th, 162nd and 9th (`fx05`). Her putbacks keep their bar, "0.4 · 88 · 194th": that tie rule is Stage 18's.
- **F2, board:** the NBA players board's "GW" and "Go-ahead" cells are unshaded, and their hover reads "Rank 7 among forwards // 15 games" with no percentile. A column beside them still shades (`fx06`).
- **(d):** the NBA teams board's filter offers "East" and "West"; the chip reads "Conference is any of West", 15 of 15 teams (`fx07`, `fx08`).
- No error in the app's recent errors.

## (a), (b), (c), on the built app (2026-12-01, `main` 82ef169, `gate17-screens-a`)

- **(b) Cooper Flagg and Paige Bueckers: found and opened. No gate failure.**
  - NCAA Men's search for "Flagg" lists Ace Flagg (ME · 2026-27), Malcolm Flaggs (VILL · 2025-26), Cooper Flagg (DUKE · 2024-25), Mark Flagg (SFPA · 2021-22) and Savion Flagg (SHSU · 2021-22).
  - Cooper Flagg opens from the search and from the 2024-25 players board (`b01` to `b03`).
  - NCAA Women's "Bueckers" lists Paige Bueckers (CONN · 2024-25); she opens from the search and from the 2024-25 board, light and dark (`b04` to `b07`).
  - Cooper Flagg's NBA page shows the college strip: NCAA Men 2024-25, Duke, 37 games, 30.6 minutes, 19.2 points, 7.5 rebounds, 4.2 assists, then NBA 2025, Dallas, "Drafted: Round 1, pick 1 (1st overall)" (`b08`).
  - Stage13's 15 player-link mismatches come from its old steps.
- **(c) "absent" on NCAA Men's teams board: the step, not the app.**
  - The old step's mark check opens the teams board and looks for the favourite team's row without showing more than the first 50 rows.
  - New Mexico is 80th and UCF 204th on the 2026-27 board. With "Show more" clicked to 365 of 365 rows (7 clicks), both rows are there with their stars on ("Remove New Mexico Lobos from favourites", "Remove UCF Knights from favourites") (`c02`).
  - On the 2024-25 board they are 27th and 241st (`c01`).
  - Stage 16's rerun found UCF the same way, once every row was shown.
- **(a) Games' favourites filter: fast. The 9.5 s was the step's own waits.**
  - **The cause:** the step's toggle helper sleeps 1,500 ms inside the timed span. With 125 favourites all 10 of Nov 29's games are kept, so its wait for the list to change ran out at 8,000 ms: 1,500 + 8,000 ≈ 9.5 s. With 70, the list changed at once: 1,501 ms, the sleep alone.
  - **The reads the filter waits for** (each favourite player's team, in queries of 64 players), three times each on the quiet machine:

    | Favourites      | Queries | Times (ms) | Stage 16 (ms)                          |
    | --------------- | ------- | ---------- | -------------------------------------- |
    | 125 NBA players | 2       | 24, 22, 22 | —                                      |
    | 70 NBA players  | 2       | 22, 22, 21 | 21 to 24 (`stage16-reads`, 70 players) |

  - **On screen with 70,** from the click to Nov 28's 5 games filtered to 2: 15, 20 and 30 ms.
  - No app error.

## Not driven, in one place

- The CSV head in points, because the export opens the system's Save dialog, which `drive.mjs` cannot reach (the tests cover it).
- A player's with-or-without note on incomplete play by play (the team Lineups note was driven).
- #172's late-game counts on the team pages, on Compare and in the chart (the catalogue test and #167's `unranked` code cover them).
- Timings other than (a)'s and the WNBA load's. None of mine is a measured run; the statistics worker's are.

Kept, not the owner's:

- `~/.cache/metis-dev/gate17-screens-a`, the gate copy (four leagues, refreshed on 0c56920, downloads off);
- `gate17-screens-b` and `gate17-screens-wnba-clean`, partial WNBA loads that were stopped;
- `gate17-screens-wnba-clean2`, the clean-profile WNBA load of the rerun (905 MB).

Deletion is the manager's call.

## The fixes this gate led to

- **#170, merged** (`main` 82ef169): at most `HEAVY_LEAGUES` = 2 leagues run their heavy steps at once, and a league that built closes its worker before its turn passes on; status reads no longer keep a worker open. Measured by the statistics worker: 3.65 GB at N = 2 with the hand-back, against 4.35 GB without it, and 3.45 GB at N = 1 without it. The analysis is in `refresh-leagues-in-turn.md`.
- **#172, merged** (`main` cd88c5e): F1 "1 group", F2's four late-game counts without a percentile (value and rank kept), and (d) the conference titled in the filter's chip.
- **(a), (b), (c), accepted by the manager:** the old steps' faults, not the app's.
- **Deferred to Stage 18:** a general rule for ties in a percentile, and F3, the Glossary's never-available metrics.
