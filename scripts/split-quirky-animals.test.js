// @vitest-environment node
import { mkdtemp, rm, stat } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { NodeIO } from "@gltf-transform/core";
import { describe, expect, it } from "vitest";
import { splitQuirkyAnimals } from "./split-quirky-animals.mjs";

describe("Quirky animals export", () => {
  it("exports eight self-contained animals with rigs, credits and a looping idle", async () => {
    const directory = await mkdtemp(join(tmpdir(), "quotemate-animals-"));
    if (dirname(resolve(directory)) !== resolve(tmpdir())) throw Error("Unexpected cleanup path");
    try {
      const input = fileURLToPath(new URL("../public/models/quirky_series_-_free_animals_pack.glb", import.meta.url));
      const files = await splitQuirkyAnimals(input, directory);
      expect(files.map((file) => file.name).sort()).toEqual(["colobus", "gecko", "herring", "inkfish", "muskrat", "pudu", "sparrow", "taipan"]);
      const io = new NodeIO();
      for (const file of files) {
        const document = await io.read(file.path);
        const root = document.getRoot();
        expect(root.listMeshes()).toHaveLength(1);
        expect(root.listSkins()).toHaveLength(1);
        expect(root.listTextures().length).toBeGreaterThan(0);
        expect(root.getAsset().extras.author).toContain("Omabuarts Studio");
        expect(root.getAsset().extras.license).toContain("CC-BY-4.0");
        expect(root.listAnimations().map((clip) => clip.getName())).toEqual(["Idle"]);
        const channels = root.listAnimations()[0].listChannels();
        expect(channels.map((channel) => channel.getTargetPath()).sort()).toEqual(["rotation", "scale"]);
        for (const channel of channels) {
          const values = channel.getSampler().getOutput();
          expect(values.getElement(0, [])).toEqual(values.getElement(values.getCount() - 1, []));
        }
        expect((await stat(file.path)).size).toBeLessThan(1024 * 1024);
      }
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  }, 30000);
});
