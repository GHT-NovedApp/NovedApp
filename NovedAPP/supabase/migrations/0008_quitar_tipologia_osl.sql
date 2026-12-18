-- OSL (Operador de Servicios Logísticos) deja de ser una tipología: es un actor que reporta novedades puntuales.
-- Lo que tenía la tipología OSL pasa a OPR y se elimina la tipología. El actor OSL no cambia.

update public.tipo_novedad set
  tipologia = case when tipologia = 'OSL' then 'OPR' else tipologia end,
  tipologias = (select coalesce(array_agg(distinct x), '{}') from unnest(array_replace(tipologias, 'OSL', 'OPR')) x)
where tipologia = 'OSL' or 'OSL' = any (tipologias);

update public.novedad set
  tipologia = case when tipologia = 'OSL' then 'OPR' else tipologia end,
  tipologias = (select coalesce(array_agg(distinct x), '{}') from unnest(array_replace(tipologias, 'OSL', 'OPR')) x)
where tipologia = 'OSL' or 'OSL' = any (tipologias);

delete from public.tipologia where codigo = 'OSL';
