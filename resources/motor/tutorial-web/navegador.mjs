// Chrome manejado para los tutoriales web: abre una ventana visible con un perfil propio (los inicios de sesión que
// haga el usuario se conservan), dibuja un cursor que se ve en el video, hace clics, escribe, desplaza, resalta y
// acerca, y graba la pestaña con el screencast de DevTools (JPEG con la hora de cada cuadro).
//
// Lo usan dos caminos con el mismo código:
//   · el MCP `navegador-trama` (navegador-mcp.mjs), con el que la IA (Claude, Codex o Antigravity) explora la web,
//     ensaya cada escena y graba pruebas a ritmo natural;
//   · el montaje (montaje.mjs), que vuelve a grabar cada escena cronometrada con la voz aprobada: cada acción cae en
//     la palabra que la nombra.
import { chromium } from 'playwright-core'
import { existsSync, mkdirSync, writeFileSync, readFileSync, cpSync, rmSync, readdirSync, statSync } from 'node:fs'
import { appDataDir, buscarNavegador } from '../plataforma.mjs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawn } from 'node:child_process'
import { resolverMarcadores, tieneMarcador } from './credenciales.mjs'

export const ACCIONES = ['ir', 'mover', 'clic', 'escribir', 'tecla', 'desplazar', 'resaltar', 'acercar', 'alejar', 'esperar']

/**
 * Lienzo de cada formato: la ventana en px CSS y la escala; los cuadros salen a 1920×1080 o 1080×1920. En horizontal la
 * ventana mide 1920×1080 de verdad (la web se ve como en un monitor Full HD, no como en una ventana chica ampliada).
 */
export const LIENZOS = {
  horizontal: { viewport: { width: 1920, height: 1080 }, escala: 1, ancho: 1920, alto: 1080 },
  vertical: { viewport: { width: 432, height: 768 }, escala: 2.5, ancho: 1080, alto: 1920 }
}

export function perfilPorDefecto() {
  return join(appDataDir(), 'navegador-tutorial')
}

const espera = (ms) => new Promise((r) => setTimeout(r, Math.max(0, ms)))
const ahora = () => Date.now() / 1000

function chromeDelSistema() {
  return buscarNavegador()
}

// El cursor y sus efectos viven en <html>, fuera de <body>: no los borra un framework que re-renderiza el body y no se
// deforman cuando se acerca la página (el acercamiento transforma el body).
const SCRIPT_CURSOR = () => {
  if (window.__tramaCursor) return
  const css = document.createElement('style')
  css.id = 'trama-cursor-css'
  css.textContent = `
    #trama-cursor{position:fixed;left:0;top:0;width:30px;height:30px;z-index:2147483647;pointer-events:none;
      transform:translate(var(--x,-100px),var(--y,-100px));will-change:transform}
    #trama-cursor.mueve{transition:transform var(--d,700ms) cubic-bezier(.45,.05,.25,1)}
    #trama-cursor svg{width:30px;height:30px;filter:drop-shadow(0 3px 5px rgba(0,0,0,.38));transform-origin:4px 3px;transition:transform .12s ease}
    #trama-cursor.pulsa svg{transform:scale(.82)}
    #trama-onda{position:fixed;left:0;top:0;width:44px;height:44px;margin:-22px 0 0 -22px;border-radius:50%;z-index:2147483646;
      pointer-events:none;border:3px solid rgba(255,92,100,.95);background:rgba(255,92,100,.22);opacity:0;transform:scale(.2)}
    #trama-onda.va{animation:trama-onda .55s ease-out}
    @keyframes trama-onda{0%{opacity:1;transform:scale(.25)}100%{opacity:0;transform:scale(2.1)}}
    #trama-foco{position:fixed;z-index:2147483645;pointer-events:none;border-radius:12px;opacity:0;
      box-shadow:0 0 0 3px rgba(255,92,100,.95),0 0 0 9999px rgba(8,10,16,.42);transition:opacity .35s ease,left .35s ease,top .35s ease,width .35s ease,height .35s ease}
    #trama-foco.va{opacity:1}`
  document.documentElement.appendChild(css)
  const c = document.createElement('div')
  c.id = 'trama-cursor'
  c.innerHTML = '<svg viewBox="0 0 24 24"><path d="M4.5 2.2 L4.5 19.6 L9.1 15.4 L12 21.8 L14.9 20.5 L12.1 14.3 L18.4 14.3 Z" fill="#111" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>'
  const onda = document.createElement('div')
  onda.id = 'trama-onda'
  const foco = document.createElement('div')
  foco.id = 'trama-foco'
  document.documentElement.append(c, onda, foco)
  window.__tramaCursor = {
    poner(x, y, ms) {
      if (ms > 0) { c.style.setProperty('--d', ms + 'ms'); c.classList.add('mueve') } else c.classList.remove('mueve')
      c.style.setProperty('--x', (x - 4) + 'px'); c.style.setProperty('--y', (y - 3) + 'px')
    },
    pulsar(x, y) {
      c.classList.add('pulsa'); setTimeout(() => c.classList.remove('pulsa'), 160)
      onda.style.left = x + 'px'; onda.style.top = y + 'px'
      onda.classList.remove('va'); void onda.offsetWidth; onda.classList.add('va')
    },
    foco(r) {
      if (!r) { foco.classList.remove('va'); return }
      const m = 8
      Object.assign(foco.style, { left: (r.x - m) + 'px', top: (r.y - m) + 'px', width: (r.w + 2 * m) + 'px', height: (r.h + 2 * m) + 'px' })
      foco.classList.add('va')
    },
    // Cuadro negro sobre un campo con un dato secreto (usuario, contraseña): lo sigue mientras exista en la página.
    tapar(el) {
      if (!el || el.__tramaTapa) return
      const t = document.createElement('div')
      t.className = 'trama-tapa'
      t.innerHTML = '<span>🔒 Dato oculto</span>'
      Object.assign(t.style, { position: 'fixed', zIndex: 2147483644, pointerEvents: 'none', background: '#000', borderRadius: '8px',
        display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'rgba(255,255,255,.75)', font: '600 13px -apple-system,Arial,sans-serif' })
      document.documentElement.appendChild(t)
      el.__tramaTapa = t
      const seguir = () => {
        if (!el.isConnected) { t.remove(); return }
        const r = el.getBoundingClientRect()
        const visible = r.width > 0 && r.height > 0
        Object.assign(t.style, { display: visible ? 'flex' : 'none', left: (r.x - 3) + 'px', top: (r.y - 3) + 'px', width: (r.width + 6) + 'px', height: (r.height + 6) + 'px' })
        requestAnimationFrame(seguir)
      }
      seguir()
    }
  }
}

// Lo que la IA necesita para elegir a qué apuntar: los elementos con los que se interactúa, visibles, con un selector
// estable si lo hay, su texto y dónde están.
const SCRIPT_ELEMENTOS = () => {
  const visible = (el) => {
    const r = el.getBoundingClientRect()
    if (r.width < 4 || r.height < 4) return null
    const s = getComputedStyle(el)
    if (s.visibility === 'hidden' || s.display === 'none' || Number(s.opacity) === 0) return null
    return r
  }
  const unico = (sel) => { try { return document.querySelectorAll(sel).length === 1 } catch { return false } }
  const q = (v) => JSON.stringify(String(v))
  const selector = (el) => {
    if (el.id && !/\d{3,}|^[:_]|[:.]/.test(el.id) && unico('#' + CSS.escape(el.id))) return '#' + CSS.escape(el.id)
    for (const a of ['data-testid', 'data-test', 'data-cy', 'data-qa']) {
      const v = el.getAttribute(a); if (v && unico(`[${a}=${q(v)}]`)) return `[${a}=${q(v)}]`
    }
    const tag = el.tagName.toLowerCase()
    const name = el.getAttribute('name'); if (name && unico(`${tag}[name=${q(name)}]`)) return `${tag}[name=${q(name)}]`
    const aria = el.getAttribute('aria-label'); if (aria && unico(`${tag}[aria-label=${q(aria)}]`)) return `${tag}[aria-label=${q(aria)}]`
    const ph = el.getAttribute('placeholder'); if (ph && unico(`${tag}[placeholder=${q(ph)}]`)) return `${tag}[placeholder=${q(ph)}]`
    const href = tag === 'a' && el.getAttribute('href'); if (href && href.length < 90 && unico(`a[href=${q(href)}]`)) return `a[href=${q(href)}]`
    return null
  }
  const texto = (el) => (el.innerText || el.value || el.getAttribute('aria-label') || el.getAttribute('placeholder') || el.title || el.alt || '').replace(/\s+/g, ' ').trim().slice(0, 70)
  const sel = 'a[href],button,input:not([type=hidden]),select,textarea,summary,label,[role=button],[role=link],[role=tab],[role=menuitem],[role=checkbox],[role=switch],[role=option],[contenteditable=true],[onclick],[tabindex]:not([tabindex="-1"])'
  const vistos = new Set()
  const elementos = []
  for (const el of document.querySelectorAll(sel)) {
    if (el.closest('#trama-cursor')) continue
    const r = visible(el); if (!r) continue
    const clave = `${Math.round(r.x)}:${Math.round(r.y)}:${texto(el)}`
    if (vistos.has(clave)) continue
    vistos.add(clave)
    const enVista = r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth
    elementos.push({
      etiqueta: el.tagName.toLowerCase() + (el.type && el.tagName === 'INPUT' ? `[${el.type}]` : ''),
      rol: el.getAttribute('role') || undefined,
      texto: texto(el),
      selector: selector(el),
      x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2), w: Math.round(r.width), h: Math.round(r.height),
      enVista
    })
    if (elementos.length >= 140) break
  }
  const titulos = [...document.querySelectorAll('h1,h2,h3')].map((h) => h.innerText.replace(/\s+/g, ' ').trim()).filter(Boolean).slice(0, 25)
  return { url: location.href, titulo: document.title, alto: document.documentElement.scrollHeight, vista: { ancho: innerWidth, alto: innerHeight, y: Math.round(scrollY) }, titulos, elementos }
}

// Elementos con texto corto dentro de la ventana, con un índice estable entre dos lecturas seguidas.
const SCRIPT_VISIBLES = () => {
  const sel = 'a[href],button,input:not([type=hidden]),select,textarea,summary,label,[role=button],[role=link],[role=tab],[role=menuitem],h1,h2,h3,h4,h5,h6,th,legend,dt'
  const lista = window.__tramaVisibles = [...document.querySelectorAll(sel)]
  const salida = []
  lista.forEach((el, i) => {
    if (el.closest('#trama-cursor')) return
    const r = el.getBoundingClientRect()
    if (r.width < 6 || r.height < 6 || r.bottom < 40 || r.top > innerHeight - 20 || r.right < 0 || r.left > innerWidth) return
    const st = getComputedStyle(el)
    if (st.visibility === 'hidden' || st.display === 'none' || Number(st.opacity) < 0.2) return
    const texto = (el.innerText || el.getAttribute('aria-label') || el.getAttribute('placeholder') || el.title || '').replace(/\s+/g, ' ').trim()
    if (!texto || texto.length > 60) return
    // El centro tiene que ser este elemento (o algo suyo), no un modal o una capa encima.
    const cx = Math.min(innerWidth - 1, Math.max(0, r.x + r.width / 2)), cy = Math.min(innerHeight - 1, Math.max(0, r.y + r.height / 2))
    const arriba = document.elementFromPoint(cx, cy)
    if (arriba && arriba !== el && !el.contains(arriba) && !arriba.contains(el) && !arriba.closest('#trama-cursor,#trama-foco,#trama-onda')) return
    salida.push({ i, texto, x: Math.round(cx), y: Math.round(cy), w: Math.round(r.width), h: Math.round(r.height) })
  })
  return salida.slice(0, 250)
}

export class Navegador {
  constructor() {
    this.context = null
    this.page = null
    this.cdp = null
    this.formato = 'horizontal'
    this.cursor = { x: 640, y: 360 }
    this.zoom = null
    this.grabando = null
    this.perfilTemporal = null
    this.credenciales = null
  }

  /** Valores para los marcadores {{usuario}} / {{clave}} de los pasos (credenciales.mjs). */
  usarCredenciales(credenciales) { this.credenciales = credenciales || null }

  get lienzo() { return LIENZOS[this.formato] || LIENZOS.horizontal }
  abierto() { return !!(this.page && !this.page.isClosed()) }

  /** Abre Chrome visible. Si el perfil está tomado (otra ventana del tutorial abierta), usa una copia. */
  async abrir({ formato = 'horizontal', perfil = perfilPorDefecto(), visible = true } = {}) {
    if (this.abierto() && formato === this.formato) return this
    await this.cerrar()
    this.formato = LIENZOS[formato] ? formato : 'horizontal'
    const { viewport, escala } = this.lienzo
    mkdirSync(perfil, { recursive: true })
    const ejecutable = chromeDelSistema()
    const opciones = {
      headless: !visible,
      viewport,
      deviceScaleFactor: escala,
      isMobile: this.formato === 'vertical',
      hasTouch: false,
      locale: 'es-ES',
      ignoreDefaultArgs: ['--enable-automation'],
      args: [
        `--window-size=${viewport.width + 40},${viewport.height + 140}`,
        '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-background-timer-throttling',
        '--no-first-run', '--no-default-browser-check', '--disable-infobars', '--hide-crash-restore-bubble'
      ],
      ...(ejecutable ? { executablePath: ejecutable } : { channel: 'chrome' })
    }
    try {
      this.context = await chromium.launchPersistentContext(perfil, opciones)
    } catch (error) {
      // Perfil en uso: una copia sin los candados conserva los inicios de sesión.
      if (!/lock|in use|already running|ProcessSingleton|exited/i.test(String(error.message))) throw error
      this.perfilTemporal = join(tmpdir(), `trama-perfil-${process.pid}-${Date.now()}`)
      cpSync(perfil, this.perfilTemporal, { recursive: true, filter: (p) => !/Singleton(Lock|Socket|Cookie)$/.test(p) })
      this.context = await chromium.launchPersistentContext(this.perfilTemporal, opciones)
    }
    this.page = this.context.pages()[0] || await this.context.newPage()
    for (const p of this.context.pages()) if (p !== this.page) await p.close().catch(() => {})
    // Una pestaña nueva (target=_blank) se trae a la misma: el video graba una sola.
    this.context.on('page', async (nueva) => {
      try {
        await nueva.waitForLoadState('domcontentloaded', { timeout: 8000 }).catch(() => {})
        const url = nueva.url()
        await nueva.close()
        if (url && url !== 'about:blank') await this.page.goto(url, { waitUntil: 'domcontentloaded' })
      } catch {}
    })
    this.cdp = await this.context.newCDPSession(this.page)
    this.page.on('framenavigated', async (f) => {
      if (f !== this.page.mainFrame()) return
      this.zoom = null
      if (this.grabando) this.cdp.send('Page.startScreencast', this.grabando.parametros).catch(() => {})
    })
    this.page.on('load', () => this.asegurarCursor().catch(() => {}))
    return this
  }

  async cerrar() {
    try { if (this.grabando) await this.detenerGrabacion() } catch {}
    try { await this.context?.close() } catch {}
    this.context = null; this.page = null; this.cdp = null
    if (this.perfilTemporal) { rmSync(this.perfilTemporal, { recursive: true, force: true }); this.perfilTemporal = null }
  }

  async asegurarCursor() {
    await this.enPaginaQuieta(async () => {
      await this.page.evaluate(SCRIPT_CURSOR)
      await this.page.evaluate(({ x, y }) => window.__tramaCursor.poner(x, y, 0), this.cursor)
    })
  }

  /** Abre la URL y devuelve el código HTTP con que respondió (null si no lo hay). */
  async ir(url, { esperarQuieta = true } = {}) {
    if (!/^https?:\/\/|^file:\/\//i.test(url)) url = 'https://' + url
    const respuesta = await this.page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 })
    if (esperarQuieta) await this.page.waitForLoadState('networkidle', { timeout: 6000 }).catch(() => {})
    await this.asegurarCursor()
    return respuesta?.status() ?? null
  }

  /** Todas las formas de encontrar el objetivo del paso, de la más precisa a la más tolerante. */
  localizadores(paso) {
    const p = this.page
    const lista = []
    if (paso.selector) lista.push(p.locator(paso.selector))
    if (paso.rol) lista.push(p.getByRole(paso.rol, paso.nombre ? { name: paso.nombre, exact: !!paso.exacto } : {}))
    if (paso.etiqueta) lista.push(p.getByLabel(paso.etiqueta, { exact: !!paso.exacto }))
    if (paso.placeholder) lista.push(p.getByPlaceholder(paso.placeholder, { exact: !!paso.exacto }))
    if (paso.texto) {
      lista.push(p.getByText(paso.texto, { exact: !!paso.exacto }))
      // Respaldo: un botón o enlace con ese nombre aunque el texto esté partido en varios elementos.
      lista.push(p.getByRole('button', { name: paso.texto }), p.getByRole('link', { name: paso.texto }))
    }
    return lista.map((loc) => loc.filter({ visible: true }).nth(Number.isInteger(paso.indice) ? paso.indice : 0))
  }

  localizador(paso) { return this.localizadores(paso)[0] || null }

  /** El primer localizador que aparece; los de respaldo solo se prueban si el principal no está. */
  async primerVisible(paso, timeout) {
    const lista = this.localizadores(paso)
    if (!lista.length) return null
    if (lista.length === 1) { await lista[0].waitFor({ state: 'visible', timeout }); return lista[0] }
    const limite = Date.now() + timeout
    while (true) {
      for (const loc of lista) if (await loc.isVisible().catch(() => false)) return loc
      if (Date.now() > limite) { await lista[0].waitFor({ state: 'visible', timeout: 1 }); return lista[0] }
      await espera(250)
    }
  }

  // ───────────── Sesión ─────────────

  /**
   * Abre una página que debe mostrar el login. Si la sesión ya estaba iniciada, la web salta el formulario: se quitan
   * las cookies y se abre otra vez. Si ni así aparece un login, la sesión se deja como estaba.
   */
  async irSinSesion(url) {
    const estado = await this.ir(url)
    if (await this.pideLogin()) return estado
    const cookies = await this.context.cookies()
    if (!cookies.length) return estado
    await this.context.clearCookies()
    const nuevo = await this.ir(url)
    if (await this.pideLogin()) return nuevo
    await this.context.clearCookies()
    await this.context.addCookies(cookies)
    return this.ir(url)
  }

  /**
   * ¿La página muestra un formulario de inicio de sesión? Un campo de contraseña solo no basta: los formularios de
   * «Nuevo usuario» o «Cambiar contraseña» también lo tienen. Un login tiene una sola contraseña, como mucho dos
   * campos de texto, ningún desplegable y no está dentro de un modal.
   */
  async pideLogin() {
    return this.enPaginaQuieta(() => this.page.evaluate(() => {
      const visible = (el) => { const r = el.getBoundingClientRect(); const st = getComputedStyle(el); return r.width > 4 && r.height > 4 && st.visibility !== 'hidden' && st.display !== 'none' }
      return [...document.querySelectorAll('input[type=password]')].filter(visible).some((clave) => {
        if (clave.closest('dialog, [role=dialog], [role=alertdialog], [aria-modal=true]')) return false
        const ambito = clave.form || clave.closest('section, article, main, [class*=card], [class*=Card]') || document.body
        const claves = [...ambito.querySelectorAll('input[type=password]')].filter(visible)
        const textos = [...ambito.querySelectorAll('input')].filter((el) => visible(el) && /^(text|email|tel|)$/i.test(el.type || ''))
        const desplegables = [...ambito.querySelectorAll('select, [role=combobox]')].filter(visible)
        return claves.length === 1 && textos.length <= 2 && !desplegables.length
      })
    })).catch(() => false)
  }

  /**
   * Inicia sesión sola con las credenciales del proyecto en el formulario que haya: el usuario va en el campo de
   * texto o correo que precede a la contraseña. Se llena al instante (no es parte de ninguna escena grabada).
   */
  async iniciarSesion() {
    const c = this.credenciales
    if (!c?.usuario || !c?.clave || !(await this.pideLogin())) return false
    const marcados = await this.page.evaluate(() => {
      const visible = (el) => { const r = el.getBoundingClientRect(); return r.width > 4 && r.height > 4 && getComputedStyle(el).visibility !== 'hidden' }
      const clave = [...document.querySelectorAll('input[type=password]')].find(visible)
      if (!clave) return false
      const ambito = clave.form || document
      const campos = [...ambito.querySelectorAll('input')].filter((el) => visible(el) && /^(text|email|tel|)$/i.test(el.type || '') && !el.readOnly)
      const antes = campos.filter((el) => el.compareDocumentPosition(clave) & Node.DOCUMENT_POSITION_FOLLOWING)
      const usuario = antes.at(-1) || campos[0]
      if (!usuario) return false
      usuario.setAttribute('data-trama-login', 'usuario')
      clave.setAttribute('data-trama-login', 'clave')
      return true
    })
    if (!marcados) return false
    await this.page.fill('[data-trama-login="usuario"]', c.usuario)
    await this.page.fill('[data-trama-login="clave"]', c.clave)
    await this.page.press('[data-trama-login="clave"]', 'Enter')
    const limite = Date.now() + 12000
    let clicEnviado = false
    while (Date.now() < limite) {
      await espera(350)
      if (!(await this.pideLogin())) {
        await this.page.waitForLoadState('networkidle', { timeout: 4000 }).catch(() => {})
        return true
      }
      // En SPAs donde Enter no dispara el envío del formulario, pulsar el botón de envío como respaldo.
      if (!clicEnviado && Date.now() > limite - 10200) {
        clicEnviado = true
        await this.page.evaluate(() => {
          const clave = document.querySelector('[data-trama-login="clave"]')
          const ambito = clave?.form || clave?.closest('section, article, main, [class*=card], [class*=Card]') || document
          const btn = ambito.querySelector('button[type="submit"], input[type="submit"]') ||
            [...ambito.querySelectorAll('button')].find((b) => /entrar|iniciar|acceder|login|sign in|ingresar/i.test(b.innerText || ''))
          if (btn) btn.click()
        }).catch(() => {})
      }
    }
    return !(await this.pideLogin())
  }

  /** El recuadro a resaltar en un punto: el bloque que lo contiene, o uno fijo si ahí solo hay fondo. */
  async cajaEnPunto(x, y) {
    return this.enPaginaQuieta(() => this.page.evaluate(({ x, y }) => {
      for (let el = document.elementFromPoint(x, y); el && el !== document.body && el !== document.documentElement; el = el.parentElement) {
        const r = el.getBoundingClientRect()
        if (r.width > innerWidth * 0.6 || r.height > innerHeight * 0.6) break
        if (r.width >= 60 && r.height >= 32) return { x: r.x, y: r.y, width: r.width, height: r.height }
      }
      return { x: x - 110, y: y - 45, width: 220, height: 90 }
    }, { x, y }))
  }

  /** Dónde está el objetivo del paso en la ventana (px CSS), trayéndolo a la vista con un desplazamiento suave. */
  async ubicar(paso, { timeout = 12000 } = {}) {
    if (Number.isFinite(paso.x) && Number.isFinite(paso.y) && !paso.selector && !paso.texto && !paso.rol && !paso.etiqueta && !paso.placeholder) {
      const caja = await this.cajaEnPunto(paso.x, paso.y)
      return { x: paso.x, y: paso.y, w: 0, h: 0, caja, loc: null }
    }
    if (!this.localizadores(paso).length) throw new Error(`El paso «${paso.accion}» necesita selector, texto, rol, etiqueta, placeholder o x/y.`)
    const loc = await this.primerVisible(paso, timeout)
    const { height } = this.lienzo.viewport
    let caja = await loc.boundingBox()
    if (!caja) throw new Error('El elemento no tiene caja visible.')
    if (caja.y < 60 || caja.y + caja.height > height - 40) {
      await loc.evaluate((el) => el.scrollIntoView({ behavior: 'smooth', block: 'center' }))
      for (let i = 0, antes = null; i < 20; i++) {
        await espera(80)
        caja = await loc.boundingBox()
        if (antes && caja && Math.abs(caja.y - antes.y) < 0.5) break
        antes = caja
      }
    }
    if (!caja) throw new Error('El elemento desapareció al desplazar.')
    return { x: caja.x + caja.width / 2, y: caja.y + caja.height / 2, w: caja.width, h: caja.height, caja, loc }
  }

  /** Cuánto tarda el cursor en llegar: más lejos, más tiempo, sin pasar de un segundo. */
  duracionMovimiento(x, y) {
    const d = Math.hypot(x - this.cursor.x, y - this.cursor.y)
    return d < 4 ? 0 : Math.round(Math.min(1000, Math.max(380, 260 + d * 0.75)))
  }

  async moverCursor(x, y, ms = this.duracionMovimiento(x, y)) {
    await this.asegurarCursor().catch(() => {})
    await this.page.evaluate(({ x, y, ms }) => window.__tramaCursor.poner(x, y, ms), { x, y, ms })
    // El ratón real acompaña al dibujado para que se activen los :hover y menús desplegables de la página.
    const pasos = Math.max(4, Math.round(ms / 30))
    await this.page.mouse.move(x, y, { steps: pasos })
    this.cursor = { x, y }
    await espera(ms - pasos * 4)
  }

  /**
   * Ejecuta un paso. `alLlegar` (opcional) se espera entre que el cursor llega y la acción: es lo que usa la grabación
   * cronometrada para soltar el clic en la palabra exacta. Devuelve los tiempos reales (epoch, s).
   */
  async paso(paso, { alLlegar, cronometro = ahora } = {}) {
    const accion = paso.accion
    if (!ACCIONES.includes(accion)) throw new Error(`Acción desconocida: ${accion}. Usa una de: ${ACCIONES.join(', ')}.`)
    const t = { inicio: cronometro() }
    if (accion === 'esperar') {
      if (alLlegar) await alLlegar()
      else await espera((Number(paso.segundos) || 1) * 1000)
      t.accion = cronometro(); t.fin = t.accion
      return t
    }
    if (accion === 'ir') {
      if (alLlegar) await alLlegar()
      t.accion = cronometro()
      await this.ir(paso.url)
      t.fin = cronometro()
      return t
    }
    if (accion === 'tecla') {
      if (alLlegar) await alLlegar()
      t.accion = cronometro()
      await this.page.keyboard.press(paso.tecla || 'Enter')
      t.fin = cronometro()
      return t
    }
    if (accion === 'alejar') {
      if (alLlegar) await alLlegar()
      t.accion = cronometro()
      await this.quitarZoom()
      t.fin = cronometro()
      return t
    }
    if (accion === 'desplazar' && !paso.selector && !paso.texto && !paso.rol) {
      if (alLlegar) await alLlegar()
      t.accion = cronometro()
      const px = Number(paso.cantidad) || 600
      await this.page.evaluate((px) => window.scrollBy({ top: px, behavior: 'smooth' }), px)
      await espera(Math.min(1600, 450 + Math.abs(px) * 0.6))
      t.fin = cronometro()
      return t
    }

    const destino = await this.ubicar(paso)
    t.movimiento = cronometro()
    await this.moverCursor(destino.x, destino.y)
    if (alLlegar) await alLlegar()
    t.accion = cronometro()
    switch (accion) {
      case 'mover':
        break
      case 'clic': {
        await this.page.evaluate(({ x, y }) => window.__tramaCursor.pulsar(x, y), { x: destino.x, y: destino.y })
        if (paso.doble) await this.page.mouse.dblclick(destino.x, destino.y)
        else await this.page.mouse.click(destino.x, destino.y, { delay: 70 })
        await espera(250)
        // Si el clic navegó, la página nueva tiene que estar lista antes del siguiente paso.
        await this.page.waitForLoadState('domcontentloaded', { timeout: 10000 }).catch(() => {})
        break
      }
      case 'escribir': {
        // Un valor con marcador ({{usuario}}, {{clave}}) o un campo de contraseña es secreto: se tapa antes de escribir.
        const secreto = !!paso.secreto || tieneMarcador(paso.valor) || await destino.loc?.evaluate((el) => el.type === 'password').catch(() => false)
        if (secreto && destino.loc) await destino.loc.evaluate((el) => window.__tramaCursor.tapar(el))
        await this.page.evaluate(({ x, y }) => window.__tramaCursor.pulsar(x, y), { x: destino.x, y: destino.y })
        await this.page.mouse.click(destino.x, destino.y, { delay: 60 })
        if (paso.limpiar !== false) {
          await this.page.keyboard.press(process.platform === 'darwin' ? 'Meta+A' : 'Control+A')
          await this.page.keyboard.press('Backspace')
        }
        const valor = resolverMarcadores(String(paso.valor ?? ''), this.credenciales)
        const retardo = Math.max(18, Math.min(120, Number(paso.retardo) || (valor.length > 60 ? 28 : 55)))
        await this.page.keyboard.type(valor, { delay: retardo })
        if (paso.enter) await this.page.keyboard.press('Enter')
        break
      }
      case 'desplazar':
        break // ya quedó a la vista al ubicarlo
      case 'resaltar': {
        await this.page.evaluate((r) => window.__tramaCursor.foco(r), { x: destino.caja.x, y: destino.caja.y, w: destino.caja.width, h: destino.caja.height })
        await espera((Number(paso.segundos) || 2.2) * 1000)
        await this.page.evaluate(() => window.__tramaCursor.foco(null))
        break
      }
      case 'acercar': {
        await this.ponerZoom({ x: destino.x, y: destino.y }, Number(paso.nivel) || 1.6)
        break
      }
    }
    t.fin = cronometro()
    return t
  }

  /**
   * Lo que se ve ahora con un texto corto que la voz puede nombrar: botones, enlaces, campos, pestañas, títulos,
   * etiquetas y encabezados de tabla, solo dentro de la ventana y quietos (lo que se mueve, como un carrusel, no sirve
   * para apuntar). [{texto, x, y, w, h}] en px CSS.
   */
  async visiblesConTexto() {
    const medir = () => this.page.evaluate(SCRIPT_VISIBLES)
    const a = await this.enPaginaQuieta(medir)
    await espera(220)
    const b = await this.enPaginaQuieta(medir)
    const quietos = new Map(b.map((e) => [`${e.i}`, e]))
    return a.filter((e) => { const o = quietos.get(`${e.i}`); return o && Math.abs(o.x - e.x) < 3 && Math.abs(o.y - e.y) < 3 }).map(({ i, ...e }) => e)
  }

  /** Lleva solo el cursor dibujado (sin el ratón real: no abre menús ni cambia la página) a x, y. */
  async apuntar(x, y, ms = this.duracionMovimiento(x, y)) {
    await this.asegurarCursor().catch(() => {})
    await this.page.evaluate(({ x, y, ms }) => window.__tramaCursor.poner(x, y, ms), { x, y, ms })
    this.cursor = { x, y }
    await espera(ms)
  }

  async ponerZoom(destino, nivel) {
    const z = Math.max(1.15, Math.min(2.6, nivel))
    await this.page.evaluate(({ x, y, z }) => {
      const b = document.body
      b.style.transition = 'transform .9s cubic-bezier(.45,.05,.25,1)'
      b.style.transformOrigin = `${x + scrollX}px ${y + scrollY}px`
      b.style.transform = `scale(${z})`
    }, { x: destino.x, y: destino.y, z })
    this.zoom = { z, x: destino.x, y: destino.y }
    await espera(950)
  }

  async quitarZoom() {
    if (!this.zoom) return
    await this.page.evaluate(() => { document.body.style.transform = 'none' })
    this.zoom = null
    await espera(950)
  }

  /** Si un clic acaba de cambiar de página, espera a que la nueva cargue y vuelve a intentar. */
  async enPaginaQuieta(fn) {
    for (let intento = 0; ; intento++) {
      try { return await fn() } catch (e) {
        if (intento >= 4 || !/Execution context was destroyed|navigation|Target closed|frame was detached/i.test(String(e.message))) throw e
        await this.page.waitForLoadState('domcontentloaded', { timeout: 10000 }).catch(() => {})
        await espera(300)
      }
    }
  }

  async elementos() {
    return this.enPaginaQuieta(() => this.page.evaluate(SCRIPT_ELEMENTOS))
  }

  /** Captura a escala CSS (1920×1080 o 432×768): basta para que la IA lea la página y cuesta poco. */
  async captura({ calidad = 62 } = {}) {
    return this.enPaginaQuieta(() => this.page.screenshot({ type: 'jpeg', quality: calidad, scale: 'css' }))
  }

  // ───────────── Grabación ─────────────

  async iniciarGrabacion(carpeta) {
    if (this.grabando) throw new Error('Ya hay una grabación en curso.')
    rmSync(carpeta, { recursive: true, force: true })
    mkdirSync(carpeta, { recursive: true })
    const { ancho, alto } = this.lienzo
    const parametros = { format: 'jpeg', quality: 90, maxWidth: ancho, maxHeight: alto, everyNthFrame: 1 }
    const estado = { carpeta, parametros, cuadros: [], t0: ahora(), n: 0 }
    estado.oyente = async ({ data, metadata, sessionId }) => {
      this.cdp?.send('Page.screencastFrameAck', { sessionId }).catch(() => {})
      const archivo = `c${String(++estado.n).padStart(6, '0')}.jpg`
      writeFileSync(join(carpeta, archivo), Buffer.from(data, 'base64'))
      estado.cuadros.push({ archivo, t: Number(metadata?.timestamp) || ahora() })
    }
    this.cdp.on('Page.screencastFrame', estado.oyente)
    this.grabando = estado
    await this.cdp.send('Page.startScreencast', parametros)
    await this.asegurarCursor().catch(() => {})
    estado.t0 = ahora()
    return estado.t0
  }

  async detenerGrabacion() {
    const estado = this.grabando
    if (!estado) return null
    await espera(120)
    await this.cdp?.send('Page.stopScreencast').catch(() => {})
    this.cdp?.off('Page.screencastFrame', estado.oyente)
    this.grabando = null
    estado.t1 = ahora()
    const registro = { t0: estado.t0, t1: estado.t1, ancho: this.lienzo.ancho, alto: this.lienzo.alto, cuadros: estado.cuadros }
    writeFileSync(join(estado.carpeta, 'cuadros.json'), JSON.stringify(registro))
    return registro
  }
}

/**
 * Convierte los cuadros del screencast (llegan solo cuando algo cambia) en un MP4 de 30 cps del largo exacto
 * [t0, t1]: cada cuadro dura hasta que llega el siguiente.
 */
export async function cuadrosAVideo(carpeta, salida, { ffmpeg = 'ffmpeg', fps = 30, crf = 17 } = {}) {
  const { t0, t1, ancho, alto, cuadros } = JSON.parse(readFileSync(join(carpeta, 'cuadros.json'), 'utf8'))
  const validos = cuadros.filter((c) => existsSync(join(carpeta, c.archivo)) && statSync(join(carpeta, c.archivo)).size > 0).sort((a, b) => a.t - b.t)
  if (!validos.length) throw new Error('La grabación no tiene cuadros: la ventana de Chrome no se pintó (¿minimizada?).')
  const lineas = ['ffconcat version 1.0']
  for (let i = 0; i < validos.length; i++) {
    const desde = i === 0 ? t0 : Math.max(t0, validos[i].t)
    const hasta = i + 1 < validos.length ? Math.max(desde, validos[i + 1].t) : t1
    const dur = Math.max(0, hasta - desde)
    if (dur <= 0 && i + 1 < validos.length) continue
    lineas.push(`file '${validos[i].archivo}'`, `duration ${Math.max(dur, 0.001).toFixed(4)}`)
  }
  lineas.push(`file '${validos.at(-1).archivo}'`)
  writeFileSync(join(carpeta, 'lista.ffconcat'), lineas.join('\n'))
  await correr(ffmpeg, ['-nostdin', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', join(carpeta, 'lista.ffconcat'),
    '-vf', `scale=${ancho}:${alto}:flags=lanczos:in_range=full:out_range=limited:force_original_aspect_ratio=decrease,pad=${ancho}:${alto}:(ow-iw)/2:(oh-ih)/2:color=white,fps=${fps},format=yuv420p`,
    '-t', (t1 - t0).toFixed(3), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', String(crf), '-an', salida])
  return { duracion: t1 - t0, cuadros: validos.length }
}

export function correr(bin, args, { signal } = {}) {
  return new Promise((resolve, reject) => {
    const hijo = spawn(bin, args, { stdio: ['ignore', 'pipe', 'pipe'], signal })
    let err = ''
    hijo.stderr.on('data', (d) => { err = (err + d).slice(-4000) })
    hijo.stdout.on('data', () => {})
    hijo.on('error', reject)
    hijo.on('close', (code) => code === 0 ? resolve() : reject(new Error(`${bin} salió con ${code}: ${err.trim().split('\n').slice(-3).join(' | ')}`)))
  })
}

export function limpiarCuadros(carpeta) {
  try { for (const f of readdirSync(carpeta)) if (/^c\d+\.jpg$/.test(f)) rmSync(join(carpeta, f), { force: true }) } catch {}
}
