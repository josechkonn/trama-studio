#!/usr/bin/env node
// Checks material/indice.md: every file exists in material/, is linked to a take (or a generated background /
// generated shot) and to guion shots, and every shot of the script has at least one file.
import fs from 'node:fs';
import {join} from 'node:path';
import {proyecto, leer, norm, num, salir, tablaCon, col} from './lib/comun.mjs';

const dir = proyecto();
const errores = [];
const avisos = [];
const g = tablaCon(leer(dir, 'guion.md'), ['#', 'fuente']);
const planos = new Map(g.rows.map(f => [String(num(col(f, '#'))), norm(col(f, 'fuente')).split(/ ·|\(/)[0].trim()]));
const tomas = new Set((tablaCon(leer(dir, 'tomas.md'), ['toma', 'planos'])?.rows || []).map(f => col(f, 'toma').trim().toUpperCase()));

const t = tablaCon(leer(dir, 'material/indice.md'), ['archivo', 'tipo', 'toma', 'planos']);
if (!t || !t.rows.length) salir(1, ['material/indice.md necesita la tabla | archivo | tipo | toma o fondo | planos | nota |.']);
const conMaterial = new Set();
for (const f of t.rows) {
  const a = col(f, 'archivo').replace(/`/g, '').trim();
  if (!fs.existsSync(join(dir, 'material', a)) && !fs.existsSync(join(dir, a))) errores.push(`«${a}» está en el índice pero no existe en material/.`);
  const tipo = norm(col(f, 'tipo'));
  const ref = col(f, 'toma').trim().toUpperCase();
  if (/^T\d{2}$/.test(ref)) {
    if (!tomas.has(ref)) errores.push(`«${a}» cita la toma ${ref}, que no está en tomas.md.`);
    if (!new RegExp(`^${ref}_[ab](_omni(_p\\d+)?)?\\b`, 'i').test(a.split('/').pop())) avisos.push(`«${a}» no sigue la nomenclatura ${ref}_a / ${ref}_b.`);
  } else if (!/^(F\d{2}|G\d{2}|3D\d{2}|GR\d{2}|RC\d{2})$/.test(ref)) errores.push(`«${a}»: la columna toma o fondo debe ser T01, F01 (fondo), G01 (generado), 3D01, GR01 (gráfico) o RC01 (recorte procesado).`);
  if (!tipo) errores.push(`«${a}»: falta el tipo.`);
  for (const id of (col(f, 'planos').match(/\d+/g) || [])) {
    if (!planos.has(String(Number(id)))) errores.push(`«${a}» cita el plano ${id}, que no existe.`);
    conMaterial.add(String(Number(id)));
  }
}
for (const [id, fuente] of planos) if (!conMaterial.has(id)) errores.push(`El plano ${id} (${fuente}) no tiene ningún archivo en material/indice.md.${fuente === 'digital' ? ' Constrúyelo con la herramienta crear_escena_digital: lo guarda y lo anota sola.' : ''}`);

salir(errores.length ? 1 : 0, errores, avisos, `material/indice.md · ${t.rows.length} archivos · ${conMaterial.size}/${planos.size} planos con material`);
