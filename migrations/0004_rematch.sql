-- The rematch: a small test with invited friends. See docs/rematch.md. The code is crates/account/src/rematch.rs.
-- Everything here is deleted after 31 January 2027. No name, no mail and no address is in it.
-- Times are milliseconds since 1970.

CREATE TABLE rematch_codes (
  hash TEXT PRIMARY KEY,         -- SHA-256 of the code. The code itself is only in the link.
  kind TEXT NOT NULL CHECK (kind IN ('friend', 'judge', 'result')),
  name TEXT NOT NULL,            -- 'friends', 'A', 'B': to tell two judges apart in the result
  joined INTEGER NOT NULL DEFAULT 0, -- people who said yes, also those who deleted their recordings later
  gone INTEGER NOT NULL DEFAULT 0,   -- how many of them deleted everything
  made_at INTEGER NOT NULL
) STRICT;

CREATE TABLE rematch_people (
  id TEXT PRIMARY KEY,
  hash TEXT NOT NULL UNIQUE,     -- SHA-256 of the secret that only the browser of this person has
  code TEXT NOT NULL REFERENCES rematch_codes (hash) ON DELETE CASCADE,
  place INTEGER NOT NULL,        -- 0, 1, 2 ...: which sentences come in which round
  speaks INTEGER NOT NULL,       -- 1: speaks a language that has the hard L
  public INTEGER NOT NULL,       -- 1: the recordings may be on the public site
  made_at INTEGER NOT NULL,
  picked INTEGER,                -- the listening choice of the coaching: 1 right, 0 wrong
  tries INTEGER,                 -- how often the word was said in the coaching, and how often the ear heard it right
  hits INTEGER,
  coached_at INTEGER
) STRICT;

CREATE TABLE rematch_clips (
  id TEXT PRIMARY KEY,
  person TEXT NOT NULL REFERENCES rematch_people (id) ON DELETE CASCADE,
  round INTEGER NOT NULL CHECK (round IN (0, 1, 2)), -- before, after, the next day
  n INTEGER NOT NULL,            -- the place of the line in its round
  line TEXT NOT NULL,            -- a line of content/rematch/lines.json
  at INTEGER NOT NULL,
  sound TEXT NOT NULL,           -- the WAV, base64. 8 seconds are about 350 KB, and a row of D1 may have 2 MB.
  ear TEXT,                      -- what the ear says, as JSON. NULL: not checked yet
  ear_tries INTEGER NOT NULL DEFAULT 0,
  ear_at INTEGER,
  UNIQUE (person, round, n)
) STRICT;

CREATE TABLE rematch_says (
  judge TEXT NOT NULL REFERENCES rematch_codes (hash) ON DELETE CASCADE,
  item TEXT NOT NULL,            -- the name of the clip for this judge. A clip that comes twice has two names.
  clip TEXT REFERENCES rematch_clips (id) ON DELETE CASCADE, -- NULL: a computer voice, to check the judge
  sample TEXT,                   -- which computer voice
  says TEXT NOT NULL CHECK (says IN ('meant', 'near', 'neither', 'unsure')),
  at INTEGER NOT NULL,
  PRIMARY KEY (judge, item)
) STRICT, WITHOUT ROWID;
CREATE INDEX rematch_says_clip ON rematch_says (clip);
