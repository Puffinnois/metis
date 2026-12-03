# League styles

D58, built in T1905. Each league paints the shell in its own style: two colours, a display face, the radius of cards and controls, a skew, a finish and a mark. The NBA, the WNBA and the colleges each have one; the two college leagues share theirs, the women's with its own accent. Each works in both themes and the three intensities (Subtle, Vivid, Immersive; Vivid is the default, the owner's choice of 2026-12-03). With league styles off, every league uses one neutral Metis style.

## How it is built

- `<html data-league="nba|wnba|ncaam|ncaaw">` is set by `applyLeague` (`lib/stats/league.ts`) before the first render and in `setLeague` before the screens re-render. `data-league-styles="off"` turns the styles off (the setting is T1904's).
- `main.css` holds each style as `--lg-*` tokens, light and dark, and one rule maps them onto the shell's own tokens (`--paper`, `--panel`, `--fg`, `--cobalt` and the rest), so every screen takes the style without knowing it.
- Immersive tints the surfaces with the league's colour (light 13/7/11 %, dark 26/21/19 % for paper, panel and the second panel) and draws the third ink nearer the first, so it stays above 4.5:1 there.
- The home's band (`--lg-hero-*`) is the league's colour in Vivid and Immersive and a panel ruled in the accent in Subtle; the NBA adds a red and blue ribbon under it and the colleges court lines painted on it.

|                          | NBA                            | WNBA                                         | Colleges           |
| ------------------------ | ------------------------------ | -------------------------------------------- | ------------------ |
| Display face             | Barlow Condensed 800, capitals | Archivo 800 at width 125 %, capitals, spaced | Graduate, capitals |
| Radius (cards, controls) | 2 px                           | 22 px, pills                                 | square             |
| Skew                     | −8° on controls                | none                                         | none               |
| Rules                    | 1 px                           | 1 px                                         | 2 px               |
| Finish                   | gloss                          | soft gloss                                   | flat, paint        |

## Fonts

All three are bundled with the app from Fontsource; none is fetched at run time, and the built CSS names no font host. None is a league's own typeface.

| Font                | Package                                              | Licence                             | Files in the build                                              |
| ------------------- | ---------------------------------------------------- | ----------------------------------- | --------------------------------------------------------------- |
| Barlow Condensed    | `@fontsource/barlow-condensed` 5.3.0 (already there) | SIL OFL 1.1                         | as before                                                       |
| Archivo, width axis | `@fontsource-variable/archivo` 5.3.0                 | SIL OFL 1.1, LICENSE in the package | latin 90,104 B, latin-ext 86,240 B, vietnamese 34,464 B (woff2) |
| Graduate            | `@fontsource/graduate` 5.3.0                         | SIL OFL 1.1, LICENSE in the package | latin 6,040 B woff2, 8,848 B woff                               |

The renderer build grew from 2,442,316 to 2,701,954 bytes; the two fonts are 225,696 of that.

## Where the colours were read

Read on 2026-12-03 with a plain request, never through stats.nba.com and never with a disguised client. `LEAGUE_COLOURS` in `src/shared/leagues.ts` records each value, whether it is confirmed and where it came from.

| League                 | Value                | Status                                               | Source                                                                                                                                                                                                                                                                                                                                                    |
| ---------------------- | -------------------- | ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Colleges, accent       | `#0077C8` (PMS 3005) | **Confirmed, corrected** from the canvas's `#0A6FB7` | The NCAA's style guide, `ncaaorg.s3.amazonaws.com/about/d3/D3_StyleGuide.pdf`: PMS 2925 `#009CDE`, PMS 3005 `#0077C8`, navy PMS 295 `#002855`, orange PMS 152 `#E3731A`. ncaa.org's stylesheet uses `#0077C8` as its blue and `#002855` as its dark blue; ncaa.com's has `#009CDE` as its primary accent. The light blue `#009CDE` is the Immersive tint. |
| NBA, red and blue      | `#C8102E`, `#1D428A` | **Unconfirmed**                                      | No first-party page reachable by a plain request states a value: nba.com answers 403, and its 2017 article on the logo names no hex. Kept as the canvas drew them.                                                                                                                                                                                        |
| WNBA, orange and black | `#FF5A1F`, `#111111` | **Unconfirmed**                                      | wnba.com answers 403. A designer's interview on wnba.com supports orange as the lead colour but gives no value. Kept as the canvas drew them.                                                                                                                                                                                                             |
| NCAA Women, accent     | `#6B3FA0` (stand-in) | **Unconfirmed, awaiting a ruling**                   | No first-party page names a women's colour. ncaa.org's article of 2023-02-02 on the Women's Final Four logo speaks of the women's March Madness orange; the NCAA's own orange is `#E3731A` (style guide, above). Proposed: `#E3731A`, which would sit close to the WNBA's `#FF5A1F`.                                                                      |

## Contrast, measured

Measured in the built app on 2026-12-03 (`scripts/drive.mjs`, the colours read from the rendered tokens, WCAG ratios): every league, both themes, the three intensities, styles on and off, 40 combinations. The smallest ratio of each pair:

| Pair                                                   | Smallest           | Needs |
| ------------------------------------------------------ | ------------------ | ----- |
| Third ink on paper / panel / second panel              | 4.98 / 5.07 / 4.68 | 4.5   |
| Second ink on panel                                    | 6.69               | 4.5   |
| Accent ink on panel / paper (large figures, rules)     | 4.31 / 3.90        | 3     |
| Second accent ("All →") on panel                       | 5.11               | 4.5   |
| Text on the accent ("League leader", the range switch) | 4.70               | 4.5   |
| Band text and sub-line on the band                     | 4.70 / 4.70        | 4.5   |
| The figures switch's label on its fill                 | 4.70               | 4.5   |
| NBA band text and sub-line on its navy                 | 11.66 / 7.39       | 4.5   |

Two fixes came from the first measurement: the colleges' band sub-line went from `#EEF4FA` (4.24:1) to white, and Immersive's third ink was drawn nearer the first (it measured 3.61 to 4.38 on tinted surfaces).
