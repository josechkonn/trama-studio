import test from 'node:test';
import assert from 'node:assert/strict';
import { runProcess, describirSalida } from '../resources/motor/medicion.mjs';

const nodo = (codigo) => [process.execPath, ['-e', codigo]];

test('a crash without a Python error reports the exit code, not the last library warning', async () => {
  const [bin, args] = nodo("process.stderr.write('onnxruntime cpuid_info warning: Unknown CPU vendor. cpuinfo_vendor value: 0\\n'); process.exit(3)");
  await assert.rejects(runProcess(bin, args, ''), (error) => {
    assert.doesNotMatch(error.message, /cpuid_info/);
    assert.match(error.message, /código 3/);
    return true;
  });
});

test('a Windows crash code is shown in hexadecimal, as Windows names it; a kill shows its signal', () => {
  assert.equal(describirSalida(3221225501, null), 'código 3221225501, 0xC000001D');
  assert.equal(describirSalida(-1073741819, null), 'código -1073741819, 0xC0000005');
  assert.equal(describirSalida(3, null), 'código 3');
  assert.equal(describirSalida(null, 'SIGKILL'), 'señal SIGKILL');
});

test('a Python error keeps its own last line as the message', async () => {
  const [bin, args] = nodo("process.stderr.write('Traceback...\\nValueError: La voz tiene que llegar en WAV\\n'); process.exit(1)");
  await assert.rejects(runProcess(bin, args, ''), { message: 'ValueError: La voz tiene que llegar en WAV' });
});

test('a process that dies without reading its input still reports its own error', async () => {
  const [bin, args] = nodo("process.stdin.destroy(); process.stderr.write('ValueError: sin memoria\\n'); process.exitCode = 1");
  await assert.rejects(runProcess(bin, args, 'x'.repeat(8e6)), { message: 'ValueError: sin memoria' });
});
