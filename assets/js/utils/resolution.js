

const ORIENTATION_LABELS = {
  landscape: 'Paisagem',
  portrait: 'Retrato',
  square: 'Quadrada',
};


export function deriveResolution(resolution) {
  if (!resolution) {
    return null;
  }

  const [width, height] = resolution.split('x').map(Number);

  if (!width || !height) {
    return null;
  }

  const gcd = (a, b) => (b === 0 ? a : gcd(b, a % b));
  const divisor = gcd(width, height);
  const orientation = width > height ? 'landscape' : height > width ? 'portrait' : 'square';

  return {
    orientation: ORIENTATION_LABELS[orientation],
    ratio: `${width / divisor}:${height / divisor}`,
  };
}
