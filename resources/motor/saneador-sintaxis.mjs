import { existsSync, readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

/**
 * Escanea recursivamente src/ y elimina barras invertidas residuales al final de línea
 * (\x0A) que rompen el parseo sintáctico en esbuild / Remotion.
 */
export function sanearSintaxisProyecto(folder) {
  const srcDir = join(folder, 'src');
  if (!existsSync(srcDir)) return [];

  const modificados = [];

  function recorrer(dir) {
    try {
      const entries = readdirSync(dir, { withFileTypes: true });
      for (const entry of entries) {
        if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
        const full = join(dir, entry.name);
        if (entry.isDirectory()) {
          recorrer(full);
        } else if (/\.(tsx|ts|jsx|js)$/.test(entry.name)) {
          try {
            const text = readFileSync(full, 'utf8');
            // Detecta barras invertidas accidentales al final de línea (seguidas de espacios y salto de línea)
            if (/\\+[ \t]*(?:\r?\n|$)/m.test(text)) {
              const clean = text.replace(/\\+[ \t]*(?=\r?\n|$)/g, '');
              if (clean !== text) {
                writeFileSync(full, clean, 'utf8');
                modificados.push(full);
                console.log(`[AutoCorrector] Limpieza automática de '\\x0A' sintáctico en: ${full}`);
              }
            }
          } catch (err) {
            console.warn(`[AutoCorrector] No se pudo leer/escribir ${full}:`, err.message);
          }
        }
      }
    } catch (err) {
      console.warn(`[AutoCorrector] Error explorando ${dir}:`, err.message);
    }
  }

  recorrer(srcDir);
  return modificados;
}

/**
 * Analiza un error de esbuild y repara los archivos y líneas específicas
 * que provocaron errores de sintaxis tipo "\x0A" o caracteres residuales.
 */
export function autoCorregirErrorEsbuild(error, folder) {
  let corrigio = false;
  const errors = error?.errors || [];

  for (const err of errors) {
    const text = err.text || '';
    if (text.includes('\\x0A') || text.includes('Syntax error') || text.includes('Unexpected')) {
      const relFile = err.location?.file;
      const lineNum = err.location?.line;
      if (!relFile) continue;

      const fullPath = resolve(folder, relFile);
      if (existsSync(fullPath)) {
        try {
          const content = readFileSync(fullPath, 'utf8');
          const lines = content.split('\n');

          if (lineNum && lineNum > 0 && lineNum <= lines.length) {
            const idx = lineNum - 1;
            const originalLine = lines[idx];
            // Elimina backslash al final de la línea o antes del cierre
            const fixedLine = originalLine.replace(/\\+[ \t]*(\r?)$/, '$1');
            if (fixedLine !== originalLine) {
              lines[idx] = fixedLine;
              writeFileSync(fullPath, lines.join('\n'), 'utf8');
              console.log(`[AutoCorrector] Corregida línea ${lineNum} en ${relFile}`);
              corrigio = true;
              continue;
            }
          }

          // Si no se corrigió la línea específica, sanear todo el archivo
          const clean = content.replace(/\\+[ \t]*(?=\r?\n|$)/g, '');
          if (clean !== content) {
            writeFileSync(fullPath, clean, 'utf8');
            console.log(`[AutoCorrector] Saneado completo de backslashes en ${relFile}`);
            corrigio = true;
          }
        } catch (e) {
          console.warn(`[AutoCorrector] Error intentando reparar ${fullPath}:`, e.message);
        }
      }
    }
  }

  return corrigio;
}

/**
 * Ejecuta esbuild.build con pre-saneado y reintentos automáticos si ocurre un error sintáctico.
 */
export async function compilarConAutoCorreccion(esbuild, buildConfig, folder, maxRetries = 2) {
  // 1. Pre-saneado preventivo
  sanearSintaxisProyecto(folder);

  let intentos = 0;
  while (intentos <= maxRetries) {
    try {
      return await esbuild.build(buildConfig);
    } catch (err) {
      intentos++;
      const reparado = autoCorregirErrorEsbuild(err, folder);
      if (!reparado || intentos > maxRetries) {
        throw err;
      }
      console.log(`[AutoCorrector] Reintentando compilación esbuild tras corrección automática (intento ${intentos}/${maxRetries})...`);
    }
  }
}
