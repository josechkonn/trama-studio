import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { contarCookiesSesion } from '../resources/motor/creador/tiktok.mjs'

test('contarCookiesSesion counts TikTok session cookies with node:sqlite (no sqlite3 CLI, works on Windows)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'trama-cookies-'))
  try {
    const archivo = join(dir, 'Cookies')
    const db = new DatabaseSync(archivo)
    db.exec('create table cookies (host_key text, name text, expires_utc integer)')
    const meter = db.prepare('insert into cookies values (?, ?, ?)')
    meter.run('.tiktok.com', 'sessionid', 13400000000000000)
    meter.run('.tiktok.com', 'sid_tt', 13400000000000000)
    meter.run('.tiktok.com', 'sessionid_ss', 0)
    meter.run('.google.com', 'sessionid', 13400000000000000)
    meter.run('.tiktok.com', 'tt_csrf_token', 13400000000000000)
    db.close()
    assert.equal(contarCookiesSesion(archivo), 2)
    assert.equal(contarCookiesSesion(join(dir, 'no-existe')), 0)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
