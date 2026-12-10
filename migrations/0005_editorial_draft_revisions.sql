CREATE TABLE IF NOT EXISTS editorial_draft_revisions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  page_key TEXT NOT NULL CHECK (page_key IN ('about', 'legal', 'cookies', 'home', 'studio')),
  snapshot_json TEXT NOT NULL,
  actor TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_editorial_draft_revisions_page
  ON editorial_draft_revisions(page_key, id DESC);
