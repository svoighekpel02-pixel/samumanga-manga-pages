CREATE TABLE public.works (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), title text NOT NULL, category text NOT NULL DEFAULT 'Protagonistas rotos', synopsis text NOT NULL DEFAULT '', protagonist text NOT NULL DEFAULT 'nuestro protagonista', premise text NOT NULL DEFAULT '', conflict text NOT NULL DEFAULT '', reveal text NOT NULL DEFAULT '', climax text NOT NULL DEFAULT '', twist text NOT NULL DEFAULT '', cover_path text, source_url text, owner_id uuid NOT NULL DEFAULT auth.uid(), season text NOT NULL DEFAULT 'all', created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.works TO authenticated;
GRANT ALL ON public.works TO service_role;
ALTER TABLE public.works ENABLE ROW LEVEL SECURITY;
CREATE POLICY works_owner ON public.works FOR ALL TO authenticated USING (owner_id = auth.uid()) WITH CHECK (owner_id = auth.uid());
CREATE INDEX works_owner_id_idx ON public.works(owner_id);
CREATE INDEX works_season_idx ON public.works(season);
CREATE TABLE public.panels (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), work_id uuid NOT NULL REFERENCES public.works(id) ON DELETE CASCADE, path text NOT NULL, position int NOT NULL DEFAULT 0, tag text NOT NULL DEFAULT 'escena', description text NOT NULL DEFAULT '', created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.panels TO authenticated;
GRANT ALL ON public.panels TO service_role;
ALTER TABLE public.panels ENABLE ROW LEVEL SECURITY;
CREATE POLICY panels_owner ON public.panels FOR ALL TO authenticated USING (EXISTS (SELECT 1 FROM public.works w WHERE w.id = panels.work_id AND w.owner_id = auth.uid())) WITH CHECK (EXISTS (SELECT 1 FROM public.works w WHERE w.id = panels.work_id AND w.owner_id = auth.uid()));
CREATE INDEX panels_work_id_idx ON public.panels(work_id);