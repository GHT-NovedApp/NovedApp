-- NovedApp · Siglas y sedes (Parametrización → Fincas y Organizaciones / Usuarios)
-- Hasta la 0003 el esquema no guardaba la sigla de la organización, sus sedes ni las sedes de cada usuario: con Supabase se perdían
-- al guardar. Es aditiva y repetible: no borra ni cambia datos existentes.
--
--  · organizacion.sigla    sigla de la empresa («FS»); vacía si no tiene.
--  · organizacion.sedes    lista jsonb [{codigo, nombre, activa}]; una sede se identifica por su código (también sigla).
--  · organizacion.editada  true si un administrador la editó a mano (la carga automática de sedes no la pisa).
--  · usuario.sigla         sigla ERC de la cuenta (solo cuentas de origen ERC).
--  · usuario.actor_sigla   sigla del actor elegida en el formulario de usuarios.
--  · usuario.sedes         sedes a las que se limita el usuario; vacío = todas las de su organización.

alter table public.organizacion
  add column if not exists sigla   text    not null default '' check (char_length(sigla) <= 30),
  add column if not exists sedes   jsonb   not null default '[]' check (jsonb_typeof(sedes) = 'array'),
  add column if not exists editada boolean not null default false;

alter table public.usuario
  add column if not exists sigla       text   not null default '' check (char_length(sigla) <= 30),
  add column if not exists actor_sigla text   not null default '' check (char_length(actor_sigla) <= 30),
  add column if not exists sedes       text[] not null default '{}';

-- Una sigla de empresa no se repite (sin distinguir mayúsculas). Las vacías no cuentan.
create unique index if not exists ux_organizacion_sigla on public.organizacion (upper(sigla)) where sigla <> '';
