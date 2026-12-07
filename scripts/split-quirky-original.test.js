// @vitest-environment node
import { mkdtemp, rm } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { NodeIO } from '@gltf-transform/core';
import { expect, it } from 'vitest';
import { getVisibleBounds, splitQuirkyOriginal } from './split-quirky-original.mjs';

it('isolates every original animal and preserves exact animation keyframes', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'quotemate-original-'));
  if (dirname(resolve(directory)) !== resolve(tmpdir())) throw Error('Unexpected cleanup path');
  try {
    const input = 'public/models/quirky_series_-_free_animals_pack.glb';
    const io = new NodeIO();
    const original = await io.read(input);
    const channels = original.getRoot().listAnimations()[0].listChannels();
    const files = await splitQuirkyOriginal(input, directory);
    expect(files).toHaveLength(47);
    expect(new Set(files.map(file => file.species)).size).toBe(8);
    expect(files.filter(file => file.channels)).toHaveLength(46);
    let retained = 0;
    for (const file of files) {
      const root = (await io.read(file.path)).getRoot();
      expect(root.listMeshes()).toHaveLength(1);
      const bounds = getVisibleBounds(root.listScenes()[0]);
      expect(bounds.max[1] - bounds.min[1]).toBeCloseTo(1, 4);
      expect(bounds.max[0] + bounds.min[0]).toBeCloseTo(0, 4);
      expect(bounds.max[2] + bounds.min[2]).toBeCloseTo(0, 4);
      for (const animation of root.listAnimations()) for (const channel of animation.listChannels()) {
        const source = channels.find(item => item.getTargetNode().getName() === channel.getTargetNode().getName()
          && item.getTargetPath() === channel.getTargetPath());
        expect(source).toBeDefined();
        expect(channel.getSampler().getInput().getArray()).toEqual(source.getSampler().getInput().getArray());
        expect(channel.getSampler().getOutput().getArray()).toEqual(source.getSampler().getOutput().getArray());
        retained++;
      }
    }
    expect(retained).toBe(channels.length);
  } finally { await rm(directory, { recursive: true, force: true }); }
}, 30000);
