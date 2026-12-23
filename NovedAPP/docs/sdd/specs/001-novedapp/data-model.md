<!-- SDD Artifact | Version: 2.8 | Phase: Plan | Updated: 2026-12-23 -->
<!-- Project: NovedApp | Feature: 001-novedapp -->
<!-- Change Log:
  v2.8 - Apéndice D: esquema del ambiente de pruebas en Supabase (Postgres, migraciones 0001…0009) y su equivalencia con Azure SQL; tipologías vigentes OPR, SEG y SST.
  v2.1 - Azure SQL vuelve a ser el repositorio vigente: sección 0 (modelo funcional del prototipo), B ampliada con sedes, sigla, cédula, origen ERC y cola de correo; se elimina la sección del almacén JSON del v1.
  v1.0 - Estructuras actuales (JSON del v1) leídas del código + esquema objetivo para Azure SQL Database.
  v1.1 - Catálogo central de Causa (+ TipoNovedad_Causa) y mapeo hoja-por-hoja de la plantilla de carga masiva.
  v1.2 - Cuentas propias (ClaveHash obligatorio, sin EntraObjectId) y adjuntos en Azure Blob.
  v1.3 - Tabla Configuracion para los parámetros que se fijan en la migración (contraseñas, adjuntos, correo).
  v2.2 - Novedad_Adjunto ampliada (nombre de blob GUID, autor, fecha, estado) y claves adjuntos.sas_vida_segundos y adjuntos.antivirus_habilitado.
-->

# Modelo de Datos

> **v2.1.** Repositorio vigente: **Azure SQL Database** (sección B). La sección 0 describe el modelo funcional tal como lo usa el prototipo en JavaScript (`store.js`) y es la fuente para el mapeo de migración. La plantilla de carga masiva (sección C) sigue disponible.

## 0. Modelo funcional (prototipo en JavaScript)

**Organización** `{id, tipo_actor, nombre, ubicacion, activo, sigla, sedes: [{codigo, nombre, activa}], editada}`. La `sigla` y los `codigo` de sede son únicos entre organizaciones; `ubicacion` queda vacía (no se usa el nodo de ERC).

**Usuario** `{usuario, nombre, rol_organizacional, tipo_actor, organizacion, permiso, puede_parametrizar, activo, cedula, sedes: [codigo…] (vacío = todas, incluso futuras), correo, telefono, hash de clave}`. La sigla de sesión sale del prefijo del usuario (`SIGLA-nombre`), salvo cuentas propias (sin sigla).

**Tipo de novedad** (catálogo de 434) `{titulo, eje, tipo_cls, subtipo, tipo_operacion[], tipologia, descripcion, requiere_respuesta, requiere_adjunto, involucra_terrestre/vuelo/tiempos, notificar_admin, notificar_torre, actores_reportantes[], actores_respondentes[], actores_etiquetables[], causales[], campos_grupo{grupo:[campos]}, campos[], info_necesaria[], adjuntar_texto, activo, creado_por}`. `creado_por = «catalogo V6.19»` marca los generados (se reemplazan al regenerar; editar los vuelve propios). Para el grupo terrestre solo `ott, placa, conductor` son obligatorios.

**Novedad** `{id NOV-AAAAMMDD-NNN (numeración por día), tipo_novedad, tipologia, tipo_operacion[], tipo_actor_reportante, organizacion, sede, sede_nombre, usuario_reportante, estado (abierta · en_gestion · resuelta · reporte), fecha_creacion, fecha_despacho, hora_despacho, causal, datos{}, respondentes[], respondentes_usuarios[], destinatarios[] {usuario, nombre, actor, organizacion, correo, principal, externo}, hilo[] {autor, nombre, fecha, tipo (reporte|respuesta|replica|cierre), mensaje, adjuntos[]}, resuelto_por, fecha_resolucion, updated_at}`.

**Datos de origen para la migración** (no secretos, se versionan): `site/data/catalogo.js` (434 tipos), `site/data/sedes.js` (36 empresas, 75 sedes). **Con información sensible** (ignorados por git, no se suben): `site/data/erc.local.js`, `tools/erc/usuarios*.json` (469 usuarios de ERC; contraseñas en texto plano en el origen).

**Regla de visibilidad** (`novedad_visible_para`; en Azure la aplica el Web API en el `WHERE`): ver_todas · reportante · etiquetado por nombre · alcance de organización limitado por sedes · gestor por actor (solo sin restricción de sedes y sin destinatario de otra organización).

---

## B. Esquema en Azure SQL Database (vigente)

Convenciones: esquema `dbo`; claves de negocio estables conservadas (`Usuario.NombreUsuario`,
`TipoOperacion.Clave`, `Tipologia.Codigo`); `datetime2` en UTC; borrado lógico mediante `Activo`/`Estado` salvo donde se indica.

### Diagrama de relaciones (resumen)

```
TipoActor 1─* Organizacion          TipoActor 1─* Usuario *─1 Organizacion
Usuario ─── (Permiso: administrador|torre_control|gestor|reportante)

TipoOperacion *─* TipoNovedad *─* Tipologia
TipoNovedad *─* TipoActor   (reportante / respondente / etiquetable)
TipoNovedad 1─* Causal · CampoGrupo · InfoNecesaria · CampoPersonalizado

TipoNovedad 1─* Novedad 1─* Mensaje · Destinatario · DatoEvento · Adjunto · NovedadTipologia
Novedad 1─* Notificacion *─1 Usuario
```

### DDL (T-SQL)

```sql
-- ===== Catálogos de actores y organizaciones =====
CREATE TABLE dbo.TipoActor (
  Codigo        NVARCHAR(30)  NOT NULL CONSTRAINT PK_TipoActor PRIMARY KEY,   -- EAI, EAI_TERCEROS, CEDI, AdC, OTT, GHT... (TDC y SEG pasan a ser áreas de GHT)
  Descripcion   NVARCHAR(100) NULL
);

CREATE TABLE dbo.Organizacion (
  Id            INT IDENTITY(1,1) CONSTRAINT PK_Organizacion PRIMARY KEY,
  TipoActor     NVARCHAR(30)  NOT NULL CONSTRAINT FK_Org_TipoActor REFERENCES dbo.TipoActor(Codigo),
  Nombre        NVARCHAR(100) NOT NULL,
  Ubicacion     NVARCHAR(60)  NOT NULL CONSTRAINT DF_Org_Ubi DEFAULT (''),
  Activo        BIT           NOT NULL CONSTRAINT DF_Org_Activo DEFAULT (1),
  CONSTRAINT UQ_Organizacion UNIQUE (TipoActor, Nombre, Ubicacion)
);

-- ===== Identidad =====
CREATE TABLE dbo.Usuario (
  NombreUsuario      NVARCHAR(30)  NOT NULL CONSTRAINT PK_Usuario PRIMARY KEY,   -- minúsculas, 3-30
  Nombre             NVARCHAR(80)  NOT NULL,
  RolOrganizacional  NVARCHAR(80)  NOT NULL CONSTRAINT DF_Usr_Rol DEFAULT (''),  -- cargo real en la empresa
  Permiso            VARCHAR(20)   NOT NULL CONSTRAINT CK_Usr_Permiso
                       CHECK (Permiso IN ('administrador','torre_control','gestor','reportante')),
  PuedeParametrizar  BIT           NOT NULL CONSTRAINT DF_Usr_Param DEFAULT (0),  -- solo aplica a torre_control
  TipoActor          NVARCHAR(30)  NOT NULL CONSTRAINT FK_Usr_TipoActor REFERENCES dbo.TipoActor(Codigo),
  OrganizacionId     INT           NULL CONSTRAINT FK_Usr_Org REFERENCES dbo.Organizacion(Id),
  Activo             BIT           NOT NULL CONSTRAINT DF_Usr_Activo DEFAULT (1),
  ClaveHash          NVARCHAR(255) NOT NULL,                                      -- cuentas propias (CL-001): hash Argon2id/PBKDF2, nunca texto plano
  FechaCreacion      DATETIME2     NOT NULL CONSTRAINT DF_Usr_Fecha DEFAULT (SYSUTCDATETIME()),
  CONSTRAINT CK_Usr_Param CHECK (PuedeParametrizar = 0 OR Permiso = 'torre_control')
);

-- ===== Catálogos parametrizables =====
CREATE TABLE dbo.TipoOperacion (
  Id            INT IDENTITY(1,1) CONSTRAINT PK_TipoOperacion PRIMARY KEY,
  Codigo        NVARCHAR(10)  NOT NULL CONSTRAINT UQ_TipoOp_Codigo UNIQUE,       -- EXP, IMP, MVCS
  Clave         NVARCHAR(60)  NOT NULL CONSTRAINT UQ_TipoOp_Clave  UNIQUE,       -- exportacion, importacion, mvcs (estable)
  Nombre        NVARCHAR(60)  NOT NULL CONSTRAINT UQ_TipoOp_Nombre UNIQUE,
  Descripcion   NVARCHAR(300) NULL,
  Estado        TINYINT       NOT NULL CONSTRAINT DF_TipoOp_Estado DEFAULT (1)
                  CONSTRAINT CK_TipoOp_Estado CHECK (Estado IN (0,1)),
  FechaCreacion DATETIME2     NOT NULL CONSTRAINT DF_TipoOp_Fecha DEFAULT (SYSUTCDATETIME())
);

CREATE TABLE dbo.Tipologia (
  Id            INT IDENTITY(1,1) CONSTRAINT PK_Tipologia PRIMARY KEY,
  Codigo        NVARCHAR(10)  NOT NULL CONSTRAINT UQ_Tipologia_Codigo UNIQUE,    -- OPR, SEG, SST... (estable)
  Nombre        NVARCHAR(60)  NOT NULL CONSTRAINT UQ_Tipologia_Nombre UNIQUE,
  Descripcion   NVARCHAR(300) NULL,
  Estado        TINYINT       NOT NULL CONSTRAINT DF_Tipologia_Estado DEFAULT (1)
                  CONSTRAINT CK_Tipologia_Estado CHECK (Estado IN (0,1)),
  FechaCreacion DATETIME2     NOT NULL CONSTRAINT DF_Tipologia_Fecha DEFAULT (SYSUTCDATETIME())
);

-- ===== Catálogo de tipos de novedad =====
CREATE TABLE dbo.TipoNovedad (
  Titulo              NVARCHAR(120) NOT NULL CONSTRAINT PK_TipoNovedad PRIMARY KEY,  -- ACCIDENTE_DE_TRABAJO
  Eje                 NVARCHAR(40)  NOT NULL,
  TipoCls             NVARCHAR(60)  NOT NULL,
  Subtipo             NVARCHAR(60)  NOT NULL,
  Descripcion         NVARCHAR(500) NULL,
  RequiereRespuesta   BIT NOT NULL DEFAULT (1),
  RequiereAdjunto     BIT NOT NULL DEFAULT (0),
  InvolucraTerrestre  BIT NOT NULL DEFAULT (0),
  InvolucraVuelo      BIT NOT NULL DEFAULT (0),
  InvolucraTiempos    BIT NOT NULL DEFAULT (0),
  NotificarAdmin      BIT NOT NULL DEFAULT (1),
  NotificarTorre      BIT NOT NULL DEFAULT (1),
  Activo              BIT NOT NULL DEFAULT (1),
  CreadoPor           NVARCHAR(30)  NULL REFERENCES dbo.Usuario(NombreUsuario),
  FechaCreacion       DATETIME2     NOT NULL DEFAULT (SYSUTCDATETIME())
);

CREATE TABLE dbo.TipoNovedad_Operacion (
  Titulo NVARCHAR(120) NOT NULL REFERENCES dbo.TipoNovedad(Titulo) ON DELETE CASCADE,
  TipoOperacionId INT  NOT NULL REFERENCES dbo.TipoOperacion(Id),
  PRIMARY KEY (Titulo, TipoOperacionId)
);
CREATE TABLE dbo.TipoNovedad_Tipologia (
  Titulo NVARCHAR(120) NOT NULL REFERENCES dbo.TipoNovedad(Titulo) ON DELETE CASCADE,
  TipologiaId INT      NOT NULL REFERENCES dbo.Tipologia(Id),
  PRIMARY KEY (Titulo)                                  -- una sola tipología por tipo de novedad
);
CREATE TABLE dbo.TipoNovedad_Actor (
  Titulo NVARCHAR(120) NOT NULL REFERENCES dbo.TipoNovedad(Titulo) ON DELETE CASCADE,
  TipoActor NVARCHAR(30) NOT NULL REFERENCES dbo.TipoActor(Codigo),
  Rol    VARCHAR(12)   NOT NULL CHECK (Rol IN ('reporta','responde','etiqueta')),
  PRIMARY KEY (Titulo, TipoActor, Rol)
);
CREATE TABLE dbo.Causa (                          -- catálogo central de causas (hoy: texto dentro de cada tipo de novedad)
  Id INT IDENTITY(1,1) CONSTRAINT PK_Causa PRIMARY KEY,
  Nombre      NVARCHAR(120) NOT NULL CONSTRAINT UQ_Causa_Nombre UNIQUE,
  Descripcion NVARCHAR(300) NULL,
  Activo      BIT NOT NULL CONSTRAINT DF_Causa_Activo DEFAULT (1)
);
CREATE TABLE dbo.TipoNovedad_Causa (               -- qué causas aplican a cada tipo de novedad
  Titulo  NVARCHAR(120) NOT NULL REFERENCES dbo.TipoNovedad(Titulo) ON DELETE CASCADE,
  CausaId INT           NOT NULL REFERENCES dbo.Causa(Id),
  Orden   SMALLINT      NOT NULL DEFAULT (0),
  PRIMARY KEY (Titulo, CausaId)
);
CREATE TABLE dbo.TipoNovedad_CampoGrupo (          -- qué campos de cada grupo se piden
  Titulo NVARCHAR(120) NOT NULL REFERENCES dbo.TipoNovedad(Titulo) ON DELETE CASCADE,
  Grupo  VARCHAR(10)   NOT NULL CHECK (Grupo IN ('terrestre','aereo','tiempos')),
  Campo  NVARCHAR(40)  NOT NULL,                  -- ott, placa, conductor, ... mawb, ... hora_reporte...
  PRIMARY KEY (Titulo, Grupo, Campo)
);
CREATE TABLE dbo.TipoNovedad_InfoNecesaria (       -- campos obligatorios al registrar
  Id INT IDENTITY(1,1) PRIMARY KEY,
  Titulo NVARCHAR(120) NOT NULL REFERENCES dbo.TipoNovedad(Titulo) ON DELETE CASCADE,
  Nombre NVARCHAR(80)  NOT NULL,
  Tipo   VARCHAR(10)   NOT NULL DEFAULT 'text',
  UNIQUE (Titulo, Nombre)
);
CREATE TABLE dbo.TipoNovedad_CampoPersonalizado (
  Id INT IDENTITY(1,1) PRIMARY KEY,
  Titulo NVARCHAR(120) NOT NULL REFERENCES dbo.TipoNovedad(Titulo) ON DELETE CASCADE,
  Nombre NVARCHAR(80)  NOT NULL,
  Tipo   VARCHAR(10)   NOT NULL DEFAULT 'text',
  Requerido BIT        NOT NULL DEFAULT (0)
);

-- ===== Novedades =====
CREATE TABLE dbo.Novedad (
  Id                 NVARCHAR(24)  NOT NULL CONSTRAINT PK_Novedad PRIMARY KEY,   -- NOV-AAAAMMDD-NNN
  TipoNovedad        NVARCHAR(120) NOT NULL REFERENCES dbo.TipoNovedad(Titulo),
  TipologiaPrincipal NVARCHAR(10)  NOT NULL,                                     -- la que eligió quien reporta
  TipoOperacionId    INT           NOT NULL REFERENCES dbo.TipoOperacion(Id),
  Estado             VARCHAR(12)   NOT NULL CHECK (Estado IN ('abierta','en_gestion','resuelta','reporte')),
  UsuarioReportante  NVARCHAR(30)  NOT NULL REFERENCES dbo.Usuario(NombreUsuario),
  TipoActorReportante NVARCHAR(30) NOT NULL REFERENCES dbo.TipoActor(Codigo),
  OrganizacionTexto  NVARCHAR(100) NULL,                                         -- nombre al momento del reporte (histórico)
  Causal             NVARCHAR(120) NULL,                                         -- nombre de la causa elegida (histórico)
  FechaCreacion      DATETIME2     NOT NULL DEFAULT (SYSUTCDATETIME()),
  FechaDespacho      DATE          NULL,
  HoraDespacho       TIME(0)       NULL,
  ResueltoPor        NVARCHAR(30)  NULL REFERENCES dbo.Usuario(NombreUsuario),
  FechaResolucion    DATETIME2     NULL,
  ActualizadoEn      DATETIME2     NOT NULL DEFAULT (SYSUTCDATETIME())
);
CREATE TABLE dbo.Novedad_Tipologia (
  NovedadId NVARCHAR(24) NOT NULL REFERENCES dbo.Novedad(Id) ON DELETE CASCADE,
  TipologiaId INT        NOT NULL REFERENCES dbo.Tipologia(Id),
  PRIMARY KEY (NovedadId)                               -- una sola tipología por novedad
);
CREATE TABLE dbo.Novedad_DatoEvento (              -- clave-valor del evento (EXP ID, OTT, Placa, ...)
  NovedadId NVARCHAR(24) NOT NULL REFERENCES dbo.Novedad(Id) ON DELETE CASCADE,
  Clave     NVARCHAR(60) NOT NULL,
  Valor     NVARCHAR(500) NULL,
  Orden     SMALLINT     NOT NULL DEFAULT (0),     -- permite varios valores (p. ej. EAI)
  PRIMARY KEY (NovedadId, Clave, Orden)
);
CREATE TABLE dbo.Novedad_Destinatario (
  Id INT IDENTITY(1,1) PRIMARY KEY,
  NovedadId NVARCHAR(24) NOT NULL REFERENCES dbo.Novedad(Id) ON DELETE CASCADE,
  Usuario   NVARCHAR(30) NULL REFERENCES dbo.Usuario(NombreUsuario),   -- NULL si es correo externo
  TipoActor NVARCHAR(30) NULL,
  Correo    NVARCHAR(200) NULL,
  EsPrincipal BIT NOT NULL DEFAULT (0),
  EsExterno BIT NOT NULL DEFAULT (0),
  CONSTRAINT CK_Dest CHECK (Usuario IS NOT NULL OR Correo IS NOT NULL)
);
CREATE TABLE dbo.Novedad_Mensaje (                  -- hilo
  Id INT IDENTITY(1,1) PRIMARY KEY,
  NovedadId NVARCHAR(24) NOT NULL REFERENCES dbo.Novedad(Id) ON DELETE CASCADE,
  Autor     NVARCHAR(30) NOT NULL REFERENCES dbo.Usuario(NombreUsuario),
  Tipo      VARCHAR(10)  NOT NULL CHECK (Tipo IN ('reporte','respuesta','replica','cierre')),
  Mensaje   NVARCHAR(MAX) NOT NULL,
  Fecha     DATETIME2    NOT NULL DEFAULT (SYSUTCDATETIME())
);
CREATE TABLE dbo.Novedad_Adjunto (                  -- Azure Blob Storage (decidido, CL-002); RutaBlob = nombre GUID dentro del contenedor privado
  Id INT IDENTITY(1,1) PRIMARY KEY,
  NovedadId NVARCHAR(24) NOT NULL REFERENCES dbo.Novedad(Id) ON DELETE CASCADE,
  MensajeId INT NULL REFERENCES dbo.Novedad_Mensaje(Id),
  NombreArchivo NVARCHAR(200) NOT NULL,             -- nombre original, solo para mostrar
  RutaBlob NVARCHAR(400) NOT NULL,                  -- GUID + extensión; nunca el nombre original
  TamanoBytes BIGINT NOT NULL,
  TipoMime VARCHAR(100) NOT NULL,                   -- detectado por el contenido, no por la extensión
  SubidoPor NVARCHAR(30) NOT NULL REFERENCES dbo.Usuario(NombreUsuario),
  FechaSubida DATETIME2 NOT NULL DEFAULT (SYSUTCDATETIME())
); RutaBlob apunta al contenedor privado
  Id INT IDENTITY(1,1) PRIMARY KEY,
  NovedadId NVARCHAR(24) NOT NULL REFERENCES dbo.Novedad(Id) ON DELETE CASCADE,
  MensajeId INT NULL REFERENCES dbo.Novedad_Mensaje(Id),
  NombreArchivo NVARCHAR(200) NOT NULL,
  RutaBlob NVARCHAR(400) NOT NULL,
  TamanoBytes BIGINT NOT NULL,
  TipoMime VARCHAR(100) NOT NULL
);

-- ===== Notificaciones y auditoría =====
CREATE TABLE dbo.Notificacion (
  Id INT IDENTITY(1,1) PRIMARY KEY,
  Usuario   NVARCHAR(30) NOT NULL REFERENCES dbo.Usuario(NombreUsuario),
  NovedadId NVARCHAR(24) NOT NULL REFERENCES dbo.Novedad(Id) ON DELETE CASCADE,
  Fecha     DATETIME2    NOT NULL DEFAULT (SYSUTCDATETIME()),
  Leida     BIT          NOT NULL DEFAULT (0),
  CONSTRAINT UQ_Notif UNIQUE (Usuario, NovedadId)
);
CREATE TABLE dbo.Auditoria (                         -- FR-048
  Id BIGINT IDENTITY(1,1) PRIMARY KEY,
  Fecha DATETIME2 NOT NULL DEFAULT (SYSUTCDATETIME()),
  Usuario NVARCHAR(30) NOT NULL,
  Entidad VARCHAR(40) NOT NULL,         -- Usuario, Organizacion, TipoNovedad, ...
  EntidadId NVARCHAR(120) NOT NULL,
  Accion VARCHAR(20) NOT NULL,          -- crear, editar, estado, eliminar, password
  Detalle NVARCHAR(MAX) NULL
);
```

### Ampliaciones v2.1 (sigla, sedes, cédula, origen ERC, cola de correo)

```sql
-- Organizaciones con sigla y sedes
ALTER TABLE dbo.Organizacion ADD Sigla NVARCHAR(20) NULL, Editada BIT NOT NULL CONSTRAINT DF_Org_Editada DEFAULT (0);
CREATE UNIQUE INDEX UQ_Org_Sigla ON dbo.Organizacion (Sigla) WHERE Sigla IS NOT NULL;

CREATE TABLE dbo.Sede (
  Codigo         NVARCHAR(20)  NOT NULL CONSTRAINT PK_Sede PRIMARY KEY,          -- único entre organizaciones
  OrganizacionId INT           NOT NULL CONSTRAINT FK_Sede_Org REFERENCES dbo.Organizacion(Id),
  Nombre         NVARCHAR(120) NOT NULL,
  Activa         BIT           NOT NULL CONSTRAINT DF_Sede_Activa DEFAULT (1)
);

-- Usuarios: cédula, sigla, contacto, origen y sedes con acceso
ALTER TABLE dbo.Usuario ADD
  Cedula   NVARCHAR(20)  NULL,
  Sigla    NVARCHAR(20)  NULL,                 -- prefijo SIGLA-nombre; NULL en cuentas propias (admin, torre, demostración)
  Correo   NVARCHAR(200) NULL,
  Telefono NVARCHAR(30)  NULL,
  Origen   VARCHAR(10)   NOT NULL CONSTRAINT DF_Usr_Origen DEFAULT ('propio') CONSTRAINT CK_Usr_Origen CHECK (Origen IN ('propio','erc'));
ALTER TABLE dbo.Usuario ALTER COLUMN ClaveHash NVARCHAR(255) NULL;                -- NULL permitido solo si Origen = 'erc' y el login se valida contra ERC
ALTER TABLE dbo.Usuario ADD CONSTRAINT CK_Usr_Clave CHECK (Origen = 'erc' OR ClaveHash IS NOT NULL);

CREATE TABLE dbo.Usuario_Sede (                -- sin filas = todas las sedes de su organización (incluso futuras)
  NombreUsuario NVARCHAR(30) NOT NULL CONSTRAINT FK_US_Usr  REFERENCES dbo.Usuario(NombreUsuario),
  SedeCodigo    NVARCHAR(20) NOT NULL CONSTRAINT FK_US_Sede REFERENCES dbo.Sede(Codigo),
  CONSTRAINT PK_Usuario_Sede PRIMARY KEY (NombreUsuario, SedeCodigo)
);

-- Novedad: sede donde ocurre; tipo de novedad: qué adjuntar y origen del catálogo
ALTER TABLE dbo.Novedad ADD SedeCodigo NVARCHAR(20) NULL CONSTRAINT FK_Nov_Sede REFERENCES dbo.Sede(Codigo), SedeNombre NVARCHAR(120) NULL;
ALTER TABLE dbo.TipoNovedad ADD AdjuntarTexto NVARCHAR(500) NULL, Origen NVARCHAR(40) NULL;   -- Origen = 'catalogo V6.19' en los generados

-- Cola de correo (diferido; el WebJob del Web API la despacha con Azure Communication Services)
CREATE TABLE dbo.CorreoPendiente (
  Id           BIGINT IDENTITY(1,1) PRIMARY KEY,
  NovedadId    NVARCHAR(24)  NULL REFERENCES dbo.Novedad(Id),
  Destinatario NVARCHAR(200) NOT NULL,
  Asunto       NVARCHAR(200) NOT NULL,
  Cuerpo       NVARCHAR(MAX) NOT NULL,
  Estado       VARCHAR(10)   NOT NULL DEFAULT 'pendiente' CHECK (Estado IN ('pendiente','enviado','fallido')),
  Intentos     SMALLINT      NOT NULL DEFAULT (0),
  Causa        NVARCHAR(400) NULL,
  Creado       DATETIME2     NOT NULL DEFAULT (SYSUTCDATETIME()),
  Enviado      DATETIME2     NULL
);
CREATE INDEX IX_Correo_Estado ON dbo.CorreoPendiente (Estado, Creado);
CREATE INDEX IX_Sede_Org      ON dbo.Sede (OrganizacionId) INCLUDE (Nombre, Activa);
CREATE INDEX IX_Nov_Sede      ON dbo.Novedad (SedeCodigo, Estado);
```

### Configuración del sistema (parámetros fijados en la migración)

```sql
CREATE TABLE dbo.Configuracion (               -- un registro por parámetro; el API lo lee y lo publica
  Clave        VARCHAR(80)   NOT NULL CONSTRAINT PK_Configuracion PRIMARY KEY,   -- p. ej. 'password.largo_minimo'
  Valor        NVARCHAR(500) NOT NULL,
  Tipo         VARCHAR(10)   NOT NULL CHECK (Tipo IN ('texto','numero','booleano','lista')),
  Descripcion  NVARCHAR(300) NULL,
  ActualizadoPor NVARCHAR(30) NULL,
  ActualizadoEn  DATETIME2    NOT NULL DEFAULT (SYSUTCDATETIME())
);
```

Claves previstas (valores de referencia entre paréntesis; se fijan en la migración):
`password.largo_minimo` (6), `password.complejidad`, `password.caducidad_dias`, `password.max_intentos`, `password.bloqueo_minutos`, `password.recuperacion_habilitada`,
`adjuntos.tipos_permitidos` (jpg,png,pdf,xlsx,docx), `adjuntos.tamano_max_mb` (10), `adjuntos.max_por_mensaje` (5), `adjuntos.retencion_dias` (sin límite), `adjuntos.sas_vida_segundos` (120), `adjuntos.antivirus_habilitado` (false),
`correo.habilitado` (false), `correo.proveedor`, `correo.remitente`.

### Índices recomendados (Art. VIII)

```sql
CREATE INDEX IX_Novedad_Estado_Fecha   ON dbo.Novedad (Estado, FechaCreacion DESC) INCLUDE (TipoNovedad, TipoOperacionId);
CREATE INDEX IX_Novedad_Reportante     ON dbo.Novedad (UsuarioReportante, Estado);
CREATE INDEX IX_Novedad_Tipo           ON dbo.Novedad (TipoNovedad);
CREATE INDEX IX_NovDest_Usuario        ON dbo.Novedad_Destinatario (Usuario) INCLUDE (NovedadId);
CREATE INDEX IX_NovDest_Actor          ON dbo.Novedad_Destinatario (TipoActor) INCLUDE (NovedadId);
CREATE INDEX IX_NovMsg_Novedad         ON dbo.Novedad_Mensaje (NovedadId, Fecha);
CREATE INDEX IX_Notif_Usuario_Leida    ON dbo.Notificacion (Usuario, Leida) INCLUDE (Fecha, NovedadId);
CREATE INDEX IX_Org_Tipo_Activo        ON dbo.Organizacion (TipoActor, Activo) INCLUDE (Nombre, Ubicacion);
CREATE INDEX IX_TipoNovTip_Tipologia   ON dbo.TipoNovedad_Tipologia (TipologiaId) INCLUDE (Titulo);
```

### Reglas de validación (a hacer cumplir en el API y con restricciones SQL)

- `Usuario.NombreUsuario`: `^[a-z0-9._-]{3,30}$`; no se renombra si tiene `Novedad`, `Novedad_Mensaje` o `Notificacion` asociadas.
- Debe existir **al menos un administrador activo**, un `TipoOperacion` activo y una `Tipologia` activa.
- `TipoOperacion.Codigo`/`Tipologia.Codigo`: `^[A-Z0-9_]{2,10}$`; la `Clave` de operación y el `Codigo` de tipología **no cambian** si hay historial; no se eliminan si están en uso.
- **Regla Terrestre/OTT:** si `TipoNovedad.InvolucraTerrestre = 1` y algún `Novedad_Destinatario` (no externo) pertenece a `OTT` u `OTT_TERCEROS`
  (según `Usuario.TipoActor`, no según lo enviado por el cliente), todos los campos de `TipoNovedad_CampoGrupo` del grupo `terrestre` son obligatorios.
- Un usuario no-administrador no puede asignar `administrador`/`torre_control` ni editar cuentas con esos permisos.
- La visibilidad por perfil se resuelve **en la consulta** (`WHERE`) según `Permiso`, `TipoActor`, `Usuario`, destinatarios y **sedes** (`Usuario_Sede`: sin filas = todas).
- `Sede.Codigo` y `Organizacion.Sigla` son únicos entre organizaciones; los usuarios con `Origen = 'erc'` llevan su `Sigla` (prefijo del usuario) y solo se filtra por sigla a quien la tiene.
- Datos terrestres: son obligatorios solo `ott`, `placa` y `conductor`; el resto de `TipoNovedad_CampoGrupo` del grupo terrestre es opcional.

### Mapeo de migración (prototipo → Azure SQL)

| Origen | Destino | Notas |
|--------|---------|-------|
| `site/data/catalogo.js` (434 tipos) | `TipoNovedad` + tablas de relación (`_Operacion`, `_Tipologia`, `_Actor`, `Causa`/`_Causa`, `_CampoGrupo`, `_InfoNecesaria`) | Cargador en `tools/carga/`; `Origen = 'catalogo V6.19'` |
| `site/data/sedes.js` (36 empresas, 75 sedes) | `Organizacion.Sigla` + `Sede` | Crea las organizaciones que falten; las empresas sin sigla conocida se cargan como «SIN ORGANIZACIÓN DEFINIDA» y se reasignan con el PO |
| `tools/erc/usuarios*.json` (469 usuarios, **no se sube**) | `Usuario` (`Origen='erc'`, `Sigla`) | Cargar con hash Argon2id; nunca guardar el texto plano; luego login contra ERC |
| `site/data/empresas_erc.local.js` (sigla → razón social y tipo; **no se sube**) | `Organizacion` (tipo EAI, EAI_TERCEROS, OTT, GHT, AdC) | Ubica a los usuarios de ERC cuya sigla no está en `sedes.js` |
| Cuentas propias (admin, torre, demostración) | `Usuario` (`Origen='propio'`) | Claves nuevas; no llevan credenciales de demostración |
| `site/data/seed.js` | `TipoActor`, `TipoOperacion`, `Tipologia`, `Organizacion` | Catálogos iniciales |
| Novedades y notificaciones de prueba del prototipo | `Novedad` + `_Destinatario`, `_Mensaje`, `_DatoEvento`, `Notificacion` | Solo si el PO quiere conservar el historial de prueba |

---

## C. Plantilla de carga masiva ↔ tablas

Archivo: `docs/plantillas/Plantilla_Carga_Masiva_NovedApp_v1.1.xlsx`. Una hoja por tabla; las filas 1 a 3 (encabezado, ayuda, ejemplo) no se cargan; los datos empiezan en la fila 4.

| Hoja | Tabla destino | Clave natural | Comentarios |
|------|---------------|---------------|-------------|
| `TipoActor` | `TipoActor` | `Codigo` | Precargados los 21 actuales |
| `Organizacion` | `Organizacion` | `TipoActor + Nombre + Ubicacion` | `Estado` vacío = Activo |
| `Usuario` | `Usuario` | `NombreUsuario` | `Organizacion` (+ `UbicacionOrganizacion`) se resuelve a `OrganizacionId`; `ClaveInicial` se guarda con hash (si viene vacía se genera una clave temporal) |
| `TipoOperacion` | `TipoOperacion` | `Clave` | Precargadas Exportación, Importación y MVCS |
| `Tipologia` | `Tipologia` | `Codigo` | Precargadas las 6 actuales |
| `Causa` | `Causa` | `Nombre` | Catálogo central; editable en pantalla solo si el PO lo decide más adelante |
| `TipoNovedad` | `TipoNovedad` | `Titulo` | Admite los 434 tipos del catálogo V6.19 |
| `TN_Operacion` | `TipoNovedad_Operacion` | `Titulo + ClaveOperacion` | |
| `TN_Tipologia` | `TipoNovedad_Tipologia` | `Titulo + CodigoTipologia` | `tipologia` |
| `TN_Actor` | `TipoNovedad_Actor` | `Titulo + TipoActor + Rol` | `Rol`: reporta · responde · etiqueta |
| `TN_Causa` | `TipoNovedad_Causa` | `Titulo + Causa` | |
| `TN_CampoGrupo` | `TipoNovedad_CampoGrupo` | `Titulo + Grupo + Campo` | Campos válidos en la hoja `CamposGrupo` |
| `TN_InfoNecesaria` | `TipoNovedad_InfoNecesaria` | `Titulo + Nombre` | |
| `TN_CampoPersonalizado` | `TipoNovedad_CampoPersonalizado` | `Titulo + Nombre` | |

**Validaciones del importador** (rechaza el archivo completo si hay errores; devuelve un informe por hoja y fila):
referencias inexistentes (organización, actor, operación, tipología, causa, título); duplicados por clave natural; formatos (usuario, siglas, claves); `PuedeParametrizar = Sí` solo con `torre_control`;
al menos un administrador, un tipo de operación y una tipología activos; cada tipo de novedad con ≥ 1 operación, ≥ 1 tipología, ≥ 1 actor que reporta y ≥ 1 que responde;
campos de `TN_CampoGrupo` que pertenezcan al grupo indicado y grupos habilitados en `TipoNovedad`.

---

## D. Esquema del ambiente de pruebas en Supabase (v2.8)

El esquema de **producción** sigue siendo el de la sección B (Azure SQL). El ambiente de pruebas (GitHub Pages + Supabase, D-015) usa Postgres con **Row Level Security**; este apéndice lo resume para poder traducirlo. La fuente de verdad es `NovedAPP/supabase/migrations/` (aditivas y repetibles).

### D.1 Tablas (`public.*`) y su equivalente en Azure SQL
| Tabla en Supabase | Migración | Equivalente en Azure SQL (sección B) | Notas de la traducción |
|-------------------|-----------|--------------------------------------|------------------------|
| `usuario` (`nombre_usuario` PK; `auth_id` → `auth.users`) | 0001, 0004, 0005 | `Usuario` (+ `Usuario_Sede`) | `sigla`, `actor_sigla` y `sedes text[]` (vacío = todas) pasan a columnas y tabla puente; `ck_usuario_param`: `puede_parametrizar` solo si el perfil no es administrador |
| `organizacion` | 0001, 0004 | `Organizacion` + `Sede` | `sigla` única sin distinguir mayúsculas (índice parcial `ux_organizacion_sigla`); `sedes jsonb [{codigo, nombre, activa}]` pasa a la tabla `Sede`; `editada` marca lo cambiado a mano (la carga automática no lo pisa) |
| `tipo_operacion`, `tipologia` | 0001 | `TipoOperacion`, `Tipologia` | Tipologías vigentes **OPR, SEG, SST** (0006…0008) |
| `tipo_novedad` | 0001, 0006…0009 | `TipoNovedad` + relaciones | Listas (`actores_respondentes`, `actores_etiquetables`, `tipologias`) son `text[]`; `info_necesaria` y `campos` son `jsonb`; «Despacho» vive en `info_necesaria` (0009) |
| `novedad` | 0001 | `Novedad` + `Novedad_Mensaje` + destinatarios | El hilo y los destinatarios van dentro de la fila (`jsonb`/arreglos): **se guarda completa** (límite conocido, T-112); en Azure se normalizan y el mensaje se inserta en una transacción |
| `notificacion` | 0001 | `Notificacion` | Escritura por la función `notificacion_guardar(filas jsonb)` |
| `novedad_adjunto` + bucket `adjuntos` | 0001, 0003 | `Novedad_Adjunto` + Blob | Bucket privado; políticas sobre `storage.objects` |
| `permisos` | 0001, 0005 | `PermisoCapacidad` | `capacidades jsonb`; valor `cuenta` = «Según cuenta» (FR-060) |
| `configuracion` | 0001 | `Configuracion` | Claves `correo.habilitado` y `correo.remitente` |
| `auditoria` | 0001 | `Auditoria` | Existe; la auditoría de negocio completa (FR-048) sigue pendiente |
| `contador_novedad` | 0001 | Secuencia / contador transaccional | `siguiente_id_novedad()` y `sync_secuencias()` |

Los nombres de usuario históricos de novedades ya eliminados se conservan como texto, sin clave foránea, para no perder historia.

### D.2 Funciones de seguridad (RLS) — la regla que se reescribe en el Web API
| Función | Qué decide | Equivalente en Azure |
|---------|-----------|----------------------|
| `app_usuario()`, `app_perfil()`, `app_actor()` | Quién es la cuenta autenticada, su perfil y su actor | Contexto de la petición en el Web API |
| `app_cap(cap)` / `app_nivel(cap)` | Capacidad y nivel (`ninguno`/`ver`/`editar`) por permiso; «Según cuenta»; Administrador conserva Usuarios y Permisos | RBAC (T-022) |
| `novedad_visible(n)` | FR-053: ver todas, autor, etiquetado, organización limitada a sedes, gestor por actor | `WHERE` de visibilidad (T-057) |
| Políticas `*_select` / `*_insert` / `*_update` / `*_delete` | Lectura y escritura por tabla | Autorización por endpoint |

### D.3 Cambios de datos de diciembre (migraciones)
| Migración | Efecto |
|-----------|--------|
| 0004 | `organizacion.sigla/sedes/editada`; `usuario.sigla/actor_sigla/sedes` |
| 0005 | «Según cuenta» y `puede_parametrizar` para todos los perfiles salvo administrador |
| 0006 | BDS deja de ser tipología: sus tipos y novedades pasan a OPR; BDS entra como actor respondente y etiquetable (con `array_append`, no `||`) |
| 0007 | Se elimina la tipología GC y sus tipos; las novedades registradas se conservan |
| 0008 | OSL deja de ser tipología; sus tipos y novedades pasan a OPR |
| 0009 | «Despacho» solo en los tipos que lo piden (los tres de avión); se retira el campo «Fecha despacho» |

### D.4 Carga de datos de pruebas
`supabase/seed/cargar.mjs` (organizaciones, catálogos, usuarios con Auth, novedades y notificaciones desde `seed.js`; `--simular` valida sin red), `generar_local.mjs` (catálogo, sedes y usuarios inventados, sin ERC) y `seed/catalogo/catalogo_N_de_4.sql` (428 tipos de V6.19; `on conflict do nothing`). Las claves de los usuarios se generan al azar y quedan en `seed/credenciales.local.csv` (ignorado por git).
