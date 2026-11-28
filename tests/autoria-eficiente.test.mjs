import assert from 'node:assert/strict';
import {test} from 'node:test';
import fs from 'node:fs/promises';
import os from 'node:os';
import {join} from 'node:path';
import {runAcpSession, catalogoAntigravity} from '../resources/motor/acp-engine.mjs';
import {firmaRender, leerCache, guardarCache} from '../resources/motor/dinamismo.mjs';
import {crearRunAutoria, PEDIR_INSTRUCCIONES} from '../resources/motor/sesion-autoria.mjs';

// Agente ACP mínimo: cada session/prompt responde «turno N pid P» para comprobar que la sesión sigue viva.
const FAKE_ACP = `#!/usr/bin/env node
let n=0,buf='';
const send=m=>process.stdout.write(JSON.stringify(m)+'\\n');
process.stdin.on('data',d=>{buf+=d;let i;while((i=buf.indexOf('\\n'))>=0){const l=buf.slice(0,i);buf=buf.slice(i+1);if(!l.trim())continue;const m=JSON.parse(l);
 if(m.id===undefined)continue;
 if(m.method==='session/new')send({jsonrpc:'2.0',id:m.id,result:{sessionId:'s1',configOptions:[]}});
 else if(m.method==='session/load'){if(m.params.sessionId!=='guardada')send({jsonrpc:'2.0',id:m.id,error:{code:-32002,message:'no existe'}});else{send({jsonrpc:'2.0',method:'session/update',params:{sessionId:'guardada',update:{sessionUpdate:'agent_message_chunk',content:{type:'text',text:'HISTORIAL'}}}});send({jsonrpc:'2.0',id:m.id,result:{configOptions:[]}});}}
 else if(m.method==='session/prompt'){n++;const sid=m.params.sessionId;const recibido=m.params.prompt[0].text.slice(0,12);send({jsonrpc:'2.0',method:'session/update',params:{sessionId:sid,update:{sessionUpdate:'agent_message_chunk',content:{type:'text',text:'turno '+n+' pid '+process.pid+' '+sid+' <'+recibido+'> img '+(m.params.prompt.length-1)}}}});send({jsonrpc:'2.0',id:m.id,result:{stopReason:'end_turn'}});}
 else send({jsonrpc:'2.0',id:m.id,result:{}});}});
`;

async function fakeBinary() {
  const dir = await fs.mkdtemp(join(os.tmpdir(), 'trama-fake-acp-'));
  const bin = join(dir, 'agy');
  await fs.writeFile(bin, FAKE_ACP, {mode: 0o755});
  return {dir, bin};
}

test('keepOpen reuses the same agent session across review rounds', { skip: process.platform === 'win32' && 'the fake agent is a #!/usr/bin/env node script, which Windows cannot spawn' }, async () => {
  const {dir, bin} = await fakeBinary();
  try {
    const first = await runAcpSession({cwd: dir, binary: bin, userPrompt: 'construye', keepOpen: true});
    const pid = first.chatText.match(/pid (\d+)/)[1];
    assert.match(first.chatText, /^turno 1 /);
    const second = await first.continuar({userPrompt: 'ronda 1'});
    assert.match(second.chatText, new RegExp(`^turno 2 pid ${pid} s1 <ronda 1>`));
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

test('a saved conversation is reloaded and only receives what is missing', { skip: process.platform === 'win32' && 'the fake agent is a #!/usr/bin/env node script, which Windows cannot spawn' }, async () => {
  const {dir, bin} = await fakeBinary();
  try {
    const img = join(dir, 'f.png');
    await fs.writeFile(img, 'x');
    const r = await runAcpSession({cwd: dir, binary: bin, userPrompt: 'PROMPT COMPLETO', images: [img], reanudar: {sessionId: 'guardada', texto: 'continua ya', imagenes: []}});
    assert.equal(r.reanudada, true);
    assert.equal(r.sessionId, 'guardada');
    assert.equal(r.chatText, `turno 1 pid ${r.chatText.match(/pid (\d+)/)[1]} guardada <continua ya> img 0`); // el historial reproducido no se mezcla
    const nueva = await runAcpSession({cwd: dir, binary: bin, userPrompt: 'PROMPT COMPLETO', reanudar: {sessionId: 'perdida', texto: 'continua ya'}});
    assert.equal(nueva.reanudada, undefined);
    assert.match(nueva.chatText, /s1 <PROMPT COMPL>/);
  } finally { await fs.rm(dir, {recursive: true, force: true}); }
});

test('a cut step resumes in the same conversation without repeating its instructions', async () => {
  const dir = await fs.mkdtemp(join(os.tmpdir(), 'trama-sesion-'));
  try {
    const llamadas = [];
    const ejecutar = ({prompt, reanudar, onSession}) => {
      llamadas.push({prompt, reanudar});
      onSession('sesion-1');
      if (llamadas.length === 2) throw new Error('Turno cancelado por el usuario'); // corte en la ronda 1
      return {sessionId: 'sesion-1', chatText: 'ok'};
    };
    const primera = crearRunAutoria({dir, firma: 'f1', ejecutar});
    await primera.run({prompt: 'CONSTRUYE', etapa: 'construccion', model: 'm'});
    assert.equal(llamadas[0].reanudar, null);
    await assert.rejects(() => primera.run({prompt: 'EVALUA', images: ['a.png'], etapa: 'ronda-1', model: 'm'}), /cancelado/);

    // Reintento (otro proceso): misma sesión, solo «continúa», sin reenviar instrucciones ni imágenes.
    const segunda = crearRunAutoria({dir, firma: 'f1', ejecutar});
    await segunda.run({prompt: 'EVALUA', images: ['a.png'], etapa: 'ronda-1', model: 'm'});
    assert.equal(llamadas[2].reanudar.sessionId, 'sesion-1');
    assert.match(llamadas[2].reanudar.texto, /se cortó/);
    assert.deepEqual(llamadas[2].reanudar.imagenes, []);
    // Paso nuevo tras uno terminado: misma sesión, con su propia instrucción.
    await crearRunAutoria({dir, firma: 'f1', ejecutar}).run({prompt: 'RONDA 2', images: ['b.png'], etapa: 'ronda-2', model: 'm'});
    assert.equal(llamadas[3].reanudar.texto, 'RONDA 2');
    assert.deepEqual(llamadas[3].reanudar.imagenes, ['b.png']);
    // Otro guion u otro modelo: conversación nueva.
    await crearRunAutoria({dir, firma: 'f2', ejecutar}).run({prompt: 'X', etapa: 'ronda-2', model: 'm'});
    assert.equal(llamadas[4].reanudar, null);
  } finally { await fs.rm(dir, {recursive: true, force: true}); }
});

test('if the reloaded agent lost the cut instruction it gets it in full', async () => {
  const dir = await fs.mkdtemp(join(os.tmpdir(), 'trama-sesion-'));
  try {
    await fs.mkdir(join(dir, 'visual-audit'), {recursive: true});
    await fs.writeFile(join(dir, 'visual-audit', 'sesion-ia.json'), JSON.stringify({firma: 'f', sessionId: 's', model: 'm', etapa: 'ronda-1', terminado: false}));
    let continuado = null;
    const ejecutar = () => ({sessionId: 's', reanudada: true, chatText: PEDIR_INSTRUCCIONES, continuar: async p => { continuado = p; return {chatText: 'VISUAL_QA: RETRY'}; }, cerrar() {}});
    const r = await crearRunAutoria({dir, firma: 'f', ejecutar}).run({prompt: 'EVALUA', images: ['a.png'], etapa: 'ronda-1', model: 'm'});
    assert.deepEqual(continuado, {userPrompt: 'EVALUA', images: ['a.png']});
    assert.equal(r.chatText, 'VISUAL_QA: RETRY');
  } finally { await fs.rm(dir, {recursive: true, force: true}); }
});

test('catalogoAntigravity extracts plan models and efforts dynamically (including Hydrogen and xhigh)', () => {
  const cat = catalogoAntigravity({
    configOptions: [{
      id: 'model', category: 'model', currentValue: 'gemini-3.8-flash',
      options: [
        { value: 'gemini-4-argon', name: 'Gemini 4 Argon' },
        { value: 'gemini-4-hydrogen', name: 'Gemini 4 Hydrogen' },
        { value: 'gpt-oss-120b-medium', name: 'GPT-OSS 120B (Medium)' }
      ]
    }],
    models: {
      availableModels: [
        { modelId: 'gemini-4-argon-medium', name: 'Gemini 4 Argon (Medium)' },
        { modelId: 'gemini-4-argon-high', name: 'Gemini 4 Argon (High)' },
        { modelId: 'gemini-4-argon-low', name: 'Gemini 4 Argon (Low)' },
        { modelId: 'gemini-4-hydrogen-high', name: 'Gemini 4 Hydrogen (High)' },
        { modelId: 'gemini-4-hydrogen-xhigh', name: 'Gemini 4 Hydrogen (XHigh)' },
        { modelId: 'gemini-4-hydrogen-medium', name: 'Gemini 4 Hydrogen (Medium)' },
        { modelId: 'gemini-4-hydrogen-low', name: 'Gemini 4 Hydrogen (Low)' },
        { modelId: 'gpt-oss-120b-medium', name: 'GPT-OSS 120B (Medium)' }
      ]
    },
    _meta: { antigravity: { tier: { id: 'g1-pro-tier', name: 'Google AI Pro' } } }
  });
  assert.equal(cat.tier.name, 'Google AI Pro');
  const hydrogen = cat.models.find(m => m.id === 'gemini-4-hydrogen');
  assert.ok(hydrogen);
  assert.equal(hydrogen.defaultEffort, 'high');
  assert.deepEqual(hydrogen.efforts.map(e => e.id), ['low', 'medium', 'high', 'xhigh']);
  const oss = cat.models.find(m => m.id === 'gpt-oss-120b');
  assert.equal(oss.name, 'GPT-OSS 120B');
  assert.deepEqual(oss.efforts.map(e => e.id), ['medium']);
});
