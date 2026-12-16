import { Gunzip } from 'three/addons/libs/fflate.module.js';

// The offline build stores base64. Avoid a multi-megabyte array of individual
// character strings on browsers without the native typed-array decoder.
function embedded(text) {
  if (typeof Uint8Array.fromBase64 === 'function') return Uint8Array.fromBase64(text);
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

// The fetch promise resolves when the headers arrive. Keep the timeout
// active through arrayBuffer() so a stalled body also releases the match loader.
async function download(url, id) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 35000);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) throw new Error(`Failed to load ${id} model (HTTP ${response.status})`);
    return new Uint8Array(await response.arrayBuffer());
  } catch (error) {
    if (controller.signal.aborted) throw new Error(`Timed out loading ${id} model`);
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

function checkGLB(bytes, id) {
  // GLB starts with the ASCII signature "glTF" followed by the version
  // and total byte length, each a little-endian 32-bit word. The first
  // chunk header needs eight more bytes beyond these twelve.
  const header = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length < 20 || header.getUint32(0, true) !== 0x46546c67 ||
      header.getUint32(4, true) !== 2 || header.getUint32(8, true) !== bytes.length) {
    throw new Error(`Invalid or incomplete GLB for ${id}`);
  }
  // A typed array can be a window into a larger allocation. The loader takes
  // a whole ArrayBuffer, so copy only when that window excludes other bytes.
  return bytes.byteLength === bytes.buffer.byteLength ? bytes.buffer : bytes.slice().buffer;
}

// Both build targets return the same uncompressed GLB bytes. World.start
// can share one download between identical opponents, then parse it twice
// so animating one skeleton leaves the other fighter alone.
export async function modelData(files, id) {
  const packed = files.models?.[id];
  const url = files.modelURLs?.[id];
  if (!packed && !url) throw new Error(`No model for ${id}`);
  const bytes = packed ? embedded(packed) : await download(url, id);
  // A host serving Content-Encoding: gzip may have already decoded the file.
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return checkGLB(bytes, id);

  if (typeof DecompressionStream === 'function') {
    let timer;
    try {
      const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
      const decoded = await Promise.race([
        new Response(stream).arrayBuffer(),
        new Promise((_, reject) => { timer = setTimeout(reject, 3000); }),
      ]);
      return checkGLB(new Uint8Array(decoded), id);
    } catch {
      // Early Safari releases can reject a valid gzip stream. Keep the
      // original bytes for the offline decoder, with no second download.
    } finally {
      clearTimeout(timer);
    }
  }
  // gunzipSync allocates from the last four bytes, which could request
  // gigabytes if a download was cut short. Decode first, then check size.
  if (bytes.length < 18) throw new Error(`Incomplete gzip for ${id}`);
  let decoded;
  new Gunzip(chunk => { decoded = chunk; }).push(bytes, true);
  const size = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(bytes.length - 4, true);
  if (decoded.length !== size) throw new Error(`Invalid gzip size for ${id}`);
  return checkGLB(decoded, id);
}
