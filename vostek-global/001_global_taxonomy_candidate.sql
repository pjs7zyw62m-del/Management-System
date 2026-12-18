-- VOSTEK 4.3 candidate: additive, isolated taxonomy; no legacy mutations.
BEGIN;
CREATE SCHEMA IF NOT EXISTS vostek_global;
REVOKE ALL ON SCHEMA vostek_global FROM PUBLIC;
CREATE TABLE IF NOT EXISTS vostek_global.countries (
 code char(3) PRIMARY KEY CHECK(code ~ '^[A-Z]{3}$'), alpha2 char(2) UNIQUE NOT NULL, name text NOT NULL, military_status text NOT NULL DEFAULT 'unverified', source_url text NOT NULL);
CREATE TABLE IF NOT EXISTS vostek_global.military_branches (
 id text PRIMARY KEY, country_code char(3) NOT NULL REFERENCES vostek_global.countries(code), name text NOT NULL, category text NOT NULL, valid_from date, valid_to date, source_url text, verified boolean NOT NULL DEFAULT false, CHECK(valid_to IS NULL OR valid_from IS NULL OR valid_to>=valid_from));
CREATE TABLE IF NOT EXISTS vostek_global.uniform_types (
 id text PRIMARY KEY, branch_id text NOT NULL REFERENCES vostek_global.military_branches(id), name text NOT NULL, category text NOT NULL CHECK(category IN ('combat','service','dress','flight','pt','working','other')), valid_from date, valid_to date, source_url text, verified boolean NOT NULL DEFAULT false, CHECK(valid_to IS NULL OR valid_from IS NULL OR valid_to>=valid_from));
CREATE TABLE IF NOT EXISTS vostek_global.pattern_families (
 id text PRIMARY KEY, name text NOT NULL UNIQUE);
CREATE TABLE IF NOT EXISTS vostek_global.camouflage_patterns (
 id text PRIMARY KEY, family_id text NOT NULL REFERENCES vostek_global.pattern_families(id), name text NOT NULL, source_url text, verified boolean NOT NULL DEFAULT false);
CREATE TABLE IF NOT EXISTS vostek_global.uniform_pattern_links (
 uniform_id text REFERENCES vostek_global.uniform_types(id), pattern_id text REFERENCES vostek_global.camouflage_patterns(id), valid_from date, valid_to date, source_url text, verified boolean NOT NULL DEFAULT false, PRIMARY KEY(uniform_id,pattern_id), CHECK(valid_to IS NULL OR valid_from IS NULL OR valid_to>=valid_from));
CREATE TABLE IF NOT EXISTS vostek_global.verified_references (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), uniform_id text REFERENCES vostek_global.uniform_types(id), pattern_id text REFERENCES vostek_global.camouflage_patterns(id), media_ref text NOT NULL, subject_ref text NOT NULL, crop jsonb NOT NULL, content_sha256 text NOT NULL CHECK(content_sha256 ~ '^[a-f0-9]{64}$'), status text NOT NULL DEFAULT 'proposal' CHECK(status IN ('proposal','verified','rejected')), reviewer uuid, reviewed_at timestamptz, rights_confirmed boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now(), CHECK(uniform_id IS NOT NULL OR pattern_id IS NOT NULL), CHECK(status <> 'verified' OR (reviewer IS NOT NULL AND reviewed_at IS NOT NULL AND rights_confirmed)), UNIQUE(content_sha256,subject_ref,crop));
CREATE TABLE IF NOT EXISTS vostek_global.identification_anchors (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), uniform_id text NOT NULL REFERENCES vostek_global.uniform_types(id), kind text NOT NULL CHECK(kind IN ('flag','insignia','ocr','cut','hardware')), evidence jsonb NOT NULL, source_url text, verified boolean NOT NULL DEFAULT false);
CREATE INDEX IF NOT EXISTS vg_branch_country ON vostek_global.military_branches(country_code);
CREATE INDEX IF NOT EXISTS vg_uniform_branch ON vostek_global.uniform_types(branch_id);
CREATE INDEX IF NOT EXISTS vg_pattern_family ON vostek_global.camouflage_patterns(family_id);
CREATE INDEX IF NOT EXISTS vg_link_pattern ON vostek_global.uniform_pattern_links(pattern_id);
CREATE INDEX IF NOT EXISTS vg_reference_uniform ON vostek_global.verified_references(uniform_id,status);
CREATE INDEX IF NOT EXISTS vg_anchor_uniform ON vostek_global.identification_anchors(uniform_id);
DO $$ DECLARE t text; BEGIN FOREACH t IN ARRAY ARRAY['countries','military_branches','uniform_types','pattern_families','camouflage_patterns','uniform_pattern_links','verified_references','identification_anchors'] LOOP EXECUTE format('ALTER TABLE vostek_global.%I ENABLE ROW LEVEL SECURITY',t); EXECUTE format('REVOKE ALL ON vostek_global.%I FROM PUBLIC, anon, authenticated',t); END LOOP; END $$;
INSERT INTO vostek_global.pattern_families(id,name) VALUES ('MULTITERRAIN','Multiterrain'),('WOODLAND','Woodland'),('DIGITAL','Digital pixel'),('FLECK','Fleck and dot'),('STRIPE','Lizard and stripe'),('GEOMETRIC','Geometric'),('SOLID','Solid color') ON CONFLICT DO NOTHING;
INSERT INTO vostek_global.camouflage_patterns(id,family_id,name) VALUES ('OCP','MULTITERRAIN','OCP'),('MTP','MULTITERRAIN','MTP'),('MULTICAM','MULTITERRAIN','MultiCam'),('M81','WOODLAND','M81 Woodland'),('MARPAT_WOODLAND','DIGITAL','Woodland MARPAT'),('MARPAT_DESERT','DIGITAL','Desert MARPAT'),('AOR1','DIGITAL','AOR1'),('AOR2','DIGITAL','AOR2'),('FLECKTARN_5COLOR','FLECK','Five-color Flecktarn'),('TROPENTARN_3COLOR','FLECK','Three-color Tropentarn'),('UCP_LEGACY','DIGITAL','Universal Camouflage Pattern') ON CONFLICT DO NOTHING;
COMMIT;
