-- How many sources one AI draft may cite, decided per report by the student.
-- Null means "not chosen": the admin constant (pbl_ai_chat_max_sources) is used
-- instead, so a faculty default still moves every report that never set its own.
ALTER TABLE "skripsi_set_settings" ADD COLUMN "chat_max_sources" INTEGER;
