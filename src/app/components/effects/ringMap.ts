/** The picture that tells the lens of the agent pulse where to push. It is a ring, and it is made once. */

/** How far the picture reaches, where 1 is the front of the wave. */
export const MAP_REACH = 1.1;
/** One wave, as a share of the radius. */
const WAVELENGTH = 0.17;
/** How many waves follow the front. */
const WAVES = 2;
const MAP_SIZE = 384;

const smoothstep = (from: number, to: number, value: number) => {
  const x = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return x * x * (3 - 2 * x);
};

let ringMap: string | undefined;

/** Red and green hold the direction and size of the push, blue holds where the lens is. */
export function getRingMap(): string {
  if (ringMap) return ringMap;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = MAP_SIZE;
  const context = canvas.getContext('2d')!;
  const image = context.createImageData(MAP_SIZE, MAP_SIZE);
  for (let y = 0; y < MAP_SIZE; y += 1) {
    for (let x = 0; x < MAP_SIZE; x += 1) {
      const nx = ((x + 0.5) / MAP_SIZE * 2 - 1) * MAP_REACH;
      const ny = ((y + 0.5) / MAP_SIZE * 2 - 1) * MAP_REACH;
      const distance = Math.hypot(nx, ny) || 1e-6;
      const behind = (1 - distance) / WAVELENGTH;
      const envelope = smoothstep(-0.2, 0.3, behind) * Math.exp(-0.85 * Math.max(0, behind));
      const push = Math.sin(2 * Math.PI * behind) * envelope;
      const lens = smoothstep(-0.35, 0, behind) * (1 - smoothstep(WAVES / 2, WAVES, behind));
      const index = (y * MAP_SIZE + x) * 4;
      image.data[index] = Math.round(127.5 + 127.5 * push * (nx / distance));
      image.data[index + 1] = Math.round(127.5 + 127.5 * push * (ny / distance));
      image.data[index + 2] = Math.round(255 * lens);
      image.data[index + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);
  ringMap = canvas.toDataURL('image/png');
  return ringMap;
}
