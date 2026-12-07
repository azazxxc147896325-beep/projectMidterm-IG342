import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Logger, NodeIO } from '@gltf-transform/core';
import { cloneDocument, prune } from '@gltf-transform/functions';

// Mesh-only bounds ignore skin matrices, which makes several animals tiny.
export function getVisibleBounds(scene) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  const transform = (point, matrix) => [0, 1, 2].map(axis => matrix[axis] * point[0]
    + matrix[4 + axis] * point[1] + matrix[8 + axis] * point[2] + matrix[12 + axis]);
  scene.traverse(node => {
    if (!node.getMesh()) return;
    const skin = node.getSkin();
    const matrices = skin?.listJoints().map((joint, index) => ({
      world: joint.getWorldMatrix(), inverse: skin.getInverseBindMatrices().getElement(index, []),
    }));
    for (const primitive of node.getMesh().listPrimitives()) {
      const positions = primitive.getAttribute('POSITION');
      const joints = primitive.getAttribute('JOINTS_0'), weights = primitive.getAttribute('WEIGHTS_0');
      for (let index = 0; index < positions.getCount(); index++) {
        const position = positions.getElement(index, []);
        let world;
        if (skin && joints && weights) {
          world = [0, 0, 0];
          const jointIndices = joints.getElement(index, []), influences = weights.getElement(index, []);
          for (let slot = 0; slot < influences.length; slot++) {
            if (!influences[slot]) continue;
            const matrix = matrices[jointIndices[slot]];
            const point = transform(transform(position, matrix.inverse), matrix.world);
            for (let axis = 0; axis < 3; axis++) world[axis] += point[axis] * influences[slot];
          }
        } else world = transform(position, node.getWorldMatrix());
        for (let axis = 0; axis < 3; axis++) { min[axis] = Math.min(min[axis], world[axis]); max[axis] = Math.max(max[axis], world[axis]); }
      }
    }
  });
  return { min, max };
}

export async function splitQuirkyOriginal(input, directory) {
  const io = new NodeIO();
  const source = await io.read(input);
  const nodes = source.getRoot().listNodes().find(node => node.getName() === 'RootNode').listChildren();
  const counts = {};
  const files = [];
  await mkdir(directory, { recursive: true });
  for (const [index, candidate] of nodes.entries()) {
    const meshes = [];
    candidate.traverse(node => { if (node.getMesh()) meshes.push(node); });
    if (meshes.length !== 1 || candidate.getName().startsWith('Text')) continue;
    const label = candidate.getName().startsWith('Rig') ? nodes[index + 1]?.getName() : candidate.getName();
    const species = label.split('_LOD1')[0].toLowerCase();
    const variant = counts[species] = (counts[species] || 0) + 1;
    const name = `${species}_${String(variant).padStart(2, '0')}`;
    const document = cloneDocument(source);
    document.setLogger(new Logger(Logger.Verbosity.WARN));
    const root = document.getRoot();
    const rig = root.listNodes().find(node => node.getName() === candidate.getName());
    const keep = new Set();
    rig.traverse(node => keep.add(node));
    for (let parent = rig.getParentNode(); parent; parent = parent.getParentNode()) keep.add(parent);
    for (const animation of root.listAnimations()) {
      for (const channel of animation.listChannels()) if (!keep.has(channel.getTargetNode())) channel.dispose();
      const used = new Set(animation.listChannels().map(channel => channel.getSampler()));
      for (const sampler of animation.listSamplers()) if (!used.has(sampler)) sampler.dispose();
      if (!animation.listChannels().length) animation.dispose();
    }
    for (const node of root.listNodes()) if (!keep.has(node)) node.dispose();
    await document.transform(prune());
    const scene = root.listScenes()[0];
    const { min, max } = getVisibleBounds(scene);
    const unit = 1 / (max[1] - min[1]);
    if (!Number.isFinite(unit) || unit <= 0) throw Error(`Invalid bounds: ${name}`);
    const centered = document.createNode('CenteredAnimal').setScale([unit, unit, unit])
      .setTranslation([-(min[0] + max[0]) / 2 * unit, -min[1] * unit, -(min[2] + max[2]) / 2 * unit]);
    for (const child of scene.listChildren()) centered.addChild(child);
    scene.addChild(centered);
    root.getAsset().extras = { ...root.getAsset().extras, title: `${species} - Original ${variant}`,
      modifications: 'Isolated and centered animal. Original animation keyframes, skeleton and morph targets retained.' };
    const path = join(directory, `${name}.glb`);
    await io.write(path, document);
    files.push({ name, species, sourceNode: candidate.getName(), path,
      type: root.listSkins().length ? 'skeletal' : 'morph',
      channels: root.listAnimations().reduce((sum, animation) => sum + animation.listChannels().length, 0) });
  }
  await writeFile(join(directory, 'manifest.json'), JSON.stringify(files.map(({ path: _path, ...entry }) => entry), null, 2));
  const extras = source.getRoot().getAsset().extras;
  await writeFile(join(directory, 'README.txt'), [extras.title, `Creator: ${extras.author}`,
    `Source: ${extras.source}`, `License: ${extras.license}`, '',
    'One original showcase animal per file. Each file is centered and normalized to height 1.',
    'Original skeletal and facial/morph animation keyframes are preserved, with no procedural Idle replacement.',
    'The source calls its timeline Scene; numbered variants retain separate original motions.',
    'Upload a GLB in QuoteMate. Use manifest.json to identify skeletal vs morph examples.',
    ...files.map(file => `${file.name}.glb: ${file.type}; ${file.channels ? 'Scene animation' : 'static (no original animation)'}`), '',
  ].join('\n'));
  return files;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const files = await splitQuirkyOriginal(resolve('public/models/quirky_series_-_free_animals_pack.glb'), resolve('artifacts/quirky-original'));
  console.log(`Exported ${files.length} individual animals; ${files.filter(file => file.channels).length} retain original animation.`);
}
