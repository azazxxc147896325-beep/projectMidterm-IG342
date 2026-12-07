export function applyPetFraming(viewer, frames, time) {
  if (!frames.length) return;
  let index = frames.findIndex((frame) => frame.time >= time);
  if (index < 0) index = frames.length - 1;
  const next = frames[index];
  const previous = frames[Math.max(0, index - 1)];
  const blend = next.time > previous.time ? Math.max(0, Math.min(1, (time - previous.time) / (next.time - previous.time))) : 0;
  const interpolate = (a, b) => a + (b - a) * blend;
  viewer.cameraOrbit = `0deg 80deg ${interpolate(previous.radius, next.radius)}m`;
  viewer.cameraTarget = ['x', 'y', 'z'].map(axis => `${interpolate(previous.target[axis], next.target[axis])}m`).join(' ');
}

export async function fitPetAnimation(viewer, cancelled = () => false) {
  if (cancelled() || typeof viewer.getDimensions !== 'function' || typeof viewer.getBoundingBoxCenter !== 'function') return [];
  await viewer.updateComplete;
  if (cancelled()) return [];
  viewer.pause();
  let frames;
  try {
    const response = await fetch(viewer.src);
    if (!response.ok) throw Error('Cannot measure model');
    const bytes = await response.arrayBuffer();
    if (cancelled()) return [];
    const { measurePetAnimation } = await import('./measurePetAnimation');
    frames = await measurePetAnimation(bytes, viewer.animationName, (viewer.clientWidth || 1) / (viewer.clientHeight || 1));
  } catch {
    // Compressed formats without a geometry decoder retain a safe static fit.
    const size = viewer.getDimensions(), center = viewer.getBoundingBoxCenter();
    frames = [{ time: 0, radius: Math.hypot(size.x, size.y, size.z) / (2 * Math.sin(Math.PI / 12)) * 1.1,
      target: { x: center.x, y: center.y, z: center.z } }];
  }
  if (cancelled()) return [];
  viewer.fieldOfView = '30deg';
  viewer.minCameraOrbit = 'auto auto 0m';
  viewer.maxCameraOrbit = `auto auto ${Math.max(...frames.map(frame => frame.radius))}m`;
  applyPetFraming(viewer, frames, viewer.currentTime);
  await viewer.updateComplete;
  if (!cancelled()) viewer.jumpCameraToGoal();
  return frames;
}
