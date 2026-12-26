-- What a player says felt wrong. A note has no player, no address and no recording. Old notes go after 90 days.

CREATE TABLE notes (
  id INTEGER PRIMARY KEY,
  at INTEGER NOT NULL,
  about TEXT NOT NULL CHECK (about IN ('heard', 'line', 'broken', 'other')),
  scene TEXT,                    -- the ride it is about, when there was one
  ui TEXT NOT NULL,              -- the language of the app
  speaks INTEGER NOT NULL,       -- 1: the writer says that they speak the language of the ride well
  words TEXT NOT NULL
) STRICT;
CREATE INDEX notes_at ON notes (at);
