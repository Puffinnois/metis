# What was measured

The headline numbers, each with its date and where it came from. The detail is in the documents linked from each section. Every number here was measured on the development machine, in WSL on 16 cores and 23 GB of memory, unless it says otherwise. On Windows, apart from the build and the packaged self-test in CI, the installer, the uninstaller and an update were run on 2026-11-16, with test builds and a local update feed ([windows-install-check.md](windows-install-check.md)), and a first load with a quit and resume the same day ("On Windows", below). A refresh on Windows and a clean machine were not checked (Plan T1104, closed with them stated).

## The first load

A first load downloads every file the dataset publishes, builds the tables and computes the models. The latest full measurement of the NBA alone is the Stage 10 gate, 2026-11-14, on the built app through the real window, from a clean profile (Plan, Stage 10); of all four leagues, the Stage 13 gate, 2026-11-22 (below).

| What                    | Measured                                                                                                                                  | Where                                              |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| Files                   | 3,025 loaded with no errors, 45 not published yet (the current season's later files)                                                      | Plan, Stage 10 gate                                |
| Download                | 1,554 MB for those 3,025 files, read from the release asset list on 2026-11-05                                                            | [nba-data-sources.md](nba-data-sources.md), "Size" |
| Time                    | 33.7 minutes, and 35.2 on a second run the same day. Most of it is the download: the files came at 0.45 to 1.73 MB/s                      | Plan, Stage 10 gate                                |
| First screens           | The leaderboards 213 seconds in, a player dashboard 214 (279 and 281 on the second run), while the load goes on                           | Plan, Stage 10 gate                                |
| Database file           | 5.32 GB at the end, 5.33 to 5.34 GB at its peak                                                                                           | Plan, Stage 10 gate                                |
| Free disk to start      | 6 GB, less what is already on disk (the check in `src/main/stats/disk.ts`, D22's limit on the file)                                       | [stats-screens.md](stats-screens.md), "Data panel" |
| Peak memory             | 2.73 GB summed over the app's processes (2.74 on the second run: 2.39 the main process with the stats worker and DuckDB, 0.28 the window) | Plan, Stage 10 gate                                |
| The limits it must keep | A 6 GB file, an hour, 4 GB of memory (D22)                                                                                                | [decisions.md](../../decisions.md), D22            |

Earlier gates on the same data loaded the same 3,025 files in 12.2 minutes (Stage 7, 2026-11-10), 12.7 (Stage 8, 2026-11-11) and 20.7 (Stage 9, 2026-11-13). The difference is the network and the machine: Stage 10's builds kept their time, and its downloads were slower ("The load took 13 minutes longer than Stage 9's", Plan, Stage 10 gate). The tier-by-tier breakdown and the play step's cost are in [nba-data-sources.md](nba-data-sources.md), "The first full load".

What the steps cost at the Stage 10 gate: building the game tables 12.7 seconds, the published tables 3.7 and 13.9 seconds, the play tables (34.9 million rows) 546 seconds, and the models (Elo, team strength, the adjusted ratings, the composites, the forecast and stability, 372,222 rows) 200 seconds.

### Both leagues, from nothing (Stage 13, T1301.9)

A first load of each league on one clean folder, one after the other, through the built stats worker (`scripts/load-report.mjs`), 2026-11-18 (`~/.cache/metis-dev/gate13`, kept). D22's limits hold for each.

| What          | NBA                                                                                 | WNBA                                                                                                                       |
| ------------- | ----------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Files         | 3,031 steps ok (3,025 files and six group tables), 45 not published yet, 0 problems | 1,499 steps ok, 1 not published yet (2019's coach file), 0 problems                                                        |
| Download      | 1,581 MB                                                                            | 294 MB                                                                                                                     |
| Time          | 26.9 minutes                                                                        | 6.3 minutes                                                                                                                |
| Database file | 5.33 GB at the end (5,329,137,664 bytes)                                            | 850 MB (849,883,136 bytes)                                                                                                 |
| Peak memory   | 2.56 GB (the worker process, in the plays tier)                                     | 1.72 GB                                                                                                                    |
| Build steps   | game tables 13.4 s, published 14.0 s, plays 425 s, models 199 s                     | identity and game tables twice (the late identity rebuild, 0.3 and 7.3 s in all), published 1.9 s, plays 93 s, models 47 s |

The WNBA's late identity rebuild (T1301.7: its overtimes before 2002 read from the play by play, a later tier) ran on this first load as it did in a refresh: every one of the 1,022 regular-season and playoff games of 1997 to 2001 has its overtimes, 63 of them in overtime.

### Four leagues, from nothing, through the window (Stage 13 gate)

The built app on a clean profile (`~/.cache/metis-dev/gate13b`, kept), 2026-11-22, driven through its own window (`scripts/stage13-first-load-steps.json`): the first-run question answered with the NBA alone, then the WNBA, NCAA Men and NCAA Women each turned on in the Data panel once the one before had finished. NCAA Women's load was stopped with 67 of 185 files in (the app killed) and finished after a relaunch (`stage13-resume-steps.json`). Memory is summed over the app's processes, sampled every 10 seconds; with each league loaded, its stats worker stays open in the main process.

| What                    | NBA                                                               | WNBA                                                                               | NCAA Men                                                   | NCAA Women                                                 |
| ----------------------- | ----------------------------------------------------------------- | ---------------------------------------------------------------------------------- | ---------------------------------------------------------- | ---------------------------------------------------------- |
| Files                   | 3,027 of 3,027, none failed                                       | 1,492 of 1,492, none failed                                                        | 184 of 184, none failed                                    | 183 of 183, none failed                                    |
| Download (as published) | 1,661 MB                                                          | 308 MB                                                                             | 805 MB                                                     | 754 MB                                                     |
| Time                    | 25.6 minutes                                                      | 6.1 minutes                                                                        | 17.5 minutes                                               | 0.6 minutes, then 16.2 after the relaunch (118 left)       |
| Database file           | 5.33 GB (5,329,661,952 bytes)                                     | 851 MB (851,193,856 bytes)                                                         | 4.31 GB (4,307,824,640 bytes)                              | 4.08 GB (4,080,807,936 bytes)                              |
| Peak memory             | 2.40 GB (2.14 the main process)                                   | 3.04 GB (2.77)                                                                     | **4.77 GB (4.50)**, the NBA and WNBA open                  | 3.34 GB (3.11), after the relaunch                         |
| Build steps             | game tables 22 s, published 6 and 11 s, plays 436 s, models 162 s | identity and game tables twice (3 and 4 s), published 2 s, plays 99 s, models 41 s | identity 26 s, game tables 72 s, plays 374 s, models 203 s | identity 24 s, game tables 63 s, plays 379 s, models 195 s |
| Links step after it     | 386 links (377 by id, 9 by name and college)                      | 189 (144, 45)                                                                      | 389 (378, 2 by name and birth date, 9)                     | 190 (144, 46)                                              |

All four files and the links file came to 14.66 GB. **NCAA Men's peak is past D22's 4 GB of process memory**: T1302.9 measured 2.98 GB loading the college leagues alone; here the NBA's and WNBA's workers were already open in the same process. Loaded alone after a relaunch, NCAA Women peaked at 3.34 GB. Loaded alone from nothing in one worker under plain Node, NCAA Men peaked at 2.96 GB. A finished load keeps memory in the process (1.72 GB at its end, 0.89 GB a minute later, 0.30 GB once its worker closes), so it is the earlier leagues' finished loads that take the four-league load past 4 GB (Plan, Stage 13 gate).

**After the fix** (D22's addition of 2026-11-22: a league's worker closes when idle and reopens on demand), the same first load on a clean profile (`~/.cache/metis-dev/gate13c`, `scripts/stage13-first-load-whole-steps.json`, all four whole in one session), 2026-11-22 evening: every file loaded and every check passed, peaking at **3.08 GB** across the app's processes (2.82 GB the main process). Per league: the NBA 2.45 GB (48.2 minutes, 37 of them the downloads, slower than the morning's 15), the WNBA 2.37 GB (6.6 minutes), NCAA Men 3.08 GB (19.4 minutes), NCAA Women 2.96 GB (18.3 minutes). Switching through the four loaded leagues (`scripts/stage13-switch-steps.json`, 24 switches, half of them after waiting longer than the idle delay) peaked at 1.24 GB (1.22 GB before). A switch, from the league menu to the new league's first board: warm, the median 167 ms and at worst 262 (185 and 302 before); cold, the worker closed, the median 664 ms and at worst 774 (the build before closed none, 192 and 260). A restart then opened every league at once (a leaderboard 30 ms after the page was ready), downloaded nothing (each league tried within the day) and peaked at 1.07 GB; the links step ran after each league's launch refresh, every count unchanged. A forced refresh of each league (`scripts/load-report.mjs --force`) tried only open seasons: the NBA 178 of its files in 0.7 minutes (136 ok, 42 not published yet, 45 unchanged), the WNBA 8 (all unchanged), NCAA Men 43 in 2 minutes and NCAA Women 39, sealed seasons untouched (2,883, 1,472, 142 and 140 files sealed).

### The WNBA from nothing, and an upgraded profile (Stage 16 gate)

On 2026-11-23, at `edac65b`, through the app's own window (Plan, Stage 16 gate). Stage 16 changed no source, loader or builder, so the four-league load was not run again. The WNBA alone on a clean profile: 6.2 minutes, 1,492 of 1,492 files, 308 MB downloaded, an 854 MB file, 2.00 GB peak over the app's processes (1.73 GB the main process); at Stage 13, 6.1 minutes, 308 MB, 851 MB, and 2.37 GB in the whole-run load. A 1.2.0 four-league profile (a copy of Stage 13's load) on the 1.3.0 build: migration 004 applied, its saved views and theme kept, nothing downloaded or rebuilt. The gate found two faults, fixed before a rerun at `64736db`: a Favourites section worded its season through the league on screen (#123), and the status line's date came from ESPN's box scores, a day ahead of the NBA's schedule and of every screen (#124; now the last played game in the league's `game` table: the NBA Nov 20 against Nov 21 before, the other leagues unchanged). The rerun drove the four-league page, the WNBA page, the status line in each league, Games, and "files loaded, no tables yet" on a copy of the WNBA profile with its built tables dropped (status line and empty screens as stated, nothing downloaded). `stats.status()` reads in 6 to 42 ms through the IPC; its query alone in about 1 ms.

### Four leagues from nothing, and the upgrade from 1.3.0 (Stage 17 gate)

On 2026-11-30 and 2026-12-01, the data side of the gate (Plan, Stage 17 gate), at `0c56920` (`main`) and on #170's build for the refresh in turns. Every measured run was on a quiet machine: before each, no Electron, drive, load or test of another session ran (`pgrep`), and a sampler logged every 30 s any other app's process, finding none. Memory is summed over the app's processes every 5 s (`scripts/lib/sample-memory.sh`); "main" is the main process, which hosts every league's stats worker as a thread.

**From nothing, through the window** (`~/.cache/metis-dev/gate17-load`, `scripts/stage13-first-load-whole-steps.json`: the first-run question answered with the NBA, then each league turned on in the Data panel once the one before had finished), 16 of 16 checks, no file failed, the app log clean:

| What          | NBA                                  | WNBA                                | NCAA Men                            | NCAA Women                           |
| ------------- | ------------------------------------ | ----------------------------------- | ----------------------------------- | ------------------------------------ |
| Files         | 3,051 of 3,051                       | 1,492 of 1,492                      | 184 of 184                          | 183 of 183                           |
| Download      | 1,687 MB                             | 308 MB                              | 824 MB                              | 769 MB                               |
| Time          | 26.7 min (files 14.8, building 11.9) | 21.7 min (files 18.9, building 2.8) | 20.7 min (files 9.8, building 10.9) | 21.9 min (files 10.8, building 11.1) |
| Database file | 5.44 GB (5,442,383,872 bytes)        | 0.90 GB (900,476,928 bytes)         | 4.46 GB (4,459,343,872 bytes)       | 4.22 GB (4,217,122,816 bytes)        |
| Peak memory   | 2.54 GB (2.24 main)                  | 2.17 GB (1.87)                      | 2.97 GB (2.67)                      | 2.92 GB (2.62)                       |

The whole load peaked at **2.97 GB**, under D22's 4 GB (Stage 13's same load, before the idle close: 4.77 GB). The WNBA took 21.7 minutes against Stage 13's 6.1: its build was 2.8 minutes, the rest the download of 1,492 small files, the network's time per file, not the app's. The screens worker's rerun of the WNBA alone, from a clean profile on `82ef169` (`stage17-gate-screens.md`), took **7.1 minutes** for the same 1,492 files (4.4 of them downloading, a 905 MB file; Stage 16: 6.2 minutes and 854 MB, the difference Stage 17's tables): no regression. The leagues did not download together in this load, each turned on once the one before had finished (the NBA built by 21:47, the WNBA's files from 21:49 to 22:07), so the slow files were the network's at that hour; that was not measured further. Every league answered a leaderboard at the end. All four files are far under 7.5 GB.

**A forced refresh of each loaded league** (`scripts/load-report.mjs --force`, the worker under plain Node): nothing new since the load (NBA 131 unchanged and 43 not published yet, WNBA 8, the colleges 37 unchanged each), 0.2 minutes or less, the worker's own peak 295, 261, 276 and 262 MB.

**The upgrade from 1.3.0**, on a copy of `gate13c`'s four 1.3.0 files (`~/.cache/metis-dev/gate17-upgrade`; `gate13c` only copied from, never opened):

- **Paused first** (each league's refresh paused in the copy): every league opened and answered; the metrics whose tables the file lacks (`stint_n`, `pbp_go_ahead`, `pbp_sa`) read "Built at this league's next refresh." in all four leagues; rTS%, on-off TS% and the z-score mode read values; no error; 1.58 GB peak. Stage 13's every-screen steps on it: 112 OK and 33 mismatches, every one a selector the screens have changed since (the team chooser, the category tabs, the Shooting tab, the rail's search); the categories worker's drive of every screen replaces them. The three of them that looked like faults were the old steps too: Cooper Flagg is found, the favourite team's star shows, and the favourites filter answers in 22 to 24 ms.
- **The first refresh, every league on, side by side** (1.4.0 as it stood): every league rebuilt, no error, 17.2 minutes, but **4.21 GB** peak over the app (3.92 main), while the NBA's, NCAA Men's and NCAA Women's plays steps ran together: **past D22's 4 GB**. Each league refreshed alone from its 1.3.0 file, the worker under Node: NBA 2.36 GB (11.9 minutes), WNBA 1.44 (1.3), NCAA Men 2.93 (12.9), NCAA Women 2.94 (12.0).
- **The remedy** (#170): at most N leagues run their heavy steps at once, the others waiting with their reads answered and the words "Waiting for … to finish" on screen. At N=2 with the turn passed as a refresh ends: 4.35 GB (4.06 main), 28.2 minutes: the peak at a hand-over, the finished league's worker still holding its memory. A finished league's worker holds 1.3 to 1.4 GB until it closes, 60 to 75 s after its refresh: at the end of the last turn the app held 2,038 MB from 15 to 60 s, then 669 MB from 75 s on; at the hand-overs of the N=1 run 3,229 MB at 63 s to 1,826 at 78, and 3,534 at 61 to 2,147 at 76 (1.40 and 1.39 GB given back). At N=1 the same way: 3.45 GB (3.16 main), 40.0 minutes. So #170 passes a turn on only once the finished league's worker has closed.
- **The gate's D22 number, #170 at `6c1bf27`** (merged as `82ef169`, its `src/` the same) (the turn passed on only once the finished league's worker has closed, N=2): **3.65 GB** peak over the app (3.36 main), while the NBA's and NCAA Men's plays steps ran side by side; 30.3 minutes, no error, every league built. Turns: WNBA and NBA first, NCAA Men 6 s after the WNBA's last step, NCAA Women 20 s after the NBA's. A finished worker now closes within 10 to 30 s of its refresh's end (the NBA's: 2.62 GB at 20 s, 1.48 at 30 s; the last: 2.20 GB at 0 s, 0.77 from 20 s), and the app's output never said a worker had not closed 15 s after its build. A waiting league (NCAA Women, behind the WNBA and the NBA) answered a leaderboard in 117 ms and read "waiting for WNBA and NBA to finish" on screen.
- **Two runs of the remedy were withdrawn,** both on #170 before the hand-back: N=2 at 4.09 GB (3.80 main), whose app closed after 16 minutes with the colleges not yet built (its steps took a helper from the wrong step, and the watcher threw), and N=1 at 4.82 GB (4.54 main). Their steps read every league's status every 5 s, and a status read holds an open worker and restarts its 60 s idle timer, so no finished worker ever closed: the memory measured the watcher, not the app. The three runs above read the statuses only until the first league waits, then leave the app alone, as a user would.

**The selective rebuild on real files** (#160 had it on the NBA and NCAA Men only): copies of the refreshed WNBA and NCAA Women files, `unit_game` marked changed in one, the recipe version unset in the other. Selective: WNBA 21.1 s, 329,465 rows, `unit_game` and `player_on_court`; NCAA Women 107.2 s, 17,127,821 rows, `play_lineup`, `unit_game`, `player_on_court` and `pub_lineups`. Full: 109.2 and 371.5 s. `scripts/check-rebuild.mjs`: **90 of 90 tables equal** in each league; in the selective copies only those tables moved blocks (161 and 138 others kept), the files unchanged in size.

### On Windows

One first load on Windows, 2026-11-16, measured by the manager (Plan T1104). The machine was the owner's: Windows 11 Home build 26300, an Intel i7-13620H, 31.7 GB of memory (9.1 GB free at the start) and 151.5 GB of free disk. It was in use for other things during the run, a browser playing video and other apps, so it was a clean profile, not a clean machine. The build was the test build 0.8.1 of run 43939122396, the app as on main at that run with its own data folder, installed silently for the current user.

| What                 | Measured                                                                                                                                                                                         |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Files                | 3,025 of 3,025 loaded (Data panel), all in by about 15:29, about 20 minutes after launch                                                                                                         |
| Time                 | 76.1 minutes from launch to the last write (15:08:51 to 16:24:57), one second of it closed. About 20 minutes for the downloads and file loads, about 56 for the build steps after them           |
| First screens        | The leaderboards with 2026-27 data between 3 min 10 s and 4 min 15 s after launch (807 of 3,070 files at 3:10, the leaderboards up with 1,339 at about 4:15)                                     |
| Quit and resume      | Quit at 15:13:05 with 1,339 files in: every process gone within 1 second, no WAL beside the 533,737,472-byte file. Relaunched at once, the leaderboards showed and the load carried on           |
| Database file        | 5,319,176,192 bytes at the end. Free disk went from 151.5 to 146.4 GB                                                                                                                            |
| Peak memory          | 2,031 MB working set and 2,022 MB private, summed over the app's four processes, sampled every 15 seconds, both at 16:24:00                                                                      |
| CPU                  | 5,620 CPU-seconds in the main process, about 1.2 cores on average over the run                                                                                                                   |
| After the load       | The player dashboard, the standings with SRS and a game's page with Elo and the game-flow chart answered. Quitting took 7.5 seconds; relaunched, the app opened with data and did not load again |
| Against D22's limits | The file and memory are inside. The time, 76 minutes, is outside, on a machine in use                                                                                                            |

The build steps took about 56 minutes, against about 13 in WSL at the Stage 10 gate. Only the file's size over time is known (4,679 MB until after 15:39, 4,704 at 15:49, 4,845 at 15:59, 5,073 from 16:09): the profile was deleted before the sync log was read, so the time of each step was not. Why they ran four to five times slower than in WSL is not established. Candidates, none tested: other load on the machine, Windows scheduling a background window's process on efficiency cores, real-time antivirus scanning of the database file, and DuckDB's thread count on Windows.

A second first load the same day, on the same machine (6 performance and 4 efficiency cores, the Balanced power plan, on mains power, in use) with the same test build and a clean profile, took 105.6 minutes (16:53:10 to 18:38:44). It ran 3,031 steps with 45 skipped, into 5,340,147,712 bytes, with memory at about 2.0 GB at its peak. This time the app's sync log was read:

| Step              | On Windows                    | In WSL, Stage 10 gate |
| ----------------- | ----------------------------- | --------------------- |
| File loads        | About 29 minutes, 16:53–17:22 |                       |
| `stats:published` | 90 seconds (two runs)         |                       |
| `stats:plays`     | 3,933 seconds                 | 546 seconds (7.2×)    |
| `stats:models`    | 668 seconds                   | 200 seconds (3.3×)    |

Sampled about every 16 seconds, the app used 1.2 to 1.3 cores throughout. The summed utility of the 4 efficiency cores was about 210 to 260 of 400 during the load and about 83 after it; that of the 12 performance-core threads about 70 of 1,200. Defender averaged 4% of a core during plays and 12% during the file loads, disk writes about 1 MB/s during plays, and `stats-tmp` peaked at 59 MB during the file loads and was empty during plays and models. Windows reported no power-throttling setting of the app's own, and a Normal priority, the whole time.

A fixed single-thread test, started the same way as the app (from a background session), took 26 to 28 seconds by default, 29.6 pinned to the efficiency cores, 12 to 17 pinned to the performance cores, 22 at AboveNormal priority, 20 at High, and 8.4, twice, after opting out of execution-speed throttling. The app now opts out at startup on Windows ([`src/main/fullSpeed.ts`](../../src/main/fullSpeed.ts)). Not established: why plays ran 7 times slower when the single-thread test gives about 3 times; whether an app launched from the Start menu and kept in front already gets the performance cores; and whether opting out speeds up the real load, which the third load below measured.

A third first load the same day, on the same machine and setup with a clean profile, used a test build that makes the call (run 43990003214). The app logged "full speed: set", and Windows reported the setting (ControlMask 1, StateMask 0) on the main process for the whole load. It took 46.8 minutes (19:58:09 to 20:44:55), into 5,322,846,208 bytes, with memory at about 2.0 GB at its peak (working set 2,044 MB) and `stats-tmp` at 35 MB.

| Step              | Third load, with the call     | Second load, without | In WSL, Stage 10 gate |
| ----------------- | ----------------------------- | -------------------- | --------------------- |
| Whole load        | 46.8 minutes                  | 105.6 minutes        | 33.7 minutes          |
| File loads        | About 24 minutes, 19:58–20:22 | About 29 minutes     |                       |
| `stats:derived`   | 11.5 seconds                  | 26.9 seconds         |                       |
| `stats:published` | 8.4 and 31.1 seconds          | 90 seconds together  |                       |
| `stats:plays`     | 1,124.6 seconds               | 3,933 seconds        | 546 seconds           |
| `stats:models`    | 198.2 seconds                 | 668 seconds          | 200 seconds           |

The app used 1.20 cores on average. The summed utility of the performance-core threads averaged 358 of 1,200 (about 70 in the second load), and that of the efficiency cores 151 of 400 (210 to 260). Defender averaged 12% of a core over the load, 25% in the first 20 minutes and 3% after.

The load was short six files. Six ESPN 2002 files (player box scores, player seasons, team seasons, game rosters, standings and officials) each failed with HTTP 502 from the GitHub release download between 20:03:04 and 20:03:57: 3,025 steps succeeded, 45 were skipped and 6 failed, and the run did not try them again before it finished. On this run the time, the file and the memory are inside D22's limits, for a load missing those six files. Plays still takes about twice WSL's time, and why is not established. Not checked: a launch from the Start menu with the window kept in front, and whether the six files arrive at the next refresh.

## Refreshing

| What                                                | Measured                                                                           | Where                                                             |
| --------------------------------------------------- | ---------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| A daily refresh with nothing new, forced            | 173 files tried in 21 seconds, 129 unchanged and 44 not published yet (2026-11-14) | Plan, Stage 10 gate                                               |
| A daily refresh with the season in progress changed | 27 seconds; the play step rebuilt 2026-27 alone in 3.3 seconds (2026-11-13)        | [nba-data-sources.md](nba-data-sources.md), "The first full load" |
| The models step for the season in progress          | 3.7 seconds                                                                        | Plan, Stage 10 gate                                               |
| Quit and relaunch after a first load                | The load resumes as finished: the sync log gains no row                            | Plan, every gate from Stage 7                                     |

## Speed

The budget: a click to its table on screen in under 500 ms on the full database, and a screen never waits behind a refresh. Measured at the Stage 10 gate, 2026-11-14, on the full database (Plan, Stage 10 gate):

| What                                                            | ms                               |
| --------------------------------------------------------------- | -------------------------------- |
| A leaderboard of ten columns, in the stats worker               | 128                              |
| A leaderboard of 40 columns (the column picker's limit)         | 480                              |
| Every season by season for every player                         | 449 to 482                       |
| Clicks in the window, on a quiet machine                        | 48 to 453                        |
| Clicks during the models step's heaviest minute of a first load | Up to 674 (the player dashboard) |

At the Stage 13 gate, 2026-11-22, `scripts/engine-speed.mjs` on the four-league load: NCAA Men's 2025-26 worst read 465 ms (by opponent; 40 columns 229 ms median) and NCAA Women's 457 ms (447; 217), inside the budget as at T1302.9 (454 and 440); the NBA's worst 547 ms on a second run (753 on the first) and the WNBA's 466 (851), each the first read of a fresh worker, whose median is 126 and 79 ms; the NBA's 40 columns 420 ms median.

At the Stage 16 gate, 2026-11-23, on a copy of the Stage 13 load with the 1.3.0 build: the worst reads WNBA 478 ms, NCAA Men 490 and NCAA Women 491 (both by opponent), the NBA 542 ms on a second run (40 columns; 607 on the first, a new worker's first read), as at Stage 13 (466, 465, 457, 547). The favourites' reads: the favourites with a linked player 10 to 15 ms, the `places` read for a favourite 3,000 rows deep on an NCAA Men board 61 to 69 ms (the board 111 to 127), Games' filter for 70 favourite players 21 to 24 ms, the Favourites page's NBA section 91 to 104 ms, the injury report's listings 112 to 121 ms. The Favourites page with four leagues paints in 363 to 392 ms (639 on the first open after a launch, a worker opening cold), and with 117 players and 33 teams in 478 to 515 ms.

One click read over 500 ms outside a load: Shrunk rates on the player board, 579 ms in the full scripted run, each turn of the toggle being a new query of the board's sixteen columns. The play-level reads of Stage 9 are 63 to 322 ms from a click (Plan T907, 2026-11-13). Every screen's numbers, stage by stage, are in [stats-screens.md](stats-screens.md), "Speed"; `scripts/engine-speed.mjs` times the engine on a real load.

At the Stage 17 gate, 2026-12-01, quiet, on 2025-26: the code against 1.3.0's, on the same file with the same queries (v1.3.0's `engine-speed.mjs`, run by the `v1.3.0` build and by `0c56920`, each on its own fresh copy of `gate13c`'s 1.3.0 NBA and NCAA Men files, and by `0c56920` on the Stage 17 load; second runs, medians). NBA, the sum of 32 reads: 3,476 ms on 1.3.0, 3,623 on 1.4.0 (+4 %), 3,684 on the new load (+6 %); its 40 columns 455, 486 and 514 ms (worst 495, 538, 555); by opponent 283, 282 and 283. NCAA Men, 36 reads: 2,937, 2,961 (+1 %) and 2,987 (+2 %); by opponent 486, 486 and 487 (worst 504, 500, 507). Against the Stage 16 gate's worst reads, on its own queries: the NBA's 40 columns 555 ms against 542, NCAA Men by opponent 507 against 490. A new worker's very first read after a copy: 2,080 ms on 1.3.0, 1,208 on 1.4.0, 1,030 on the new load; on a second run 549, 634 and 683 (Stage 16: 607 and 538). **Held.** 1.4.0's own `engine-speed.mjs` times shapes Stage 16 did not, first measured here (second runs, on the Stage 17 load, median and worst): the board ranked among the tab's qualified rows (`rankAmong`, which only the college boards ask), 40 columns, NCAA Men 252 and 270 ms, NCAA Women 257 and 290; on the NBA, where no screen asks it, 587 and 645 ms, and on the WNBA 452 and 509. The filtered boards (D51), NBA / WNBA / NCAA Men / NCAA Women: age and height that season 163 / 123 / 64 / 51 ms; a metric shown, per game 159 / 119 / 79 / 67; a metric not shown 177 / 109 / 81 / 72; every season, born outside one country 216 / 107 / 98 / 101; teams by arena 35 / 28 / 30 / 32. The first comparison of the gate, 1.4.0's script against Stage 16's numbers, read 6 to 19 % slower: those were new queries against old ones, which the comparison above told apart.

At T1914, 2026-12-03, on the full four-league database (`t1903-main`), three launches each, timed from the window's navigation start (Electron's own start, the same for both, is not in it): the shell paints at 243 to 259 ms with or without a place to restore, as on main. A league reopened on a player's page with a date range and the game log shows its rows at 1,151 to 1,234 ms, against 917 to 952 ms for main's (5211228) home and 915 to 979 ms for T1914's own home; the 0.2 to 0.3 s more is the player page's own reads, accepted by the manager. Back and Forward's live arrows measure 7.9 to 11.3:1 on the nav in Light, Grey and Dark with league styles on and off (NBA, WNBA, NCAA Men), the greyed-out ones 1.5 to 1.9:1.

At T1912, 2026-12-03, on the full four-league database (`t1903-pictures`, a copy for 1.4.1), the NBA home in Grey, without network, five runs each, medians: the boards paint 213 ms after a reload on 1.4.1, 278 ms on this branch with no favourite (the row reads nothing), and 283 ms with a team and four players; back on the home, 89, 108 and 128 ms. The gap between 1.4.1 and the branch is there with no favourites, so it is main's since 1.4.1 (the redesign), not the row's: the speed task (T1909) starts from these three figures. The row is filled 366 ms after a reload (357 to 388), about 83 ms after the boards; back on the home it shows with the boards and reads nothing, the 20 ms more being its cards drawn. At 1280 × 720, the first row of boards begins at 307 px without the row and 415 px with it (a row of cards 92 px high): without, the four boards are whole (to 645 px); with, each board's leader and figure are on screen (the figure ends at 554 px) and four of the five rows below it, the fifth cut (the board ends at 753 px), so the cards were not made shorter. The favourites list is held before the boards paint: after a reload the row's element is there at 168 to 204 ms and the boards' leaders at 242 to 281 ms (three runs, from the navigation's start), so the row never pushes the boards down.

At T1909's first part, 2026-12-04, on the full four-league database (`t1903-main`), quiet (load average 0.2 to 1.5), in the built app with a real mouse, before (`41563ef`) and after: a page already read (a player's page again, the home again, Per game again) is on screen 69 to 172 ms from the press, against 157 to 647 ms; tabs, sort heads, rows and the nav act on the press, what they do running as a transition, and every click timed is acknowledged within 100 ms (the slowest, the NBA's Players with its 468-row rail, 72 to 80 ms, and its player page again, 56 to 64, left to the rail's virtualisation in the second part). A new read settles inside 500 ms but the NBA's first player page (522 to 558). The renderer's heap after a walk of sixteen pages from the home: 22.2 MB (NBA) and 29.3 (NCAA Men) against 1.4.1's 9.0 and 8.9; the store is bounded at 400 answers and about 64 MB. A refresh of the NBA dropped its kept answers and left the WNBA's. The home's first paint after a reload: 219 ms, against 231 on `41563ef` and 193 on 1.4.1; the 26 ms left are the pictures' 15 to 20 and the redesign's weight. Every figure and how it was taken: [stats-screens.md](stats-screens.md), "Stage 19: a click acknowledged, a page kept".

At T1909's second part, 2026-12-04, on the same database, before (`3f0f25a`, load average 0.1 to 0.6) and after (load 2.0 to 2.5): the leaderboard and the player rail draw only the rows in view. A whole board, every row there, was 9,110 to 33,174 elements, reached by up to nineteen presses of Show more (2.1 s summed); it is now 1,098 to 1,321, by a scroll, and Back keeps the scroll at the end of the board. The rail with a player far down selected drew 291 rows (4,480 elements) and now draws 25 to 27. Every click was acknowledged within 56 ms; the NBA's Players screen in 16 ms, against 72 to 80. Find-in-page no longer finds the rows not drawn; the board's and the rail's search fields do. Read-ahead saved 48 to 105 ms of a player's page before, on a quiet machine, and −33 to 116 ms in the after runs. A cold player page settled 80 to 190 ms later in the timed after runs; run in turn, the two builds' first cold reads after a launch were 128 to 515 ms before and 221 to 436 after, and equal after a reload, so it is the worker's first read and the launch's refresh, not this change; the NBA's first player page is its read, the renderer working about 100 to 150 ms of it. Every figure: [stats-screens.md](stats-screens.md), "Stage 19: the long lists drawn where they are seen".

At the Stage 19 gate, 2026-12-06, quiet (load average 1.2 to 1.9 on 16 cores, nothing else running), on 2025-26: `scripts/engine-speed.mjs` (the same in 1.4.1 and 1.5.0), second runs, medians, each build on its own fresh copy of the upgraded 1.4 profile's NBA and NCAA Men files (`gate19-up`), and 1.5.0 on the four-league load (`t1902-colours`):

| Read                                               | 1.4.1     | 1.5.0        | 1.5.0, four-league load |
| -------------------------------------------------- | --------- | ------------ | ----------------------- |
| NBA, the sum of 39 reads                           | 5,453     | 5,119 (−6 %) | 5,655                   |
| NBA, 40 columns (worst)                            | 567 (583) | 533 (539)    | 522 (532)               |
| NBA, 40 columns ranked among the qualified (worst) | 637 (703) | 593 (624)    | 602 (655)               |
| NBA, by opponent                                   | 348       | 325          | 352                     |
| NCAA Men, the sum of 42 reads                      | 4,001     | 3,759 (−6 %) | 4,052                   |
| NCAA Men, by opponent (worst)                      | 553 (585) | 552 (562)    | 597 (675)               |

The worst read of a run is a new worker's first: 818 ms on 1.4.1, 705 on 1.5.0 (952 and 1,920 on the first runs, the files just copied). The reads over 500 ms are the same as 1.4.1's and no slower: the NBA's 40-column boards and NCAA Men by opponent. On the upgraded 1.4 files, still paused, the age-and-height and arena filters answer no row: the attributes table is built at the league's next refresh. On the four-league load they answer 203 and 30 rows.

## Agreement with the sources

How far the numbers agree with what the sources publish, per season. Each line names its tolerance. The full tables are in [nba-agreement.md](nba-agreement.md) (written by `scripts/check-agreement.mjs`), [nba-plays-agreement.md](nba-plays-agreement.md) (written by `scripts/check-plays.mjs` on 2026-11-13) and [nba-data-sources.md](nba-data-sources.md). At the Stage 10 gate the agreement report found no problems across 34 seasons.

**At the Stage 13 gate** (2026-11-22, the four-league load above): `scripts/check-agreement.mjs` found 0 problems for the NBA (34 seasons) and 0 wrong for the WNBA, NCAA Men and NCAA Women; the NCAA record books' champions are the app's leaders in 53 of 55 men's and 58 of 60 women's category-seasons, every difference a stated one ([ncaa-agreement.md](ncaa-agreement.md)); the college models check as at T1302.8 (Elo's Brier 0.1855 and 0.1600). The NBA's and WNBA's sealed seasons are unchanged by the college and link work: every season's player-game count and sums (points, rebounds, assists, field goals, threes), team-game count and points, top scorers and game count equal the Stage 12 gate's load (`gate13`, 2026-11-18). The links equal the research's, pair for pair and method for method ([player-links.md](player-links.md)).

**Box scores and seasons (Stages 4 to 6)**

- Season lengths: 33 of 33 finished seasons have their real number of games, the short ones included; 2025-26 has its 1,230 regular-season games (Plan T407).
- Players add up to their team on 99.9 to 100 % of team-games, on every count (Plan T501).
- Each side's player lines add up to the final score, exactly, in every season but 1994-95 (98.6 %, 15 points at worst) and two games off by 4 (Plan T605; nba-agreement.md, "Box scores against the final score").
- The season tables against the NBA's published season totals: the top 20 scorers match on points and games, 20 of 20, in every season from 1996-97; wins and losses match for every team (Plan T502).
- The formulas against the NBA's published rates: FG%, 3P%, FT%, eFG%, TS%, 3PAr and the scoring shares agree for 96.6 to 100 % of players within the published rounding (Plan T503).
- The standings: wins and losses match the box scores for every team of all 32 seasons; ESPN's matches on record, games back and streak in all 26 it has (Plan T604).

**What the NBA publishes per season (Stage 7)**

- The league dashboards, tracking, hustle, play types, matchups and SportsDataverse's impact models, read back through the engine, equal the raw files on every player-season compared, with rebuilt rates within the published rounding (Plans T702 to T707). Five players with 0 minutes or possessions read blank where the NBA prints 0.
- Published lineups: 5,322,289 stored values equal the raw files; the 381,053 percentages worked out on read are within the published rounding, 0.0005 (Plan T710).

**From the play by play (Stage 9)**

- The NBA's feed rebuilds the final score on 99.7 to 100 % of games; a team's 15 box-score counts exactly on 89.6 to 98.1 % of regular-season team-games (98.3 to 100 % within 1), a player's on 98.8 to 99.8 % (Plan T901).
- ESPN's feed matches team-games on 77 to 93 % a season from 2006-07, except 2012-13 (46 %), 2015-16 (34 %) and 2016-17 to 2017-18 (53 to 69 %). It is kept for checks, not read by the screens (Plan T901).
- Possessions' points equal the team's on every team-game from 1997-98 but three (Plan T901).
- Shots against the box score's FGA, FGM, 3PA and 3PM together: 99.6 to 100 % of regular-season team-games, every playoff team-game (Plan T903).
- On court, from the plays: plus-minus matches the box score on 95 to 97.5 % of player-games a season to 2011-12 and 89 to 94 % after (within 2 on 95 to 99.7 %); minutes within a minute on 92 to 99.6 % (Plan T904).
- Clutch: a hand count of one game's 52 clutch plays equals every player's and both teams' totals (Plan T902).

**Metis's own models (Stage 10)**

- SRS against Basketball-Reference's published values for 116 teams in four seasons: all within 0.01 (Plan T1001).
- Elo's Brier score from 1995-96, over 39,453 games: 0.2090, against 0.2412 for the league's home win rate and 0.2156 for SRS to date (Plan T1002).
- The playoff field: fed every completed regular season from 1993-94 to 2025-26, the code gives the real field and first-round pairs in 66 of 66 conference-seasons (Plan T1003).
- PER, Win Shares and BPM against Basketball-Reference for 35 player-seasons: PER, OWS, DWS and WS within 0.3 on 28 of 28, BPM within 0.5 on 23 of 28 (Plan T1005).

At the Stage 17 gate, 2026-11-30, on the load from nothing (`gate17-load`), every check from the source's side, every season each file holds, the counts equal / differing / blank / with no engine row; every script exited 0 and no failure was found:

- `check-agreement.mjs`: the NBA's 34 seasons, 0 problems with games, teams or keys; the WNBA, NCAA Men and NCAA Women 0 wrong.
- `check-published.mjs`, NBA: BOBAN, the box prior and REML RAPM 132,229 / 0 / 455 / 6 (the 439 projected spreads of 1997-98, 16 sides with no possessions, player 775 in 1996-97, as at #130); published fantasy points 42,304 of 42,304; records by situation 17,143 of 17,143; current impact 90,927 / 0 / 0 / 17,613 (the 1,957 player-seasons with no regular-season line, 9 values each); RAPTOR 136,360 / 19 / 0 / 8 (#147's disclosed); rolling windows filled 270,351 / 0 / 0 / 109 (#152's), none read where unfilled. WNBA: BOBAN 14,484 of 14,484; fantasy 14,246 / 0 / 0 / 2 (player 100069, no line in 1997-98); records 7,414 of 7,414; rolling 70,705 / 0 / 0 / 22.
- `check-college-sides.mjs`: every women's row placed and equal; team-games equal on 99.5 to 99.98 % of a season, the rest within 12. `check-college-lines.mjs`: both rule counts 0; no link resting on under half its lines (0 of 6,964 and 0 of 4,402). `check-college-situations.mjs`: tags and possessions equal on every team-game and player-game (men 388,260, 3,291,700 and 391,548; women 366,084, 3,100,315 and 368,844), teams and opponents through the engine equal; players 237,154 of 237,600 (446 with no row) and 198,603 of 198,824 (4 differing, player 5184395 in 2023-24, the player with two ESPN ids; 217 with no row).
- `check-play-counts.mjs`: every count equal, none missing or extra: player-games 292,108 / 40,019 / 197,034 / 160,407 each, team-games 79,308 / 14,036 / 65,296 / 61,512, scoring attempts through the engine 15,036 / 4,921 / 56,387 / 45,019.
- `check-formulas.mjs`: every formula equal; on-court points 15,047 of 15,049 (NBA), 4,930 of 4,933 (WNBA), 56,254 of 56,398 with 1 differing (NCAA Men) and 44,937 of 45,003 with 2 (NCAA Women), the differing and missing being on-court rows of a season type with no box-score line, as #163 stated.
- `check-on-off-rates.mjs`: all 39 rates of every player-season equal in the four leagues.
- `check-stints.mjs`: the three metrics equal on 15,053 / 4,930 / 56,387 / 45,020 player-seasons; the colleges' rows equal to a recount on every row; time within 60 s of the box score 99.36 / 98.63 / 98.25 / 95.89 %.
- `check-highs.mjs`: every high, threshold count, double-double and streak equal, none differing, blank, missing or extra (NBA regular season 108,890 highs, 109,551 thresholds, 84,270 streaks; NCAA Men every counted type 1,098,420, 1,189,955, 915,350).

## Team colours and the theme (Stage 19, T1902)

Measured on 2026-12-03 on a copy of the Stage 13 gate's four-league load (`gate13c`, loaded 2026-11-22), copy `~/.cache/metis-dev/t1902-colours`. Every team-season of every league each file holds (NBA 1993-94 to 2026-27, WNBA 1997 to 2026, the colleges 2021-22 to 2026-27), counted from `team_attributes` after the rebuild; the games from the `game` table, every type. `scripts/team-colours.mjs` reads them; `tests/renderer/lib/teamThemeReport.test.ts` measures them (run by hand, its header says how); `tests/renderer/lib/teamTheme.test.ts` checks every distinct colour pair of the load on every run (`tests/fixtures/team-colours.json`).

**Where the colours come from.** ESPN's colours do change by season in the games' tables (Phoenix 23006a to 29127a in 2022-23, Miami 000000 to 98002e), and the schedule and the team box score agree on every team-season of the four leagues. ESPN's team-season file does not: it carries the colours of the day it was written into every season it lists, and differs from the games on 213 of the WNBA's 293 team-seasons both hold, so it is read only where no game has a colour (`team_attributes`, `stats-database.md`).

| Team-seasons                         | NBA   | WNBA | NCAA Men | NCAA Women |
| ------------------------------------ | ----- | ---- | -------- | ---------- |
| In `team_attributes`                 | 1,005 | 380  | 4,287    | 3,760      |
| Another season's pair (borrowed)     | 217   | 8    | 0        | 0          |
| No colour                            | 0     | 43   | 1,158    | 533        |
| One colour only                      | 4     | 12   | 935      | 1,125      |
| Two, identical                       | 5     | 0    | 13       | 14         |
| Two, near-identical (accents < 0.10) | 144   | 0    | 181      | 188        |
| Division I with no colour            |       |      | 9        | 0          |
| Teams (latest season) with no colour | 0     | 4    | 403      | 213        |

Counted after the borrow (version 5, below). Before it the NBA had 170 team-seasons with one colour (every team of 1993-94 to 1998-99, whose games carry an alternate and no primary) and 56 identical (Chicago's and Miami's 000000/000000 and their like); the WNBA had 51 with no colour, its early seasons and folded teams. The colleges' are mostly teams outside Division I, which ESPN lists as opponents without colours.

**One pair, not two modes.** A team-season takes the pair published in the most rows of its first source, as one row (the rule and its tie-break in `stats-database.md`). Three NBA team-seasons change their alternate during the season in the box scores: Utah's 2020-21 and 2021-22 and Orlando's 2020-21. Against the earlier pick, where each colour was the most common in its place apart, the pair rule changes no NBA, WNBA or NCAA Men team-season, and one NCAA Women team-season: Virginia's 2025-26, from 232d4b/232d4b to 232d4b/f84c1e. Step time with the pair rule: 268, 147, 619 and 529 ms.

**Black, white and identical colours,** counted from the game tables (schedule and team box score), every season each file holds, by team-season:

| Team-seasons in the game tables      | NBA   | WNBA | NCAA Men | NCAA Women |
| ------------------------------------ | ----- | ---- | -------- | ---------- |
| All                                  | 1,070 | 424  | 4,287    | 3,745      |
| A primary or alternate 000000/ffffff | 253   | 37   | 1,376    | 1,558      |
| Primary and alternate identical      | 56    | 0    | 13       | 14         |
| Identical and black or white         | 51    | 0    | 0        | 0          |

The NBA's identical black pairs are Chicago's and Miami's 000000/000000 in every season from 1999-2000 to 2021-22, and Portland's in 1999-2000, 2000-01 and 2019-20 to 2021-22. Those three teams' games publish red from 2022-23 (Chicago ce1141, Miami 98002e, Portland e03a3e) with black as the alternate. The manager ruled those black-on-black pairs ESPN's filler (2026-12-03): `team_attributes` gives such a season another season's pair (below), and the source tables keep them as published. A black primary with another alternate is a real pair and stays. Black primaries elsewhere in the NBA are San Antonio's and, for some seasons, Brooklyn's, Philadelphia's (000000/f1f2f3 in 2001-02 to 2018-19, and 000000/e01234) and Utah's 2023-24 and 2024-25. White appears only as an alternate (Boston, Brooklyn, New Jersey). The identical non-black pairs are Charlotte's 1d1060 in 2019-20 to 2021-22, Golden State's 1d428a and Utah's fff21f in 2022-23. In the WNBA, black is an alternate (Golden State, Las Vegas, New York, Portland) or a primary with a silver alternate (Las Vegas 2018 to 2022, San Antonio 2003 to 2017); none is identical. The colleges' identical pairs are Minnesota's 981a31 in 2021-22 (and 2022-23 for the women), San Diego's 2f99d4 and Wright State's cba052 in every season.

**A season without a pair of its own** (no primary after the three places, or black on black) takes the pair of the nearest season in which the same team has the same name and a pair of its own, the later on a tie, and `colour_season` names the season it was published for (`stats-database.md`). A pair never crosses a change of name (the manager's ruling of 2026-12-03). Rebuilt at version 5 on the copy, the step took 271, 150, 605 and 594 ms.

| Team-seasons                   | NBA | WNBA | NCAA Men | NCAA Women |
| ------------------------------ | --- | ---- | -------- | ---------- |
| Borrowed                       | 217 | 8    | 0        | 0          |
| Left without because of a name | 4   | 10   | 0        | 5          |

The gap in seasons, NBA: 1 to 6 seasons for 169 (31, 30, 28, 28, 26, 26), 7 and 8 for 3 each, 9 to 29 for 2 each; the largest is 29, Chicago's and Miami's 1993-94, which take their 2022-23 pair. WNBA: 1 to 7 seasons (2, 1, 1, 1, 1, 1, 1).

The NBA's, by team, with the season the pair is taken from: every team of 1993-94 to 1998-99 takes its 1999-2000 pair (Atlanta, Boston, Charlotte Hornets, Cleveland, Dallas, Denver, Detroit, Golden State, Houston, Indiana, the Clippers, the Lakers, Milwaukee, Minnesota, New Jersey, New York, Orlando, Philadelphia, Phoenix, Sacramento, San Antonio, Seattle, Utah, the Washington Wizards of 1997-98 and 1998-99; and Toronto and Vancouver, whose first season is 1995-96), but Chicago and Miami, whose 1993-94 to 2021-22 all take 2022-23 (ce1141/000000, 98002e/000000), and Portland, whose 1993-94 to 2000-01 take 2001-02 (000000/bac3c9), 2019-20 takes 2018-19, and 2020-21 and 2021-22 take 2022-23 (e03a3e/000000).

**Left without because of a name:** the Washington Bullets of 1993-94 to 1996-97 keep their own alternate, 002b5c, used as the primary (the Wizards' pair was the nearest); the WNBA's Orlando Miracle of 1999 to 2002 and Utah Starzz of 1997 to 2002 have no colour of their own and take the WNBA's (Connecticut's and San Antonio's pairs were the nearest); and five NCAA Women teams whose `team` row has no name in 2024-25 (William Woods, Stillman, Biola, Louisiana Christian and William Carey in their other seasons) borrow nothing, since a season with no name matches none. Vancouver and Memphis, Seattle and Oklahoma City, New Jersey and Brooklyn, and Charlotte and New Orleans borrowed nothing across their moves before the rule either.

**Spelling variants.** No borrow is held apart by a spelling variant of one name: every team-season the name rule changed is one of the above, real renames and moves. One team's names that differ only in case, punctuation or spacing, or read alike (Jaro-Winkler over 0.9), are in `team` all the same: the NBA's Charlotte Bobcats and Hornets, the WNBA's San Antonio Silver Stars and Stars (both real names), and 178 men's and 127 women's college pairs, such as Miami (OH) RedHawks and Redhawks, or Hawai'i and Hawaiʻi Hilo Vulcans. None of those colleges borrows today; one that needed to would borrow only within one spelling.

**The attribute step,** each league's whole step (three tables) timed twice on the copy, before (version 2) and after (version 3): NBA 262 and 213 ms, then 230 and 230; WNBA 156 and 108, then 130 and 111; NCAA Men 935 and 534, then 573 and 588; NCAA Women 618 and 533, then 560 and 570. The files' sizes did not change after a checkpoint: 5,338,836,992, 851,980,288, 4,308,086,784 and 4,085,002,240 bytes.

**Contrast,** of every distinct colour pair (NBA 118, WNBA 31, NCAA Men 626, NCAA Women 596 before the borrow; 96, 31, 626 and 595 after it) in both themes and the three intensities: no failure. Checked: the accent 3:1 and its ink 4.5:1 against paper, panel and panel-2 as tinted; the second colour 3:1; the ink on the hero fill 4.5:1; the fill at least 1.4:1 from the page; the theme's three inks at 4.5:1 on the tinted surfaces (`--fg-3` reads 4.64:1 at the least, its value on the neutral surfaces). In Vivid, of the distinct pairs, the accent was moved on the dark theme for 75 NBA, 14 WNBA, 487 and 462 college pairs, and on the light one for 15, 5, 66 and 64; the hero was within 1.4:1 of the page, and lifted and edged, for 33, 3, 133 and 129 on the dark theme and 4, 1, 4 and 3 on the light one; the fill was moved so its ink reads for 6, 3, 20 and 18 (the same in both themes).

**What the canvas's working rule got wrong, and what replaced it** (`project/HardCases.dc.html`, `Team.dc.html`, `Game.dc.html`):

- **The accent was mixed toward white or black.** That drains the colour as it lifts it: a navy and a black become one grey on the dark theme, and with accents mixed that way the distance below caught 1,899 of the NBA's 3,883 pairings at the canvas's 0.12. The accent is now moved in oklab lightness alone, hue and chroma kept (cut only where the screen cannot show them), and written as a hex; every shade from it is still mixed in CSS in oklab.
- **The accent was fitted against the panel only.** It is fitted against paper, panel and panel-2.
- **The ink on the hero was the better of white and near-black, unchecked.** For 6 NBA, 3 WNBA and 38 college pairs neither reached 4.5:1 (a mid grey, some reds and oranges); the fill now moves the least step that lets one do.
- **Immersive tinted the surfaces with the accent** (8 to 32 %). On a white or pale team's dark theme that took `--fg-3` to 3.17:1. Each surface is now tinted with the team's hue at the surface's own lightness (light 60/40/60/60 %, dark 50 % of paper, panel, panel-2, line), which changes its hue and not its lightness, so every ink keeps its contrast.
- **The 1.4:1 for the hero** was kept: a band is a large surface, not a graphic needing 3:1, and the band within reach of the page is edged with the second colour, fitted to 3:1.

**Two teams on one screen.** The distance is the Euclidean distance in oklab between the two primaries' accents, the least over the themes (a navy and a black are 0.26 apart on the light theme and under 0.10 on the dark). Grey (T1911) is a third theme in that least since 2026-12-03, re-measured below. Pairings of colours over all games, as first measured over Light and Dark:

| Pairings (games) under | NBA            | WNBA        | NCAA Men        | NCAA Women      |
| ---------------------- | -------------- | ----------- | --------------- | --------------- |
| All                    | 3,681 (45,602) | 485 (7,029) | 19,758 (37,118) | 18,857 (35,072) |
| 0.06                   | 732 (9,113)    | 43 (829)    | 2,797 (5,482)   | 2,637 (5,032)   |
| 0.08                   | 1,030 (12,239) | 69 (1,066)  | 3,933 (7,631)   | 3,691 (7,070)   |
| **0.10**               | 1,342 (16,370) | 95 (1,698)  | 5,012 (9,671)   | 4,721 (9,066)   |
| 0.12                   | 1,578 (19,065) | 119 (2,035) | 6,179 (11,858)  | 5,820 (11,184)  |

**0.10 is the threshold** (`CLASH_DISTANCE`). Read on samples of every band: under 0.08 the pairs are the same colour to the eye (Golden State and Dallas's blues, 0.05; Seattle and Boston's greens, 0.06; Cleveland's wine and Houston's red in 2026-27, 0.07; Las Vegas and Portland in 2026, 0.02; Louisville and the Winthrop red, 0.04); from 0.08 to 0.10 they are close on one theme (Indiana's navy and Philadelphia's black, 0.09; Dallas's royal blue and Phoenix's purple, 0.08; Minnesota's blue and Utah's black in 2024-25, 0.10, on the dark theme). Above it they are told apart (New York's blue and Utah's purple in 2025-26, 0.12; Indiana and San Antonio, 0.11; Los Angeles and Toronto in the WNBA's 2026, 0.11), which the canvas's 0.12 would have swapped.

What the rule did at 0.10, by pairing (NBA, WNBA, NCAA Men, NCAA Women), after the borrow: kept both 2,339, 390, 14,746, 14,136; the away side's alternate 1,126, 91, 4,111, 3,920; the home side's alternate where the away side has none that helps 180, 4, 753, 661; the away side in a neutral grey where neither has one 12, 0, 83, 69; unresolved, both kept and told apart by name and place, 24, 0, 65, 71. Before the borrow the NBA's were 2,460, 1,086, 182, 109 and 46. The NBA's 24 unresolved colour pairings, each listed by the first season it occurs, are navies and blues whose alternates are close too: in 1993-94 Golden State against the Bullets' 002b5c (both ways) and the Bullets against Sacramento; in 1995-96 Vancouver against Golden State, Sacramento, Utah and the Bullets, and Golden State, Utah and the Bullets against Vancouver; in 1997-98 the Wizards against Golden State and Vancouver (both ways) and Sacramento; in 2001-02 Atlanta against Indiana and San Antonio, and Indiana and San Antonio against Atlanta; in 2019-20 Memphis and Washington against Charlotte's 1d1060/1d1060, and Washington against Golden State; in 2022-23 Memphis against Golden State's 1d428a/1d428a and Sacramento. The home-alternate, neutral and unresolved steps are T1902's, not D56's.

**Re-measured on 2026-12-03 with Grey (T1911),** the report over the three themes (`teamThemeReport.test.ts`) on a load of that day (`~/.cache/metis-dev/t1903-main`). A third theme can only lower a pairing's distance, so the clash answer can change for a game in Light and Dark too: the pairings that Grey alone brings under 0.10 are 6 in the NBA (92 games, three reds against one orange-red, `#fe3310`), 8 in the WNBA (188 games, oranges against reds), 86 men's and 70 women's college pairings (140 and 108 games). The rest of the change since the first measurement is the day's newer games.

| Pairings (games) under | NBA            | WNBA        | NCAA Men        | NCAA Women      |
| ---------------------- | -------------- | ----------- | --------------- | --------------- |
| All                    | 3,681 (45,628) | 485 (7,029) | 19,796 (37,119) | 18,881 (35,070) |
| 0.06                   | 732 (9,116)    | 53 (1,067)  | 2,789 (5,284)   | 2,612 (4,895)   |
| 0.08                   | 1,036 (12,335) | 83 (1,425)  | 3,948 (7,574)   | 3,649 (6,873)   |
| **0.10**               | 1,348 (16,466) | 103 (1,886) | 5,099 (9,766)   | 4,723 (8,943)   |
| 0.12                   | 1,580 (19,074) | 133 (2,250) | 6,297 (12,008)  | 5,881 (11,140)  |

The rule at 0.10 (NBA, WNBA, NCAA Men, NCAA Women): kept both 2,333, 382, 14,697, 14,158; the away side's alternate 1,119, 98, 4,309, 4,004; the home side's alternate 179, 5, 658, 594; the away side in a neutral grey 19, 0, 69, 57; unresolved 31, 0, 63, 68. The NBA's 31 unresolved are the 24 above and seven more, all navies and blues: in 1995-96 Vancouver against Dallas, New Jersey and Orlando, and New Jersey against Vancouver; Memphis against Orlando in 2019-20, and against Dallas and Orlando in 2022-23. Every distinct pair passes in Grey at the three intensities as in Light and Dark (`--fg-3` 4.64:1 at the least); in Vivid on grey the accent is moved for 7 NBA, 9 WNBA, 76 and 74 college pairs, and the hero lifted and edged for 2, 2, 20 and 18.

**Kept results.** `teamTheme` and `gameColours` keep each result by its inputs (the pair, theme and intensity; the two pairs), at most 4,096 of each, the oldest dropped first. Timed on the NBA's 118 distinct pairs in WSL, three runs: a theme 0.21 to 0.24 ms the first time and 0.001 ms after; a game 1.0 to 1.1 ms before the change, and over 1,000 games drawn from those pairs 0.10 ms a game the first time (its themes shared between games) and 0.001 ms after.

**Not checked here:** any screen (T1905 to T1907 draw with these tokens); the league colours, which are the canvas's third-party values marked unconfirmed until T1905.

## The full leaderboard as one line (Stage 19, T1915)

Driven on the built app with `scripts/drive.mjs` at 1280×720, Grey, on the NBA player board of the full four-league database (`t1903-main`), 2026-12-04. Before is main at 91027e0 (1.4's controls with T1907's look), after is T1915.

|                                             | Before | After  |
| ------------------------------------------- | ------ | ------ |
| Controls (header's foot to the table's top) | 211 px | 56 px  |
| Table height                                | 284 px | 456 px |
| Tab stops before the first row              | 48     | 14     |

| Change                            | Pointer before | Pointer after | Keys before         | Keys after                        |
| --------------------------------- | -------------- | ------------- | ------------------- | --------------------------------- |
| The season                        | 2              | 2             | 3 (Tab×2, an arrow) | 3 (Tab×2, an arrow)               |
| The category, Scoring to Shooting | 1              | 2             | 12                  | 9 (Tab×6, Enter, an arrow, Enter) |
| The category, Overview to Fantasy | 1              | 2             | 22 (Tab×21, Enter)  | 9 (Tab×6, Enter, End, Enter)      |
| One filter (the panel open)       | 1              | 1             | 27                  | 10 (Tab×9, Enter)                 |
| The mode to Per 36                | 1              | 2             | 39                  | 9 (Tab×7, ArrowDown×2)            |

Each part was changed by real key presses in that order. The header was driven with the longest player title ("2026-27 forward results and strength leaderboard") with no view and with a view Edited: nothing clipped and no page scroll at 1280×720 or 1500×950. Edited at 1280, the view's name truncates to 184 px and the title to 436 px, each whole on hover.

Views saved by the 1.4.1 build (tag v1.4.1, built and run on a throwaway copy of the profile with refresh paused) open in this build, after migrating that `metis.db`, to the same row count and the same first 20 rows: four views, two leagues, players and teams, with a filter, shrunk rates, z-scores and a moment among them.

## The peek card (Stage 19, T1913)

Measured on 2026-12-04 in the built app on the T1902 copy of the four-league profile, at 1280 × 720 in Grey, Vivid, league styles on. The load average was 5.9 at the start of the run, just after a build, and 0.9 at its end (16 cores); a second run for the re-sort and Dark started at 0.5. The pointer is moved onto a name with three moves and then held still. **Rest** is the last move plus `REST_MS` (150 ms, T1909's rule of the pointer held still); **painted** is the card on screen with its figures, read in the frame the drive sees it. The card opens `CARD_AFTER_REST_MS` (150 ms) after the rest by design, so 150 ms of each figure is the card's own wait, and the rest is reading and drawing.

- **Not read ahead:** the first rest on that name in the session. The read-ahead (T1909) starts at that same rest, so it has the card's 150 ms to fetch.
- **Read ahead:** a second rest on the same name 2.5 s later. Its reads are in the renderer's store under the page's own keys.

| League     | Board |       | Rail |       | Chart list |       | Box score |       |
| ---------- | ----- | ----- | ---- | ----- | ---------- | ----- | --------- | ----- |
|            | not   | ahead | not  | ahead | not        | ahead | not       | ahead |
| NBA        | 269   | 183   | 179  | 193   | 186        | 177   | 182       | 169   |
| WNBA       | 196   | 177   | 186  | 180   | 176        | 177   | 179       | 169   |
| NCAA Men   | 255   | 174   | 173  | 176   | 194        | 184   | 180       | 175   |
| NCAA Women | 270   | 195   | 172  | 172   | 198        | 189   | 176       | 174   |

Milliseconds from the rest to the card painted.

- **Read ahead:** 169 to 195 ms, which is 19 to 45 ms past the card's own wait. That is within the plan's 100 ms. In every case the figures were already there when the card opened ("read 0 ms" after the open).
- **Not read ahead:** the first card on each league's boards took 196 to 270 ms, the NBA's under the build's load. Elsewhere the read-ahead's 150 ms head start was enough, so the two figures are close.
- **Totals mode:** the card reads per game. Where the player page was left in totals, the read-ahead fetches the page's own totals pool, not the card's, and the card reads its pool itself. Not measured.

The card never covered its row and stayed inside the window in every case driven. J, K and the arrows through the rail and the full leaderboard (10 keys each, in all four leagues) opened no card. The console logged no errors.

**The band's contrast, read off the screen** (WCAG ratio of the computed ink on the band's computed ground, 2026-12-04, load average 17 to 31 while other sessions built). In Vivid the band is the team's fill, so Light, Grey and Dark read almost the same. Across all 32 NBA teams the least ratio of the name and of the line under it was 4.53, in every theme. The name and the line under it read the same on each band. The three lightest bands:

| Team                   | Band         | Light | Grey | Dark  |
| ---------------------- | ------------ | ----- | ---- | ----- |
| Golden State Warriors  | 253, 185, 39 | 10.69 | 9.64 | 10.69 |
| Charlotte Hornets      | 0, 140, 168  | 4.68  | 4.68 | 4.68  |
| Portland Trail Blazers | 220, 54, 59  | 4.53  | 4.53 | 4.53  |

Subtle (one card): the name 15.77 and the line 7.86. Immersive (one card, Kevin Durant): 8.42 and 6.57.

## Motion (Stage 19, T1908)

Measured on 2026-12-04 and 2026-12-05 in the built app, on the T1902 copy of the four-league profile, at 1280 × 720, Vivid, league styles on. The load average was under 4 at the start of every run (16 cores). Each press is a real pointer press sent through the DevTools protocol.

- **Acknowledged:** the longest Event Timing entry of the press (pointer, mouse or click).
- **Slowest frame:** the largest gap between animation frames in the 2.5 s after it.
- **Long frames:** the long-animation-frame entries over 50 ms.

### Why the row is not carried by a view transition

The first build carried the row into its page with the browser's view transition. Opening a player page from a Leaderboards card, three runs each:

| Motion                | Acknowledged | Slowest frame | Long frames |
| --------------------- | ------------ | ------------- | ----------- |
| Off                   | 40–72        | 33–50         | 54–63       |
| Full, view transition | 96–128       | 117–133       | 112–131     |
| Back, Off             | 88–112       | 67–100        |             |
| Back, view transition | 32–72        | 100–134       |             |

Milliseconds. The transition's capture took 52 to 73 ms, and the update it wraps must render synchronously (63 to 91 ms). Together they made a frame of 117 to 133 ms, against this task's limit of 50 ms, and an acknowledgement of 96 to 128 ms, against T1909's. Back cost about 30 ms more on its slowest frame. A sort was the same either way (16 to 24 ms). So the view transition is not used, on Back either (the manager's ruling of 2026-12-04).

### The carry by transform

What is built instead:

1. At the press, the pressed picture's rectangle is read once, while layout is clean.
2. When the page's band mounts for that press, one read in its layout effect finds where its picture is.
3. A copy of the picture travels there over 240 ms by transform. React renders the page as before, time-sliced.

Three runs against Off on the same build, a Leaderboards card to its player page:

| Motion | Acknowledged | Slowest frame | Long frames  |
| ------ | ------------ | ------------- | ------------ |
| Off    | 24, 24, 24   | 67, 50, 33    | 87, 68, 53   |
| Full   | 24–40        | 67, 50, 33    | 87, 63, none |

The same within a frame. A team card's slowest frame was 33 ms.

### Each transition, at Full

One run each on 2026-12-05. The carries were taken in the NBA and the WNBA, each in Dark and Grey. A player card's carry is a page opening as well, so Reduced and Off were taken on the same press.

| Transition                                | Acknowledged | Slowest frame | Frames over 50 ms |
| ----------------------------------------- | ------------ | ------------- | ----------------- |
| A player card carried, NBA Dark           | 32           | 50            | 0                 |
| A player card carried, NBA Grey           | 48           | 67            | 1                 |
| A player card carried, WNBA Dark          | 40           | 67            | 1                 |
| A player card carried, WNBA Grey          | 40           | 50            | 1                 |
| A team card carried (four looks)          | 24–32        | 17–33         | 0                 |
| The same page opened, Reduced             | 32           | 67            | 1                 |
| The same page opened, Off                 | 24           | 67            | 1                 |
| The star, adding (six runs)               | 16–32        | 17            | 0                 |
| The star at Off (three runs)              | 16–24        | 17            | 0                 |
| The tray rising, first build (six runs)   | 40–72        | 17–33         | 0                 |
| The tray at Off (six runs)                | 32–80        | 17–50         | 0                 |
| The tray rising by transform (20 presses) | 32–40        | 17–33         | 0                 |
| The tray at Off (20 presses)              | 24–64        | 17–33         | 0                 |
| The rail sorted by a key                  | 40           | 17            | 0                 |

Milliseconds. No long animation frame over 50 ms was recorded in these runs.

- **A player page's opening** has one frame of 67 ms at every level, Off included. That is the page's own render, not its motion. The plan's "no frame over 50 ms" is not met by that frame, and T1908 does not change it.
- **The tray:** the first build faded and rose, and was acknowledged in a median of 64 ms at Full against 40 ms at Off over six runs each. The manager ruled the tray opaque from its first frame, rising 8 px by transform alone, kept only if within a frame of Off over 20 presses. Measured on 2026-12-05, the same press 20 times each: the median is 32 ms at Full and 32 ms at Off, so the rise is kept.

### Keys animate nothing

J and K through the rail, four runs at Full and at Off, with every `animationstart` and `transitionstart` on the page counted:

- **The motion's own animations:** none started from a key.
- **A loaded picture's fade-in** started 6 times at Full in the first build: the headshot crossfaded from the monogram after each J. A picture now fades only on a page opened by the pointer, and never when it was already loaded. Recorded again on 2026-12-05: J, J, J, K started no animation or transition.
- **Faults found by this check, fixed:**
  - K back to a player whose figure had rolled drew the same roll again.
  - Choosing Full in Settings played the animations of the page under the dialog once. A change of level now settles what is on screen.
- **After the review, recorded on 2026-12-05 at Full:** Explore's Trends tab chosen by Enter started no animation and drew no chart cover. (The Chart tab chosen by the pointer after it drew its cover only through a re-arming the next review removed; with each panel its own surface it does again, below.) A change of level to Reduced, then J, started nothing and left no motion class on the page. The star's pop class was gone 700 ms after the press. The tray, back from Compare with its pick, did not rise. Players opened from the nav by the pointer started each element's animation once (one visit, not two). A board scrolled 1,500 px after its opening started no picture fade.
- **The chart cover's ground:** behind Trends' and Chart's charts the nearest painted box is the chart's own `bg-panel` under all 36 looks (Light, Grey, Dark × Subtle, Vivid, Immersive × league styles on and off), so the cover is `--panel`.
- **A rolled figure copied:** the team page's record on its opening, "61-21", copies once during its roll and after it.
- **After the second review, recorded on 2026-12-05 at Full, the profile's pages driven by the pointer:** a team page opened from the nav rolled its record and grew its bars (4 characters, 9 bars); the same with Tab pressed while it loaded started neither. A team page opened at Off, then the level set to Full and the season changed by the pointer, started no roll and no bar. Explore's Chart chosen by the pointer, Compare by Enter, then Chart and Compare by the pointer started nothing after the first. The Compare tray, emptied by Clear and brought back by the toast's Undo pressed by the pointer, did not rise; a pick by the pointer did. On a Leaderboards page opened cold, which draws no bars, its 40 pictures arrived within 240 ms and faded.
- **After the third review, recorded on 2026-12-05 at Full:**
  - A player page opened cold from a board by the pointer rolled all four headline figures in full (15 characters, the first starting 338 ms after the press, once the overview was in); opened again warm, the same (first at 241 ms); another player with Tab pressed while it loaded rolled none. Before the fix the invisible stand-ins drawn while the overview loads claimed the figures, and the real ones joined late or not at all.
  - Explore opened on Compare, Trends by Enter, then Chart by the pointer: the scatter drew its cover (one `m-reveal`); Trends chosen by the pointer after it drew none, having been decided by the key.
  - A carried page, then another player pressed in the rail about 250 ms later, while the copy travelled: 60 ms after the second press no copy was left and no picture hidden, and the new hero settled.
  - In a development build (`electron-vite build --mode development`, React's StrictMode running each effect twice) the carried copy travelled and the hero's picture was shown at full opacity 1.5 s after the press.
- **A sort by the keyboard:** the rail's sort select, moved by the arrow key, re-sorted the rail (Points to Rebounds) with no animation started. The full leaderboard's column heads take no keyboard focus, so a sort there is by the pointer only.

### The marks against the data

The marks were checked against SQL on the same profile with `scripts/stats-sql.mjs`:

- **A career-high game, NBA:** Victor Wembanyama, 52 points on 2026-11-04, above 50 in his 188 earlier regular-season games. The game log marks it (with his 24 rebounds, above 23).
- **A career-high game, WNBA:** Caitlin Clark, 45 points on 2026-07-17, above 35 in 73 earlier games.
- **A past season's leader, NBA 2025-26:** Luka Dončić, 33.5 points a game, second 31.1. The points board's first row and his page's "Leads the NBA. Second: 31.1." agree.
- **A past season's leader, WNBA 2025:** A'ja Wilson, 23.4, second 22.9. Board and page agree.
- **Teams:** the Spurs' margin in 2026-27 leads the NBA (second 10.5), and the Lynx's 2025 record leads the WNBA (second 68.2%).
- **After the marks' second review (2026-12-05):** the 2018 WNBA forfeit is no longer a gap, so A'ja Wilson, a 2018 Aces rookie, has no gaps in her 371 games and keeps her later game highs. The NBA's whole careers stay 2,355 of 3,094. In the colleges, with a first season of 2022-23 or later, Division I teams only and no roster row before it, 5,342 of 33,485 men's and 5,247 of 25,503 women's players hold a whole career (8,285 and 7,972 by the freshman class alone).
- **What the marks' reads cost** (`readPlayerGames`: the lines, the draft, the career's start and the gaps, after one read of the columns), timed through the app's own call on the full NBA file, at a load average under 1: LeBron James's 1,952 games, 54 to 62 ms a read with the four reads one after another (46 to 58 ms run together); six favourites' reads at once, 88 to 98 ms (94 to 105 ms with each one's reads run together). Running them together gained nothing that counts, and one failing would close the connection under the others, so they run one after another. Neither is on the first paint: the marks arrive after the page's figures.

## The jump box and the doorway (Stage 19, T1910)

Measured on 2026-12-05 in the built app on the T1903 copy of the four-league profile (the full NBA database), at 1500 × 950 unless stated.

| What                                                                                                     | Measured              |
| -------------------------------------------------------------------------------------------------------- | --------------------- |
| Ctrl+K to the box on screen (the keydown to the next frame)                                              | 31, 36, 39, 45, 83 ms |
| A keystroke to its results (players), index already read                                                 | 13, 13 ms             |
| The first keystroke after launch, index read on the way                                                  | 19 ms                 |
| The first keystroke 100 ms after a league switch, index read on the way: NCAA Men, NCAA Women, NBA, WNBA | 161, 2, 3, 2 ms       |
| A question to its five, read fresh (blocks, fouls drawn, win shares, isolation)                          | 154, 118, 182, 132 ms |
| A question to its five, its answer read ahead after a 150 ms rest                                        | 15, 18, 39 ms         |
| The same questions, not read ahead                                                                       | 141, 170, 178 ms      |

**A board's sort at 39 columns** (NBA players, Impact > Team rates on and off, 2019-20; 24 sorts by a head's click, one run each, before and after the shell's doors were made one object for its life):

| What                                                    | Before: median, p90 | After: median, p90 |
| ------------------------------------------------------- | ------------------- | ------------------ |
| The click to the frame drawn with the new sorted head   | 82, 102 ms          | 67, 83 ms          |
| The click to the last change of the rows (within 2.5 s) | 870, 1,186 ms       | 770, 887 ms        |

The first is counted in frames (16.7 ms), so it moved by about one frame; the second waits on the query.

**While a question is read,** its name and the scope line show at once. The room of the five rows (5 × 22 px) is held empty, so nothing below moves when they land.

**The same five.** In 5 runs, the board Enter opened showed the five the box had shown, in the same order:

- NBA, "who blocks shots";
- WNBA, "who rebounds the most" and "best three point shooter";
- NCAA Men, "who passes best";
- NCAA Women, "who rebounds the most".

**The doors on a board's column heads.** Driven at 1280 × 900 with 39 columns in NBA Dark, NBA Grey, WNBA Dark and WNBA Grey, then NCAA Men and NCAA Women, each Dark and Grey (all eight alike):

- no head changed width with every door shown;
- no door sat on its label or outside its head;
- the narrowest heads were the NBA's STL at 50 px, the WNBA's goaltending at 44 px and the colleges' PF at 44 px, the door touching the label with a 0 px gap;
- scrolled 400 px, 5 doors sat under the sticky name columns, and none was drawn over them;
- the card stayed within the board's frame;
- End walked to the last head, scrolled 2,501 px (NBA), 2,004 px (WNBA) and 2,202 px (both college leagues), with the door kept in view;
- a click on a door in the card goes where the door says: before the fix of 2026-12-05 the click also reached the head under the card, which sorted the board and kept G from leaving it (by key it worked).

**The heroes' doors.** Driven by keyboard alone, each league in one theme: from a player's headline figure, L opened the board sorted by it, C Explore's chart, G the Glossary on the entry, marked and in view, and T the player's trend; from the team's "At a glance" strip, T the team's trend. The players: Nikola Jokić (NBA), A'ja Wilson (WNBA), Ali Diouf (NCAA Men, outside the pool: "Not ranked here" on 20 lines, the strip's 5 quiet lines keeping their title and screen-reader text) and Jemima Yowa (NCAA Women, the 1,181st forward by minutes, outside the pool: every line below the qualifying sample, said once). No card named a rank, a percentile or a place, in any league. The teams: Denver, Las Vegas, Duke and South Carolina.

**A league's teams and statistics after a switch.** In two runs of 2026-12-05 (NBA, a team's trend, then NCAA Women), the box had no teams 8.8 and 9.4 s after the drive's look began, which was 6.4 s after the switch: about 15 s in all. In 9 runs since, it never came back. The same drive, run twice, found the teams at its first look. Seven runs timed from the click had them within 0.7 s: the switch clicked after the trend, about 5 s after launch (twice), at once after a launch that reopened the trend (twice), and `main` (`bccf86f`) from the NBA home (twice). In those runs, reads sent with the switch (NCAA Women's status, catalogue and seasons) returned in 0.13 to 0.33 s, and the players' index in 0.30 to 0.52 s, on `main` and the branch alike. The app's own reads cannot be timed from the page, since the bridge is frozen, and its log names only a worker's opening, so the cause of the two slow runs is not established. The box says it is reading meanwhile.

**A first run from an empty profile** (WNBA alone, `~/.cache/metis-dev/t1910-first-run`). The question lists the four leagues with their sizes (WNBA about 294 MB to download, 666 MB on disk). After Download, the app stays on the NBA: "No NBA stats yet: turn the NBA on in the Data panel to download it." The WNBA, chosen from the league menu, shows "Loading the stats · 141 of 1,069 files"; its screens opened by 148 of 1,069 files, the rest loading behind them. The jump box meanwhile says "WNBA data is loading. Screens open once the box scores are in and their tables are built."; with the tables built, "Wilson" lists A'ja Wilson first. From the home's leader card to A'ja Wilson's page, every statistic's name has its card. (The first launch was cut at two minutes by the drive; the load went on after the relaunch.)

**With a view trimmed to its limit** (a 40-column view without Minutes, opened at 39 with its line since #198), in NBA Dark and NCAA Women Light: a head's L sorts the board by its column, the line stays and the view reads edited; the picker still reads 39 of 39 with its reason; G opens the Glossary on the statistic, and Back returns the board with its line and its sort.

## The Stage 19 gate

Run on 2026-12-06 on `chore/stage-19-gate` with `main` at `b8671a6` merged in, in the built app (`npm run build`, no development server), port 9355. The four-league database is `~/.cache/metis-dev/t1902-colours` (the Stage 13 gate's load with T1902's colours built in); every other profile is a throwaway copy named `gate19-*`. Timed runs had no other app or script running; the load average is given with each.

**The drive.** 1,000 views, 250 in each league: every screen in the three themes at the three intensities, with shine, league styles and pictures each turned off in turn, motion reduced, and T1910's surfaces (the jump box and a doorway card on each kind of name) in each theme at Vivid. No page error and no step that threw. Each league took 8.3 to 8.6 minutes. The drive read the contrast of every text on screen: 49,040 texts in the NBA, 45,614 in the WNBA, 51,745 in NCAA Men and 51,401 in NCAA Women. Of these, 2,289, 1,917, 1,892 and 1,832 sat over a picture.

**T1910's surfaces,** driven in the four leagues, each in its own theme (NBA Dark, WNBA Light, NCAA Men Grey, NCAA Women Dark), by keyboard and by pointer:

- **Ctrl+K opened:**
  - a player past the first 1,000 (Muggsy Bogues, Sheryl Swoopes, Zach Edey, Aliyah Boston);
  - a team;
  - eFG%'s board, sorted;
  - Standings;
  - "who blocks shots", answered with the BLK board;
  - "isolation", which the WNBA and both college leagues answer with "Not published for the WNBA: no release holds play types." (the colleges' line names college basketball); the NBA answered every question tried.
- **Doors by key:** L from a home board's title, C from a hero's figure, T from the "At a glance" strip, and G from a column head, which lands on the Glossary entry with its mark.
- **Doors by pointer:** C, T, G and L on the same four, and L on the rail's abbreviation.
- **The home's Ask chip,** its answer and its player opened by pointer.

Seen on the way:

- the focus is left on the page's body after every navigation;
- "Purdue" lists Purdue Fort Wayne first;
- after a jump to a player of an old season, the shell's season stays on that season, so the eFG% board opened next showed 2000-01 in the NBA, 2011 in the WNBA, 2023-24 in NCAA Men and 2022-23 in NCAA Women.

**The contrast report** (WCAG ratio of each text's computed ink on its computed ground, 4.5:1 asked). Every failure, with what it is:

| Where                                                          | Ratio        | Views                                          | What it is                                                                                                                                                                                    |
| -------------------------------------------------------------- | ------------ | ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Compare's percentile pills                                     | 3.08 to 3.77 | 24 a league, every league                      | White or `#f2ebdd` figures, 11 px at weight 600, on the heat colour (`PercentileBar` in `StatLines.tsx`). Not changed since 1.4.1, so 1.4's own. Not fixed.                                   |
| The league band's line, league styles off, Light               | 4.40         | 12 (home, Standings, chart)                    | `#d7e2f8` on `#1f5ed9`, the neutral style's band.                                                                                                                                             |
| Standings' "Leads the West/East" and the leader's name         | 3.48 to 4.48 | WNBA in every look; NBA with league styles off | For example `#2b1a10` on `#e7521d` (4.47) and `#dce6f9` on `#3e75de` (3.48).                                                                                                                  |
| The chart's "USG% · TS%" preset, league styles off and all off | 3.98 to 4.42 | 12                                             | The preset's grey second line on its pressed ground.                                                                                                                                          |
| Settings, the "WNBA" league-style chip                         | 3.12         | 12                                             | White, 11 px at weight 700, on the WNBA's `#ff5a1f`. The NCAA chip reads 4.70. A failure.                                                                                                     |
| The WNBA's Games list, "Playoffs", league styles off           | 4.28 to 4.37 | Light and Grey                                 | The playoff tag's ink on its tint.                                                                                                                                                            |
| A WNBA player's game log, the "DREB" head, Dark Vivid          | 2.63         | 1                                              | `#a59f93` read on `#ffffff`. The head is scrolled out of view at the table's right edge, and its neighbours, of the same ink, passed. Probably a misread, not checked further (a hypothesis). |

**Pictures, on a clean profile, the WNBA alone from nothing** (`gate19-wnba0`, nothing else running):

- **The load:** 8.29 minutes for 1,493 files, the tables built at about 5.3 minutes, an 870 MB file, no page error. Stage 17's same run took 7.1 minutes and Stage 16's 6.2.
- **Where it lands:** after Download, the app stays on the NBA with "No NBA stats yet: turn the NBA on in the Data panel to download it.".
- **Picture requests** (`pictures.counts()`, all to `a.espncdn.com`):
  - 1 at the first-run question;
  - 2 by the load's end;
  - the WNBA home: 23 requests, 2.4 MB in, 55 logos drawn;
  - the full leaderboard and a team page: no new request (the logos come from the cache);
  - a player's page: one more, a 312 KB headshot.

**With the network off** (`unshare -rn`, the same profile, Light Vivid): every WNBA screen opened; 14 picture requests all failed and 16 pictures fell back to their stand-in; no page error.

**An upgraded 1.4 profile** (`gate19-up`: a copy of `gate13c` upgraded by a real 1.4.1 build in Part A, with four favourites, two saved views and the dark theme). Opened by this build, paused (`gate19-upf2`):

- the theme stays dark;
- the four favourites are there (Luka Dončić, the Lakers, A'ja Wilson, the Lynx);
- the home's row shows Dončić's last line ("25 PTS · 4 REB · 8 AST", W 106–104 vs SAC, "Leads the NBA in points") and the Lakers' (14-3, next Mon, Nov 23 vs UTA);
- the NCAA Women view reopens;
- the 40-column NBA view opens at 39 columns without Minutes, with the line "Catch-and-shoot points (tracking efficiency) left out: the 40th place is kept for Minutes, which decides who qualifies." The picker reads "39 of 39 columns" with the same reason;
- no page error.

**Its first refresh,** the NBA and NCAA Women resumed from the app side by side (`gate19-upf`):

- **Tables:** the NBA's were rebuilt 25 seconds after the resume and NCAA Women's at 2.1 minutes.
- **The whole refresh,** with the new games' downloads: 17.5 minutes (NBA) and 16.6 (NCAA Women). Most of it was the play steps (12.2 and 9.6 minutes) and the models (3.2 and 4.3).
- **The team attributes** were rebuilt at version 5:
  - the NBA's in 280 ms, then 1.4 and 1.8 s after each later publish (3,602 rows);
  - NCAA Women's in 0.9 and 1.1 s (32,061 rows).
- **Colours:** 1,001 of the NBA's 1,005 team-seasons and 3,226 of NCAA Women's 3,759 have a colour. The Spurs' page draws `#cc1731`, Arizona State's `#ffc627`.
- No page error.

The memory peak of that refresh was not measured.

**Checks against the sources** (`scripts/check-agreement.mjs` on the four-league load): the NBA 34 seasons with 0 problems with games, teams or keys; the WNBA, NCAA Men and NCAA Women 0 wrong.

**The self-test** (`--stats-self-test` on the built app, in WSL): `"ok":true`, DuckDB v1.5.6; the full-speed call is skipped off Windows. **On Windows** the Package check on `check/stage-19` (run 47709147644) failed at `npm test`: one test of 5,024, `tests/main/images/cache.test.ts` "stops fetching for the session when the folder cannot be written". The test makes the folder read-only with `chmod 0o500`, which Windows ignores for a folder, so the picture is written and the assertion fails. The Windows build and its self-test did not run. In WSL the same test passes. That one test is now skipped on Windows (`d16f5ee`), the cache's source unchanged; the Package check on that commit (run 47723398219) passed: 5,022 tests passed and 2 skipped, the build, the unpacked package, and the packaged self-test with `"ok":true` and `"fullSpeed":"set"`.

**What the package holds.** An unpacked build made locally with the same file rules (`electron-builder --linux dir`, the installed Electron, no rebuild) has `scripts/` (208 files, 2.82 MB) and `.design-sync/` (73 files, 0.21 MB) inside `app.asar`. The rules in `electron-builder.yml` exclude neither, and nothing in them depends on the platform, so the Windows package holds them too (inferred: the Windows build did not run).

**A league switch.** Nine switches in turn across the four leagues on the four-league database: the Teams screen listed teams as soon as the switch had drawn, 1.08 to 1.19 s after the press (the drive's own wait for the switch). The wait of 9 to 15 s without teams seen at T1910 did not come back.

### The six journeys, 1.4.1 against 1.5.0

Counted by `scripts/stage19-journeys.mjs` in the built app, with real input through the DevTools protocol. Each journey starts from a fresh launch on the home, the kept place cleared (1.4.1 always opened on the home). Every key or click is a step; typed text is one step; waits are not steps. 1.4.1 was walked on its own build in Part A (`stage19-journeys-v141.json`); 1.5.0 on this build, each mode on its own fresh copy of the upgraded 1.4 profile with the NBA on screen (`stage19-journeys-final.json`).

| Journey                                                      | 1.4.1 pointer | 1.4.1 keyboard                        | 1.5.0 pointer | 1.5.0 keyboard |
| ------------------------------------------------------------ | ------------- | ------------------------------------- | ------------- | -------------- |
| J1 A starred team's record and last result, a player's line  | 1             | 10                                    | 0             | 0              |
| J2 The best shooter from three, without the statistic's name | 3             | Not possible                          | 2             | 3              |
| J3a A board of guards, shooting, per 36, by 3P%, saved       | 9             | 123, without the sort (not reachable) | 14            | 74             |
| J3b The saved board again at the next launch                 | 3             | 50                                    | 3             | 56             |
| J4 Three players compared                                    | 11            | 49                                    | 11            | 52             |
| J5 From a game's box score to a player                       | 2             | 36                                    | 2             | 37             |
| J6 The WNBA alone at the first run, to Download              | 3             | 6                                     | 3             | 6              |

**Where 1.5.0 takes fewer steps:**

- **J1:** the home's "Yours" row answers on arrival.
- **J2:** the home's Ask chip and its answer by pointer, and Ctrl+K and the question in plain words by keyboard. 1.4.1 had no way to ask, so by keyboard J2 was not possible.
- **J3a by keyboard:** the column heads are a doorway, one Tab stop moved with arrows, so the sort is made and the walk is shorter.

**Where it takes more:**

- **J3a by pointer:** the line's parts open in place. Who and what are each a part and then an option, the category's panel takes a click to close, and the mode is a native select (open, pick). The sort is the head's door and then L.
- **J3b, J4 and J5 by keyboard:** 3 to 6 more Tabs, the nav's new controls (Forward, Settings, the jump box) and the board's line standing before the target.

The journey file needed four corrections on this build before every journey reached its end:

- the profile opened on the WNBA, its last league;
- the app reopened where the previous journey had left it;
- `textContent` keeps CSS's capitals out but runs the spans together;
- once Guards is checked, the who part reads "Guards" too.

None of them was a fault of the app.

### The collected list

Each item is marked seen again, not seen, or not checked. None is fixed on the gate's branch.

- **A wait of 9 to 15 s without teams after a league switch:** not seen (nine switches above).
- **The seven first-run rough edges of PR 199:**
  1. Choosing only the WNBA leaves the app on the NBA: seen again.
  2. "Data panel" with no hint where it is: seen again, on the first-run question and the empty home.
  3. The progress lines speak of files and tables: seen again in the code (`scope.ts`, `data.ts`). Not on screen, since the load ran with the NBA on screen.
  4. The WNBA home's qualifying line names the NBA: seen again ("the NBA's minimum scaled, until the WNBA's own are read").
  5. Position letters and team codes have no card or title: seen again for the rail's and the hero's position letters (no title, no card). Team codes were not checked one by one.
  6. The hero's "100th" and "93rd" chips do not say percentile: seen again (no title, no label).
  7. "Commissioner's Cup final" is not explained: seen again. It is an option of the Season type select, with nothing saying what it is.
- **Back on a player's page resets its mode to per game:** seen again (A'ja Wilson, Totals, Teams, Back: Per game).
- **The Settings "WNBA" chip:** in the contrast report as a failure (3.12:1).
- **The package ships `scripts/` and `.design-sync/`:** seen, on the local unpacked build; for Windows inferred from the same rules.
- **The focus after a navigation:** seen again (on the body).
- **`drive.mjs`'s `select` and `eval` steps pass on NOT FOUND:** seen again, read from the code. `select` prints NOT FOUND or NO OPTION and goes on, and a value that is not an option of a real select is set empty and reported as "set". `eval` prints its result, a THREW included, and never fails the run.
- **A board opened while a kept player page is judged may be overridden by the home** (PR 199's last review, from the code): not checked. Tried once: launched on a kept player page, "Player leaderboards" was pressed 643 ms after the page loaded. The press came 90 ms after the restore had ended, so the window was missed. The board stayed on screen.

## Coverage

Which seasons really hold values, table by table and column by column, is in [nba-coverage.md](nba-coverage.md) (written by `scripts/coverage-report.mjs` from a real load: 92 tables and 3,513 columns). Outside a stat's seasons the screens read blank with the reason, such as "Recorded from 2013-14.".

## Not measured or not checked

- **Stage 19:**
  - **Windows:** the app itself and an installer run. The Package check passed once the test that cannot pass on Windows was skipped there.
  - **The four-league load from nothing:** not rerun, by the manager's ruling. It is covered by the WNBA's first run from nothing and the upgraded profile's first refresh.
  - **The old stages' step files:** not rerun, by the manager's ruling.
    - Three targets would stop a run: `stage10-steps.json`'s `th[data-metric-head="team_deflections"]`, and `stage7-lineups-steps.json`'s "Misc" and "Base".
    - The step files made by `stage16-make-steps.mjs`, `t1601d-make-steps.mjs` and `rail-filters-make-steps.mjs` look for "Show N more", which T1909 removed.
  - **The memory peak** of the upgraded profile's first refresh.
  - **The other first-run checks:** the progress lines on screen, and team codes one by one.
  - **The race** between a kept page's judgement and a board press (one try missed its window).
  - **Assistive technology and hardware:** screen readers, a real Alt+Tab, Windows DPI and the GPU.
  - **`/design-sync`:** the owner's to run.

- **Stage 17:** an installer run, and an update from 1.3.0 through it on Windows (the Package check builds the installer and does not run it); the DARKO importer on a real file (it ships off by default and has never read a file the owner downloaded); the CSV's header on screen; the daily refresh of a loaded profile with a day's new games (the forced refresh found nothing new); the screens' timings (the screens worker's runs shared the machine; its record is in Plan, Stage 17 gate); a clean machine.
- **Stage 16:** the four-league load from nothing again (Stage 13's stands, no loader having changed), the daily refresh on the upgraded profile (paused for the drives), a "Did not play" reason outside the NBA (no other league publishes an injury report), a first load from nothing on the final build, and "files loaded, no tables yet" reached by a real load rather than a copy with its tables dropped.

- **Windows:** a refresh, the credit section by eye, a clean machine, and the real installer's first run (the first load used a test build) (Plan T1104). Why plays still takes about twice WSL's time with the full-speed call; a complete load with the call (the third was short six files that failed to download); whether those files arrive at the next refresh. Also not yet checked: SmartScreen on a browser download, an update from the published releases on GitHub, a differential update download, and the real installer's pages on a clean machine. What was run on 2026-11-16 is in [windows-install-check.md](windows-install-check.md).
- **The download size at the Stage 9 and 10 gates:** each says "Not checked: the size of the downloads". The 1,554 MB above is from the asset list on 2026-11-05; the Stage 7 and 8 gates report 1.64 GB of downloads.
- **Why the first attempt at the Stage 10 gate lost its page** 14 minutes into the load: it left no log, and it did not recur on two later loads with the capture on (Plan, Stage 10 gate).
- **How fast a click is during the heaviest writes of the play step:** only five clicks were timed, 106 to 354 ms (Plans T907 and Stage 9 gate).
