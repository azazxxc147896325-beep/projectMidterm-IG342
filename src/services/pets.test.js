import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mock = vi.hoisted(() => ({ upload: vi.fn(), remove: vi.fn(), transaction: vi.fn(), set: vi.fn(), update: vi.fn(), download: vi.fn(), objectUrl: vi.fn(), revoke: vi.fn(), listeners: [], info: vi.fn() }));
vi.mock("../lib/supabase", () => ({ getPetBucket: () => ({ upload: mock.upload, remove: mock.remove, download: mock.download }) }));
vi.mock("../lib/firebase", () => ({ auth: { currentUser: { uid: "owner" } }, db: {} }));
vi.mock("../utils/petModel", async (original) => ({ ...await original(), inspectPetFile: mock.info }));
vi.mock("firebase/firestore", () => ({
  doc: (_db, _collection, uid) => uid,
  serverTimestamp: () => "timestamp",
  runTransaction: mock.transaction,
  onSnapshot: (_ref, next, error) => { const listener = { next, error, off: vi.fn() }; mock.listeners.push(listener); return listener.off; },
}));
import { resetPet, setPetAnimation, subscribePet, uploadPet } from "./pets";

const oldPath = `pets/owner/${"a".repeat(36)}.glb`;
const NativeURL = globalThis.URL;
beforeEach(() => {
  vi.clearAllMocks(); mock.listeners.length = 0;
  mock.info.mockResolvedValue({ name: "Bird", animation: "idle", animations: ["idle", "run"], author: "Creator", authorUrl: "", sourceUrl: "", license: "", licenseUrl: "", size: 100 });
  mock.remove.mockResolvedValue({ data: [], error: null });
  mock.download.mockResolvedValue({ data: new Blob(["GLB"]), error: null });
  mock.objectUrl.mockReturnValue("blob:pet-preview");
  vi.stubGlobal("URL", class extends NativeURL {
    static createObjectURL = mock.objectUrl;
    static revokeObjectURL = mock.revoke;
  });
  mock.upload.mockResolvedValue({ data: {}, error: null });
  mock.transaction.mockImplementation(async (_db, work) => work({ get: async () => ({ data: () => ({ storagePath: oldPath }) }), set: mock.set, update: mock.update }));
});
afterEach(() => vi.unstubAllGlobals());

describe("cloud pet persistence", () => {
  it("uses the default pet when a saved model is missing without changing cloud data", async () => {
    mock.download.mockResolvedValueOnce({ error: { statusCode: "404" } });
    const next = vi.fn(), error = vi.fn();
    const off = subscribePet("owner", next, error);
    await mock.listeners[0].next({ data: () => ({ storagePath: oldPath }) });
    expect(next).toHaveBeenCalledWith(null);
    expect(error).not.toHaveBeenCalled();
    expect(mock.transaction).not.toHaveBeenCalled();
    expect(mock.remove).not.toHaveBeenCalled();
    await mock.listeners[0].next({ data: () => ({ storagePath: oldPath }) });
    expect(next).toHaveBeenLastCalledWith(expect.objectContaining({ src: "blob:pet-preview" }));
    off();
  });

  it("still reports denied model downloads", async () => {
    mock.download.mockResolvedValueOnce({ error: { status: 403 } });
    const error = vi.fn();
    const off = subscribePet("owner", vi.fn(), error);
    await mock.listeners[0].next({ data: () => ({ storagePath: oldPath }) });
    expect(error).toHaveBeenCalledWith(expect.objectContaining({ code: "pet/storage-forbidden" }));
    off();
  });

  it("changes only the animation on the same saved model without uploading again", async () => {
    await setPetAnimation("owner", oldPath, "run");
    expect(mock.update).toHaveBeenCalledWith("owner", { animation: "run", updatedAt: "timestamp" });
    expect(mock.upload).not.toHaveBeenCalled();
  });

  it("rejects an animation change if another device replaced the model", async () => {
    await expect(setPetAnimation("owner", `pets/owner/${"b".repeat(36)}.glb`, "run")).rejects.toMatchObject({ code: "pet/model-changed" });
    expect(mock.update).not.toHaveBeenCalled();
  });

  it("discovers animations for an existing model without storing extra Firestore fields", async () => {
    mock.info.mockResolvedValue({ animation: "stand", animations: ["attack01", "run", "stand"] });
    const next = vi.fn();
    const off = subscribePet("owner", next, vi.fn());
    await mock.listeners[0].next({ data: () => ({ storagePath: oldPath, animation: "run" }) });
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ animation: "run", animations: ["attack01", "run", "stand"] }));
    off();
  });
  it("sets the GLB MIME type when the browser provides an empty file type", async () => {
    const file = new File(["glTF-data"], "mouse_pet.glb", { type: "" });
    await uploadPet("owner", file);
    const body = mock.upload.mock.calls[0][1];
    expect(body.type).toBe("model/gltf-binary");
    expect(body.size).toBe(file.size);
  });
  it("commits a new version before deleting the old file and reports progress", async () => {
    const progress = vi.fn();
    await uploadPet("owner", {}, progress);
    expect(mock.set).toHaveBeenCalledWith("owner", expect.objectContaining({ name: "Bird", storagePath: expect.stringMatching(/^pets\/owner\/[a-f0-9-]+\.glb$/) }));
    expect(mock.set.mock.calls[0][1]).not.toHaveProperty("animations");
    expect(mock.remove).toHaveBeenCalledWith([oldPath]);
    expect(mock.remove.mock.invocationCallOrder[0]).toBeGreaterThan(mock.set.mock.invocationCallOrder[0]);
    expect(progress).toHaveBeenCalledWith(100);
  });

  it("deletes only the new file on a failed commit, preserving the old selection", async () => {
    mock.transaction.mockRejectedValue(new Error("offline"));
    await expect(uploadPet("owner", {})).rejects.toThrow("offline");
    expect(mock.remove).toHaveBeenCalledOnce();
    expect(mock.remove.mock.calls[0][0][0]).not.toBe(oldPath);
    expect(mock.remove.mock.calls[0][0][0]).toMatch(/^pets\/owner\//);
  });

  it("never commits or deletes the current model if upload fails", async () => {
    mock.upload.mockResolvedValue({ data: null, error: new Error("upload failed") });
    await expect(uploadPet("owner", {})).rejects.toThrow("upload failed");
    expect(mock.transaction).not.toHaveBeenCalled();
    expect(mock.remove).not.toHaveBeenCalled();
  });

  it("refuses another account and invalid files before upload", async () => {
    await expect(uploadPet("other", {})).rejects.toMatchObject({ code: "pet/sign-in" });
    mock.info.mockRejectedValue({ code: "pet/too-large" });
    await expect(uploadPet("owner", {})).rejects.toMatchObject({ code: "pet/too-large" });
    expect(mock.upload).not.toHaveBeenCalled();
  });

  it("resets the saved selection before removing its file", async () => {
    await resetPet("owner");
    expect(mock.set).toHaveBeenCalledWith("owner", { storagePath: "", updatedAt: "timestamp" });
    expect(mock.remove).toHaveBeenCalledWith([oldPath]);
  });

  it("does not replace a newer model with a late download or call back after unsubscribe", async () => {
    let resolveFirst;
    mock.download.mockImplementationOnce(() => new Promise((resolve) => { resolveFirst = resolve; }));
    const next = vi.fn();
    const off = subscribePet("owner", next, vi.fn());
    const first = mock.listeners[0].next({ data: () => ({ storagePath: oldPath, name: "Old" }) });
    await mock.listeners[0].next({ data: () => ({ storagePath: `pets/owner/${"b".repeat(36)}.glb`, name: "New" }) });
    resolveFirst({ data: new Blob(["old"]), error: null }); await first;
    expect(next).toHaveBeenCalledOnce();
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ name: "New" }));
    off();
    await mock.listeners[0].next({ data: () => ({ storagePath: oldPath }) });
    expect(next).toHaveBeenCalledOnce();
    expect(mock.listeners[0].off).toHaveBeenCalledOnce();
    expect(mock.revoke).toHaveBeenCalledWith("blob:pet-preview");
  });

  it("reuses a downloaded file for timestamp updates and revokes it on reset", async () => {
    const next = vi.fn();
    const off = subscribePet("owner", next, vi.fn());
    await mock.listeners[0].next({ data: () => ({ storagePath: oldPath, name: "My pet" }) });
    await mock.listeners[0].next({ data: () => ({ storagePath: oldPath, name: "My pet", updatedAt: "timestamp" }) });
    expect(mock.download).toHaveBeenCalledOnce();
    expect(mock.objectUrl).toHaveBeenCalledOnce();
    await mock.listeners[0].next({ data: () => ({ storagePath: "" }) });
    expect(next).toHaveBeenLastCalledWith(null);
    expect(mock.revoke).toHaveBeenCalledWith("blob:pet-preview");
    off();
  });

  it("refuses a saved path belonging to another user without downloading it", async () => {
    const error = vi.fn();
    const off = subscribePet("owner", vi.fn(), error);
    await mock.listeners[0].next({ data: () => ({ storagePath: `pets/other/${"a".repeat(36)}.glb` }) });
    expect(error).toHaveBeenCalledWith(expect.objectContaining({ code: "pet/invalid-file" }));
    expect(mock.download).not.toHaveBeenCalled();
    off();
  });
});
