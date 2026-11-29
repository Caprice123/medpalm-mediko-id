-- The AI Chat tab no longer returns pictures, so the per-report switch for
-- them has nothing to control. The column was added the same day and never
-- carried a value a student chose.
ALTER TABLE "skripsi_set_settings" DROP COLUMN IF EXISTS "chat_images";
