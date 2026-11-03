/* js/supabase-config.js — Conexión al backend.
 * Estos dos valores son PÚBLICOS por diseño (van en el navegador); lo que protege los datos es la seguridad por filas (RLS)
 * definida en supabase/migrations. NUNCA pegues aquí la clave service_role ni «secret».
 * Si `url` queda vacío, la aplicación vuelve al modo demostración con localStorage. */
window.NA_SUPABASE = {
    url: 'https://oskqsytouvlhcpgkzdig.supabase.co',
    key: 'sb_publishable_72ggpJTjUOZ46KMXA-oDyA_7CDwT_DC',
    // Supabase Auth identifica por correo; el usuario de NovedApp se convierte en «usuario@dominio».
    // No se envía nada a esa dirección: sirve solo como identificador interno.
    dominio: 'novedapp.local',
};
