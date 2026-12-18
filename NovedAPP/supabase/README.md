# NovedApp · Backend en Supabase

Esta carpeta es **la fuente de verdad del backend**: esquema, seguridad, funciones y carga de datos. Todo se versiona en git, así que para llevar NovedApp a otro proyecto de Supabase (o a otra cuenta) basta repetir los pasos de abajo apuntando al proyecto nuevo.

```
supabase/
├── migrations/
│   ├── 0001_esquema.sql           Tablas, índices y configuración inicial
│   ├── 0002_seguridad_rls.sql     Funciones de permisos + Row Level Security (la seguridad real)
│   ├── 0003_storage_adjuntos.sql  Bucket privado «adjuntos» y sus políticas
│   └── 0004_sedes_siglas.sql      Sigla y sedes de las organizaciones; sigla y sedes de los usuarios
├── functions/
│   ├── usuarios/                  Alta/edición/renombre/cambio de clave de cuentas (usa la clave de administración de Auth)
│   ├── notificar-correo/          Envío de correos de aviso con Resend
│   └── _compartido.ts
└── seed/
    └── cargar.mjs                 Carga inicial desde site/data/seed.js (catálogos, usuarios con Auth, novedades, notificaciones)
```

El front (`site/`) habla con Supabase desde `site/js/backend.js`. Si `site/js/supabase-config.js` no tiene `url`, la app vuelve al modo demostración con localStorage.

## Cómo funciona

- **Seguridad**: la clave *publishable* del front es pública por diseño. Lo que protege los datos son las políticas RLS: cada cuenta solo lee lo que su permiso y las reglas de visibilidad le dejan ver (las mismas de `store.js › novedad_visible_para`, ahora replicadas en SQL).
- **Inicio de sesión**: Supabase Auth. El usuario de NovedApp se transforma en un correo interno `usuario@novedapp.local` (solo identificador; nunca se envía nada a esa dirección). El correo *real* de cada persona es el campo **Correo** del usuario, y se usa únicamente para los avisos.
- **Datos**: el front descarga a memoria lo que la cuenta puede ver y envía a Supabase solo las filas que cambian. Si el servidor rechaza un cambio, se avisa y se recarga el estado real.
- **Adjuntos**: archivos en Storage (bucket privado, máx. 10 MB; jpg, png, pdf, xlsx, docx) y enlaces firmados de 2 minutos.
- **ID de novedad** (`NOV-AAAAMMDD-NNN`): los asigna el servidor (función `siguiente_id_novedad`).

## Puesta en marcha (proyecto `oskqsytouvlhcpgkzdig`)

### 1. Crear el esquema
En el panel de Supabase → **SQL Editor**, pega y ejecuta **en orden** `0001`, `0002`, `0003` y `0004` (o con la CLI: `npx supabase@latest link --project-ref oskqsytouvlhcpgkzdig` y luego `npx supabase@latest db push`).

### 2. Cerrar el registro público
**Authentication → Sign In / Providers → Email**: desactiva **Allow new users to sign up** (las cuentas las crea solo la función `usuarios`). Deja la longitud mínima de contraseña en 6.

### 3. Publicar las funciones y sus secretos
```bash
cd NovedAPP/supabase
npx supabase@latest login
npx supabase@latest link --project-ref oskqsytouvlhcpgkzdig
npx supabase@latest functions deploy usuarios
npx supabase@latest functions deploy notificar-correo
# URL pública de la app (para el botón «Abrir en NovedApp» del correo):
npx supabase@latest secrets set APP_URL=https://TU_USUARIO.github.io/NovedApp/NovedAPP/site
```
`SUPABASE_URL`, `SUPABASE_ANON_KEY` y `SUPABASE_SERVICE_ROLE_KEY` ya los inyecta Supabase en las funciones.

### 4. Carga inicial de datos
Necesita la clave de administración (**Project Settings → API → `service_role`** o la nueva *secret key*). Va solo en tu terminal, **nunca** en el código ni en git.
```bash
cd NovedAPP/supabase/seed
npm install
node cargar.mjs --simular              # valida y cuenta, sin tocar la red
export SUPABASE_URL=https://oskqsytouvlhcpgkzdig.supabase.co
export SUPABASE_SERVICE_ROLE_KEY=...   # no la pegues en archivos
node cargar.mjs
```
Migra: 1.047 organizaciones, 3 tipos de operación, 6 tipologías, 7 tipos de novedad, 26 usuarios, 24 novedades y 81 notificaciones. **No** migra las 12 novedades de ejemplo del PHP (decisión G-6 del documento de datos).

> **Contraseñas.** Por defecto cada usuario recibe una **clave temporal aleatoria**, que queda en `seed/credenciales.local.csv` (ignorado por git, permisos 600). Entrégalas por un canal seguro y bórralas; cada administrador puede cambiarlas luego desde Parametrización → Usuarios.
> `--clave-demo` conserva las originales (`admin123`…) y **solo debe usarse en pruebas locales**: el sitio de Pages es público, esas claves están en el repositorio, y con ellas cualquiera entraría como administrador de la base real.

### 5. Probar
Abre la app, entra con un usuario del CSV y verifica: tablero, crear una novedad con adjunto, responderla, y (como administrador) crear un usuario.

## Correo con Resend (cuenta gratuita)

1. Crea la cuenta en <https://resend.com> (**Sign up**, confirma el correo).
2. **API Keys → Create API Key**: nombre `novedapp`, permiso **Sending access**. Copia la clave (empieza por `re_`; solo se muestra una vez).
3. Guárdala como secreto de la función:
   ```bash
   npx supabase@latest secrets set RESEND_API_KEY=re_xxxxxxxx
   ```
4. **Modo prueba (sin dominio):** el remitente por defecto es `onboarding@resend.dev`, pero Resend **solo entrega a la dirección con la que te registraste**. Sirve para probar el flujo completo: pon ese correo en el campo *Correo* de tu usuario.
5. **Para enviar a todos** necesitas un dominio propio: Resend → **Domains → Add Domain**, crea en el DNS del dominio los registros SPF/DKIM que te muestra y espera a que diga *Verified* (suele tardar minutos). Habla con quien administra el DNS de GHT.
6. Cambia el remitente y activa el envío en el SQL Editor:
   ```sql
   update public.configuracion set valor = 'NovedApp <avisos@tudominio.com>' where clave = 'correo.remitente';
   update public.configuracion set valor = 'true' where clave = 'correo.habilitado';
   ```
   Apagarlo es el mismo `update` con `'false'`.

Plan gratuito de Resend: 100 correos/día y 3.000/mes. Se envía un correo por persona (nadie ve las direcciones de los demás) cuando hay una novedad nueva, una respuesta o una resolución. A quién avisar es exactamente la lista de la campana de notificaciones.

## Llevarlo a otro proyecto de Supabase
Crea el proyecto, repite los pasos 1 a 4 (y Resend), y cambia `url` y `key` en `site/js/supabase-config.js`. Para mover datos *existentes* (no solo la carga inicial): `pg_dump` del esquema `public` del proyecto viejo, restaurarlo en el nuevo y crear las cuentas de Auth de nuevo (las contraseñas no son exportables).

## Límites conocidos (versión de pruebas)

- **Edición simultánea del hilo**: cada novedad se guarda completa; si dos personas responden *en el mismo instante*, la última escritura pisa a la anterior. Para producción, mover «agregar mensaje» a una función SQL que haga el `append`.
- **Plan gratuito de Supabase**: el proyecto se **pausa tras ~1 semana sin uso** (se reactiva desde el panel) y no incluye copias de seguridad automáticas: haz `pg_dump` periódico. Para datos reales de la empresa, pasa al plan Pro o a un entorno corporativo.
- **`site/data/seed.js` sigue conteniendo `storage_*`** (incluidas las claves de demo en texto plano) porque el modo demostración las necesita. Cuando la migración esté confirmada, bórralas de ese archivo (conserva `taxonomia`, `actores_por_operacion`, `catalogo_novedades` y `tipologias_taxonomia`, que el formulario usa como referencia) y guarda una copia fuera de `site/`.
- Los nombres de usuario históricos de novedades ya eliminados (`eai_manuelita`, `cedi_bg`…) se conservan como texto, sin clave foránea, para no perder historia.
- Un nombre de organización existente mide 108 caracteres; la base admite hasta 150 aunque el formulario limita a 100.
