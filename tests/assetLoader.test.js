import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { modelData } from '../src/assetLoader.js';

const glb = readFileSync(new URL('../models/emmy.glb', import.meta.url));
const packed = gzipSync(glb);
const offline = { models: { emmy: packed.toString('base64') } };
const web = { modelURLs: { emmy: 'models/emmy.a1b2.bin' } };

function override(t, object, name, value) {
  const before = Object.getOwnPropertyDescriptor(object, name);
  Object.defineProperty(object, name, { configurable: true, value });
  t.after(() => {
    if (before) Object.defineProperty(object, name, before);
    else delete object[name];
  });
}

function check(arrayBuffer) {
  assert.ok(arrayBuffer instanceof ArrayBuffer);
  assert.deepEqual(Buffer.from(arrayBuffer), glb);
}

test('the self-contained build needs no network or native gzip/base64 extensions', async (t) => {
  override(t, globalThis, 'fetch', () => assert.fail('unexpected download'));
  check(await modelData(offline, 'emmy'));
  override(t, Uint8Array, 'fromBase64', undefined);
  override(t, globalThis, 'DecompressionStream', undefined);
  check(await modelData(offline, 'emmy'));
});

test('the web build handles gzip and a host that already decoded it', async (t) => {
  const bodies = [packed, glb];
  override(t, globalThis, 'fetch', async (url) => {
    assert.equal(url, web.modelURLs.emmy);
    return new Response(bodies.shift());
  });
  check(await modelData(web, 'emmy'));
  check(await modelData(web, 'emmy'));
  assert.equal(bodies.length, 0);
});

test('native gzip errors use the same downloaded bytes for the fallback', async (t) => {
  let requests = 0;
  override(t, globalThis, 'fetch', async () => {
    requests++;
    return new Response(packed);
  });
  override(t, globalThis, 'DecompressionStream', class {
    constructor() { throw new Error('Unsupported format'); }
  });
  check(await modelData(web, 'emmy'));
  assert.equal(requests, 1);
});

test('an asynchronous stream error also recovers the original GLB', async (t) => {
  override(t, globalThis, 'DecompressionStream', class extends TransformStream {
    constructor() {
      super({ transform() { throw new Error('Extra bytes past the end'); } });
    }
  });
  check(await modelData(offline, 'emmy'));
});

test('missing models, HTTP errors, HTML responses and truncated models fail before GLTF parsing', async (t) => {
  const responses = [new Response(null, { status: 404 }), new Response('<html>Page not found</html>'),
    new Response(glb.subarray(0, 128)), new Response(gzipSync(glb.subarray(0, 128)))];
  override(t, globalThis, 'fetch', async () => responses.shift());
  await assert.rejects(modelData(web, 'micky'), /No model for micky/);
  await assert.rejects(modelData(web, 'emmy'), /emmy.*404/);
  for (let i = 0; i < 3; i++) await assert.rejects(modelData(web, 'emmy'), /GLB.*emmy/);
});

test('a stalled response body is aborted without leaving the match on the loading screen', async (t) => {
  let expire;
  override(t, globalThis, 'setTimeout', (fn) => { expire = fn; });
  override(t, globalThis, 'fetch', async (_url, { signal }) => ({
    ok: true,
    arrayBuffer: () => new Promise((_, reject) => {
      signal.addEventListener('abort', reject);
      expire();
    }),
  }));
  await assert.rejects(modelData(web, 'emmy'), /Timed out.*emmy/);
});

test('a cut-off gzip footer is rejected without allocating from its damaged size field', async (t) => {
  override(t, globalThis, 'DecompressionStream', undefined);
  override(t, globalThis, 'fetch', async () => new Response(packed.subarray(0, -4)));
  await assert.rejects(modelData(web, 'emmy'), /gzip.*emmy/);
});
