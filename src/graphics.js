export const presets = [
  { id: 'max', name: 'Max', ratio: 1.65, pixels: 4147200, detail: 'Full lighting and shadows' },
  { id: 'medium', name: 'Medium', ratio: 1.15, pixels: 1555200, detail: 'Softer backgrounds and lighter shadows' },
  { id: 'low', name: 'Low', ratio: 0.85, pixels: 720000, detail: 'Fewer effects and lower resolution' },
];
// Keep each preference independent. Changing one must leave URL
// overrides for the others out of local storage.
const qualityKey = 'awenimals.graphics';
const rayKey = 'awenimals.rayTracing';
const fpsKey = 'awenimals.fps';

function read(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function save(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Privacy settings can disable storage. Keep the session's selection.
  }
}

export function loadGraphics(requested) {
  // A shared link sets the initial preset without changing the device preference.
  const value = requested?.trim().toLowerCase();
  const override = value === 'best' ? presets[0] : presets.find((p) => p.id === value);
  if (override) return override;

  const id = read(qualityKey);
  return presets.find((p) => p.id === id) || presets[0];
}
export function saveGraphics(preset) {
  save(qualityKey, preset.id);
}
function loadSwitch(key, requested) {
  const value = requested?.trim().toLowerCase();
  if (value === 'on' || value === '1') return true;
  if (value === 'off' || value === '0') return false;
  return read(key) === 'on';
}
export function loadRayTracing(requested) {
  return loadSwitch(rayKey, requested);
}
export function saveRayTracing(enabled) {
  save(rayKey, enabled ? 'on' : 'off');
}
export function loadFps(requested) {
  return loadSwitch(fpsKey, requested);
}
export function saveFps(enabled) {
  save(fpsKey, enabled ? 'on' : 'off');
}

// Cap the backing buffer on 4K / high-DPI displays. UI and hit testing
// always stay at CSS resolution, independent of the 3D buffer.
export function resolution(preset, w, h, dpr) {
  // Scaling both axes by r costs w × h × r² pixels. Solving for r gives
  // the square root below. One scale for both axes preserves the aspect ratio.
  const ratio = Math.min(dpr || 1, preset.ratio, Math.sqrt(preset.pixels / (w * h)));
  return { width: Math.max(1, Math.floor(w * ratio)), height: Math.max(1, Math.floor(h * ratio)) };
}
