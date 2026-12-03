# Design sync notes

What a later `/design-sync` needs to know about this repository. First sync: 2026-12-02.

## How this repository is synced

- **Metis is an app, not a library.** The sync builds its own library from the renderer's components:
  `.design-sync/kit/` (`index.ts` re-exports `src/renderer/src/components/**`; `build.mjs` runs Vite with
  the renderer's aliases and plugins, then `tsc` for declarations, then rewrites the `@/` and `@shared/`
  aliases in the `.d.ts` tree). Run `node .design-sync/kit/build.mjs` before the converter whenever the
  renderer changed. Output: `.design-sync/kit/dist/` (ignored by the root `.gitignore`'s `dist`).
- **A component added to the app** needs one `export *` line in `.design-sync/kit/index.ts`, and, when it
  is not `components/stats/<Name>.tsx`, a `componentSrcMap` pin in `config.json` so it lands in the
  `stats` group. Without the line the sync does not see it.
- **Not Vite's library mode**: that inlines every font into the stylesheet.
- **Commands run in WSL with Node 22.** The converter's scratch (`.ds-sync/`) holds `playwright@1.64.1`,
  the release whose `browsers.json` pins the cached `chromium_headless_shell-1248`. A different cached
  build needs the matching release.
- **Tailwind 4 compiles only the classes the app uses.** The stylesheet has no class the renderer's
  sources do not name. Previews therefore lay out with inline styles, and so must designs.
- `--font-sans`, `--font-mono` and `--font-cond` sit in `@theme inline`: they are not CSS variables at
  run time. Write the family out in an inline style.
- `lucide-react` is bundled but not exported; previews that need an icon draw an inline SVG.
- The repository's `prettier --check .` and `eslint .` see `.design-sync/`. The previews were not run
  through prettier (formatting one changes its source hash and clears its grade). Ignore
  `.design-sync/` in both tools, or format and regrade.

## Decisions the owner made (2026-12-02)

- Scope: every component. Sub-parts of Card, Dialog and Table (`CardHeader`, `DialogTitle`, `TableRow`
  …) have no card of their own: `componentSrcMap` sets them to `null`, they stay in the bundle, and the
  parent's card shows them composed.
- **A stand-in `window.api`** (`kit/bridge.ts`), so components that read data when they mount can render
  outside Electron. Asked about FirstRunLeagues, LeagueMenu and StatsNav; the same bridge also serves
  AssistNetwork, GameFlowChart, CareerStrip, PlayerHighs, CategorySections and ShotChart, and the owner
  was told so. It holds no data: listeners answer a no-op unsubscribe, every other call a promise that
  never settles. Previews assign answers (`window.api.stats.shots = async () => …`).
- The kit also exports `FavouritesContext`, `scales` and `PLOT`, which callers need for props or context.

## Previews: what is shown and what is not

- **Closed only, no prop opens them:** FiltersControl, ViewsMenu, ColumnPicker, TeamChooser, MetricHover
  (hover). An `open`/`defaultOpen` prop on the component would let a preview show the panel.
- **Opened by a dispatched event from an effect** (the real button, nothing imitated): LeagueMenu `Open`
  (one `pointerdown`), ShotChart `MakesAndMisses` (presses "Shots", 20 ms poll). If a capture stops
  waiting, those cells show the closed or zones state.
- **`api.leagues.downloads()` takes no argument**, so stories of one card cannot be told apart by it.
  FirstRunLeagues assigns its answer per story (right only in `cardMode: single`); CareerStrip uses a
  sibling whose effect sets the next answer.
- Hover, focus and drag states are skipped everywhere. Dark theme is not captured (`.dark` on `<html>`).
- Every preview shows the NBA: the league is read from `localStorage` and `setLeague` is not exported.
- LeaderTable's z-score mode, PlayerRail's search results, RatingHistoryChart's season range and parts
  are internal state or unauthored.
- Much preview data is plausible, not from a load; some copy is invented (the "Labels" toggle, the
  Loading error text, the Notes lines).

## Known render warns

- `[FONT_MISSING] "Arial Narrow"`: a system fallback behind Barlow Condensed in `--font-cond`, never
  shipped by the app. Barlow Condensed itself ships.
- `[RENDER_THIN] BackButton`: an icon-only button with no text; the sheet shows it.
- TabRow `Narrow`: the last tabs are cut at 300 px; the component scrolls sideways with a hidden bar.

## Re-sync risks

- **Copies of app logic in previews.** GameFlowChart's `summary` follows `flowSummary`
  (`src/shared/stats/playDetail.ts`); CategorySections' `view` lines follow the page's `sectionViews`.
  If either rule changes, the preview drifts. Exporting them from the kit would remove the copies.
- **Hand-built catalogue shapes** (`MetricInfo`, `TabDef`, `FilterItem`, `CategoryView`, `StatsSeason`,
  board and row shapes) in many previews: a field added to a type can break a preview silently.
- **The bridge is generic** (a Proxy): a new `api` group nested like `dev.notes` must be named in
  `bridge.ts`, or it answers as a call.
- GameFlowChart uses fixed clip-path ids (`flow-above`, `flow-below`); several on one page share the
  first definition.
- `kit/package.json` carries its own `version` (1.4.0); it does not follow the root `package.json`.
- `kit/build.mjs` does not fail on a type error (the app's own typecheck does); a broken declaration
  shows up as a weaker `.d.ts`.
- MiniTable, SplitTables, AssistNetwork and CareerStrip pull themselves 8 px left (`-ml-2 pl-2`); their
  wrappers carry `paddingLeft: 8`.
- Capture viewport is 900x700 unless `overrides.<Name>.viewport` says otherwise; wide or tall
  components have one set in `config.json`.
