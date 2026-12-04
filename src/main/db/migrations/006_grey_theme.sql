-- The grey theme (T1911): `appearance.theme` may now be 'grey'. SQLite cannot change a CHECK in
-- place, so the one row moves to a new table with the wider check, as it was.
--
-- An older build reading this file skips the migration (its own last is 5) and reads 'grey' as a
-- theme it does not know: it draws light, its Settings shows no theme selected, and choosing one
-- there (light, dark, system) or with the nav's toggle (dark) writes a value this check accepts.
CREATE TABLE appearance_new (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  theme TEXT CHECK (theme IN ('light', 'grey', 'dark', 'system')),
  intensity TEXT CHECK (intensity IN ('subtle', 'vivid', 'immersive')),
  shine INTEGER CHECK (shine IN (0, 1)),
  motion TEXT CHECK (motion IN ('full', 'reduced', 'off')),
  league_styles INTEGER CHECK (league_styles IN (0, 1))
);
INSERT INTO appearance_new (id, theme, intensity, shine, motion, league_styles)
  SELECT id, theme, intensity, shine, motion, league_styles FROM appearance;
DROP TABLE appearance;
ALTER TABLE appearance_new RENAME TO appearance;
