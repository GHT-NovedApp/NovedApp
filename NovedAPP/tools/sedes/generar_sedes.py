#!/usr/bin/env python3
"""Genera site/data/sedes.js desde «sedes-empresas.csv» (EntityType, FarmGroup, Sede, EntityName, Empresa, ComapanyName).

Uso:  python -I generar_sedes.py "C:/ruta/sedes-empresas.csv"
Una empresa (columna Empresa = sigla) agrupa varias sedes (columna Sede = código de la sede). Solo biblioteca estándar.
El archivo generado solo trae nombres de empresas y sedes: se puede subir a git.
"""
import csv, json, os, re, sys
from datetime import datetime


def main():
    if len(sys.argv) < 2: sys.exit(__doc__)
    filas = list(csv.DictReader(open(sys.argv[1], encoding='utf-8-sig')))
    empresas = {}
    for f in filas:
        sigla = (f.get('Empresa') or '').strip().upper()
        cod = (f.get('Sede') or '').strip().upper()
        if not sigla or not cod: continue
        e = empresas.setdefault(sigla, {'sigla': sigla, 'nombre': re.sub(r'\s+', ' ', (f.get('ComapanyName') or f.get('CompanyName') or '').strip()),
                                        'grupo': (f.get('FarmGroup') or '').strip(), 'tipo': (f.get('EntityType') or '').strip(), 'sedes': []})
        if any(s['codigo'] == cod for s in e['sedes']): continue
        e['sedes'].append({'codigo': cod, 'nombre': re.sub(r'\s+', ' ', (f.get('EntityName') or '').strip()), 'activa': True})
    # un código de sede no puede pertenecer a dos empresas distintas
    dueno = {}
    for e in empresas.values():
        for s in e['sedes']:
            if s['codigo'] in dueno and dueno[s['codigo']] != e['sigla']:
                print('AVISO: la sede', s['codigo'], 'aparece en', dueno[s['codigo']], 'y', e['sigla'])
            dueno[s['codigo']] = e['sigla']
    for e in empresas.values():
        if '-' in e['sigla']: print('AVISO: la sigla', e['sigla'], 'lleva guion; el login corta el usuario en el primer guion y no la reconocerá')
    version = datetime.now().strftime('%Y%m%d%H%M%S')
    lista = sorted(empresas.values(), key=lambda e: e['sigla'])
    aqui = os.path.dirname(os.path.abspath(__file__))
    salida = os.path.normpath(os.path.join(aqui, '..', '..', 'site', 'data', 'sedes.js'))
    js = ("/* GENERADO por tools/sedes/generar_sedes.py desde sedes-empresas.csv. Empresas (sigla) y sus sedes. */\n"
          "window.NA_SEDES = " + json.dumps({'version': version, 'empresas': lista}, ensure_ascii=False, separators=(',', ':')) + ";\n")
    open(salida, 'w', encoding='utf-8', newline='\n').write(js)
    print('Empresas:', len(lista), '| sedes:', sum(len(e['sedes']) for e in lista), '| con varias sedes:', sum(1 for e in lista if len(e['sedes']) > 1))
    print('Escrito', salida)


if __name__ == '__main__':
    main()
