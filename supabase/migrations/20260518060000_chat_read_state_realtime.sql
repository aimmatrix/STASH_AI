-- Add chat read-state tables to the realtime publication so the chat list
-- can subscribe and live-update unread counters + status indicators.

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname='supabase_realtime' AND schemaname='public' AND tablename='goal_chat_views'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.goal_chat_views;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname='supabase_realtime' AND schemaname='public' AND tablename='conversations'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.conversations;
  END IF;
END $$;
