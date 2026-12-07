CREATE SCHEMA IF NOT EXISTS gem_catalogue;

CREATE TABLE IF NOT EXISTS gem_catalogue.officer (
  user_id text PRIMARY KEY,
  role text NOT NULL CHECK (role IN ('policy', 'technical'))
);

CREATE TABLE IF NOT EXISTS gem_catalogue.dataset (
  key text PRIMARY KEY CHECK (key ~ '^[a-z0-9][a-z0-9-]{0,63}$')
);

CREATE TABLE IF NOT EXISTS gem_catalogue.version (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dataset_key text NOT NULL REFERENCES gem_catalogue.dataset(key),
  version integer NOT NULL CHECK (version > 0),
  name text NOT NULL,
  source text NOT NULL,
  first_year integer NOT NULL,
  last_year integer NOT NULL CHECK (last_year >= first_year),
  scenarios jsonb NOT NULL CHECK (jsonb_typeof(scenarios) = 'array'),
  indicators jsonb NOT NULL CHECK (jsonb_typeof(indicators) = 'array'),
  mappings jsonb NOT NULL CHECK (jsonb_typeof(mappings) = 'object'),
  records jsonb NOT NULL CHECK (jsonb_typeof(records) = 'array' AND jsonb_array_length(records) > 0),
  validation jsonb NOT NULL CHECK (jsonb_typeof(validation) = 'object'),
  status text NOT NULL DEFAULT 'Unverified' CHECK (status IN ('Approved', 'Unverified', 'Illustrative')),
  created_by text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  approved_by text,
  approved_at timestamptz,
  CHECK ((status = 'Approved') = (approved_by IS NOT NULL AND approved_at IS NOT NULL)),
  UNIQUE (dataset_key, version)
);

CREATE TABLE IF NOT EXISTS gem_catalogue.audit (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  version_id uuid NOT NULL REFERENCES gem_catalogue.version(id),
  event text NOT NULL CHECK (event IN ('validated', 'approved', 'seeded')),
  actor text NOT NULL,
  details jsonb NOT NULL,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (version_id, event)
);

CREATE OR REPLACE FUNCTION gem_catalogue.protect_version() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Dataset version history cannot be deleted';
  END IF;
  IF OLD.status <> 'Unverified' OR NEW.status <> 'Approved'
    OR (to_jsonb(OLD) - ARRAY['status','approved_by','approved_at','updated_at'])
       IS DISTINCT FROM
       (to_jsonb(NEW) - ARRAY['status','approved_by','approved_at','updated_at']) THEN
    RAISE EXCEPTION 'Create a new version to change dataset content';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE TRIGGER protect_version BEFORE UPDATE OR DELETE ON gem_catalogue.version
FOR EACH ROW EXECUTE FUNCTION gem_catalogue.protect_version();