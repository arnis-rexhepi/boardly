-- Clerk makes up a picture for people and workspaces without one. Boardly shows initials instead, so it no longer stores those.
UPDATE "users" SET "image_url" = NULL WHERE "image_url" LIKE 'https://img.clerk.com/eyJ0eXBlIjoiZGVmYXVsdC%';--> statement-breakpoint
UPDATE "workspaces" SET "image_url" = NULL WHERE "image_url" LIKE 'https://img.clerk.com/eyJ0eXBlIjoiZGVmYXVsdC%';
