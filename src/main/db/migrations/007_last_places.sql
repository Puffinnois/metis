-- Where each league was left (D59, Plan T1914): the last screen, its scope, its subject and its board,
-- restored at the next launch. One row a league, written as the reader moves (never on a scroll); the
-- place is the renderer's own JSON, read back and checked there, so a place an older or newer build
-- wrote that it cannot read starts the league as it would with no row. A profile from before this
-- has no rows and opens as it always has.
CREATE TABLE last_places (
  league TEXT PRIMARY KEY,
  place_json TEXT NOT NULL,
  kept_at TEXT NOT NULL
);
