CREATE TABLE public._import_rows (tbl text NOT NULL, ord bigserial, row jsonb NOT NULL);
ALTER TABLE public._import_rows ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public._import_rows FROM anon, authenticated;