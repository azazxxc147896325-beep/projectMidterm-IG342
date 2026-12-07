// @vitest-environment node
import { readFile } from 'node:fs/promises';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { expect, it } from 'vitest';
import { repairClockModel } from './repairClockModel';

it('repairs the original Clock facial deltas, preserves animation and is idempotent', async () => {
  const file = await readFile('public/models/clock_tower_clerk.glb');
  const bytes = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);
  const fixed = repairClockModel(bytes);
  expect(fixed).not.toBe(bytes);
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
  const before = await io.readBinary(new Uint8Array(bytes));
  const after = await io.readBinary(new Uint8Array(fixed));
  expect(after.getRoot().listAnimations().map(a => a.getName())).toEqual(before.getRoot().listAnimations().map(a => a.getName()));
  for (const mesh of after.getRoot().listMeshes()) for (const primitive of mesh.listPrimitives()) {
    for (const target of primitive.listTargets()) {
      expect(Math.max(...target.getAttribute('POSITION').getMax([]).map(Math.abs))).toBeLessThan(0.03);
    }
  }
  expect(repairClockModel(fixed)).toBe(fixed);
});

it('leaves other models untouched', async () => {
  const file = await readFile('public/models/bird_orange.glb');
  const bytes = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);
  expect(repairClockModel(bytes)).toBe(bytes);
});
