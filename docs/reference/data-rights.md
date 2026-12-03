# Data rights and credit: what was read

Plan T1101. What the terms of the dataset, its producers and its upstreams say, read on 2026-11-14, and how Metis's use sits against them. This is a record of what the texts say and where they are silent. The points the texts leave open are at the end, with the decisions taken on them.

## What Metis does with the data

The same for every source below:

- **Downloads** the dataset's Parquet files from `github.com/sportsdataverse/sportsdataverse-data/releases`, on the user's own machine, with a plain client. That is the only host it fetches data from (`src/main/stats/sources.ts`), apart from FiveThirtyEight's four archived RAPTOR files, read once from its own GitHub repository (D54, below).
- **Stores** them locally in a stats file per league (`stats-nba.duckdb`, `stats-wnba.duckdb`, `stats-ncaam.duckdb`, `stats-ncaaw.duckdb`), reshapes them into its own tables and computes stats from them (Stage 10's ratings and composites).
- **Redistributes nothing.** The installer ships no data (D6, D29); nothing is uploaded or shared.
- **Shows** the numbers in a free, open-source desktop app (Apache-2.0), with no account, ads or payment.
- **Fetches pictures from ESPN's image host, `a.espncdn.com`, and nothing else from ESPN** (D57, from Plan T1903): team and league logos and player headshots, images only, at the addresses ESPN's own tables carry ("ESPN's image host" below). It shows no video.
- **Never calls ESPN's sites or APIs, stats.nba.com, stats.wnba.com, WNBA.com, stats.ncaa.org or ncaa.com,** and never disguises a client (D7).
- **Downloads a league only when the user turns it on** (D35): an existing profile keeps the NBA and downloads nothing for the WNBA until then.

## The texts

All fetched on 2026-11-14 with `curl` and its default user agent; GitHub's raw file host and its REST API for the repositories.

| Source                                           | URL                                                                                                                                                   | Result                                                                                                                                |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| sportsdataverse-data `LICENSE`                   | https://github.com/sportsdataverse/sportsdataverse-data/blob/main/LICENSE                                                                             | Read                                                                                                                                  |
| sportsdataverse-data README                      | https://github.com/sportsdataverse/sportsdataverse-data/blob/main/README.md                                                                           | Read                                                                                                                                  |
| Release notes of the NBA tags                    | https://github.com/sportsdataverse/sportsdataverse-data/releases/tag/nba_stats_player_boxscores, `…/espn_nba_player_boxscores`, `…/nba_player_impact` | Read                                                                                                                                  |
| hoopR-nba-data `LICENSE.md`, `DESCRIPTION`       | https://github.com/sportsdataverse/hoopR-nba-data/blob/main/LICENSE.md                                                                                | Read                                                                                                                                  |
| hoopR-nba-stats-data `LICENSE.md`, `DESCRIPTION` | https://github.com/sportsdataverse/hoopR-nba-stats-data/blob/main/LICENSE.md                                                                          | Read                                                                                                                                  |
| hoopR-nba-raw, hoopR-nba-stats-raw `LICENSE.md`  | https://github.com/sportsdataverse/hoopR-nba-raw/blob/main/LICENSE.md, https://github.com/sportsdataverse/hoopR-nba-stats-raw/blob/main/LICENSE.md    | Read                                                                                                                                  |
| hoopR `LICENSE.md`, README                       | https://github.com/sportsdataverse/hoopR/blob/main/LICENSE.md                                                                                         | Read                                                                                                                                  |
| sportsdataverse-py `LICENSE`, README             | https://github.com/sportsdataverse/sportsdataverse-py/blob/main/LICENSE                                                                               | Read                                                                                                                                  |
| ESPN's terms of use                              | https://disneytermsofuse.com/english/ (the "Terms of Use" link in espn.com's footer)                                                                  | Read; "Last Updated: May 24, 2024"                                                                                                    |
| NBA.com's terms of use                           | https://www.nba.com/termsofuse, https://www.nba.com/terms-of-use                                                                                      | **Refused:** HTTP 403 "Access Denied" from the site's CDN, both addresses. Section 9 supplied by the owner from a browser, 2026-11-15 |
| Basketball-Reference method pages                | https://www.basketball-reference.com/about/per.html, `…/about/ws.html`, `…/about/bpm2.html`, `…/about/glossary.html`                                  | Read                                                                                                                                  |
| Sports Reference terms and data-use page         | https://www.sports-reference.com/termsofuse.html, https://www.sports-reference.com/data_use.html                                                      | Read; terms "Last Updated: May 19, 2023"                                                                                              |
| FiveThirtyEight's NBA Elo method                 | https://fivethirtyeight.com/features/how-we-calculate-nba-elo-ratings/                                                                                | Gone: redirects to abcnews.com                                                                                                        |

The NBA's refusal was recorded and not worked around: no other client, header or mirror was tried.

## Source by source

### sportsdataverse-data, the release store

**What the text says.** Two statements that disagree. The `LICENSE` file is the MIT licence ("Copyright (c) 2023 SportsDataverse"), written for "the Software", and GitHub's API reports the repository as MIT. The README carries a CC BY 4.0 badge linking to Creative Commons, with no sentence saying what it covers. The README calls the repository the "release store" that the SportsDataverse packages load from, and names the producer repository of each release. The release notes name each upstream ("Upstream source: ESPN NBA API", "stats.nba.com official endpoints"). The NBA Stats releases add that their pipeline runs from a residential connection because stats.nba.com blocks datacenter addresses. Nothing in the repository speaks to ESPN's or the NBA's terms, or claims to license their data.

**What Metis does.** Downloads its NBA releases (`espn_nba_*`, `nba_stats_*`, `nba_player_impact`, `nba_crosswalk` and the reference tables) as above.

**Covered?** Either licence permits use, copying and adaptation; both ask for a notice or credit, which the app and README give. The repository does not say which of the two applies to the files; the credit follows CC BY 4.0 (question 1). Neither licence speaks for ESPN's or the NBA's data.

### hoopR-nba-data and hoopR-nba-stats-data, the producers

**What the text says.** The repositories that build the NBA releases (`espn_nba_*` and `nba_crosswalk` from hoopR-nba-data, `nba_stats_*` and `nba_player_impact` from hoopR-nba-stats-data), and the raw repositories behind them, each carry a `LICENSE.md` putting their contents, "(data, code, and documentation)", under CC BY 4.0; their `DESCRIPTION` files say `License: CC BY 4.0`. The terms they restate: credit, a link to the licence, an indication of changes, and no suggestion that the licensor endorses the user. They do not mention ESPN's or the NBA's terms.

**What Metis does.** Reads what these repositories publish, through the release store. The app's credit names SportsDataverse, links CC BY 4.0, says Metis reshapes the data and computes from it, and says it is not endorsed.

**Covered?** **Looks covered** for SportsDataverse's own contribution: CC BY 4.0 permits any use, commercial or not, with credit. The credit in the app and README follows the four terms above. The licence covers only what the producers hold rights in.

### hoopR and sportsdataverse-py, the packages

**What the text says.** Both are under the MIT licence ("Copyright (c) 2020 hoopR authors"; sportsdataverse-py's own file). hoopR's README asks that publications cite the package. Their READMEs list the APIs they wrap: the NBA Stats API, ESPN, Basketball-Reference and others. The NBA impact models are built by Python in hoopR-nba-stats-data (`python/nba_model_*`), which the release card attributes to `sportsdataverse.nba` functions.

**What Metis does.** Neither package is used, installed or shipped. Metis reads the files they produce.

**Covered?** **Not applicable:** the MIT licence covers copies of the code, and Metis has none. The citation request is for publications.

### ESPN

**What the text says.** espn.com's "Terms of Use" link opens the Disney Terms of Use. They grant a personal, non-commercial licence to use Disney products, and list what users may not do without written permission, among them commercial use, use that suggests an association with Disney's brands, derivative works, and automated access to copy or extract the products for "compiling, building, creating or contributing to any collection of data, data set or database". They are silent on whether game statistics are Disney's content, and on people who never use an ESPN product but use a copy someone else made. No separate terms for ESPN's site API (the source of the `espn_nba_*` files) were found; it has no public documentation.

**What Metis does.** Never contacts ESPN. Its users download SportsDataverse's copy of ESPN's NBA data.

**What the text does not address.** The terms speak to people who use ESPN's products. They do not address someone who uses a copy made by a third party, nor whether game statistics are Disney's content.

### ESPN's image host (D57)

Added for Plan T1903, which builds D57 (the owner's decision of 2026-12-03: "Get the logos from ESPN", and the players' headshots). It replaces this record's earlier line that Metis never calls ESPN and shows no logos or photos.

**What Metis does.** Each user's app fetches, from `https://a.espncdn.com` only (`IMAGE_HOST_ORIGIN` in `src/main/images/fetch.ts`):

- a team's logo, at the `team_logo` address ESPN's team box scores, team seasons or standings carry for that team's latest season;
- a player's headshot, at the `headshot_href` (or `athlete_headshot_href`) address ESPN's athlete file, box scores or rosters carry;
- a league's own mark, the one address not read from the data: a constant per league in the league registry (`pictures.mark`), and a league with none shows its name.

Nothing else on the host is asked for: an address that is not an image path on that host is refused before any request. The client is a plain one, the app's own user agent (`Metis/<version> (+https://github.com/Puffinnois/metis)`) and `accept: image/*`, no other header, redirects not followed (D7). Requests are paced, at most two at once and at least a quarter second apart. The professional leagues' logos are fetched after a refresh, as they are on every screen; every other picture the first time it is shown. A refusal (401, 403 or 429) is recorded and every fetch is held for as long as the host's `Retry-After` asks, an hour at least and a day at most, across a relaunch; the refused address is tried again after the hold, and nothing is worked around. A redirect is never followed: that address, like one with no picture (404 or 410), a broken image or one that is not an image on the host, is not asked again for a week. A picture kept for 30 days is asked for again the next time it is shown, conditionally (`If-None-Match`, `If-Modified-Since` with what ESPN sent), paced like any other request; the kept one is shown meanwhile and stays if the request fails. A folder that cannot be written stops every fetch for the session. Each picture is resized on the user's machine to the sizes the app draws and kept as a file in the data folder (`images/`), outside the stats files, under a size cap past which the pictures used longest ago are removed. Only the main process fetches and reads them; the worker reads the addresses from the tables already loaded (rule 3).

**What Metis does not do.** It redistributes no picture: none is in the installer or the repository (D6, D29), and nothing is uploaded or shared. It builds no address by hand for a team or player (D57). It shows no video.

**What the texts say.** No terms of the leagues', teams' or schools' own about their marks were read, and none licenses team logos to unofficial apps (Plan Stage 19's research found none). ESPN's terms, as read above, grant a personal, non-commercial licence to use its products and list, among what needs written permission, commercial use and use that suggests an association with Disney's brands; they do not mention logos or photos as such. The team and league marks are their owners' trademarks, and the headshots ESPN's or the leagues' photographs; Metis claims no licence to any of them.

**The footing** is D31's own, as D57 states it: personal, non-commercial use; the sources credited (the credit names ESPN's image host and whose the marks and photos are); the README saying Metis is not affiliated with any league, team or school; the takedown paragraph covering pictures; and a way to ship without them within a day: the Settings switch (`pictures` in `metis.db`, on unless turned off) and the build flag `METIS_PICTURES=off`, which builds an app that fetches and shows none (`PICTURES_IN_BUILD` in `src/shared/pictures.ts`).

### The NBA (stats.nba.com, NBA.com)

**What the text says.** NBA.com refused both terms addresses to a plain client (HTTP 403). On 2026-11-15 the owner read the terms in a browser and supplied their section 9, "NBA Statistics"; the rest of the terms and their date were not seen for this record. Section 9 covers statistics the NBA makes available through its services, its own calculations included, from NBA and WNBA games. Anyone using them agrees to seven conditions:

1. Any use, display or publication carries a prominent attribution to NBA.com.
2. Use only for legitimate news reporting or private, non-commercial purposes.
3. No sponsorship or commercial identification.
4. No gambling, legal gambling included.
5. No fantasy game or other commercial product or service.
6. No product or service that presents a live, near-live or archived play-by-play account of any NBA game.
7. No website, product or service that features a database "(in any medium or format) of comprehensive, regularly updated statistics" from NBA, WNBA or G League games without the NBA's express prior consent.

What else is known: stats.nba.com refuses plain clients (D7), and SportsDataverse's release notes say it blocks datacenter addresses, so its pipeline runs from a residential connection. The tie-break procedures Metis implements (T1003) are the NBA's rules, read from nba.com earlier.

**What Metis does.** Never contacts stats.nba.com or NBA.com. Its users download SportsDataverse's copy of the NBA's data (`nba_stats_*`), which supplies most of Metis's tracking, hustle, play types, matchups, lineups and play by play. Metis refreshes it daily, keeps it as a database of every season from 1996-97, and shows stats built from its play by play: splits, play-derived counts and each game's flow chart (the margin after every scoring play), though no list of the plays themselves. The credit names and links NBA.com and ESPN as the sources, on the Data screen and in the README. It is a personal, non-commercial project: free, with no ads, sponsorship, gambling or fantasy features (D4, D31). Team and player names, the NBA's name and its team names appear as text.

**What the text does not address.** Section 9 speaks to statistics made available through the NBA's services. It does not address statistics that reach someone through a third party's copy.

### The WNBA's releases

Added for Plan T1301.4, from what `docs/reference/wnba-data-sources.md` ("The source") read on 2026-11-17 through the GitHub API. The WNBA's own terms of use were not read for that part or this one, and this entry draws no conclusion about them.

**What the texts say.** The WNBA's releases sit in the same release store as the NBA's, sportsdataverse-data, under the same `LICENSE` (MIT) and README badge (CC BY 4.0). Two producer repositories build them: [wehoop-wnba-data](https://github.com/sportsdataverse/wehoop-wnba-data) builds `espn_wnba_*`, and [wehoop-wnba-stats-data](https://github.com/sportsdataverse/wehoop-wnba-stats-data) builds `wnba_stats_*`, from stats.wnba.com. Each carries a `LICENSE.md` putting its "data, code, and documentation" under CC BY 4.0, and a `DESCRIPTION` saying `License: CC BY 4.0`, as hoopR-nba-data and hoopR-nba-stats-data do; the raw repositories behind them (wehoop-wnba-raw, wehoop-wnba-stats-raw) say the same. The R package [wehoop](https://github.com/sportsdataverse/wehoop) is under MIT and lists the WNBA Stats API and ESPN among the APIs it wraps. Every release note names its upstream: "ESPN WNBA API" or "stats.wnba.com official endpoints"; the impact file names "stats.wnba.com inputs, scored through the wehoop model stack". Which repository builds `wnba_crosswalk`, `wnba_groups` and `wnba_player_impact` is not stated in a README read. No repository speaks for ESPN's or the WNBA's terms. The NBA's section 9 (above) names WNBA games among the statistics it covers.

**What Metis does.** Downloads the WNBA's releases (`espn_wnba_*`, `wnba_stats_*`, `wnba_player_impact`, `wnba_crosswalk`, `wnba_groups`) as above, into `stats-wnba.duckdb`, only once the user turns the WNBA on. It makes no request to stats.wnba.com or WNBA.com. The credit names SportsDataverse and CC BY 4.0, and adds the WNBA (WNBA.com) and ESPN as the WNBA's sources, on the Data screen and in the README.

### The NCAA's releases

Added for Plan T1302.2, from what `docs/reference/ncaa-data-sources.md` ("Producers and licences") read on 2026-11-18 through the GitHub API, and decided in D41. The NCAA's, ESPN's and stats.ncaa.org's own terms of use were not read for that part or this one, and this entry draws no conclusion about them.

**What the texts say.** The college releases sit in the same release store as the NBA's and the WNBA's, sportsdataverse-data, under the same `LICENSE` (MIT) and README badge (CC BY 4.0). They come in two families from different producers:

- **ESPN's** (`espn_mens_college_basketball_*`, `espn_womens_college_basketball_*`), built by [hoopR-mbb-data](https://github.com/sportsdataverse/hoopR-mbb-data) and [wehoop-wbb-data](https://github.com/sportsdataverse/wehoop-wbb-data). Each carries a `LICENSE.md` putting its "data, code, and documentation" under CC BY 4.0 and a `DESCRIPTION` saying `License: CC BY 4.0`, as the NBA's and the WNBA's producers do. Their release notes name the upstream: ESPN's men's and women's college basketball APIs. The dataset's own files beside them (`mbb_*`, `wbb_*`: the crosswalks, the groups, the team ratings and the box-score BPM) name ESPN and NCAA inputs, "scored through the hoopR model stack" (the women's, wehoop).
- **stats.ncaa.org's** (`ncaa_mbb_*`, `ncaa_wbb_*`), built by [ncaa-mbb-hoops-data](https://github.com/sportsdataverse/ncaa-mbb-hoops-data) and [ncaa-wbb-hoops-data](https://github.com/sportsdataverse/ncaa-wbb-hoops-data) and their `-raw` capture repositories. **These hold no licence file:** a `README.md` alone. Their upstream is "stats.ncaa.org official box scores and play-by-play", the NCAA's own statistics site, which refused a plain client (HTTP 403) when the research tried it. Their release notes say the site "bans aggressive clients, so capture runs from the SportsDataverse droplet under a rate budget". That is the same position as the NBA's `nba_stats_*` releases, captured from stats.nba.com.

No repository speaks for the NCAA's or ESPN's terms. ncaa.com's NET page answered a plain client only some of the time, and Metis reads nothing from it (D44).

**What Metis does.** D41, the manager's decision of 2026-11-18 under D31 (the owner delegated this work's decisions and may reverse it), puts the stats.ncaa.org releases on the same footing as the `nba_stats_*` releases under the owner's rights decision of 2026-11-15: personal, non-commercial use; the sources credited; the takedown paragraph in the README; and a way to ship without the releases within a day. So each college league can be shipped and run without the `ncaa_*` releases, on ESPN's tables alone, and every metric that reads them then gives its reason (T1302.3 builds the switch). Metis downloads the college releases into `stats-ncaam.duckdb` and `stats-ncaaw.duckdb` only once the user turns that league on, from 2021-22 on (D39), and leaves ESPN's play by play out (D42). It makes no request to stats.ncaa.org, ncaa.com or ESPN. The credit names SportsDataverse, says that ESPN's files are under CC BY 4.0 and that stats.ncaa.org's state no licence, and adds ESPN and stats.ncaa.org as the sources, on the Data screen and in the README; the disclaimer names the NCAA. D31's line on the name, icon and domain reads "NBA", "WNBA" or "NCAA".

### Basketball-Reference and the published methods

**What the text says.** The method pages describe PER (John Hollinger's), Win Shares (after Bill James and Dean Oliver), BPM 2.0 (written by its developer, Daniel Myers) and VORP, with formulas and constants. Each page carries the Sports Reference copyright notice and a trademark line, and states no terms for using the methods. Sports Reference's terms forbid, among other things, automated access that harms the site, using its content to build a database or service that substitutes for its own, and using it for AI training. Its data-use page notes that facts cannot be copyrighted.

**What Metis takes.** The methods only: the formulas and constants, rewritten in Metis's own code from these pages, computed on SportsDataverse's box scores, and labelled "Computed by Metis from the published method". It never fetches Basketball-Reference. Some published values (one player's PER, Win Shares and VORP line; SRS, MOV and SOS for every team of four seasons) are typed by hand into `tests/main/stats/models/composites.test.ts` and `scripts/check-team-strength.mjs` to check the formulas against. D24 keeps Basketball-Reference's data out.

**Covered?** **Looks covered:** the terms restrict use of the site and its content, not implementing a described formula; the checked values are facts typed by hand to test against, not a database the app reads. The names PER, Win Shares, BPM and VORP are used as the names of the methods.

### FiveThirtyEight's RAPTOR files (D54)

Read on 2026-11-24 with `curl` and its default user agent, from GitHub's raw file host and its REST API:

- the repository's `LICENSE`, https://github.com/fivethirtyeight/data/blob/master/LICENSE: the full text of Creative Commons Attribution 4.0 International;
- GitHub's licence API for the repository, https://api.github.com/repos/fivethirtyeight/data/license: `CC-BY-4.0`;
- the repository's README, https://github.com/fivethirtyeight/data/blob/master/README.md;
- the folder's README, https://github.com/fivethirtyeight/data/blob/master/nba-raptor/README.md: the files and every column described;
- the folder's last commit, from the commits API: 2022-11-29. The files are no longer updated.

**What the text says.** The repository's README says that, unless otherwise noted, its data sets are under the Creative Commons Attribution 4.0 International License and its code under the MIT License. Nothing in the `nba-raptor` folder notes otherwise. FiveThirtyEight is now part of ABC News; its RAPTOR article and interactive pages redirect to abcnews.com, and the folder's "latest" files, on projects.fivethirtyeight.com, are not read.

**What Metis does.** Each user's app downloads the four archived CSVs (`historical_RAPTOR_by_player`, `historical_RAPTOR_by_team`, `modern_RAPTOR_by_player`, `modern_RAPTOR_by_team`, 11.0 MB together) from `raw.githubusercontent.com/fivethirtyeight/data/master/nba-raptor`, once, with a plain client. It keeps them in the NBA's stats file as published, links their players to the NBA's ids, and shows the values labelled "(FiveThirtyEight)". It redistributes nothing.

**Covered?** **Looks covered:** CC BY 4.0 permits any use, copying and adaptation with credit, a link to the licence and a note of changes. The credit in the app and README names FiveThirtyEight, links the repository and CC BY 4.0, and says Metis reshapes the data. The files hold FiveThirtyEight's own calculations; their inputs (box scores, play by play, tracking) are the NBA's, as SportsDataverse's are.

### DARKO, imported by hand (D55)

Read on 2026-11-23 and 2026-11-24 with `curl` and its default user agent, nine requests in all, spaced a few minutes apart: the home page, `/robots.txt`, `/about`, a player's page (`/player/2544`) and the pages' own script files. No `/api/` address was called.

- **`robots.txt`:** none. `darko.app` redirects to `www.darko.app`, whose `/robots.txt` answers 404.
- **Terms:** none found. `/about` states no terms of use, licence or copyright. It names the model's maker, Kostya Medvedovsky, thanks those who helped, and says much of the training data came from Krishna Narsu.
- **What the site offers a visitor:**
  - the leaderboard's "Download CSV" control, which writes the board's rows, already in the page, to `darko-dpm-leaderboard.csv` in the browser: the current day's board only, every player's DPM "today", by the site's own words;
  - on a player's page, "Download" controls that export images of its charts;
  - a "Time Machine" that sets the date the board shows; whether the board's download then writes that date was not checked, since that needs a browser.
- **What is not offered as a download:** a player's history from 1996-97, which the player page draws from data embedded in its own HTML and from the site's JSON endpoints (`/api/history/...`).

**What Metis does.** On the copy whose private setting names a folder, it reads the CSVs the owner downloaded there by hand and keeps them in that copy's NBA file. It makes no request to darko.app, reads nothing out of its pages, and redistributes nothing; with the setting off, the default, it reads nothing. The README and the public credit do not name it; the Data panel lists it as a private source where the setting is on.

No verdict is given here: no terms were found to read one against.

### Other methods

FiveThirtyEight's NBA Elo method (T1002), Dean Oliver's ratings (from Basketball-Reference's pages and his book, T1005) and the SRS (T1001) are methods, implemented in Metis's own code with nothing of their authors' data. FiveThirtyEight's method page no longer exists (it redirects to abcnews.com), so its terms could not be read. The dataset no longer publishes DARKO (its fit of Kostya Medvedovsky's model): its impact file has had no `darko_*` columns since the November 2026 load, so the catalogue marks those metrics unavailable and the credit does not name it.

## The credit given

- **In the app:** the Data screen, reached from the load status in the nav, ends with "Data and credit" (`src/renderer/src/lib/stats/credit.ts`, checked by `tests/renderer/lib/statsCredit.test.ts`): SportsDataverse linked, CC BY 4.0 linked, ESPN and NBA.com linked as the NBA's sources, ESPN and WNBA.com as the WNBA's, ESPN and stats.ncaa.org as NCAA Division I's (ESPN's files under CC BY 4.0, stats.ncaa.org's with no licence stated), FiveThirtyEight linked as RAPTOR's publisher under CC BY 4.0, what Metis changes, whose each number is, where the pictures come from and whose they are, no affiliation or endorsement, names, logos and photographs belong to their owners, and Apache-2.0 kept apart from the data's terms.
- **In the README:** a "Data and credit" section with the same facts, and a "Contact and takedown" paragraph: a rights holder with a concern about the data or the pictures can open an issue on the repository, and Metis can ship without pictures within a day.
- **The pictures (D57):** the credit's "Pictures" line in the app and the README's says they are fetched from ESPN's image host, whose the marks and photographs are, that Metis claims no licence to them, and that they can be turned off. The disclaimer names any league, team or school.
- **Attribution form:** CC BY 4.0 asks for credit "in any reasonable manner", a licence link and a note of changes; neither the release store nor the producers ask for a set wording. hoopR asks for a citation only in publications.

## Questions for the owner, and the decisions

All five are closed: questions 1, 4 and 5 by the manager of Stage 11, questions 2 and 3 by the owner. The lines Metis holds are D31 in `decisions.md`.

1. **Which licence covers the files: MIT or CC BY 4.0?** The release store's licence file is MIT; its README badge and every producer repository say CC BY 4.0. The credit follows CC BY 4.0's terms; MIT's condition is about copies of the software, and Metis makes none. Options: (a) keep crediting under CC BY 4.0, as now; (b) credit under both; (c) ask SportsDataverse which applies, through an issue on sportsdataverse-data, before `v1.0.0`. **Decided by the manager, 2026-11-14: (a) keep crediting under CC BY 4.0.**
2. **How does Metis follow the NBA's section 9?** The owner read it on 2026-11-15 ("The NBA" above). **Decided by the owner, 2026-11-15: release as now, with NBA.com and ESPN credited as the sources; reopened if the project's use changes.**
3. **ESPN's and the NBA's data reach Metis through a third party's copy,** and neither text addresses that. **Decided by the owner, 2026-11-15: release as now, with NBA.com and ESPN credited as the sources; reopened if the project's use changes.**
4. **Should Metis say it is unofficial more prominently?** The disclaimer of affiliation is on the Data screen and in the README. Options: (a) keep it there; (b) add a line to the first-run screen or the installer (T1103). **Decided by the manager, 2026-11-14: (a) for now; a line in the installer is left to T1103.**
5. **The Basketball-Reference values in tests and check scripts.** A few hundred published numbers are typed by hand to check the formulas; Sports Reference's data-use page says facts may be reused. Options: (a) keep them; (b) replace them with values worked by hand from the formulas. **Decided by the manager, 2026-11-14: (a) keep them.**
