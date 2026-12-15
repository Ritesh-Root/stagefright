import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { installKeyInjector, ATTACH_CHANNEL, FACE_METRICS } from '../src/main/key-injector.js';

// Simulates the SDK's own attach listener, registered after ours, and records what it sees.
function sdkListener(ipcMain, seen) {
  ipcMain.on(ATTACH_CHANNEL, (event) => {
    event.ports[0].on('message', (msg) => seen.push(structuredClone(msg.data)));
  });
}

function attach(ipcMain, sender) {
  const port = new EventEmitter();
  ipcMain.emit(ATTACH_CHANNEL, { sender, ports: [port] });
  return port;
}

test('sets the key on configure before the SDK listener reads it', () => {
  const ipcMain = new EventEmitter();
  const wc = {};
  const seen = [];
  installKeyInjector(ipcMain, wc, () => 'test-key');
  sdkListener(ipcMain, seen);
  const port = attach(ipcMain, wc);
  port.emit('message', { data: { kind: 'configure', options: { apiKey: 'from-page', requestedMetrics: [15, 17] } } });
  port.emit('message', { data: { kind: 'start' } });
  assert.equal(seen[0].options.apiKey, 'test-key');
  assert.deepEqual(seen[0].options.requestedMetrics, [15, 17]);
  assert.deepEqual(seen[1], { kind: 'start' });
});

test('blocks insight requests before the SDK listener sees them', () => {
  const ipcMain = new EventEmitter();
  const wc = {};
  const seen = [];
  installKeyInjector(ipcMain, wc, () => 'test-key');
  sdkListener(ipcMain, seen);
  const port = attach(ipcMain, wc);
  port.emit('message', { data: { kind: 'requestInsight', text: 'anything' } });
  assert.equal(seen[0].kind, 'blocked:requestInsight');
  assert.equal(seen[0].text, undefined);
});

test('strips breathing and unavailable metrics and fills a missing list', () => {
  const ipcMain = new EventEmitter();
  const wc = {};
  const seen = [];
  installKeyInjector(ipcMain, wc, () => 'k');
  sdkListener(ipcMain, seen);
  const port = attach(ipcMain, wc);
  port.emit('message', { data: { kind: 'configure', options: { requestedMetrics: [0, 1, 2, 4, 12, 15, 'x'] } } });
  port.emit('message', { data: { kind: 'configure', options: {} } });
  assert.deepEqual(seen[0].options.requestedMetrics, [12, 15]);
  assert.deepEqual(seen[1].options.requestedMetrics, FACE_METRICS);
});

test('never lets SDK defaults apply: empty lists and missing options become face-only', () => {
  const ipcMain = new EventEmitter();
  const wc = {};
  const seen = [];
  installKeyInjector(ipcMain, wc, () => 'k');
  sdkListener(ipcMain, seen);
  const port = attach(ipcMain, wc);
  port.emit('message', { data: { kind: 'configure', options: { requestedMetrics: [0, 1, 2] } } });
  port.emit('message', { data: { kind: 'configure' } });
  port.emit('message', { data: { kind: 'configure', options: 'x' } });
  for (const m of seen) {
    assert.deepEqual(m.options.requestedMetrics, FACE_METRICS);
    assert.equal(m.options.apiKey, 'k');
  }
  assert.equal(seen.length, 3);
});

test('ignores other senders and stops after dispose', () => {
  const ipcMain = new EventEmitter();
  const wc = {};
  const seen = [];
  const dispose = installKeyInjector(ipcMain, wc, () => 'k');
  sdkListener(ipcMain, seen);
  attach(ipcMain, {}).emit('message', { data: { kind: 'configure', options: { apiKey: '' } } });
  dispose();
  attach(ipcMain, wc).emit('message', { data: { kind: 'configure', options: { apiKey: '' } } });
  assert.equal(seen[0].options.apiKey, '');
  assert.equal(seen[1].options.apiKey, '');
});
