-- Campos del Certificado de Registro y Avalúo Catastral en public.viviendas.
-- Son opcionales (NULL) para no romper filas existentes; el formulario de la
-- Ficha Catastral los guarda junto con direccion/tipo_propiedad/avalúo.

ALTER TABLE public.viviendas
  ADD COLUMN IF NOT EXISTS numero_certificado TEXT,
  ADD COLUMN IF NOT EXISTS codigo_catastral TEXT,
  ADD COLUMN IF NOT EXISTS matricula_propiedad TEXT,
  ADD COLUMN IF NOT EXISTS numero_testimonio TEXT,
  ADD COLUMN IF NOT EXISTS superficie_testimonio NUMERIC(12, 2),
  ADD COLUMN IF NOT EXISTS patron_asentamiento TEXT,
  ADD COLUMN IF NOT EXISTS colindancia_norte TEXT,
  ADD COLUMN IF NOT EXISTS colindancia_sur TEXT,
  ADD COLUMN IF NOT EXISTS colindancia_este TEXT,
  ADD COLUMN IF NOT EXISTS colindancia_oeste TEXT;

COMMENT ON COLUMN public.viviendas.numero_certificado IS 'N° de Certificado de Registro y Avalúo Catastral (ej. N° 0001/2026).';
COMMENT ON COLUMN public.viviendas.codigo_catastral IS 'Código Catastral del predio.';
COMMENT ON COLUMN public.viviendas.matricula_propiedad IS 'N° Matrícula de Propiedad / DD.RR.';
COMMENT ON COLUMN public.viviendas.numero_testimonio IS 'N° de Testimonio.';
COMMENT ON COLUMN public.viviendas.superficie_testimonio IS 'Superficie según testimonio (m²).';
COMMENT ON COLUMN public.viviendas.patron_asentamiento IS 'Uso de suelo y patrón de asentamiento.';
COMMENT ON COLUMN public.viviendas.colindancia_norte IS 'Colindancia al Norte (deslindes).';
COMMENT ON COLUMN public.viviendas.colindancia_sur IS 'Colindancia al Sur (deslindes).';
COMMENT ON COLUMN public.viviendas.colindancia_este IS 'Colindancia al Este (deslindes).';
COMMENT ON COLUMN public.viviendas.colindancia_oeste IS 'Colindancia al Oeste (deslindes).';
