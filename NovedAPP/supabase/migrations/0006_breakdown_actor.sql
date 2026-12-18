-- Breakdown Services (BDS) deja de ser una tipología: es un actor (gestores con tipo_actor BDS) que atiende esos tipos de novedad.
-- 1) Los tipos y novedades que tenían la tipología BDS pasan a OPR.
-- 2) El actor BDS pasa a ser respondente (y etiquetable) de esos tipos, y respondente de sus novedades ya registradas.
-- 3) Se elimina la tipología BDS.

create temporary table _bds_tipos on commit drop as
  select titulo from public.tipo_novedad where tipologia = 'BDS' or 'BDS' = any (tipologias);

update public.tipo_novedad set
  tipologia = case when tipologia = 'BDS' then 'OPR' else tipologia end,
  tipologias = (select coalesce(array_agg(distinct x), '{}') from unnest(array_replace(tipologias, 'BDS', 'OPR')) x),
  actores_respondentes = case when 'BDS' = any (actores_respondentes) then actores_respondentes else array_append(actores_respondentes, 'BDS') end,
  actores_etiquetables = case when 'BDS' = any (actores_etiquetables) then actores_etiquetables else array_append(actores_etiquetables, 'BDS') end,
  requiere_respuesta = true
where titulo in (select titulo from _bds_tipos);

update public.novedad set
  tipologia = case when tipologia = 'BDS' then 'OPR' else tipologia end,
  tipologias = (select coalesce(array_agg(distinct x), '{}') from unnest(array_replace(tipologias, 'BDS', 'OPR')) x),
  respondentes = case when 'BDS' = any (respondentes) then respondentes else array_append(respondentes, 'BDS') end
where tipo_novedad in (select titulo from _bds_tipos) or tipologia = 'BDS' or 'BDS' = any (tipologias);

delete from public.tipologia where codigo = 'BDS';
