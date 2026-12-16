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
