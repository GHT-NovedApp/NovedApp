-- «Despacho» (fecha y hora) deja de estar siempre en el formulario: solo aparece en los tipos de novedad que lo piden
-- (marca «Despacho» en información necesaria). Hoy lo piden las tres novedades de avión que tenían «Fecha despacho» como campo de texto.

update public.tipo_novedad set
  info_necesaria = case when info_necesaria @> '[{"nombre":"Despacho"}]'::jsonb then info_necesaria else info_necesaria || '[{"nombre":"Despacho","tipo":"text"}]'::jsonb end,
  campos = (select coalesce(jsonb_agg(c), '[]'::jsonb) from jsonb_array_elements(campos) c where lower(c ->> 'nombre') <> 'fecha despacho'),
  datos_minimos = regexp_replace(regexp_replace(datos_minimos, '(^|, )Fecha despacho(, |$)', '\1', 'i'), ', $', '')
where titulo in ('AVION_ACCIDENTE', 'AVION_CAPACIDAD', 'AVION_FALLA_MECANICA');
