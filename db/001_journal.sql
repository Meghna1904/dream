CREATE TABLE IF NOT EXISTS journal_entries (
  owner_key text NOT NULL CHECK (length(owner_key) = 64),
  id uuid NOT NULL,
  entry jsonb NOT NULL,
  revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
  PRIMARY KEY (owner_key, id)
);

CREATE TABLE IF NOT EXISTS journal_images (
  owner_key text NOT NULL,
  entry_id uuid NOT NULL,
  id uuid NOT NULL,
  media_type text NOT NULL CHECK (media_type IN ('image/jpeg', 'image/png', 'image/webp', 'image/gif')),
  image_bytes bytea NOT NULL CHECK (octet_length(image_bytes) BETWEEN 1 AND 1048576),
  PRIMARY KEY (owner_key, entry_id, id),
  FOREIGN KEY (owner_key, entry_id) REFERENCES journal_entries (owner_key, id) ON DELETE CASCADE
);
