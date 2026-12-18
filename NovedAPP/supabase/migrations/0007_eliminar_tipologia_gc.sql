-- Se elimina la tipología GC (Gestión de Calidad) y sus tipos de novedad.
-- Las novedades ya registradas se conservan como historial (no hay clave foránea hacia tipo_novedad).

delete from public.tipo_novedad where tipologia = 'GC' or 'GC' = any (tipologias);
delete from public.tipologia where codigo = 'GC';
