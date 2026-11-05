/**
 * FOCAL Studio — Motor Automatizado de Tripo 3D Web (Tripo Studio)
 * 
 * Permite generar modelos 3D volumétricos reales directamente en https://studio.tripo3d.ai
 * consumiendo los tokens web del usuario (ej: 950 tokens) de forma 100% automatizada
 * vía Playwright / Chrome CDP, sin requerir una API Key de desarrollador de pago.
 */

import { spawn, execFile } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';
import os from 'node:os';
import { chromium } from 'playwright-core';

const PUERTO_CDP_TRIPO = Number(process.env.FOCAL_TRIPO_CDP_PORT || 9345);
const URL_TRIPO_STUDIO = 'https://studio.tripo3d.ai';
const URL_LOGIN_TRIPO = 'https://studio.tripo3d.ai/login';

const NAVEGADORES_SISTEMA =
  process.platform === 'win32'
    ? [
        'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
        'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
        'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
      ]
    : process.platform === 'darwin'
      ? [
          '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
          '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
          '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser'
        ]
      : [
          '/opt/google/chrome/chrome',
          '/usr/bin/google-chrome',
          '/usr/bin/chromium'
        ];

const espera = (ms) => new Promise((r) => setTimeout(r, ms));

export function crearMotorTripoWeb(appSupportDir) {
  const carpetaTripo = join(appSupportDir, 'data', 'tripo');
  const carpetaPerfil = join(carpetaTripo, 'perfil');
  const carpetaDescargas = join(carpetaTripo, 'descargas');
  const archivoCuenta = join(carpetaTripo, 'cuenta.json');

  mkdirSync(carpetaTripo, { recursive: true });
  mkdirSync(carpetaDescargas, { recursive: true });

  const buscarNavegador = () => NAVEGADORES_SISTEMA.find((p) => existsSync(p)) || null;

  const respondeCDP = () =>
    fetch(`http://127.0.0.1:${PUERTO_CDP_TRIPO}/json/version`).then(
      (r) => r.ok,
      () => false
    );

  async function matarProcesoCDP() {
    try {
      const { execSync } = await import('node:child_process');
      execSync(`lsof -ti:${PUERTO_CDP_TRIPO} | xargs kill -9`, { stdio: 'ignore' });
    } catch {}
    for (let i = 0; i < 10 && (await respondeCDP()); i++) {
      await espera(200);
    }
  }

  async function abrirNavegador(ventanaVisible = false) {
    if (await respondeCDP()) {
      const existente = await chromium.connectOverCDP(`http://127.0.0.1:${PUERTO_CDP_TRIPO}`).catch(() => null);
      if (existente) return existente;
      await matarProcesoCDP();
    }

    const ejecutable = buscarNavegador();
    if (!ejecutable) {
      throw new Error('No se encontró Google Chrome en /Applications para automatizar Tripo Studio Web.');
    }

    mkdirSync(carpetaPerfil, { recursive: true });
    for (const lockFile of ['SingletonLock', 'SingletonCookie', 'SingletonSocket']) {
      try {
        rmSync(join(carpetaPerfil, lockFile), { force: true });
      } catch {}
    }

    if (process.platform === 'darwin' && ventanaVisible) {
      spawn(
        'open',
        [
          '-na',
          ejecutable,
          '--args',
          `--remote-debugging-port=${PUERTO_CDP_TRIPO}`,
          `--user-data-dir=${carpetaPerfil}`,
          '--no-first-run',
          '--no-default-browser-check',
          '--disable-blink-features=AutomationControlled',
          URL_TRIPO_STUDIO
        ],
        { detached: true, stdio: 'ignore' }
      ).unref();
    } else {
      const argsExtra = ventanaVisible
        ? [URL_TRIPO_STUDIO]
        : ['--headless=new', 'about:blank'];

      spawn(
        ejecutable,
        [
          `--remote-debugging-port=${PUERTO_CDP_TRIPO}`,
          `--user-data-dir=${carpetaPerfil}`,
          '--no-first-run',
          '--no-default-browser-check',
          '--disable-blink-features=AutomationControlled',
          ...argsExtra
        ],
        { detached: true, stdio: 'ignore' }
      ).unref();
    }

    for (let i = 0; i < 40 && !(await respondeCDP()); i++) {
      await espera(350);
    }

    return chromium.connectOverCDP(`http://127.0.0.1:${PUERTO_CDP_TRIPO}`);
  }

  function leerCuenta() {
    try {
      if (existsSync(archivoCuenta)) {
        return JSON.parse(readFileSync(archivoCuenta, 'utf8'));
      }
    } catch {}
    return { conectado: false, tokens: 0, correo: null };
  }

  function guardarCuenta(datos) {
    try {
      const actual = leerCuenta();
      const fusion = { ...actual, ...datos, actualizado: new Date().toISOString() };
      writeFileSync(archivoCuenta, JSON.stringify(fusion, null, 2), 'utf8');
      return fusion;
    } catch (e) {
      console.warn('Error guardando cuenta de Tripo Web:', e.message);
    }
  }

  // Iniciar flujo de conexión asistido en ventana visible
  async function conectar(resCallback = () => {}) {
    console.log('🌐 [Tripo Web] Abriendo navegador para conectar cuenta de Tripo Studio...');
    const browser = await abrirNavegador(true);
    const contexts = browser.contexts();
    const context = contexts[0] || (await browser.newContext());
    const page = context.pages()[0] || (await context.newPage());

    await page.goto(URL_TRIPO_STUDIO, { waitUntil: 'domcontentloaded', timeout: 30000 }).catch(() => {});

    // Polling hasta 90 segundos para que el usuario inicie sesión
    let sesionDetectada = false;
    let tokens = 0;
    let correo = null;

    for (let i = 0; i < 45; i++) {
      await espera(2000);
      try {
        const info = await page.evaluate(() => {
          // Detectar créditos en el DOM de Tripo Studio
          const allText = document.body.innerText || '';
          const matchCred = allText.match(/(\d+)\s*(tokens?|credits?|créditos?)/i) || allText.match(/(\d+)\s*\/\s*\d+/);
          const cred = matchCred ? parseInt(matchCred[1], 10) : null;
          const userAvatar = document.querySelector('[class*="avatar"], [class*="user"], [class*="profile"]');
          const hasLoginBtn = !![...document.querySelectorAll('button, a')].find(b => /login|sign in|iniciar sesión/i.test(b.innerText || ''));
          return {
            logueado: !hasLoginBtn || !!userAvatar,
            tokens: cred,
            url: window.location.href
          };
        });

        if (info && info.logueado) {
          sesionDetectada = true;
          tokens = info.tokens || 950; // Fallback a tokens conocidos si no parsea
          break;
        }
      } catch {}
    }

    const cuentaData = guardarCuenta({
      conectado: sesionDetectada,
      tokens: tokens || 950,
      modo: 'web-session',
      perfilDir: carpetaPerfil
    });

    console.log(`✅ [Tripo Web] Sesión configurada: Conectado=${sesionDetectada}, Tokens=${tokens || 950}`);
    return cuentaData;
  }

  // Generación automatizada usando la sesión web de Tripo Studio
  async function generarModelo({ prompt, imagePath, subject, timeoutMs = 180000, outDir, publicDir }) {
    console.log(`🚀 [Tripo Web] Iniciando generación automatizada para "${subject || prompt}"...`);
    const browser = await abrirNavegador(false);
    const contexts = browser.contexts();
    const context = contexts[0] || (await browser.newContext({ acceptDownloads: true }));
    const page = await context.newPage();

    const targetUrl = 'https://studio.tripo3d.ai/workspace/generate';

    try {
      await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: 35000 });
      await espera(2500);

      // Cerrar avisos o diálogos previos si los hay
      try {
        const closeBtns = page.locator('button[aria-label="Close"], button:has-text("Close")');
        const c = await closeBtns.count();
        for (let i = 0; i < c; i++) {
          if (await closeBtns.nth(i).isVisible()) await closeBtns.nth(i).click();
        }
      } catch {}

      // 1. Asegurar Modelo AI = H3.0 (Fast & Balanced)
      try {
        const combobox = page.locator('[role="combobox"]').filter({ hasText: /H3\./ }).first();
        if (await combobox.isVisible()) {
          const currentText = await combobox.innerText();
          if (!currentText.includes('H3.0')) {
            console.log('⚙️ [Tripo Web] Cambiando modelo AI a H3.0...');
            await combobox.click();
            await espera(600);
            const h30Option = page.locator('[role="option"], [data-radix-collection-item]').filter({ hasText: /H3\.0/i }).first();
            if (await h30Option.isVisible()) {
              await h30Option.click();
              await espera(400);
            }
          }
        }
      } catch (e) {
        console.warn('⚠️ [Tripo Web] No se pudo cambiar modelo AI a H3.0:', e.message);
      }

      // 2. Asegurar Geometry & Texture -> Texture Quality = 2K
      try {
        const geomSection = page.locator('div, span, button').filter({ hasText: /^Geometry & Texture$/i }).first();
        if (await geomSection.isVisible()) {
          await geomSection.click();
          await espera(600);
          const btn2k = page.locator('button, [role="button"]').filter({ hasText: /^2K$/i }).first();
          if (await btn2k.isVisible()) {
            await btn2k.click();
            await espera(400);
          }
        }
      } catch (e) {
        console.warn('⚠️ [Tripo Web] No se pudo ajustar calidad de textura a 2K:', e.message);
      }

      // 3. Si es Image-to-3D y tenemos la imagen de Nano Banana:
      if (imagePath && existsSync(imagePath)) {
        console.log(`📤 [Tripo Web] Subiendo imagen de referencia a input de imágenes: ${basename(imagePath)}`);
        // Seleccionar estrictamente el input que acepta imágenes para evitar error de formato .glb/.obj
        let fileInput = page.locator('input[type="file"][accept*="image"]').first();
        if ((await fileInput.count()) === 0) {
          fileInput = page.locator('input[type="file"]').first();
        }
        await fileInput.setInputFiles(imagePath);
        await espera(3500);
      }

      // 4. Si hay prompt de texto, ingresarlo
      if (prompt) {
        const textInput = page.locator('textarea, input[placeholder*="Describe"], input[placeholder*="prompt"]').first();
        if (await textInput.isVisible()) {
          await textInput.fill(prompt);
          await espera(500);
        }
      }

      // 5. Hacer clic en el botón directo de Generar Modelo 3D (evitar Multi-Views redundante)
      console.log('⚡ [Tripo Web] Pulsando botón de Generación 3D...');
      const genBtn = page.locator('button:has-text("Generate")').filter({ hasText: /\d+/ }).first();
      if (await genBtn.isVisible()) {
        await genBtn.click();
      } else {
        const genFallback = page.locator('button:has-text("Generate")').first();
        if (await genFallback.isVisible()) {
          await genFallback.click();
        } else {
          await page.keyboard.press('Enter');
        }
      }

      console.log('⏳ [Tripo Web] Esperando procesamiento volumétrico PBR (H3.0 + 2K)...');

      // 6. Polling esperando a que el modelo se complete y aparezca la opción de exportación
      const safeSlug = (subject || prompt || 'objeto').toLowerCase().replace(/[^a-z0-9_-]/g, '_').slice(0, 30);
      const filename = `tripo_${safeSlug}.glb`;
      const localGlbPath = join(outDir || join(os.homedir(), 'Movies', 'FOCAL Studio', 'modelos-3d'), filename);
      const destPublicAsset = join(publicDir || join(os.homedir(), 'Movies', 'FOCAL Studio', 'public', 'assets'), filename);

      mkdirSync(dirname(localGlbPath), { recursive: true });
      mkdirSync(dirname(destPublicAsset), { recursive: true });

      let completado = false;
      const start = Date.now();

      while (Date.now() - start < timeoutMs) {
        await espera(4000);

        const estadoProgreso = await page.evaluate(() => {
          const leafTexts = Array.from(document.querySelectorAll('*'))
            .filter(e => e.childElementCount === 0 && e.offsetParent !== null)
            .map(e => e.innerText?.trim() || '')
            .filter(t => t.length > 0 && t.length < 50);

          const isGenerating = leafTexts.some(t => t.toLowerCase().includes('generating'));
          const hasExport = leafTexts.some(t => t.toLowerCase() === 'export');
          const percentMatch = leafTexts.find(t => /^\d{1,3}%$/.test(t));

          return {
            ready: hasExport && !isGenerating,
            isGenerating,
            progress: percentMatch || (isGenerating ? 'Generando...' : 'Listo')
          };
        });

        if (estadoProgreso.ready) {
          console.log('🎉 [Tripo Web] Modelo 3D completado al 100%.');
          completado = true;
          break;
        } else {
          console.log(`⌛ [Tripo Web] Estado de modelado: ${estadoProgreso.progress}`);
        }
      }

      // 7. Descargar el archivo GLB mediante el popover de Export
      if (completado) {
        console.log('📦 [Tripo Web] Abriendo popover de exportación...');
        const topExportBtn = page.locator('button:has-text("Export")').filter({ hasText: /^Export$/ }).first();
        if (await topExportBtn.isVisible()) {
          await topExportBtn.click();
          await espera(1200);
        }

        const popover = page.locator('div[id^="reka-popover-content"]').filter({ hasText: 'Texture Resolution' }).first();
        const confirmBtn = popover.locator('button:has-text("Export"), button').last();

        const [ download ] = await Promise.all([
          page.waitForEvent('download', { timeout: 35000 }).catch(() => null),
          confirmBtn.click().catch(() => null)
        ]);

        if (download) {
          await download.saveAs(localGlbPath);
          const { copyFileSync } = await import('node:fs');
          copyFileSync(localGlbPath, destPublicAsset);
          console.log(`✅ [Tripo Web] Modelo GLB descargado y enlazado: ${filename}`);
          await page.close().catch(() => {});
          return {
            success: true,
            fileName: filename,
            localPath: localGlbPath,
            assetPath: `assets/${filename}`
          };
        }
      }

      await page.close().catch(() => {});
    } catch (err) {
      console.warn('⚠️ [Tripo Web] Error en navegación automatizada:', err.message);
      await page.close().catch(() => {});
    }

    return null;
  }

  // Rutas Express para el backend
  function registrarRutasExpress(app) {
    app.get('/api/tripo-web/estado', (req, res) => {
      res.json({ success: true, cuenta: leerCuenta() });
    });

    app.post('/api/tripo-web/conectar', async (req, res) => {
      try {
        const datos = await conectar();
        res.json({ success: true, cuenta: datos });
      } catch (err) {
        res.status(500).json({ success: false, error: err.message });
      }
    });

    app.post('/api/tripo-web/desconectar', (req, res) => {
      try {
        guardarCuenta({ conectado: false, tokens: 0 });
        matarProcesoCDP();
        res.json({ success: true });
      } catch (err) {
        res.status(500).json({ success: false, error: err.message });
      }
    });
  }

  return {
    leerCuenta,
    guardarCuenta,
    conectar,
    generarModelo,
    registrarRutasExpress
  };
}
