export const presets = [
  { id: 'max', name: 'Max', ratio: 1.65, pixels: 4147200, detail: 'Full lighting and shadows' },
  { id: 'medium', name: 'Medium', ratio: 1.15, pixels: 1555200, detail: 'Softer backgrounds and lighter shadows' },
  { id: 'low', name: 'Low', ratio: 0.85, pixels: 720000, detail: 'Fewer effects and lower resolution' },
];
const key = 'awenimals.graphics';

export function loadGraphics(requested) {
  // A shared link sets the initial preset without changing the device preference.
  const value = requested?.trim().toLowerCase();
  const override = value === 'best' ? presets[0] : presets.find((p) => p.id === value);
  if (override) return override;

  try {
    const id = localStorage.getItem(key);
    return presets.find((p) => p.id === id) || presets[0];
  } catch {
    return presets[0];
  }
}
export function saveGraphics(preset) {
  try {
    localStorage.setItem(key, preset.id);
  } catch {
    // Privacy settings can disable storage. Keep the session's selection.
  }
}

// Cap the backing buffer on 4K / high-DPI displays. UI and hit testing
// always stay at CSS resolution, independent of the 3D buffer.
export function resolution(preset, w, h, dpr) {
  // Scaling both axes by r costs w × h × r² pixels. Solving for r gives
  // the square root below. One scale for both axes preserves the aspect ratio.
  const ratio = Math.min(dpr || 1, preset.ratio, Math.sqrt(preset.pixels / (w * h)));
  return { width: Math.max(1, Math.floor(w * ratio)), height: Math.max(1, Math.floor(h * ratio)) };
}
