// A coarse pointer also covers tablets. Only phone-sized screens need to turn.
// Check the physical CSS screen as well for phones paired with a mouse.
export function screenMode(width, height, coarse, points, screen) {
  // A narrow tablet window cannot necessarily be widened by rotating the device.
  const shortSide = Math.min(screen?.width, screen?.height);
  const compact = (shortSide > 0 ? shortSide : Math.min(width, height)) <= 600;
  const touch = coarse || (points > 0 && compact);
  const phone = touch && compact;
  return { touch, phone, rotate: phone && height > width };
}

// Safari can still start a page gesture across two separate buttons. The
// controls use pointer capture, so cancelling zoom must not cancel their events.
export function preventPlayZoom(doc = document) {
  const hud = doc.getElementById('hud');
  const overlay = doc.getElementById('overlay');
  const pad = doc.getElementById('touch');
  const pause = doc.getElementById('pause');
  const playing = () =>
    doc.documentElement.classList.contains('touch') && !hud.hidden && !hud.inert && overlay.hidden;
  // Capture sees both fingers even when they land on different controls.
  // A passive listener would tell the browser it can ignore preventDefault().
  const options = { capture: true, passive: false };
  const stopZoom = (event) => {
    if (event.cancelable && playing()) event.preventDefault();
  };
  const pinch = (event) => {
    // Keep native clicks on pause and practice controls while the other
    // thumb is on the stick. A subsequent pinch is still blocked on move.
    if (event.type === 'touchstart' &&
        (pause.contains(event.target) || event.target?.closest?.('#training button'))) return;
    if (event.touches.length > 1) stopZoom(event);
  };
  doc.addEventListener('touchstart', pinch, options);
  doc.addEventListener('touchmove', pinch, options);
  doc.addEventListener('gesturestart', stopZoom, options);
  doc.addEventListener('gesturechange', stopZoom, options);

  // Only the pointer-driven pad needs the older double-tap fallback. Leave
  // menus, pause, guide scrolling and browser keyboard shortcuts alone.
  let lastTap = -Infinity;
  pad.addEventListener(
    'touchend',
    (event) => {
      if (event.timeStamp - lastTap < 350) stopZoom(event);
      lastTap = event.timeStamp;
    },
    options,
  );
  pad.addEventListener('dblclick', stopZoom, options);
}

// Layout viewport follows the CSS media queries. On iOS innerWidth can
// retain the old dimensions until after the last orientation event.
export function viewport(win = window) {
  const root = win.document.documentElement;
  const visual = win.visualViewport;
  const width = root.clientWidth || win.innerWidth || visual?.width;
  const height = root.clientHeight || win.innerHeight || visual?.height;
  return { width: Math.max(1, width), height: Math.max(1, height) };
}

// One rotation can fire several signals. Share a single layout read on the
// next frame, then check twice after the last signal. The caller remeasures
// the viewport each time, so a delayed check cannot restore an old size.
export function watchViewport(sync, win = window) {
  let scheduled, early, late;
  const changed = () => {
    if (!scheduled) scheduled = win.requestAnimationFrame(() => {
      scheduled = 0;
      sync();
    });
    // Safari and embedded browsers can report old dimensions for a few frames.
    win.clearTimeout(early);
    win.clearTimeout(late);
    early = win.setTimeout(sync, 160);
    late = win.setTimeout(sync, 650);
  };
  for (const event of ['resize', 'orientationchange', 'pageshow', 'focus'])
    win.addEventListener(event, changed);
  win.visualViewport?.addEventListener('resize', changed);
  win.screen?.orientation?.addEventListener?.('change', changed);
  win.matchMedia('(orientation: landscape)').addEventListener('change', changed);
  win.document.addEventListener('visibilitychange', changed);
}

// For rotation lock the browser still evaluates media queries and viewport
// units in portrait. Rotate those axes too, but keep container units local.
export function sidewaysCSS(css) {
  // For example, landscape width / height ≥ 3 / 2 becomes portrait
  // width / height ≤ 2 / 3. Taking the reciprocal reverses the inequality.
  const inset = { left: 'top', top: 'right', right: 'bottom', bottom: 'left' };
  return css
    .replace(/@media[^{]+/g, (media) => media
      .replace(/(min|max)-aspect-ratio:\s*(\d+)\/(\d+)/g,
        (_, bound, x, y) => (bound === 'max' ? 'min' : 'max') + '-aspect-ratio: ' + y + '/' + x)
      .replace(/(max|min)-(height|width)\b/g,
        (_, bound, axis) => bound + '-' + (axis === 'width' ? 'height' : 'width'))
      .replace(/orientation:\s*(portrait|landscape)/g,
        (_, orientation) => 'orientation: ' + (orientation === 'portrait' ? 'landscape' : 'portrait')))
    .replace(/(\d)([sld]?v)(w|h)\b/g, (_, n, unit, axis) => n + unit + (axis === 'w' ? 'h' : 'w'))
    .replace(/safe-area-inset-(left|top|right|bottom)/g, (_, side) => 'safe-area-inset-' + inset[side]);
}
