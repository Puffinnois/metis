-- Appearance (D58, Plan T1904): the options of the Settings dialog's Appearance tab, one row for the
-- whole app. A NULL is an option never chosen: the renderer then applies the default (light, Vivid,
-- shine on, league styles on) and, for motion, the system's reduced-motion setting. The theme 1.4
-- kept in the renderer's local storage is carried into `theme` by the renderer on its first start.
-- Pictures stay D57's `pictures` key in app_settings.
CREATE TABLE appearance (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  theme TEXT CHECK (theme IN ('light', 'dark', 'system')),
  intensity TEXT CHECK (intensity IN ('subtle', 'vivid', 'immersive')),
  shine INTEGER CHECK (shine IN (0, 1)),
  motion TEXT CHECK (motion IN ('full', 'reduced', 'off')),
  league_styles INTEGER CHECK (league_styles IN (0, 1))
);
INSERT INTO appearance (id) VALUES (1);
