import { mkdir, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Logger, NodeIO } from '@gltf-transform/core';
import { cloneDocument, getBounds, prune } from '@gltf-transform/functions';

const animals = [
  ['sparrow', 'Rig'], ['gecko', 'Rig.001'], ['herring', 'Rig.002'], ['taipan', 'Rig.003'],
  ['muskrat', 'Rig.004'], ['pudu', 'Rig.005'], ['colobus', 'Rig.006'], ['inkfish', 'Rig.007'],
];

export async function splitQuirkyAnimals(sourcePath, outputDirectory) {
  const io = new NodeIO();
  const source = await io.read(sourcePath);
  await mkdir(outputDirectory, { recursive: true });
  const results = [];
  for (const [name, rigName] of animals) {
    const document = cloneDocument(source);
    document.setLogger(new Logger(Logger.Verbosity.WARN));
    const root = document.getRoot();
    const rig = root.listNodes().find((node) => node.getName() === rigName);
    if (!rig) throw Error(`Animal rig not found: ${rigName}`);
    const keep = new Set();
    rig.traverse((node) => keep.add(node));
    for (let parent = rig.getParentNode(); parent; parent = parent.getParentNode()) keep.add(parent);
    root.listAnimations().forEach((animation) => animation.dispose());
    root.listNodes().filter((node) => !keep.has(node)).forEach((node) => node.dispose());
    await document.transform(prune());

    const scene = root.listScenes()[0];
    const { min, max } = getBounds(scene);
    const height = max[1] - min[1];
    if (!Number.isFinite(height) || height <= 0) throw Error(`Invalid animal bounds: ${name}`);
    const unit = 1 / height;
    const centered = document.createNode('CenteredAnimal')
      .setScale([unit, unit, unit])
      .setTranslation([-(min[0] + max[0]) / 2 * unit, -min[1] * unit, -(min[2] + max[2]) / 2 * unit]);
    for (const child of scene.listChildren()) centered.addChild(child);
    const idleRoot = document.createNode('IdleRoot').addChild(centered);
    scene.addChild(idleRoot);

    const buffer = root.listBuffers()[0];
    const times = Float32Array.from({ length: 9 }, (_, index) => index / 2);
    const rotations = [];
    const scales = [];
    for (let index = 0; index < times.length; index++) {
      const wave = index === 8 ? 0 : Math.sin(index / 8 * Math.PI * 2);
      const angle = wave * Math.PI / 240;
      rotations.push(0, Math.sin(angle / 2), 0, Math.cos(angle / 2));
      scales.push(1, 1 + wave * 0.008, 1);
    }
    const input = document.createAccessor('IdleTime', buffer).setType('SCALAR').setArray(times);
    const animation = document.createAnimation('Idle');
    for (const [path, type, values] of [['rotation', 'VEC4', rotations], ['scale', 'VEC3', scales]]) {
      const output = document.createAccessor(`Idle_${path}`, buffer).setType(type).setArray(new Float32Array(values));
      const sampler = document.createAnimationSampler().setInput(input).setOutput(output).setInterpolation('LINEAR');
      animation.addSampler(sampler);
      animation.addChannel(document.createAnimationChannel().setTargetNode(idleRoot).setTargetPath(path).setSampler(sampler));
    }
    root.getAsset().extras = { ...root.getAsset().extras,
      title: `${name[0].toUpperCase() + name.slice(1)} – Idle`,
      modifications: 'Isolated animal; centered and normalized; added 4-second gentle idle sway and breathing.',
    };
    await document.transform(prune());
    const path = join(outputDirectory, `${name}_idle.glb`);
    await io.write(path, document);
    results.push({ name, path });
  }
  const extras = source.getRoot().getAsset().extras || {};
  await writeFile(join(outputDirectory, 'CREDITS.txt'), [
    extras.title, `Creator: ${extras.author}`, `Source: ${extras.source}`, `License: ${extras.license}`,
    'Changes: one animal per file; centered/normalized; original showcase animation replaced with gentle Idle.',
    'Idle: 4-second seamless loop, 0.8% vertical breathing and 0.75-degree sway. This is procedural whole-body motion, not a new skeletal walk cycle.',
    'Original meshes, textures and rigs retained. Upload each GLB in QuoteMate and choose Idle.',
    ...results.map(({ name }) => `${name}_idle.glb`), '',
  ].join('\n'));
  return results;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const results = await splitQuirkyAnimals(
    resolve('public/models/quirky_series_-_free_animals_pack.glb'), resolve('artifacts/quirky-animals'),
  );
  console.log(`Exported ${results.length} animals to artifacts/quirky-animals`);
}
