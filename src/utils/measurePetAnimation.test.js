// @vitest-environment node
import { readFile } from 'node:fs/promises';
import { expect, it } from 'vitest';
import { measurePetAnimation } from './measurePetAnimation';
import { repairClockModel } from './repairClockModel';

it('measures all four repaired Clock clips without oversized facial bounds', async () => {
  const file = await readFile('public/models/clock_tower_clerk.glb');
  const bytes = repairClockModel(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));
  const length = new DataView(bytes).getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 20, length)));
  for (const clip of json.animations) {
    const frames = await measurePetAnimation(bytes, clip.name);
    expect(frames).toHaveLength(9);
    for (const frame of frames) {
      expect(frame.radius).toBeGreaterThan(1);
      expect(frame.radius).toBeLessThan(3);
      expect(frame.target.y).toBeGreaterThan(0.3);
      expect(frame.target.y).toBeLessThan(0.7);
    }
  }
}, 30000);
