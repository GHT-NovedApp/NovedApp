// Edge Function «usuarios» — alta, edición, renombre y cambio de contraseña de cuentas.
// Crear una cuenta exige la API de administración de Auth (service_role), que nunca debe estar en el navegador; por eso pasa por aquí.
// Se vuelven a aplicar las mismas reglas de jerarquía del front (store.js › usuarios_guardar), porque el front solo es cortesía.
import { cors, ErrorHttp, clientes, identidad, json } from "../_compartido.ts";

const PERFILES = ["administrador", "torre_control", "gestor", "reportante"];
const PRIVILEGIADOS = ["administrador", "torre_control"];
const dominio = () => Deno.env.get("EMAIL_DOMAIN") ?? "novedapp.local";
const correoAuth = (usuario: string) => `${usuario}@${dominio()}`;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    if (req.method !== "POST") throw new ErrorHttp(405, "Método no permitido.");
    const { usuario: cliente, servicio } = clientes(req);
    const yo = await identidad(cliente, "param_usuarios");
    if (yo.nivel !== "editar") throw new ErrorHttp(403, "Tu permiso no te deja modificar usuarios.");
    const esAdmin = yo.perfil === "administrador";

    const body = await req.json();
    const usuario = String(body.usuario ?? "").trim();
    if (!/^[a-z0-9._-]{3,30}$/.test(usuario)) throw new ErrorHttp(400, "El usuario debe tener entre 3 y 30 caracteres: minúsculas, números, punto, guion o guion bajo.");
    const clave: string | null = body.clave ? String(body.clave) : null;
    if (clave !== null && (clave.length < 6 || clave.length > 72)) throw new ErrorHttp(400, "La contraseña debe tener entre 6 y 72 caracteres.");

    const buscar = async (nombre: string) => {
      const { data, error } = await servicio.from("usuario").select("*").eq("nombre_usuario", nombre).maybeSingle();
      if (error) throw error;
      return data;
    };

    // ── Solo cambiar la contraseña ──────────────────────────────────────────────────────────────────────────────
    if (body.accion === "clave") {
      if (clave === null) throw new ErrorHttp(400, "Falta la contraseña.");
      const previo = await buscar(usuario);
      if (!previo) throw new ErrorHttp(404, "El usuario no existe.");
      if (!esAdmin && PRIVILEGIADOS.includes(previo.perfil)) throw new ErrorHttp(403, "Solo un administrador puede cambiar la contraseña de esta cuenta.");
      if (!previo.auth_id) throw new ErrorHttp(409, "La cuenta no tiene acceso creado todavía.");
      const { error } = await servicio.auth.admin.updateUserById(previo.auth_id, { password: clave });
      if (error) throw new ErrorHttp(400, error.message);
      await auditar(servicio, yo.yo, usuario, "clave");
      return json({ ok: true });
    }

    if (body.accion !== "guardar") throw new ErrorHttp(400, "Acción desconocida.");

    // ── Validar los datos ───────────────────────────────────────────────────────────────────────────────────────
    const d = body.datos ?? {};
    const nombre = String(d.nombre ?? "").replace(/\s+/g, " ").trim();
    const cargo = String(d.rol_organizacional ?? "").replace(/\s+/g, " ").trim();
    const correo = String(d.correo ?? "").trim().toLowerCase() || null;
    if (nombre.length < 3 || nombre.length > 80) throw new ErrorHttp(400, "El nombre debe tener entre 3 y 80 caracteres.");
    if (cargo.length > 80) throw new ErrorHttp(400, "El rol en la empresa no puede superar los 80 caracteres.");
    if (!String(d.tipo_actor ?? "").trim()) throw new ErrorHttp(400, "Selecciona el tipo de actor.");
    if (!String(d.organizacion ?? "").trim()) throw new ErrorHttp(400, "Selecciona la organización o finca.");
    if (!PERFILES.includes(d.perfil)) throw new ErrorHttp(400, "Selecciona los permisos del sistema.");
    if (correo && (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo) || correo.length > 200)) throw new ErrorHttp(400, "El correo no tiene un formato válido.");

    const original: string | null = body.original ? String(body.original) : null;
    const previo = await buscar(original ?? usuario);
    if (original && !previo) throw new ErrorHttp(404, "El usuario no existe.");
    if (!original && previo) throw new ErrorHttp(409, `El usuario «${usuario}» ya existe.`);
    if (original && original !== usuario && await buscar(usuario)) throw new ErrorHttp(409, `El usuario «${usuario}» ya existe.`);

    // ── Reglas de jerarquía ─────────────────────────────────────────────────────────────────────────────────────
    if (!esAdmin) {
      if (previo && PRIVILEGIADOS.includes(previo.perfil)) throw new ErrorHttp(403, "Solo un administrador puede editar cuentas de administrador o torre de control.");
      if (PRIVILEGIADOS.includes(d.perfil)) throw new ErrorHttp(403, "Solo un administrador puede asignar esos permisos del sistema.");
    }
    const perfil = esAdmin ? d.perfil : (previo?.perfil ?? d.perfil);
    const activo = previo ? (d.activo === undefined ? previo.activo : !!d.activo) : true;
    const puedeParam = esAdmin ? (perfil !== "administrador" && !!d.puede_parametrizar) : (previo?.puede_parametrizar ?? false);
    if (previo && usuario === yo.yo && !activo) throw new ErrorHttp(409, "No puedes inactivar tu propia cuenta.");
    if (previo && previo.perfil === "administrador" && previo.activo && (perfil !== "administrador" || !activo)) {
      const { count } = await servicio.from("usuario").select("nombre_usuario", { count: "exact", head: true })
        .eq("perfil", "administrador").eq("activo", true).neq("nombre_usuario", previo.nombre_usuario);
      if (!count) throw new ErrorHttp(409, "Debe quedar al menos un administrador activo.");
    }
    if (original && original !== usuario) {
      const { count: enNov } = await servicio.from("novedad").select("id", { count: "exact", head: true }).eq("usuario_reportante", original);
      const { count: enNot } = await servicio.from("notificacion").select("novedad_id", { count: "exact", head: true }).eq("usuario", original);
      if (enNov || enNot) throw new ErrorHttp(409, "No se puede cambiar el nombre de usuario: ya tiene novedades o notificaciones asociadas.");
    }

    const fila = { nombre, rol_organizacional: cargo, perfil, puede_parametrizar: puedeParam, tipo_actor: String(d.tipo_actor).trim(),
      organizacion: String(d.organizacion).trim(), correo, activo,
      sigla: String(d.sigla ?? "").trim().toUpperCase().slice(0, 30), actor_sigla: String(d.actor_sigla ?? "").trim().slice(0, 30),
      sedes: Array.isArray(d.sedes) ? d.sedes.map((x: unknown) => String(x).trim().toUpperCase()).filter(Boolean) : [] };

    // ── Crear ───────────────────────────────────────────────────────────────────────────────────────────────────
    if (!previo) {
      if (clave === null) throw new ErrorHttp(400, "Falta la contraseña inicial.");
      const { data: creado, error } = await servicio.auth.admin.createUser({ email: correoAuth(usuario), password: clave, email_confirm: true });
      if (error || !creado.user) throw new ErrorHttp(400, error?.message ?? "No se pudo crear la cuenta de acceso.");
      const { error: e2 } = await servicio.from("usuario").insert({ nombre_usuario: usuario, auth_id: creado.user.id, ...fila });
      if (e2) { await servicio.auth.admin.deleteUser(creado.user.id); throw e2; }   // sin fila no hay cuenta a medias
      await auditar(servicio, yo.yo, usuario, "crear");
      return json({ ok: true });
    }

    // ── Actualizar (y renombrar) ────────────────────────────────────────────────────────────────────────────────
    if (!previo.auth_id) throw new ErrorHttp(409, "La cuenta no tiene acceso creado todavía. Vuelve a ejecutar la carga inicial.");
    if (original && original !== usuario) {
      const { error } = await servicio.auth.admin.updateUserById(previo.auth_id, { email: correoAuth(usuario) });
      if (error) throw new ErrorHttp(400, error.message);
    }
    const { error: e3 } = await servicio.from("usuario").update({ nombre_usuario: usuario, ...fila }).eq("nombre_usuario", previo.nombre_usuario);
    if (e3) throw e3;
    if (clave !== null) {
      const { error } = await servicio.auth.admin.updateUserById(previo.auth_id, { password: clave });
      if (error) throw new ErrorHttp(400, error.message);
    }
    await auditar(servicio, yo.yo, usuario, original && original !== usuario ? "renombrar" : "editar");
    return json({ ok: true });
  } catch (e) {
    if (e instanceof ErrorHttp) return json({ error: e.message }, e.status);
    console.error(e);
    return json({ error: "Error interno al procesar la solicitud." }, 500);
  }
});

async function auditar(servicio: ReturnType<typeof clientes>["servicio"], quien: string, usuario: string, accion: string) {
  await servicio.from("auditoria").insert({ usuario: quien, entidad: "Usuario", entidad_id: usuario, accion });
}
