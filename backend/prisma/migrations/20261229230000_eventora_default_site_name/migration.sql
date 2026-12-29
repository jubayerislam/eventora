-- Rebrand: new default for the site name
ALTER TABLE "site_settings" ALTER COLUMN "site_name" SET DEFAULT 'Eventora';

-- Move an existing row to the new brand only where it still holds the old built-in values
UPDATE "site_settings" SET "site_name" = 'Eventora' WHERE "site_name" = 'CoxWave';
UPDATE "site_settings" SET "tagline" = 'Discover. Connect. Participate' WHERE "tagline" = 'Tours, water sports & local experiences in Cox''s Bazar';
UPDATE "site_settings" SET "logo_url" = '/eventora-icon.png' WHERE "logo_url" = '/cox-wave-icon.png';
UPDATE "site_settings" SET "favicon_url" = '/eventora-icon.png' WHERE "favicon_url" = '/cox-wave-icon.png';
