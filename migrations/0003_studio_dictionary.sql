-- Custom trilingual studio dictionary for ceramic terms, brand names, and proper nouns.

CREATE TABLE IF NOT EXISTS studio_dictionary (
  term TEXT PRIMARY KEY,
  locale TEXT NOT NULL DEFAULT 'all' CHECK (locale IN ('all', 'ca', 'es', 'en')),
  notes TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL DEFAULT 'admin',
  created_at TEXT NOT NULL
);

INSERT OR IGNORE INTO studio_dictionary (term, locale, notes, created_by, created_at) VALUES
  ('nautilusceramica', 'all', 'Marca de l’estudi', 'seed', '2026-12-06T00:00:00Z'),
  ('Hoji', 'all', 'Taller de ceràmica', 'seed', '2026-12-06T00:00:00Z'),
  ('Llotja', 'all', 'Escola d’Art i Disseny', 'seed', '2026-12-06T00:00:00Z'),
  ('Argillà', 'all', 'Fira internacional de ceràmica', 'seed', '2026-12-06T00:00:00Z'),
  ('Argentona', 'all', 'Municipi de la fira', 'seed', '2026-12-06T00:00:00Z'),
  ('celadon', 'all', 'Esmalt ceràmic tradicional', 'seed', '2026-12-06T00:00:00Z'),
  ('xamota', 'ca', 'Argila cuita molta', 'seed', '2026-12-06T00:00:00Z'),
  ('chamota', 'es', 'Arcilla cocida molida', 'seed', '2026-12-06T00:00:00Z'),
  ('gres', 'all', 'Pasta ceràmica d’alta temperatura', 'seed', '2026-12-06T00:00:00Z'),
  ('rakú', 'all', 'Tècnica de cocció japonesa', 'seed', '2026-12-06T00:00:00Z'),
  ('raku', 'all', 'Raku firing technique', 'seed', '2026-12-06T00:00:00Z'),
  ('engoba', 'ca', 'Barbotina acolorida', 'seed', '2026-12-06T00:00:00Z'),
  ('engobe', 'all', 'Ceramic slip decoration', 'seed', '2026-12-06T00:00:00Z'),
  ('bescuit', 'ca', 'Primera cocció ceràmica', 'seed', '2026-12-06T00:00:00Z'),
  ('setrillera', 'ca', 'Oliera tradicional catalana', 'seed', '2026-12-06T00:00:00Z'),
  ('Zara', 'all', 'Nom de l’artista', 'seed', '2026-12-06T00:00:00Z'),
  ('Castillo', 'all', 'Cognom de l’artista', 'seed', '2026-12-06T00:00:00Z');
