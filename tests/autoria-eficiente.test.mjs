import assert from 'node:assert/strict';
import {test} from 'node:test';
import fs from 'node:fs/promises';
import os from 'node:os';
import {join} from 'node:path';
import {runAcpSession} from '../resources/motor/acp-engine.mjs';
import {firmaRender, leerCache, guardarCache} from '../resources/motor/dinamismo.mjs';

// Agente ACP mínimo: cada session/prompt responde «turno N pid P» para comprobar que la sesión sigue viva.
const FAKE_ACP = `#!/usr/bin/env node
let n=0,buf='';
const send=m=>process.stdout.write(JSON.stringify(m)+'\\n');
process.stdin.on('data',d=>{buf+=d;let i;while((i=buf.indexOf('\\n'))>=0){const l=buf.slice(0,i);buf=buf.slice(i+1);if(!l.trim())continue;const m=JSON.parse(l);
 if(m.id===undefined)continue;
 if(m.method==='session/new')send({jsonrpc:'2.0',id:m.id,result:{sessionId:'s1',configOptions:[]}});
 else if(m.method==='session/prompt'){n++;send({jsonrpc:'2.0',method:'session/update',params:{sessionId:'s1',update:{sessionUpdate:'agent_message_chunk',content:{type:'text',text:'turno '+n+' pid '+process.pid}}}});send({jsonrpc:'2.0',id:m.id,result:{stopReason:'end_turn'}});}
 else send({jsonrpc:'2.0',id:m.id,result:{}});}});
`;

async function fakeBinary() {
  const dir = await fs.mkdtemp(join(os.tmpdir(), 'trama-fake-acp-'));
  const bin = join(dir, 'agy');
  await fs.writeFile(bin, FAKE_ACP, {mode: 0o755});
  return {dir, bin};
}

test('keepOpen reuses the same agent session across review rounds', async () => {
  const {dir, bin} = await fakeBinary();
  try {
    const first = await runAcpSession({cwd: dir, binary: bin, userPrompt: 'construye', keepOpen: true});
    const pid = first.chatText.match(/pid (\d+)/)[1];
    assert.match(first.chatText, /^turno 1 /);
    const second = await first.continuar({userPrompt: 'ronda 1'});
    assert.equal(second.chatText, `turno 2 pid ${pid}`);
    first.cerrar();
    await assert.rejects(() => first.continuar({userPrompt: 'ronda 2'}), e => e.code === 'SESION_CERRADA');
    const single = await runAcpSession({cwd: dir, binary: bin, userPrompt: 'chat'});
    assert.equal(single.continuar, undefined);
  } finally { await fs.rm(dir, {recursive: true, force: true}); }
});

test('a measurement is reused only for the same code, camera plan and parameters', async () => {
  const dir = await fs.mkdtemp(join(os.tmpdir(), 'trama-cache-'));
  try {
    await fs.mkdir(join(dir, 'src'), {recursive: true});
    await fs.writeFile(join(dir, 'src', 'Escenarios.tsx'), 'export const a=1;');
    await fs.writeFile(join(dir, 'camera-plan.json'), '{"a":{"moves":[]}}');
    const manifest = {scenes: [{id: 'a'}], fps: 30, updatedAt: '1', production: {status: 'preparing'}};
    const clave = await firmaRender(dir, manifest, {tipo: 'dinamismo', muestrasPorSeg: 4});
    assert.equal(clave, await firmaRender(dir, {...manifest, updatedAt: '2', production: {status: 'ready'}}, {tipo: 'dinamismo', muestrasPorSeg: 4}));
    assert.notEqual(clave, await firmaRender(dir, manifest, {tipo: 'dinamismo', muestrasPorSeg: 8}));
    await guardarCache(dir, 'dinamismo', clave, dir, {passed: true});
    assert.deepEqual((await leerCache(dir, 'dinamismo', clave)).resultado, {passed: true});
    await fs.writeFile(join(dir, 'camera-plan.json'), '{"a":{"moves":[{"type":"whip"}]}}');
    const nueva = await firmaRender(dir, manifest, {tipo: 'dinamismo', muestrasPorSeg: 4});
    assert.notEqual(nueva, clave);
    assert.equal(await leerCache(dir, 'dinamismo', nueva), null);
  } finally { await fs.rm(dir, {recursive: true, force: true}); }
});
