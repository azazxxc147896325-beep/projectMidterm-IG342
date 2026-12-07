// This Sketchfab conversion kept facial shape positions in centimetres while
// converting the base mesh to metres. Rebuild deltas in the base mesh's units.
export function repairClockModel(bytes) {
  const view = new DataView(bytes);
  if (bytes.byteLength < 20 || view.getUint32(0, true) !== 0x46546c67) return bytes;
  const jsonLength = view.getUint32(12, true);
  const model = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 20, jsonLength)));
  if (!model.asset?.extras?.source?.includes('04fe27b7a935489ea6b75fe9e5dcf3bf')) return bytes;
  const binaryStart = 20 + jsonLength + 8;
  const result = bytes.slice(0);
  const binary = new DataView(result);
  const read = (accessor, vertex, axis) => {
    const buffer = model.bufferViews[accessor.bufferView];
    const offset = binaryStart + (buffer.byteOffset || 0) + (accessor.byteOffset || 0)
      + vertex * (buffer.byteStride || 12) + axis * 4;
    return { offset, value: view.getFloat32(offset, true) };
  };
  let changed = false;
  const repaired = new Set();
  for (const mesh of model.meshes || []) for (const primitive of mesh.primitives) {
    const base = model.accessors[primitive.attributes.POSITION];
    for (const target of primitive.targets || []) {
      if (target.POSITION === undefined || repaired.has(target.POSITION)) continue;
      const delta = model.accessors[target.POSITION];
      if (base.componentType !== 5126 || delta.componentType !== 5126 || base.sparse || delta.sparse
        || base.count !== delta.count || base.type !== 'VEC3' || delta.type !== 'VEC3') continue;
      // The known faulty conversion has 96m facial deltas on a 0.98m model.
      const extent = Math.max(...(base.max || []).map(Math.abs), ...(base.min || []).map(Math.abs));
      const deltaExtent = Math.max(...(delta.max || []).map(Math.abs), ...(delta.min || []).map(Math.abs));
      if (!(extent > 0 && deltaExtent > extent * 50)) continue;
      const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
      for (let vertex = 0; vertex < base.count; vertex++) for (let axis = 0; axis < 3; axis++) {
        const position = read(base, vertex, axis).value;
        const entry = read(delta, vertex, axis);
        const value = Math.fround((entry.value + position) / 100 - position);
        binary.setFloat32(entry.offset, value, true);
        min[axis] = Math.min(min[axis], value); max[axis] = Math.max(max[axis], value);
      }
      delta.min = min; delta.max = max; repaired.add(target.POSITION); changed = true;
    }
  }
  if (!changed) return bytes;
  const json = new TextEncoder().encode(JSON.stringify(model));
  const paddedLength = Math.ceil(json.length / 4) * 4;
  const output = new Uint8Array(20 + paddedLength + bytes.byteLength - (20 + jsonLength));
  output.set(new Uint8Array(bytes, 0, 20));
  output.fill(32, 20, 20 + paddedLength); output.set(json, 20);
  output.set(new Uint8Array(result, 20 + jsonLength), 20 + paddedLength);
  const header = new DataView(output.buffer);
  header.setUint32(8, output.length, true); header.setUint32(12, paddedLength, true);
  return output.buffer;
}
