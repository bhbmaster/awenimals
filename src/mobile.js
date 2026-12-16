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
  const options = { capture: true, passive: false };
  const stopZoom = (event) => {
    if (event.cancelable && playing()) event.preventDefault();
  };
  const pinch = (event) => {
    // Pause uses a native click, including when another finger is still down.
    if (event.type === 'touchstart' && pause.contains(event.target)) return;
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
