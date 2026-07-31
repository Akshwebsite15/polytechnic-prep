
CREATE TABLE public.shared_docs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  collection TEXT NOT NULL,
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  date TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX shared_docs_collection_date_idx ON public.shared_docs (collection, date DESC);

GRANT SELECT, INSERT, UPDATE ON public.shared_docs TO anon;
GRANT SELECT, INSERT, UPDATE ON public.shared_docs TO authenticated;
GRANT ALL ON public.shared_docs TO service_role;

ALTER TABLE public.shared_docs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can read shared docs"
  ON public.shared_docs FOR SELECT
  USING (true);

CREATE POLICY "Anyone can add shared docs"
  ON public.shared_docs FOR INSERT
  WITH CHECK (true);

-- Upsert-by-id (leaderboard) needs UPDATE; keep it permissive since app has no auth
CREATE POLICY "Anyone can update shared docs"
  ON public.shared_docs FOR UPDATE
  USING (true) WITH CHECK (true);
