-- Per-report search settings for the AI Chat tab, owned by the student.
-- All three are nullable/empty by default so an existing row keeps behaving
-- exactly as before: the admin constant is what applies until a student
-- changes something.
ALTER TABLE "skripsi_set_settings" ADD COLUMN "chat_recency" TEXT;
ALTER TABLE "skripsi_set_settings" ADD COLUMN "chat_domains" JSONB NOT NULL DEFAULT '[]';
ALTER TABLE "skripsi_set_settings" ADD COLUMN "chat_images" BOOLEAN;
