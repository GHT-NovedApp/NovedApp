-- NovedApp · Funciones de apoyo y Row Level Security
-- Replica en el servidor las reglas que el front aplica en store.js / auth.js (permisos_defecto, novedad_visible_para).
-- El front sigue validando para dar mensajes claros; esto es lo que realmente impide el acceso indebido.

-- ── Identidad del usuario autenticado ────────────────────────────────────────────────────────────────────────────────
create or replace function public.app_usuario() returns text
language sql stable security definer set search_path = public as $$
  select nombre_usuario from public.usuario where auth_id = auth.uid() and activo limit 1
$$;
create or replace function public.app_perfil() returns text
language sql stable security definer set search_path = public as $$
  select perfil from public.usuario where auth_id = auth.uid() and activo limit 1
$$;
create or replace function public.app_actor() returns text
language sql stable security definer set search_path = public as $$
  select tipo_actor from public.usuario where auth_id = auth.uid() and activo limit 1
$$;

-- ── Capacidades efectivas (defecto del perfil + lo guardado en `permisos` + capacidades protegidas) ───────────────────
create or replace function public.app_cap(cap text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare p text := public.app_perfil(); guardado jsonb; def boolean;
begin
  if p is null then return false; end if;
  if p = 'administrador' and cap = 'ver_dashboard' then return true; end if;   -- protegida
  select capacidades -> cap into guardado from public.permisos where perfil = p;
  if guardado is not null and jsonb_typeof(guardado) = 'boolean' then return guardado::text::boolean; end if;
  def := case cap
    when 'ver_dashboard'       then true
    when 'crear_novedades'     then true
    when 'ver_todas'           then p in ('administrador','torre_control')
    when 'reportar_cualquiera' then p in ('administrador','torre_control')
    when 'responder'           then p in ('administrador','torre_control','gestor')
    when 'responder_todas'     then p in ('administrador','torre_control')
    when 'cambiar_estado'      then p in ('administrador','torre_control','gestor')
    else false end;
  return def;
end $$;

-- Nivel de una sección de Parametrización: 'ninguno' | 'ver' | 'editar' (resuelve el modo 'cuenta' de torre de control)
create or replace function public.app_nivel(cap text) returns text
language plpgsql stable security definer set search_path = public as $$
declare u public.usuario; guardado text; v text;
begin
  select * into u from public.usuario where auth_id = auth.uid() and activo limit 1;
  if u.nombre_usuario is null then return 'ninguno'; end if;
  if u.perfil = 'administrador' and cap in ('param_usuarios','param_permisos') then return 'editar'; end if;   -- protegidas
  select capacidades ->> cap into guardado from public.permisos where perfil = u.perfil;
  v := coalesce(guardado, case u.perfil when 'administrador' then 'editar' when 'torre_control' then 'cuenta' else 'ninguno' end);
  if v = 'cuenta' then return case when u.perfil = 'torre_control' and u.puede_parametrizar then 'editar' else 'ninguno' end; end if;
  return case when v in ('ver','editar') then v else 'ninguno' end;
end $$;

-- ── Regla única de visibilidad de una novedad (equivale a novedad_visible_para) ──────────────────────────────────────
create or replace function public.novedad_visible(n public.novedad) returns boolean
language sql stable security definer set search_path = public as $$
  select public.app_usuario() is not null and (
       public.app_cap('ver_todas')
    or n.usuario_reportante = public.app_usuario()
    or jsonb_path_exists(n.respondentes_usuarios, '$[*] ? (@ == $u || @.usuario == $u)', jsonb_build_object('u', public.app_usuario()))
    or jsonb_path_exists(n.destinatarios, '$[*] ? (@.usuario == $u && !(@.externo == true))', jsonb_build_object('u', public.app_usuario()))
    or (public.app_perfil() = 'gestor' and public.app_actor() = any (n.respondentes))
  )
$$;

-- ── ID de novedad asignado por el servidor ───────────────────────────────────────────────────────────────────────────
create or replace function public.siguiente_id_novedad() returns text
language plpgsql security definer set search_path = public as $$
declare d date := (now() at time zone 'America/Bogota')::date; v integer;
begin
  if public.app_usuario() is null then raise exception 'No autorizado' using errcode = '42501'; end if;
  insert into public.contador_novedad (dia, n) values (d, 1)
    on conflict (dia) do update set n = public.contador_novedad.n + 1
    returning n into v;
  return 'NOV-' || to_char(d, 'YYYYMMDD') || '-' || lpad(v::text, 3, '0');
end $$;

-- Tras una carga con ids explícitos, deja las secuencias por delante del máximo (solo la usa el script de carga)
create or replace function public.sync_secuencias() returns void
language plpgsql security definer set search_path = public as $$
declare t text;
begin
  foreach t in array array['organizacion','tipo_operacion','tipologia'] loop
    execute format('select setval(pg_get_serial_sequence(%L, ''id''), greatest(coalesce((select max(id) from public.%I), 0), 1))', 'public.' || t, t);
  end loop;
end $$;

-- Las funciones no se exponen a anónimos; sync_secuencias solo al service_role
revoke execute on all functions in schema public from public, anon;
grant execute on function public.app_usuario(), public.app_perfil(), public.app_actor(), public.app_cap(text),
  public.app_nivel(text), public.novedad_visible(public.novedad), public.siguiente_id_novedad() to authenticated;
revoke execute on function public.sync_secuencias() from authenticated;
grant execute on function public.sync_secuencias() to service_role;

-- ── RLS ──────────────────────────────────────────────────────────────────────────────────────────────────────────────
do $$ declare t text; begin
  foreach t in array array['usuario','organizacion','tipo_operacion','tipologia','tipo_novedad','novedad','notificacion',
    'novedad_adjunto','permisos','configuracion','auditoria','contador_novedad'] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- usuario: lectura para toda cuenta autenticada (el front la usa para destinatarios y enrutamiento). Las escrituras pasan
-- por la Edge Function «usuarios» (service_role), que además crea la cuenta en Auth y aplica las reglas de jerarquía.
drop policy if exists usuario_select on public.usuario;
create policy usuario_select on public.usuario for select to authenticated using (public.app_usuario() is not null);

-- Catálogos: lectura general; escritura según el nivel «editar» de su sección de Parametrización
do $$ declare r record; begin
  for r in select * from (values
    ('organizacion','param_organizaciones'), ('tipo_operacion','param_operaciones'),
    ('tipologia','param_tipologias'), ('tipo_novedad','param_novedades'), ('permisos','param_permisos')) as v(tabla, cap)
  loop
    execute format('drop policy if exists %I on public.%I', r.tabla || '_select', r.tabla);
    execute format('create policy %I on public.%I for select to authenticated using (public.app_usuario() is not null)', r.tabla || '_select', r.tabla);
    execute format('drop policy if exists %I on public.%I', r.tabla || '_escritura', r.tabla);
    execute format('create policy %I on public.%I for all to authenticated using (public.app_nivel(%L) = ''editar'') with check (public.app_nivel(%L) = ''editar'')',
      r.tabla || '_escritura', r.tabla, r.cap, r.cap);
  end loop;
end $$;

drop policy if exists configuracion_select on public.configuracion;
create policy configuracion_select on public.configuracion for select to authenticated using (public.app_usuario() is not null);
drop policy if exists configuracion_escritura on public.configuracion;
create policy configuracion_escritura on public.configuracion for all to authenticated
  using (public.app_perfil() = 'administrador') with check (public.app_perfil() = 'administrador');

drop policy if exists auditoria_select on public.auditoria;
create policy auditoria_select on public.auditoria for select to authenticated using (public.app_perfil() = 'administrador');
drop policy if exists auditoria_insert on public.auditoria;
create policy auditoria_insert on public.auditoria for insert to authenticated with check (usuario = public.app_usuario());

-- novedad: ver según la regla de visibilidad; crear solo como uno mismo; modificar si la ve y puede responder o es quien la reportó
drop policy if exists novedad_select on public.novedad;
create policy novedad_select on public.novedad for select to authenticated using (public.novedad_visible(novedad));
drop policy if exists novedad_insert on public.novedad;
create policy novedad_insert on public.novedad for insert to authenticated
  with check (public.app_cap('crear_novedades') and usuario_reportante = public.app_usuario());
drop policy if exists novedad_update on public.novedad;
create policy novedad_update on public.novedad for update to authenticated
  using (public.novedad_visible(novedad) and (public.app_cap('responder') or usuario_reportante = public.app_usuario()))
  with check (public.novedad_visible(novedad));
drop policy if exists novedad_delete on public.novedad;
create policy novedad_delete on public.novedad for delete to authenticated using (public.app_perfil() = 'administrador');

-- notificacion: cada quien ve y borra solo las suyas. Crear o actualizar (incluidas las de OTROS usuarios, que es parte del flujo:
-- se avisa a los destinatarios) pasa por notificacion_guardar(), que comprueba que quien actúa ve la novedad. Un upsert directo
-- no sirve aquí: ON CONFLICT DO UPDATE exige poder leer la fila existente, y las de otros no se pueden leer.
drop policy if exists notif_select on public.notificacion;
create policy notif_select on public.notificacion for select to authenticated using (usuario = public.app_usuario());
drop policy if exists notif_insert on public.notificacion;
drop policy if exists notif_update on public.notificacion;
drop policy if exists notif_delete on public.notificacion;
create policy notif_delete on public.notificacion for delete to authenticated using (usuario = public.app_usuario());

create or replace function public.notificacion_guardar(filas jsonb) returns integer
language plpgsql security definer set search_path = public as $$
declare yo text := public.app_usuario(); n integer;
begin
  if yo is null then raise exception 'No autorizado' using errcode = '42501'; end if;
  insert into public.notificacion as t (usuario, novedad_id, tipo_novedad, organizacion, tipologia, fecha, leida, ultimo_mensaje, evento)
  select r.usuario, r.novedad_id, coalesce(r.tipo_novedad,''), coalesce(r.organizacion,''), coalesce(r.tipologia,''),
         coalesce(r.fecha, now()::timestamp), coalesce(r.leida,false), coalesce(r.ultimo_mensaje,false), coalesce(r.evento,'')
    from jsonb_to_recordset(filas) as r(usuario text, novedad_id text, tipo_novedad text, organizacion text, tipologia text,
                                        fecha timestamp, leida boolean, ultimo_mensaje boolean, evento text)
   where exists (select 1 from public.novedad nv where nv.id = r.novedad_id and public.novedad_visible(nv))
  on conflict (usuario, novedad_id) do update set
     tipo_novedad = excluded.tipo_novedad, organizacion = excluded.organizacion, tipologia = excluded.tipologia,
     fecha = excluded.fecha, ultimo_mensaje = excluded.ultimo_mensaje, evento = excluded.evento,
     -- sobre las notificaciones de otros solo se puede «avisar de nuevo» (no leída), nunca marcarlas como leídas
     leida = case when t.usuario = yo then excluded.leida else false end;
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.notificacion_guardar(jsonb) from public, anon;
grant execute on function public.notificacion_guardar(jsonb) to authenticated;

-- novedad_adjunto: metadatos visibles para quien ve la novedad
drop policy if exists adjunto_select on public.novedad_adjunto;
create policy adjunto_select on public.novedad_adjunto for select to authenticated
  using (exists (select 1 from public.novedad n where n.id = novedad_id));
drop policy if exists adjunto_insert on public.novedad_adjunto;
create policy adjunto_insert on public.novedad_adjunto for insert to authenticated
  with check (subido_por = public.app_usuario() and exists (select 1 from public.novedad n where n.id = novedad_id));
drop policy if exists adjunto_delete on public.novedad_adjunto;
create policy adjunto_delete on public.novedad_adjunto for delete to authenticated
  using (subido_por = public.app_usuario() or public.app_perfil() = 'administrador');

-- contador_novedad: sin políticas = inaccesible; solo lo toca siguiente_id_novedad() (security definer)
