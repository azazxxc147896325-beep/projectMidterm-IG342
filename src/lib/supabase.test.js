import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mock = vi.hoisted(() => ({ create: vi.fn(), bucket: {}, token: vi.fn(), user: null }));
vi.mock("@supabase/supabase-js", () => ({ createClient: mock.create }));
vi.mock("./firebase", () => ({ auth: { get currentUser() { return mock.user; } } }));

beforeEach(() => {
  vi.resetModules(); vi.clearAllMocks();
  vi.stubEnv("VITE_SUPABASE_URL", "https://test.supabase.co");
  vi.stubEnv("VITE_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test");
  mock.create.mockReturnValue({ storage: { from: () => mock.bucket } });
  mock.token.mockResolvedValue("firebase-user-token");
  mock.user = { getIdToken: mock.token };
});
afterEach(() => vi.unstubAllEnvs());

describe("Supabase configuration", () => {
  it("creates a lazy client that reads the current Firebase token for every request", async () => {
    const client = await import("./supabase");
    expect(mock.create).not.toHaveBeenCalled();
    expect(client.getPetBucket()).toBe(mock.bucket);
    const options = mock.create.mock.calls[0][2];
    expect(await options.accessToken()).toBe("firebase-user-token");
    mock.user = null;
    expect(await options.accessToken()).toBeNull();
  });

  it("does not break app startup when settings are missing", async () => {
    vi.stubEnv("VITE_SUPABASE_URL", "");
    const client = await import("./supabase");
    expect(client.isPetStorageConfigured()).toBe(false);
    expect(() => client.getPetBucket()).toThrowError(expect.objectContaining({ code: "pet/storage-not-configured" }));
    expect(mock.create).not.toHaveBeenCalled();
  });

  it("rejects secret and service-role keys in browser configuration", async () => {
    vi.stubEnv("VITE_SUPABASE_PUBLISHABLE_KEY", "sb_secret_private");
    expect((await import("./supabase")).isPetStorageConfigured()).toBe(false);
    vi.resetModules();
    vi.stubEnv("VITE_SUPABASE_PUBLISHABLE_KEY", `header.${btoa(JSON.stringify({ role: "service_role" }))}.signature`);
    expect((await import("./supabase")).isPetStorageConfigured()).toBe(false);
  });
});
