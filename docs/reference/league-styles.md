# League styles

D58, built in T1905. Each league paints the shell in its own style: two colours, a display face, the radius of cards and controls, a skew, a finish and a mark. The NBA, the WNBA and the colleges each have one; the two college leagues share theirs, the women's with its own accent. Each works in the three themes (Light, Grey and Dark; Grey is T1911's) and the three intensities (Subtle, Vivid, Immersive; Vivid is the default, the owner's choice of 2026-12-03). With league styles off, every league uses one neutral Metis style.

## How it is built

- `<html data-league="nba|wnba|ncaam|ncaaw">` is set by `applyLeague` (`lib/stats/league.ts`) before the first render and in `setLeague` before the screens re-render. `data-league-styles="off"` turns the styles off (the setting is T1904's).
- `main.css` holds each style as `--lg-*` tokens, light and dark, with grey's surfaces and inks laid over the light ones, and one rule maps them onto the shell's own tokens (`--paper`, `--panel`, `--fg`, `--cobalt` and the rest), so every screen takes the style without knowing it.
- Immersive tints the surfaces with the league's colour (light 13/7/11 %, dark 26/21/19 % for paper, panel and the second panel) and draws the third ink nearer the first, so it stays above 4.5:1 there.
- **The women's colleges** keep the colleges' paper, Graduate and court blue for structure (`--lg-structure`: the band, the board rules, the mark's frame); the orange is only the accent: the screen on show, the range and figures switches, the leader's figure and "League leader". White on `#E3731A` is 3.1:1, so text on the orange is near-black (`#1B1B1B`, 5.52:1), and orange text on the light ground is deepened to `#B4530C`.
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

| League                 | Value                                                              | Status                                                                       | Source                                                                                                                                                                                                                                                                                                    |
| ---------------------- | ------------------------------------------------------------------ | ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Colleges, accent       | `#0077C8` (PMS 3005), with `#009CDE` (PMS 2925) for large graphics | **Confirmed, corrected** from the canvas's `#0A6FB7`                         | The NCAA's style guide, `ncaaorg.s3.amazonaws.com/about/d3/D3_StyleGuide.pdf`: PMS 2925 `#009CDE`, PMS 3005 `#0077C8`, navy PMS 295 `#002855`, orange PMS 152 `#E3731A`. ncaa.org's stylesheet uses `#0077C8` as its blue and `#002855` as its dark blue; ncaa.com's has `#009CDE` as its primary accent. |
| NBA, red and blue      | `#C8102E`, `#1D428A`                                               | **Unconfirmed**                                                              | nba.com refuses a plain client (403) and nothing was worked around; its 2017 article on the logo names no hex. Kept as the canvas drew them; put to the owner at the gate.                                                                                                                                |
| WNBA, orange and black | `#FF5A1F`, `#111111`                                               | **Unconfirmed**                                                              | wnba.com refuses a plain client (403) and nothing was worked around. A designer's interview on wnba.com supports orange as the lead colour but gives no value. Kept as the canvas drew them; put to the owner at the gate.                                                                                |
| NCAA Women, accent     | `#E3731A` (PMS 152)                                                | **Confirmed**, the manager's ruling of 2026-12-03 (the owner may reverse it) | The NCAA palette's orange, from the same style guide; ncaa.org's article of 2023-02-02 on the Women's Final Four logo: the Women's March Madness mark uses orange. No NCAA page names a women's colour as such.                                                                                           |

## Contrast, measured

Measured in the built app on 2026-12-03 (`scripts/drive.mjs`, the colours read from the rendered tokens, WCAG ratios): every league, both themes, the three intensities, styles on and off, 48 combinations. The smallest ratio of each pair, over every combination:

| Pair                                                                                  | Smallest     | Needs |
| ------------------------------------------------------------------------------------- | ------------ | ----- |
| Third ink on paper, panel, second panel                                               | 4.68         | 4.5   |
| Second ink on panel                                                                   | 6.69         | 4.5   |
| Accent ink (`--cobalt`, small text) on paper, panel, second panel and `--cobalt-soft` | 4.52         | 4.5   |
| Large-figure accent (`--lg-accent-figure`, 18 px and up) on panel, paper              | 3.90         | 3     |
| Second accent ("All →") on paper, panel, second panel                                 | 4.56         | 4.5   |
| Green (`--good`) on paper, panel, second panel and `--good-s`                         | 4.59         | 4.5   |
| Red (`--bad`) on paper, panel, second panel and `--bad-s`                             | 4.56         | 4.5   |
| Amber (`--warn`) on paper, panel, second panel and `--warn-s`                         | 4.62         | 4.5   |
| Favourite gold (`--fav`, the star) on paper, panel, second panel                      | 3.02         | 3     |
| Text on the accent ("League leader", the range switch)                                | 4.70         | 4.5   |
| Band text and sub-line on the band                                                    | 4.70 / 4.70  | 4.5   |
| The figures switch's label on its fill                                                | 4.70         | 4.5   |
| NBA band text and sub-line on its navy                                                | 11.66 / 7.39 | 4.5   |
| First ink on the deepest heat shades, green / red                                     | 6.28 / 7.86  | 4.5   |
| The faintest heat shades against the panel, green / red                               | 1.02 / 1.04  | —     |

Two fixes came from the first measurement: the colleges' band sub-line went from `#EEF4FA` (4.24:1) to white, and Immersive's third ink was drawn nearer the first (it measured 3.61 to 4.38 on tinted surfaces).

The review's measurement found the accent and the four meaning colours short of their ratio on the tinted surfaces, most of all in light Immersive, and the meaning colours short on their own soft tints. Each is now drawn toward the first ink by a fit, `--fit-cobalt`, `--fit-good`, `--fit-bad`, `--fit-warn` and `--fit-fav`, set per league, theme and intensity in `main.css`: the least that reaches the ratio on every ground, measured, plus two points. The neutral style (styles off, or no league) has its own fits. The second ink measured 3.61:1 on the deepest dark heat shade, so a shaded cell now always takes the first ink. The faintest shades (the 60th to 75th percentile, and the 25th to 40th) are barely apart from the panel in light Immersive; the figure is the content and the shade only a hint, so they are left as they are.

## Grey

T1911, D58's amendment. Grey is a light theme on a light grey ground: `<html data-theme="grey">` without the `dark` class, so every rule written for Light holds unless a grey rule follows it. The grey rules use `:root[data-theme='grey']`, as specific as Light's `:root:not(.dark)`, and sit after them in `main.css`.

- **Surfaces:** paper `oklch(0.9 0.003 248)` (`#dcdee0` as drawn), panel `oklch(0.946 0.002 248)` (`#ecedee`), second panel `oklch(0.915 0.003 248)` (`#e1e3e5`), the canvas's values. Under a league style the league keeps its accent, type and shape and takes these surfaces and inks in place of its light ones; the colleges keep their black rule. Immersive tints grey's surfaces as it tints Light's.
- **Fits:** each fit is set again for grey, per league and intensity, the same way (the least reaching the ratio on every ground, plus two points). Grey is darker than Light's paper, so the accent needs more: the NBA's `--fit-cobalt` is 19 in Vivid and 34 in Immersive.
- **Shine:** the gloss 0.28 and its soft 0.16, a little weaker than Light's 0.34 and 0.20, since a white gloss shows more on grey than on white.
- **Team colours:** `teamTheme()` has grey's ground and tints; a colour near grey's ground is deepened or edged as on Light (the Pacers' gold is deepened to `#f3b11f` and edged in navy), and a clash is judged by the smallest distance over the three themes.

Measured in the built app on 2026-12-03, the four leagues and styles off at the three intensities, 15 combinations:

| Pair                                                    | Smallest                             | Needs | Where                            |
| ------------------------------------------------------- | ------------------------------------ | ----- | -------------------------------- |
| Third ink on paper, panel, second panel                 | 5.07                                 | 4.5   | NBA, Subtle, paper               |
| Second ink                                              | 5.54                                 | 4.5   | NBA, Immersive, paper            |
| Accent ink (`--cobalt`) incl. on `--cobalt-soft`        | 5.28                                 | 4.5   | WNBA, Subtle, soft tint          |
| Second accent (`--lg-second-ink`)                       | 4.57                                 | 4.5   | men's colleges, Immersive, paper |
| Large-figure accent (`--lg-accent-figure`)              | 3.16                                 | 3     | men's colleges, Immersive, paper |
| Green, red, amber, incl. on their soft tints            | 5.25 / 5.26 / 5.25                   | 4.5   | NBA, Subtle, soft tint           |
| Favourite gold (`--fav`)                                | 3.11                                 | 3     | styles off, Immersive, paper     |
| Text on the accent                                      | 7.30                                 | 4.5   | styles off, Subtle               |
| Colleges' band text and sub-line                        | 4.70                                 | 4.5   | men's colleges, Vivid            |
| The Metis accent in Settings (`--metis-fit`)            | 5.20                                 | 4.5   | WNBA, Immersive, paper           |
| First ink on the deepest heat shades                    | 8.96                                 | 4.5   | NBA, Subtle, red                 |
| The faintest heat shades against the panel, green / red | 1.15 / 1.17 (Immersive 1.02 to 1.11) | —     |                                  |

The faintest heat shades sit as far from grey's panel as from Light's: 1.15 / 1.17 against Light's 1.16 / 1.18 in Vivid and Subtle, and in Immersive no closer than Light Immersive's 1.02 / 1.04. Team colours in Immersive come short where a league's or the neutral Immersive tint lies under the team's own (the Pacers' gold 2.84:1 on grey); Light and Dark come short the same way (2.69 and 2.81), so it belongs to the team pages (T1906), not to Grey.

## The app's own screens

Settings (T1904), and the Data panel and the first run (T1907), are Metis's, not a league's. They sit inside `.metis-style`, which gives back the neutral accent, display type and radius in every league; the surfaces, inks and meaning colours stay the league's, so the screen still sits in its page, and the three league chips under League styles keep their own colours. The Metis accent on a league's panels measured as low as 3.77:1 (dark Immersive, the colleges), so the scope has its own fit, `--metis-fit`, set the same way as the others: the least that reaches 4.5:1 on the panel, the second panel and the accent's soft tint, plus two points. Measured in the built app over every league, theme and intensity, with styles off too: the accent 4.56:1 at the least, the meaning colours 4.88:1.
