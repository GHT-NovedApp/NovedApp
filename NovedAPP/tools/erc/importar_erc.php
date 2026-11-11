<?php
/**
 * Importador de usuarios de ERC → archivo LOCAL para probar NovedApp en localhost.
 *
 * Uso:   php importar_erc.php "C:/ruta/usuarios.json" --base="C:/xampp/htdocs/NovedAPP/storage" [--simular]
 *
 * --base  Carpeta con el almacén JSON de NovedApp (usuarios de demostración, organizaciones, tipologías, tipos de novedad, novedades).
 *         El seed.js del repositorio ya no trae esos datos, así que el entorno local se arma con ellos más los usuarios de ERC.
 *
 * Genera  site/data/erc.local.js  (NUNCA se sube a git: está en .gitignore). Contiene los usuarios con la contraseña convertida a
 * hash con sal (mismo formato s256$sal$hash que verifica store.js), nunca en texto plano. Solo lo carga index.html cuando la página
 * se abre desde localhost o file://; en GitHub Pages no existe.
 *
 * Reglas (acordadas con el equipo):
 *   · usuario ERC «SIGLA-NOMBRE» → se guarda en minúsculas; la sigla (prefijo) identifica a la empresa.
 *   · rol ERC = TDC → permiso «Torre de Control». Conductores → «Reportante». Los demás → «Gestor» (reportan y gestionan).
 *   · EAI: la finca sale de relacion_siglas.json (editable); sin relación → organización provisional «SIGLA (por asignar)».
 *   · Cuentas de empresa OTT (usuario de 2-3 letras sin guion): su nombre es la empresa; se busca la organización OTT de NovedApp
 *     con ese nombre y, si no existe, se crea. Sus conductores heredan la empresa por la sigla.
 */
declare(strict_types=1);

$ruta = $argv[1] ?? '';
$simular = in_array('--simular', $argv, true);
$base_dir = '';
foreach ($argv as $a) if (strpos($a, '--base=') === 0) $base_dir = rtrim(substr($a, 7), '/\\');
if ($ruta === '' || !is_file($ruta) || $base_dir === '' || !is_dir($base_dir)) {
    fwrite(STDERR, "Uso: php importar_erc.php \"ruta/usuarios.json\" --base=\"carpeta/storage\" [--simular]\n"); exit(1);
}
$base = dirname(__DIR__, 2);                       // …/NovedAPP
$destino = $base . '/site/data/erc.local.js';
$relacion = json_decode((string)file_get_contents(__DIR__ . '/relacion_siglas.json'), true) ?: [];
$erc = json_decode((string)preg_replace('/^\xEF\xBB\xBF/', '', (string)file_get_contents($ruta)), true);
if (!is_array($erc)) { fwrite(STDERR, "El archivo no es un JSON válido.\n"); exit(1); }

// Almacén de NovedApp (para enlazar organizaciones por nombre y armar el entorno local completo)
$leer = fn(string $f) => json_decode((string)@file_get_contents($base_dir . '/' . $f . '.json'), true) ?: [];
$orgs_seed = $leer('organizaciones');
$usuarios_demo = $leer('usuarios');

function norm(string $s): string {
    $s = strtr(mb_strtoupper($s), ['Á'=>'A','É'=>'E','Í'=>'I','Ó'=>'O','Ú'=>'U','Ü'=>'U','Ñ'=>'N']);
    return trim((string)preg_replace('/\s+/', ' ', (string)preg_replace('/[^A-Z0-9 ]+/', ' ', $s)));
}
function similitud(string $a, string $b): float {
    $ta = array_unique(explode(' ', norm($a))); $tb = array_unique(explode(' ', norm($b)));
    $ta = array_diff($ta, ['SAS', 'S', 'A', 'DE', 'LA', 'EL', 'Y', 'LTDA']); $tb = array_diff($tb, ['SAS', 'S', 'A', 'DE', 'LA', 'EL', 'Y', 'LTDA']);
    $u = count(array_unique(array_merge($ta, $tb))); return $u ? count(array_intersect($ta, $tb)) / $u : 0.0;
}
function nombre_usuario(string $u, array &$usados): string {
    $x = strtolower(strtr($u, ['Á'=>'a','É'=>'e','Í'=>'i','Ó'=>'o','Ú'=>'u','Ñ'=>'n','á'=>'a','é'=>'e','í'=>'i','ó'=>'o','ú'=>'u','ñ'=>'n']));
    $x = trim((string)preg_replace('/[^a-z0-9._-]+/', '.', $x), '.');
    $orig = $x; $i = 2; while (isset($usados[$x])) { $x = $orig . $i++; }
    $usados[$x] = true; return $x;
}

$orgs_ott = array_values(array_filter($orgs_seed, fn($o) => ($o['tipo_actor'] ?? '') === 'OTT'));
$por_nombre_ott = []; foreach ($orgs_ott as $o) $por_nombre_ott[norm($o['nombre'])] = $o['nombre'];

// 1) Cuentas de empresa OTT: sigla (usuario) → nombre de la empresa → organización OTT de NovedApp
$empresa_de = [];      // sigla (MAYÚSCULAS) → nombre de la empresa transportadora
foreach ($erc as $r) {
    if (($r['tipo_actor'] ?? '') === 'OTT' && strpos((string)$r['usuario'], '-') === false && strlen((string)$r['usuario']) <= 3 && trim((string)($r['nombre'] ?? '')) !== '') {
        $empresa_de[strtoupper((string)$r['usuario'])] = trim((string)$r['nombre']);
    }
}
$org_ott_de = [];      // sigla → nombre de organización (existente o nueva)
$nuevas_ott = [];
foreach ($empresa_de as $sigla => $empresa) {
    $k = norm($empresa); $elegida = $por_nombre_ott[$k] ?? null;
    if ($elegida === null) {                                    // parecido razonable y único
        $mejor = null; $seg = 0.0; $mejor_p = 0.0;
        foreach ($orgs_ott as $o) { $p = similitud($empresa, $o['nombre']); if ($p > $mejor_p) { $seg = $mejor_p; $mejor_p = $p; $mejor = $o['nombre']; } elseif ($p > $seg) $seg = $p; }
        if ($mejor !== null && $mejor_p >= 0.67 && $mejor_p - $seg >= 0.2) $elegida = $mejor;
    }
    if ($elegida === null) {                                    // el nombre de ERC está contenido en una sola organización (TRANSBEDOYA ⊂ TRANSBEDOYA VALLEJO)
        $vistas = ['SAS', 'S', 'A', 'DE', 'LA', 'EL', 'Y', 'LTDA'];
        $t_e = array_values(array_diff(array_unique(explode(' ', norm($empresa))), $vistas, ['']));
        $solidez = $t_e && (count($t_e) >= 2 || strlen($t_e[0]) >= 7);   // evita nombres de una sola palabra corta
        $cont = [];
        if ($solidez) foreach ($orgs_ott as $o) { $t_o = array_diff(explode(' ', norm($o['nombre'])), $vistas); if (!array_diff($t_e, $t_o)) $cont[] = $o['nombre']; }
        if (count($cont) === 1) $elegida = $cont[0];
    }
    if ($elegida === null) { $elegida = mb_strtoupper($empresa); $nuevas_ott[$elegida] = true; }
    $org_ott_de[$sigla] = $elegida;
}

// 2) Construir usuarios y organizaciones
$usuarios = []; $usados = []; $orgs_nuevas = []; $stats = ['total' => 0, 'perfil' => [], 'org_asignada' => 0, 'org_provisional' => 0, 'sin_nombre' => 0, 'sin_correo' => 0];
$agrega_org = function (string $tipo, string $nombre, bool $provisional) use (&$orgs_nuevas) { $orgs_nuevas[$tipo . '|' . $nombre] = ['tipo_actor' => $tipo, 'nombre' => $nombre, 'provisional' => $provisional]; };
foreach ($erc as $r) {
    $login = (string)($r['usuario'] ?? ''); if ($login === '') continue;
    $tipo = (string)($r['tipo_actor'] ?? '');
    $sigla = strpos($login, '-') !== false ? strtoupper(explode('-', $login)[0]) : strtoupper($login);
    $rol = strtoupper(trim((string)($r['rol'] ?? '')));
    $perfil = $rol === 'TDC' ? 'torre_control' : ($tipo === 'CONDUCTOR' ? 'reportante' : 'gestor');

    // organización
    $prov = false;
    if ($tipo === 'EAI' || $tipo === 'AdC') {
        $org = $relacion[$tipo][$sigla] ?? null;
        if ($org === null) { $org = $sigla . ' (por asignar)'; $prov = true; $agrega_org($tipo, $org, true); }
    } elseif ($tipo === 'OTT') {
        $org = $org_ott_de[$sigla] ?? null;
        if ($org === null) { $org = $sigla . ' (por asignar)'; $prov = true; $agrega_org('OTT', $org, true); }
        elseif (isset($nuevas_ott[$org])) $agrega_org('OTT', $org, false);
    } elseif ($tipo === 'CONDUCTOR') {
        $org = $org_ott_de[$sigla] ?? ($sigla . ' (por asignar)'); $prov = !isset($org_ott_de[$sigla]);
        $agrega_org('CONDUCTOR', $org, $prov);                // los conductores se agrupan bajo el nombre de su empresa
    } elseif ($tipo === 'TDC') { $org = 'TORRE DE CONTROL'; $agrega_org('TDC', $org, false); }
    elseif ($tipo === 'SEG') { $org = 'SEGURIDAD'; $agrega_org('SEG', $org, false); }
    else { $org = $sigla . ' (por asignar)'; $prov = true; $agrega_org($tipo, $org, true); }
    $stats[$prov ? 'org_provisional' : 'org_asignada']++;

    $nombre = trim((string)($r['nombre'] ?? '')); if (mb_strlen($nombre) < 3) { $nombre = $login; $stats['sin_nombre']++; }
    $correo = strtolower(trim((string)($r['correo'] ?? ''))); if (!filter_var($correo, FILTER_VALIDATE_EMAIL)) { $correo = ''; $stats['sin_correo']++; }
    $clave = (string)($r['contrasena'] ?? '');
    $sal = bin2hex(random_bytes(8));
    $key = nombre_usuario($login, $usados);
    $usuarios[$key] = [
        'password_hash' => 's256$' . $sal . '$' . hash('sha256', $sal . $clave),
        'correo' => $correo, 'nombre' => $nombre, 'rol_organizacional' => '', 'perfil' => $perfil, 'tipo_actor' => $tipo, 'organizacion' => $org,
        'activo' => (string)($r['activo'] ?? '1') === '1', 'puede_parametrizar' => false, 'fecha_creacion' => (string)($r['creado_en'] ?? ''),
        'erc' => true, 'erc_id' => (string)($r['id'] ?? ''), 'login_erc' => $login, 'sigla' => $sigla, 'nodo' => (string)($r['nodo'] ?? ''),
        'cedula' => (string)($r['cedula'] ?? ''), 'telefono' => (string)($r['telefono'] ?? ''), 'permiso_erc' => (string)($r['permiso'] ?? ''), 'rol_erc' => $rol,
    ];
    $stats['total']++; $stats['perfil'][$perfil] = ($stats['perfil'][$perfil] ?? 0) + 1;
}

// Usuarios de demostración del almacén: se conservan (para entrar como administrador) con la clave en hash con sal
foreach ($usuarios_demo as $k => $u) {
    if (isset($usuarios[$k])) continue;
    $sal = bin2hex(random_bytes(8)); $clave = (string)($u['password'] ?? ''); unset($u['password']);
    $u['password_hash'] = 's256$' . $sal . '$' . hash('sha256', $sal . $clave); $usuarios[$k] = $u;
}
// Organizaciones: las existentes + las nuevas/provisionales (con id consecutivo)
$orgs = $orgs_seed; $id = 0; foreach ($orgs as $o) $id = max($id, (int)$o['id']);
$existe = []; foreach ($orgs as $o) $existe[$o['tipo_actor'] . '|' . norm($o['nombre'])] = true;
foreach ($orgs_nuevas as $o) { if (isset($existe[$o['tipo_actor'] . '|' . norm($o['nombre'])])) continue; $orgs[] = ['id' => ++$id, 'tipo_actor' => $o['tipo_actor'], 'nombre' => $o['nombre'], 'ubicacion' => $o['provisional'] ? 'Por asignar (pendiente de la tabla de nodos de ERC)' : '', 'activo' => true]; }
// Tipos de novedad: se completan con «datos necesarios» y «qué adjuntar» del CSV de Operativas (opcional: --oper="ruta.csv").
// Los datos pasan a «campos del formulario» OPCIONALES (en Parametrización se marcan los que bloquean el envío). Los que ya tienen
// campo en un modal de grupo habilitado (conductor, placa, EAI en Terrestre; MAWB, HAWB en Aéreo) no se repiten.
$custom = $leer('novedades_custom'); $enriquecidos = 0;
$oper_csv = ''; foreach ($argv as $a) if (strpos($a, '--oper=') === 0) $oper_csv = substr($a, 7);
if ($oper_csv !== '' && is_file($oper_csv)) {
    $acronimos = ['EAI', 'EC', 'MAWB', 'HAWB', 'OTT', 'OTT-A', 'OCA', 'OTA', 'UC', 'SST', 'AWB', 'CC', 'ARL', 'ADC', 'USDA', 'FO', 'ICA', 'CEDI', 'CECO'];
    $legible = function (string $s) use ($acronimos): string {
        $p = array_map(function ($t) use ($acronimos) {
            $n = trim($t, '().,;');
            if (!in_array(strtoupper($n), $acronimos, true)) return mb_strtolower($t);
            return (substr($t, 0, 1) === '(' ? '(' : '') . strtoupper($n) . (preg_match('/[).,;]+$/', $t, $z) ? $z[0] : '');
        }, explode(' ', $s));
        $r = implode(' ', $p);
        return (string)preg_replace_callback('/\p{L}/u', fn($m) => mb_strtoupper($m[0]), $r, 1);
    };
    $fh = fopen($oper_csv, 'r'); if (fread($fh, 3) !== "\xEF\xBB\xBF") rewind($fh);
    $cab = fgetcsv($fh, 0, ',', '"', ''); $iD = array_search('Datos_Necesarios', $cab, true); $iA = array_search('Adjuntar', $cab, true);
    $en_modal = ['terrestre' => ['ott', 'conductor', 'auxiliar', 'cedula', 'placa', 'eai', 'uc', 'ota'], 'aereo' => ['mawb', 'hawb', 'vuelo']];
    $vistos = [];
    while (($f = fgetcsv($fh, 0, ',', '"', '')) !== false) {
        $titulo = trim((string)($f[0] ?? '')); if ($titulo === '' || !isset($custom[$titulo]) || isset($vistos[$titulo])) continue;
        $vistos[$titulo] = true; $tipo = &$custom[$titulo];
        $texto = html_entity_decode((string)($f[$iD] ?? ''), ENT_QUOTES | ENT_HTML5, 'UTF-8');
        $texto = (string)preg_replace('/<br\s*\/?>/i', "\n", $texto);
        $existentes = array_map(fn($c) => norm((string)$c['nombre']), (array)($tipo['campos'] ?? []));
        foreach (preg_split('/[\n:]+/', $texto) as $parte) {
            $parte = trim((string)preg_replace('/\s+/', ' ', $parte)); $parte = trim((string)preg_replace('/\s*COPIAR A.*$/i', '', $parte));   // «copiar a SST…» es una instrucción, no un campo
            if ($parte === '') continue;
            $clave = strtolower(norm($parte));
            if (!empty($tipo['involucra_terrestre']) && in_array($clave, $en_modal['terrestre'], true)) continue;
            if (!empty($tipo['involucra_vuelo']) && in_array($clave, $en_modal['aereo'], true)) continue;
            if (in_array(norm($parte), $existentes, true)) continue;
            $tipo['campos'][] = ['nombre' => $legible($parte), 'tipo' => 'text', 'requerido' => false]; $existentes[] = norm($parte);
        }
        $adj = trim((string)preg_replace('/\s*\/\s*/', ' / ', (string)preg_replace('/\s+/', ' ', (string)($f[$iA] ?? ''))));
        if ($adj !== '' && empty($tipo['adjuntar_texto'])) $tipo['adjuntar_texto'] = rtrim($legible($adj), '.');
        $tipo['datos_minimos'] = implode(', ', array_column((array)($tipo['campos'] ?? []), 'nombre'));
        $enriquecidos++; unset($tipo);
    }
    fclose($fh);
}
echo "Tipos de novedad completados desde el CSV: $enriquecidos\n";
$salida = [
    'version' => date('Y-m-d\TH:i:s'),
    'storage_usuarios' => $usuarios, 'storage_organizaciones' => $orgs,
    'storage_tipologias' => $leer('tipologias'), 'storage_tipos_operacion' => $leer('tipos_operacion'),
    'storage_novedades_custom' => $custom, 'storage_novedades' => $leer('novedades'), 'storage_notificaciones' => $leer('notificaciones'),
];
$js = "/* GENERADO por tools/erc/importar_erc.php — NO SUBIR A GIT (contiene datos de personas y hashes de contraseñas).\n" .
      " * Se carga solo desde localhost / file://. Fuerza el modo local (sin Supabase) para probar sin tocar el servidor. */\n" .
      "(function () {\n  var d = " . json_encode($salida, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) . ";\n" .
      "  window.NA_SEED = window.NA_SEED || {};\n" .
      "  Object.keys(d).forEach(function (k) { if (k !== 'version') window.NA_SEED[k] = d[k]; });\n" .
      "  window.NA_ERC = { version: d.version };\n" .
      "  if (window.NA_SUPABASE) window.NA_SUPABASE.url = '';   // modo local: no se toca el servidor\n" .
      "  try {   // si el archivo cambió, se vuelve a sembrar el almacén local del navegador\n" .
      "    var ls = window.localStorage;\n" .
      "    if (ls.getItem('novedapp.erc.version') !== d.version) {\n" .
      "      Object.keys(ls).filter(function (k) { return k.indexOf('novedapp.') === 0; }).forEach(function (k) { ls.removeItem(k); });\n" .
      "      ls.setItem('novedapp.erc.version', d.version);\n" .
      "    }\n" .
      "  } catch (e) { /* sin almacenamiento: se usa la memoria */ }\n" .
      "})();\n";
echo "Usuarios importados: {$stats['total']}\n";
echo "Permisos: " . json_encode($stats['perfil']) . "\n";
echo "Con organización asignada: {$stats['org_asignada']}; provisional («por asignar»): {$stats['org_provisional']}\n";
echo "Sin nombre (se usa el usuario): {$stats['sin_nombre']}; sin correo válido: {$stats['sin_correo']}\n";
echo "Cuentas de empresa OTT: " . count($empresa_de) . " (enlazadas a una organización existente: " . (count($empresa_de) - count($nuevas_ott)) . "; nuevas: " . count($nuevas_ott) . ")\n";
echo "Organizaciones nuevas o provisionales: " . count($orgs_nuevas) . "\n";
if ($simular) { echo "(simulación: no se escribió nada)\n"; exit(0); }
file_put_contents($destino, $js);
echo "Escrito: $destino (" . round(strlen($js) / 1024) . " KB)\n";
