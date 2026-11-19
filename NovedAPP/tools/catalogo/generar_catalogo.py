#!/usr/bin/env python3
"""Genera site/data/catalogo.js (tipos de novedad parametrizados) desde el libro «CAPTURA NOVEDADES V6.x.xlsm».

Uso:   python -I generar_catalogo.py "C:/ruta/CAPTURA NOVEDADES V6.19.xlsm" [--base-seed ../../site/data/seed.js]
Solo biblioteca estándar. Lee las hojas:
  TIPIFICACION NOVEDADES  eje / tipo 1 / tipo 2 / novedad / tipología (columna L «P»; vacía = la del catálogo anterior o OPR)
  NOVED_ACTOR             actores a los que va cada novedad (respondentes)
  ACTOR_REPORTA           novedades que puede reportar cada actor
  CAUSAS                  causales por novedad
  DATOS NECESARIOS        datos a pedir y qué adjuntar
No se copian correos, cédulas ni placas: el archivo generado solo tiene el catálogo y se puede subir a git.
"""
import json, os, re, sys, zipfile
import xml.etree.ElementTree as ET
from datetime import datetime

NS = {'m': 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', 'r': 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'}
ACTORES_VALIDOS = ['7K', 'AdA', 'AdC', 'BDS', 'CECO', 'CEDI', 'EAI', 'EAI_TERCEROS', 'EI', 'ENTIDADES_GOBIERNO', 'EXTERNO', 'GHT', 'OCA', 'OCM', 'OSL', 'OSV',
                   'OTA', 'OTM', 'OTT', 'OTT_TERCEROS', 'SPX', 'TTE_INBOUND_DESTINO', 'UC']
TIPOLOGIAS = ['SST', 'BDS', 'OSL', 'GC', 'OPR', 'SEG']
GRUPOS = {
    'terrestre': ['ott', 'placa', 'conductor', 'auxiliar', 'cedula', 'ota', 'uc', 'eai'],
    'aereo': ['mawb', 'hawb', 'num_vuelo', 'ota_aereo', 'piezas_reservadas', 'cajas_reservadas', 'piezas_recibidas', 'cajas_recibidas'],
}
EN_MODAL = {'terrestre': {'ott', 'conductor', 'auxiliar', 'cedula', 'placa', 'eai', 'eais', 'uc', 'ota'}, 'aereo': {'mawb', 'hawb', 'vuelo'}}
ACRONIMOS = {'EAI', 'EC', 'MAWB', 'HAWB', 'OTT', 'OTT-A', 'OCA', 'OTA', 'UC', 'SST', 'AWB', 'CC', 'ARL', 'ADC', 'USDA', 'FO', 'ICA', 'CEDI', 'CECO', 'EAI\'S', 'DIAN', 'CBP', 'AMS'}


def N(x):
    x = str(x).upper()
    for a, b in zip('ÑÁÉÍÓÚÜ', 'NAEIOUU'): x = x.replace(a, b)
    return re.sub(r'[^A-Z0-9]', '', x)


def colnum(ref):
    n = 0
    for ch in re.match(r'[A-Z]+', ref).group(0): n = n * 26 + ord(ch) - 64
    return n - 1


def leer_libro(path):
    z = zipfile.ZipFile(path)
    ss = []
    if 'xl/sharedStrings.xml' in z.namelist():
        for si in ET.fromstring(z.read('xl/sharedStrings.xml')).findall('m:si', NS):
            ss.append(''.join(t.text or '' for t in si.iter('{%s}t' % NS['m'])))
    wb = ET.fromstring(z.read('xl/workbook.xml'))
    rels = {r.get('Id'): r.get('Target') for r in ET.fromstring(z.read('xl/_rels/workbook.xml.rels'))}
    hojas = {}
    for s in wb.find('m:sheets', NS):
        t = rels[s.get('{%s}id' % NS['r'])].lstrip('/')
        t = t if t.startswith('xl/') else 'xl/' + t
        rows = []
        for row in ET.fromstring(z.read(t)).iter('{%s}row' % NS['m']):
            vals = {}
            for c in row.findall('m:c', NS):
                v = c.find('m:v', NS); tp = c.get('t')
                if tp == 'inlineStr': x = ''.join(t_.text or '' for t_ in c.iter('{%s}t' % NS['m']))
                elif v is None: continue
                elif tp == 's': x = ss[int(v.text)]
                else: x = v.text
                vals[colnum(c.get('r'))] = x.strip() if isinstance(x, str) else x
            if vals:
                m = max(vals) + 1
                rows.append([vals.get(i, '') for i in range(m)])
        hojas[s.get('name')] = rows
    return hojas


def legible(s):
    partes = []
    for t in s.split(' '):
        n = t.strip('().,;')
        if n.upper() not in ACRONIMOS: partes.append(t.lower())
        else:
            m = re.search(r'[).,;]+$', t)
            partes.append(('(' if t.startswith('(') else '') + n.upper() + (m.group(0) if m else ''))
    r = ' '.join(partes)
    return re.sub(r'[a-záéíóúñ]', lambda m: m.group(0).upper(), r, count=1)


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    libro = sys.argv[1]
    aqui = os.path.dirname(os.path.abspath(__file__))
    sitio = os.path.normpath(os.path.join(aqui, '..', '..', 'site', 'data'))
    seed_path = os.path.join(sitio, 'seed.js')
    s = open(seed_path, encoding='utf-8').read()
    seed = json.loads(s[s.index('{'):s.rindex('}') + 1])
    base = {N(k): v for k, v in seed['catalogo_novedades'].items()}
    canon = {}
    for eje, tipos in seed['taxonomia'].items():
        canon[N(eje)] = eje
        for tipo, subs in tipos.items():
            canon[N(tipo)] = tipo
            for sub in subs: canon[N(sub)] = sub
    canon[N('UNIDAD EMPAQUE')] = 'Unidad de Empaque'; canon[N('EMPACHE')] = 'Empaque'

    h = leer_libro(libro)
    def hoja(prefijo):
        for k in h:
            if k.upper().startswith(prefijo): return h[k]
        sys.exit('Falta la hoja ' + prefijo)
    tip = hoja('TIPIFICACION'); na = hoja('NOVED_ACTOR'); ar = hoja('ACTOR_REPORTA'); ca = hoja('CAUSAS'); dn = hoja('DATOS NECESARIOS')

    filas = [r + [''] * (16 - len(r)) for r in tip[1:] if len(r) > 10 and r[10]]
    titulos = {}
    duplicadas = []
    for r in filas:
        t = r[10].strip()
        if N(t) in titulos: duplicadas.append(t); continue
        titulos[N(t)] = r
    nombre_de = {k: r[10].strip() for k, r in titulos.items()}

    # respondentes: columna «X_ACTOR» → actores de las filas de abajo
    resp = {}; descartados = {}
    for j, cab in enumerate(na[0]):
        if not cab: continue
        k = N(re.sub(r'_ACTOR$', '', cab))
        lista = []
        for r in na[1:]:
            v = r[j] if len(r) > j else ''
            for tok in re.split(r'[,;/\s]+', str(v)):
                tok = tok.strip().replace('-', '_')
                if not tok: continue
                ok = next((a for a in ACTORES_VALIDOS if a.lower() == tok.lower()), None)
                if ok:
                    if ok not in lista: lista.append(ok)
                elif N(tok) not in titulos and len(tok) <= 14: descartados[tok] = descartados.get(tok, 0) + 1
        resp[k] = lista
    # reportantes: cada columna es un actor y debajo sus novedades
    rep = {}
    for j, cab in enumerate(ar[0]):
        a = re.sub(r'_REPOR$', '', cab).strip()
        ok = next((x for x in ACTORES_VALIDOS if x.lower() == a.lower()), None)
        if not ok:
            if a: descartados[a + ' (reporta)'] = descartados.get(a + ' (reporta)', 0) + 1
            continue
        for r in ar[1:]:
            v = r[j] if len(r) > j else ''
            if v and N(v) in titulos and ok not in rep.setdefault(N(v), []): rep[N(v)].append(ok)
    # causas
    causas = {}
    for j, cab in enumerate(ca[0]):
        k = N(cab)
        if k in titulos:
            vistos = []
            for r in ca[1:]:
                v = r[j].strip() if len(r) > j else ''
                if v and v not in vistos: vistos.append(v)
            causas[k] = vistos
    # datos necesarios / adjuntar
    datos = {}
    for r in dn[1:]:
        if len(r) > 1 and N(r[1]) in titulos and N(r[1]) not in datos:
            datos[N(r[1])] = (r[2] if len(r) > 2 else '', r[3] if len(r) > 3 else '')

    ahora = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
    tipos = {}; sin_resp = []; tip_otro = 0; resumen = {'campos': 0, 'adjuntar': 0, 'causas': 0}
    for k, r in titulos.items():
        titulo = nombre_de[k]
        prev = base.get(k, {})
        L = r[11].strip().upper()
        tipologia = L if L in TIPOLOGIAS else (prev.get('tipologia') if prev.get('tipologia') in TIPOLOGIAS else 'OPR')
        if L and L not in TIPOLOGIAS: tip_otro += 1
        eje = canon.get(N(r[5]), r[5].title()); tcls = canon.get(N(r[7]), r[7].title()); sub = canon.get(N(r[9]), r[9].title())
        respondentes = resp.get(k) or [a for a in prev.get('respondentes', []) if a in ACTORES_VALIDOS]
        reportantes = rep.get(k) or [a for a in prev.get('actores_reportantes', []) if a in ACTORES_VALIDOS]
        d_txt, adj = datos.get(k, ('', ''))
        partes = []
        for p in re.split(r'[\n/]+', d_txt):
            p = re.sub(r'\s+', ' ', p).strip().rstrip('.')
            p = re.sub(r'\s*COPIAR A.*$', '', p, flags=re.I).strip()
            if p and p not in partes: partes.append(p)
        claves = {re.sub(r'[^a-z0-9]', '', p.lower()) for p in partes}
        terr = bool(prev.get('involucra_terrestre')) or bool(claves & {'ott', 'conductor', 'placa'})
        vuelo = bool(prev.get('involucra_vuelo')) or bool(claves & {'mawb', 'hawb'})
        campos = []
        for p in partes:
            c = re.sub(r'[^a-z0-9]', '', p.lower())
            if terr and c in EN_MODAL['terrestre']: continue
            if vuelo and c in EN_MODAL['aereo']: continue
            campos.append({'nombre': legible(p), 'tipo': 'text', 'requerido': False})
        adj_txt = re.sub(r'\s*/\s*', ' / ', re.sub(r'\s+', ' ', adj.replace('\n', ' '))).strip().rstrip('.')
        # Los campos de cada grupo son los que el tipo pide en «datos necesarios» (el formulario exige todos los habilitados):
        # nunca los 8 de golpe. Sin datos explícitos: lo mínimo (empresa, placa, conductor) o (MAWB, HAWB).
        t_map = {'ott': 'ott', 'placa': 'placa', 'conductor': 'conductor', 'auxiliar': 'auxiliar', 'cedula': 'cedula', 'ota': 'ota', 'uc': 'uc', 'eai': 'eai', 'eais': 'eai'}
        a_map = {'mawb': 'mawb', 'hawb': 'hawb', 'vuelo': 'num_vuelo', 'numerodevuelo': 'num_vuelo'}
        cg = {}
        if terr:
            ft = [v for k2, v in t_map.items() if k2 in claves]
            cg['terrestre'] = [x for x in GRUPOS['terrestre'] if x in ft or x == 'ott'] if ft else ['ott', 'placa', 'conductor']   # la empresa (OTT) siempre; se rellena sola
        if vuelo:
            fa = [v for k2, v in a_map.items() if k2 in claves]
            cg['aereo'] = [x for x in GRUPOS['aereo'] if x in fa] or ['mawb', 'hawb']
        lista_causas = causas.get(k) or prev.get('causales', [])
        if campos: resumen['campos'] += 1
        if adj_txt: resumen['adjuntar'] += 1
        if lista_causas: resumen['causas'] += 1
        if not respondentes: sin_resp.append(titulo)
        tipos[titulo] = {
            'titulo': titulo, 'eje': eje, 'tipo_cls': tcls, 'subtipo': sub,
            'tipo_operacion': ['exportacion', 'importacion', 'mvcs'],
            'tipologia': tipologia, 'tipologias': [tipologia], 'descripcion': '',
            'requiere_respuesta': bool(respondentes), 'requiere_adjunto': False,
            'adjuntar_texto': legible(adj_txt) if adj_txt else '',
            'involucra_terrestre': terr, 'involucra_vuelo': vuelo, 'involucra_tiempos': False,
            'notificar_admin': True, 'notificar_torre': True,
            'actores_reportantes': reportantes, 'actores_respondentes': respondentes, 'actores_etiquetables': respondentes,
            'causales': lista_causas, 'campos_grupo': cg, 'campos': campos, 'info_necesaria': [],
            'activo': True, 'datos_minimos': ', '.join(c['nombre'] for c in campos),
            'creado_por': 'catalogo V6.19', 'fecha_creacion': ahora,
        }

    version = datetime.now().strftime('%Y%m%d%H%M%S')
    js = ("/* GENERADO por tools/catalogo/generar_catalogo.py desde CAPTURA NOVEDADES V6.19 (hoja TIPIFICACION NOVEDADES y complementos).\n"
          " * Solo catálogo de tipos de novedad: sin correos, cédulas ni placas. Agrega los tipos que aún no existan; no pisa los ya parametrizados. */\n"
          "(function () {\n  var c = " + json.dumps({'version': version, 'tipos': tipos}, ensure_ascii=False, separators=(',', ':')) + ";\n"
          "  window.NA_CATALOGO = { version: c.version, total: Object.keys(c.tipos).length };\n"
          "  window.NA_SEED = window.NA_SEED || {};\n"
          "  var s = window.NA_SEED.storage_novedades_custom;\n"
          "  if (!s || Array.isArray(s)) s = window.NA_SEED.storage_novedades_custom = {};\n"
          "  Object.keys(c.tipos).forEach(function (k) { if (!s[k] || s[k].creado_por === 'catalogo V6.19') s[k] = c.tipos[k]; });\n"
          "  try {   // almacén del navegador ya sembrado: se agregan solo los tipos que falten (no se borra nada)\n"
          "    var ls = window.localStorage, kk = 'novedapp.v1.novedades_custom';\n"
          "    if (ls.getItem('novedapp.catalogo.version') !== c.version) {\n"
          "      var raw = ls.getItem(kk);\n"
          "      if (raw !== null) {\n"
          "        var o = JSON.parse(raw); if (!o || Array.isArray(o)) o = {};\n"
          "        Object.keys(c.tipos).forEach(function (k) { if (!o[k] || o[k].creado_por === 'catalogo V6.19') o[k] = c.tipos[k]; });\n"
          "        ls.setItem(kk, JSON.stringify(o));\n"
          "      }\n"
          "      ls.setItem('novedapp.catalogo.version', c.version);\n"
          "    }\n"
          "  } catch (e) { /* sin almacenamiento: queda la siembra en memoria */ }\n"
          "})();\n")
    salida = os.path.join(sitio, 'catalogo.js')
    open(salida, 'w', encoding='utf-8', newline='\n').write(js)
    print('Tipos generados:', len(tipos), '| filas en la hoja:', len(filas), '| repetidas descartadas:', len(duplicadas))
    print('Ya estaban en el catálogo anterior:', sum(1 for k in tipos if N(k) in base), '| nuevos:', sum(1 for k in tipos if N(k) not in base))
    print('Con campos:', resumen['campos'], '| con qué adjuntar:', resumen['adjuntar'], '| con causas:', resumen['causas'])
    print('Sin respondentes (Torre de Control los define):', len(sin_resp))
    print('Actores del libro que no existen en NovedApp (omitidos):', dict(sorted(descartados.items(), key=lambda x: -x[1])))
    print('Repetidas:', sorted(set(duplicadas)))
    print('Escrito', salida, round(os.path.getsize(salida) / 1024), 'KB')


if __name__ == '__main__':
    main()
