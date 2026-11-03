// Edge Function «notificar-correo» — envía por correo el aviso de una novedad (nueva, respuesta o resuelta).
// A quién avisar NO se vuelve a calcular: se toman las notificaciones internas que el front ya generó para esa novedad, así el
// correo y la campana siempre coinciden. Se envía con Resend (https://resend.com); la clave vive como secreto de la función.
//
// Secretos: RESEND_API_KEY (obligatorio para enviar) · APP_URL (opcional: enlace a la app dentro del correo)
// Interruptor: fila `correo.habilitado` de la tabla configuracion ('true' / 'false'); remitente en `correo.remitente`.
import { cors, ErrorHttp, clientes, escapeHtml, identidad, json } from "../_compartido.ts";

const EVENTOS = ["nueva", "respuesta", "resuelta"];
const TITULO: Record<string, string> = { nueva: "Nueva novedad", respuesta: "Nueva respuesta en la novedad", resuelta: "Novedad resuelta" };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    if (req.method !== "POST") throw new ErrorHttp(405, "Método no permitido.");
    const { usuario: cliente, servicio } = clientes(req);
    await identidad(cliente);

    const { novedad_id, evento } = await req.json();
    if (!novedad_id || !EVENTOS.includes(evento)) throw new ErrorHttp(400, "Datos no válidos.");

    // Con el cliente del usuario: si no ve la novedad (RLS), no puede disparar correos sobre ella
    const { data: nov } = await cliente.from("novedad").select("id,tipo_novedad,organizacion,estado,destinatarios,usuario_reportante,hilo").eq("id", novedad_id).maybeSingle();
    if (!nov) throw new ErrorHttp(404, "La novedad no existe o no tienes acceso.");

    const { data: cfg } = await servicio.from("configuracion").select("clave,valor").in("clave", ["correo.habilitado", "correo.remitente"]);
    const valor = (k: string) => cfg?.find((c) => c.clave === k)?.valor;
    if (valor("correo.habilitado") !== "true") return json({ enviados: 0, motivo: "El envío de correos está deshabilitado (configuracion › correo.habilitado)." });
    const apiKey = Deno.env.get("RESEND_API_KEY");
    if (!apiKey) return json({ enviados: 0, motivo: "Falta el secreto RESEND_API_KEY en la función." });
    const remitente = valor("correo.remitente") ?? "NovedApp <onboarding@resend.dev>";

    // Destinatarios internos: las notificaciones que el front generó para este evento
    let q = servicio.from("notificacion").select("usuario").eq("novedad_id", novedad_id);
    if (evento !== "nueva") q = q.eq("ultimo_mensaje", true).eq("evento", evento === "resuelta" ? "resuelta" : "respuesta");
    const { data: notifs } = await q;
    const nombres = [...new Set((notifs ?? []).map((n) => n.usuario))];
    const correos = new Set<string>();
    if (nombres.length) {
      const { data: us } = await servicio.from("usuario").select("correo").in("nombre_usuario", nombres).eq("activo", true).not("correo", "is", null);
      (us ?? []).forEach((u) => u.correo && correos.add(u.correo.toLowerCase()));
    }
    // Destinatarios externos (sin cuenta): solo al crear y al resolver
    if (evento !== "respuesta" && Array.isArray(nov.destinatarios)) {
      nov.destinatarios.forEach((d: { externo?: boolean; correo?: string }) => {
        if (d?.externo && d.correo && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.correo)) correos.add(d.correo.toLowerCase());
      });
    }
    if (!correos.size) return json({ enviados: 0, motivo: "Ningún destinatario tiene correo registrado." });

    const hilo = Array.isArray(nov.hilo) ? nov.hilo : [];
    const ultimo = hilo[hilo.length - 1];
    const app = Deno.env.get("APP_URL");
    const enlace = app ? `${app.replace(/\/$/, "")}/#/detalle_novedad?id=${encodeURIComponent(nov.id)}` : "";
    const tipo = String(nov.tipo_novedad).replace(/_/g, " ");
    const html = `<div style="font-family:Arial,sans-serif;max-width:560px;color:#0f172a">
  <h2 style="margin:0 0 .5rem">${escapeHtml(TITULO[evento])}</h2>
  <p style="margin:.2rem 0"><strong>${escapeHtml(nov.id)}</strong> · ${escapeHtml(tipo)}</p>
  <p style="margin:.2rem 0;color:#475569">${escapeHtml(nov.organizacion)} · Estado: ${escapeHtml(String(nov.estado).replace(/_/g, " "))}</p>
  ${ultimo ? `<blockquote style="margin:1rem 0;padding:.6rem 1rem;border-left:4px solid #94a3b8;background:#f8fafc"><small>${escapeHtml(ultimo.nombre)} · ${escapeHtml(ultimo.fecha)}</small><br>${escapeHtml(ultimo.mensaje).replace(/\n/g, "<br>")}</blockquote>` : ""}
  ${enlace ? `<p><a href="${escapeHtml(enlace)}" style="background:#1e3a8a;color:#fff;padding:.5rem 1rem;border-radius:6px;text-decoration:none">Abrir en NovedApp</a></p>` : ""}
  <p style="color:#94a3b8;font-size:12px">Aviso automático de NovedApp.</p></div>`;
    const asunto = `[NovedApp] ${TITULO[evento]} ${nov.id} — ${tipo}`;

    // Un correo por persona (nadie ve las direcciones de los demás)
    const lote = [...correos].map((to) => ({ from: remitente, to: [to], subject: asunto, html }));
    const r = await fetch("https://api.resend.com/emails/batch", {
      method: "POST", headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" }, body: JSON.stringify(lote),
    });
    if (!r.ok) {
      const detalle = await r.text();
      console.error("Resend", r.status, detalle);
      throw new ErrorHttp(502, `El proveedor de correo rechazó el envío (${r.status}). ${r.status === 403 ? "Con el remitente de prueba solo puedes enviar a tu propio correo." : ""}`.trim());
    }
    return json({ enviados: lote.length });
  } catch (e) {
    if (e instanceof ErrorHttp) return json({ error: e.message }, e.status);
    console.error(e);
    return json({ error: "Error interno al enviar el correo." }, 500);
  }
});
