// Utilidades comunes a las Edge Functions (se importan con ruta relativa; el CLI las empaqueta con cada función).
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2.57.4";

export const cors = {
  "Access-Control-Allow-Origin": "*",   // la app se sirve desde GitHub Pages; la autorización real es el JWT del usuario
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

export function json(cuerpo: unknown, status = 200): Response {
  return new Response(JSON.stringify(cuerpo), { status, headers: { ...cors, "Content-Type": "application/json" } });
}
export class ErrorHttp extends Error {
  constructor(public status: number, mensaje: string) { super(mensaje); }
}

/** Cliente con los permisos del usuario que llama (respeta RLS) y cliente de servicio (omite RLS: úsalo solo tras autorizar). */
export function clientes(req: Request): { usuario: SupabaseClient; servicio: SupabaseClient } {
  const url = Deno.env.get("SUPABASE_URL")!;
  const auth = req.headers.get("Authorization") ?? "";
  if (!auth.toLowerCase().startsWith("bearer ")) throw new ErrorHttp(401, "Falta la sesión.");
  return {
    usuario: createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } }),
    servicio: createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false, autoRefreshToken: false } }),
  };
}

/** Quién llama: nombre de usuario, perfil y nivel sobre una sección de parametrización (funciones SQL de la migración 0002). */
export async function identidad(usuario: SupabaseClient, capacidad?: string) {
  const { data: yo, error } = await usuario.rpc("app_usuario");
  if (error || !yo) throw new ErrorHttp(401, "Sesión no válida o cuenta inactiva.");
  const { data: perfil } = await usuario.rpc("app_perfil");
  let nivel = "ninguno";
  if (capacidad) { const r = await usuario.rpc("app_nivel", { cap: capacidad }); nivel = r.data ?? "ninguno"; }
  return { yo: yo as string, perfil: perfil as string, nivel: nivel as string };
}

export const escapeHtml = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
