-- Nautilus Ceramica CMS & Transactional Backoffice schema

CREATE TABLE IF NOT EXISTS site_meta (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  content_version INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS works (
  id TEXT PRIMARY KEY,
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'published', 'archived')),
  sort_order INTEGER NOT NULL DEFAULT 0,
  show_in_gallery INTEGER NOT NULL DEFAULT 1 CHECK (show_in_gallery IN (0, 1)),
  featured_slot TEXT CHECK (featured_slot IS NULL OR featured_slot IN ('primary', 'secondary')),
  slug_ca TEXT NOT NULL,
  slug_es TEXT NOT NULL,
  slug_en TEXT NOT NULL,
  title_json TEXT NOT NULL,
  description_json TEXT NOT NULL,
  meta_json TEXT NOT NULL,
  made TEXT NOT NULL CHECK (made IN ('hoji', 'llotja')),
  category TEXT,
  size TEXT,
  tags_json TEXT,
  made_at TEXT,
  shop_available INTEGER NOT NULL DEFAULT 0 CHECK (shop_available IN (0, 1)),
  shop_status TEXT NOT NULL DEFAULT 'sold' CHECK (shop_status IN ('available', 'reserved', 'sold', 'made_to_order', 'inquiry')),
  shop_price INTEGER CHECK (shop_price IS NULL OR shop_price >= 0),
  shop_dimensions TEXT,
  stripe_price_id TEXT,
  images_json TEXT NOT NULL,
  added_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_works_slug_ca ON works(slug_ca);
CREATE UNIQUE INDEX IF NOT EXISTS idx_works_slug_es ON works(slug_es);
CREATE UNIQUE INDEX IF NOT EXISTS idx_works_slug_en ON works(slug_en);
CREATE UNIQUE INDEX IF NOT EXISTS idx_works_featured_slot
  ON works(featured_slot)
  WHERE featured_slot IS NOT NULL AND status != 'archived';
CREATE INDEX IF NOT EXISTS idx_works_status_order ON works(status, sort_order, added_at);

CREATE TABLE IF NOT EXISTS exhibitions (
  slug TEXT PRIMARY KEY,
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'published', 'archived')),
  sort_order INTEGER NOT NULL DEFAULT 0,
  url TEXT,
  venue_json TEXT NOT NULL,
  title_json TEXT NOT NULL,
  description_json TEXT NOT NULL,
  meta_json TEXT NOT NULL,
  images_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_exhibitions_status_order ON exhibitions(status, sort_order, created_at);

CREATE TABLE IF NOT EXISTS slug_redirects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  entity_type TEXT NOT NULL CHECK (entity_type IN ('work', 'exhibition')),
  entity_id TEXT NOT NULL,
  locale TEXT NOT NULL CHECK (locale IN ('ca', 'es', 'en')),
  old_slug TEXT NOT NULL,
  new_slug TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE (entity_type, locale, old_slug)
);

CREATE INDEX IF NOT EXISTS idx_redirects_lookup ON slug_redirects(entity_type, locale, old_slug);

CREATE TABLE IF NOT EXISTS editorial_pages (
  page_key TEXT PRIMARY KEY CHECK (page_key IN ('about', 'legal', 'cookies', 'home', 'studio')),
  content_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS content_revisions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  entity_type TEXT NOT NULL CHECK (entity_type IN ('work', 'exhibition', 'page')),
  entity_id TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('create', 'update', 'status', 'revert')),
  snapshot_json TEXT NOT NULL,
  actor TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_revisions_entity ON content_revisions(entity_type, entity_id, id DESC);

CREATE TABLE IF NOT EXISTS inquiries (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  locale TEXT NOT NULL CHECK (locale IN ('ca', 'es', 'en')),
  customer_name TEXT,
  customer_email TEXT,
  pieces_text TEXT NOT NULL,
  piece_ids_json TEXT,
  message TEXT,
  ip_hash TEXT,
  origin TEXT,
  turnstile_hostname TEXT,
  email_status TEXT NOT NULL DEFAULT 'pending' CHECK (email_status IN ('pending', 'sent', 'failed')),
  email_attempts INTEGER NOT NULL DEFAULT 0,
  email_last_error TEXT,
  email_message_id TEXT,
  email_sent_at TEXT,
  workflow_status TEXT NOT NULL DEFAULT 'new' CHECK (workflow_status IN ('new', 'replied', 'reserved', 'closed', 'spam')),
  admin_notes TEXT NOT NULL DEFAULT '',
  retention_until TEXT NOT NULL,
  erased_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_inquiries_created ON inquiries(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_inquiries_status ON inquiries(workflow_status, email_status);

CREATE TABLE IF NOT EXISTS inquiry_email_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  inquiry_id TEXT NOT NULL REFERENCES inquiries(id) ON DELETE CASCADE,
  attempt_no INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('sent', 'failed')),
  provider_message_id TEXT,
  error_message TEXT,
  triggered_by TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_inquiry_logs ON inquiry_email_logs(inquiry_id, id DESC);

CREATE TABLE IF NOT EXISTS admin_sessions (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  csrf_token TEXT NOT NULL,
  email TEXT NOT NULL,
  ip_hash TEXT,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  revoked_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_admin_sessions_token ON admin_sessions(token_hash);

CREATE TABLE IF NOT EXISTS auth_rate_limits (
  rate_key TEXT PRIMARY KEY,
  failures INTEGER NOT NULL DEFAULT 0,
  window_started_at INTEGER NOT NULL,
  locked_until INTEGER,
  updated_at INTEGER NOT NULL
);
