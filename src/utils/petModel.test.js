import { describe, expect, it } from "vitest";
import { MAX_PET_BYTES, inspectPetFile } from "./petModel";

function modelFile(json = {}, name = "pet.glb") {
  const text = JSON.stringify({ asset: { version: "2.0" }, meshes: [{}], ...json });
  const encoded = new TextEncoder().encode(text.padEnd(Math.ceil(text.length / 4) * 4));
  const bytes = new ArrayBuffer(20 + encoded.length);
  const view = new DataView(bytes);
  [0x46546c67, 2, bytes.byteLength, encoded.length, 0x4e4f534a].forEach((value, i) => view.setUint32(i * 4, value, true));
  new Uint8Array(bytes, 20).set(encoded);
  return { name, size: bytes.byteLength, arrayBuffer: async () => bytes };
}

describe("pet file validation", () => {
  it("keeps the embedded Sketchfab attribution and animation", async () => {
    const file = modelFile({
      asset: { version: "2.0", extras: { title: "My bird", author: "Artist (https://sketchfab.com/artist)", source: "https://sketchfab.com/3d-models/bird", license: "CC-BY-4.0 (https://creativecommons.org/licenses/by/4.0/)" } },
      animations: [{ name: "Idle" }, { name: "Run" }],
    });
    expect(await inspectPetFile(file)).toMatchObject({ name: "My bird", animation: "Idle", animations: ["Idle", "Run"], author: "Artist", authorUrl: "https://sketchfab.com/artist", license: "CC-BY-4.0", licenseUrl: "https://creativecommons.org/licenses/by/4.0/" });
  });

  it("rejects oversized files before reading them", async () => {
    await expect(inspectPetFile({ name: "large.glb", size: MAX_PET_BYTES + 1 })).rejects.toMatchObject({ code: "pet/too-large" });
  });

  it("rejects a different extension and corrupt GLB contents", async () => {
    await expect(inspectPetFile(modelFile({}, "model.fbx"))).rejects.toMatchObject({ code: "pet/invalid-file" });
    const file = modelFile();
    new DataView(await file.arrayBuffer()).setUint32(0, 0, true);
    await expect(inspectPetFile(file)).rejects.toMatchObject({ code: "pet/invalid-file" });
  });

  it("rejects models whose textures or buffers refer to external files", async () => {
    await expect(inspectPetFile(modelFile({ images: [{ uri: "texture.png" }] }))).rejects.toMatchObject({ code: "pet/external-files" });
    await expect(inspectPetFile(modelFile({ buffers: [{ uri: "https://example.com/data.bin" }] }))).rejects.toMatchObject({ code: "pet/external-files" });
  });

  it("uses a filename for original models and never accepts executable credit links", async () => {
    expect(await inspectPetFile(modelFile({ asset: { version: "2.0", extras: { source: "javascript:alert(1)" } } }, "MyBird.GLB"))).toMatchObject({ name: "MyBird", animation: "", sourceUrl: "", author: "" });
  });
});
