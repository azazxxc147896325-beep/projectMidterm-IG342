import { AnimationMixer, Box3, MeshBasicMaterial } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export async function measurePetAnimation(bytes, animation, aspect = 1) {
  // Geometry only: avoid downloading or decoding textures a second time.
  const material = new MeshBasicMaterial();
  const loader = new GLTFLoader().register(() => ({ name: 'pet-bounds', loadMaterial: () => Promise.resolve(material) }));
  const gltf = await loader.parseAsync(bytes, '');
  const mixer = new AnimationMixer(gltf.scene);
  const clip = gltf.animations.find(item => item.name === animation) || gltf.animations[0];
  if (clip) mixer.clipAction(clip).play();
  const frames = [];
  try {
    const samples = clip?.duration > 0 ? 8 : 0;
    for (let index = 0; index <= samples; index++) {
      const time = samples ? clip.duration * index / samples : 0;
      if (clip) mixer.setTime(time);
      gltf.scene.updateMatrixWorld(true);
      gltf.scene.traverse(node => { if (node.isSkinnedMesh) node.skeleton.update(); });
      const box = new Box3().setFromObject(gltf.scene, true);
      if (box.isEmpty()) throw Error('Empty model bounds');
      const size = box.max.clone().sub(box.min);
      const target = box.min.clone().add(box.max).multiplyScalar(0.5);
      const tilt = Math.PI / 18;
      const height = size.y * Math.cos(tilt) + size.z * Math.sin(tilt);
      const depth = size.z * Math.cos(tilt) + size.y * Math.sin(tilt);
      const radius = (Math.max(height, size.x / Math.max(aspect, 0.1)) / (2 * Math.tan(Math.PI / 12)) + depth / 2) * 1.1;
      frames.push({ time, radius, target: { x: target.x, y: target.y, z: target.z } });
    }
  } finally {
    mixer.stopAllAction(); mixer.uncacheRoot(gltf.scene);
    gltf.scene.traverse(node => { if (node.isMesh) node.geometry.dispose(); });
    material.dispose();
  }
  return frames;
}
