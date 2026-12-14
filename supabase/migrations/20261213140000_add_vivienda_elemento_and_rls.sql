ALTER TABLE public.viviendas 
ADD COLUMN IF NOT EXISTS elemento_id BIGINT UNIQUE,
  REFERENCES public.elementos_geograficos(id) ON DELETE SET NULL;

-- Asegurar permisos de lectura y escritura para Angular (RLS)
ALTER TABLE public.propietarios ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.viviendas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ambientes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Acceso total propietarios" ON public.propietarios FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Acceso total viviendas" ON public.viviendas FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Acceso total ambientes" ON public.ambientes FOR ALL USING (true) WITH CHECK (true);
