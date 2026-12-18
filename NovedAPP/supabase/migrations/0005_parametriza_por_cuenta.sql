-- «Según cuenta»: la marca «puede parametrizar» deja de ser exclusiva de torre de control.
-- Aplica a cualquier perfil salvo administrador (que ya edita todo). Cada permiso decide en Permisos si usa «Según cuenta».

alter table public.usuario drop constraint if exists ck_usuario_param;
alter table public.usuario add constraint ck_usuario_param check (not puede_parametrizar or perfil <> 'administrador');

create or replace function public.app_nivel(cap text) returns text
language plpgsql stable security definer set search_path = public as $$
declare u public.usuario; guardado text; v text;
begin
  select * into u from public.usuario where auth_id = auth.uid() and activo limit 1;
  if u.nombre_usuario is null then return 'ninguno'; end if;
  if u.perfil = 'administrador' and cap in ('param_usuarios','param_permisos') then return 'editar'; end if;   -- protegidas
  select capacidades ->> cap into guardado from public.permisos where perfil = u.perfil;
  v := coalesce(guardado, case u.perfil when 'administrador' then 'editar' when 'torre_control' then 'cuenta' else 'ninguno' end);
  if v = 'cuenta' then return case when u.perfil <> 'administrador' and u.puede_parametrizar then 'editar' else 'ninguno' end; end if;
  return case when v in ('ver','editar') then v else 'ninguno' end;
end $$;
