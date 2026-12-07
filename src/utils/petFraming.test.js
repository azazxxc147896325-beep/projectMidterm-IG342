import { describe, expect, it, vi } from "vitest";
import { applyPetFraming, fitPetAnimation } from "./petFraming";
import { measurePetAnimation } from "./measurePetAnimation";
vi.mock("./measurePetAnimation", () => ({ measurePetAnimation: vi.fn() }));

describe("pet camera framing", () => {
  it("measures each pose separately and restores playback time", async () => {
    const viewer = {
      duration: 2, currentTime: 0.3, cameraOrbit: "",
      pause: vi.fn(), jumpCameraToGoal: vi.fn(),
      requestUpdate: vi.fn(), updateFraming: vi.fn(), getBoundingBoxCenter() { return { x: 0, y: this.currentTime, z: 0 }; },
      getCameraOrbit() { return { radius: 2 + 6 * Math.sin(Math.PI * this.currentTime / this.duration) }; },
      getDimensions() { return { x: 0, y: 2 + 6 * Math.sin(Math.PI * this.currentTime / this.duration), z: 0 }; },
    };
    const originalFetch = globalThis.fetch;
    globalThis.fetch = vi.fn().mockResolvedValue({ ok: true, arrayBuffer: async () => new ArrayBuffer(0) });
    measurePetAnimation.mockResolvedValue(Array.from({ length: 9 }, (_, index) => ({ time: index / 4,
      radius: (2 + 6 * Math.sin(Math.PI * index / 8)) * 1.05, target: { x: 0, y: index / 4, z: 0 } })));
    let frames;
    try { frames = await fitPetAnimation(viewer); } finally { globalThis.fetch = originalFetch; }
    expect(frames[0].radius).toBeGreaterThan(2);
    expect(frames[4].radius / frames[0].radius).toBeCloseTo(4);
    expect(frames[4].target.y).toBe(1);
    expect(viewer.requestUpdate).not.toHaveBeenCalled();
    expect(viewer.currentTime).toBe(0.3);
    expect(viewer.pause).toHaveBeenCalledOnce();
  });

  it("interpolates zoom and center instead of keeping the largest pose's distance", () => {
    const viewer = {};
    const frames = [{ time: 0, radius: 2, target: { x: 0, y: 1, z: 0 } }, { time: 1, radius: 6, target: { x: 0, y: 3, z: 0 } }];
    applyPetFraming(viewer, frames, 0.25);
    expect(viewer.cameraOrbit).toBe("0deg 80deg 3m");
    expect(viewer.cameraTarget).toBe("0m 1.5m 0m");
  });

  it("stops an obsolete fit when another animation is selected", async () => {
    const cancelled = vi.fn().mockReturnValue(true);
    const viewer = { currentTime: 0.3, cameraOrbit: "unchanged", pause: vi.fn(), updateFraming: vi.fn() };
    await fitPetAnimation(viewer, cancelled);
    expect(viewer.cameraOrbit).toBe("unchanged");
    expect(viewer.updateFraming).not.toHaveBeenCalled();
  });
});
