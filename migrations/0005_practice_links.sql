-- Open the same three lines from Cowork for seven days. No account or visitor data.
CREATE TABLE practice_links (
  hash TEXT PRIMARY KEY,       -- SHA-256 of the random code in the fragment
  sealed TEXT NOT NULL,        -- the starting talk, encrypted
  expires_at INTEGER NOT NULL  -- milliseconds since 1970
) STRICT, WITHOUT ROWID;
CREATE INDEX practice_links_expiry ON practice_links (expires_at);
