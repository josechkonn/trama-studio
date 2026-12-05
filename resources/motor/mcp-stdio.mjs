// Minimal stdio JSON-RPC server for the studio's own MCPs: `manejador` exposes `tools` and `call(name, args)`.
import { createInterface } from 'node:readline';

const responder = (id, result) => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, result }) + '\n');
const fallar = (id, code, message) => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, error: { code, message } }) + '\n');

export function servirMcp({ nombre, manejador, version = '1.0.0' }) {
  let cola = Promise.resolve();
  createInterface({ input: process.stdin }).on('line', (linea) => {
    cola = cola.then(async () => {
      let m;
      try { m = JSON.parse(linea); } catch { return; }
      if (m.id === undefined) return;
      try {
        if (m.method === 'initialize') return responder(m.id, { protocolVersion: m.params?.protocolVersion || '2024-11-05', capabilities: { tools: {} }, serverInfo: { name: nombre, version } });
        if (m.method === 'ping') return responder(m.id, {});
        if (m.method === 'tools/list') return responder(m.id, { tools: manejador.tools });
        if (m.method === 'tools/call') {
          try {
            const texto = await manejador.call(m.params?.name, m.params?.arguments || {});
            return responder(m.id, { content: [{ type: 'text', text: texto }] });
          } catch (e) {
            return responder(m.id, { content: [{ type: 'text', text: `Error: ${e.message}` }], isError: true });
          }
        }
        fallar(m.id, -32601, `Método no soportado: ${m.method}`);
      } catch (e) {
        fallar(m.id, -32603, e.message);
      }
    });
  });
}
