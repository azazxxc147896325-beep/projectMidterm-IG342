import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PetProvider, usePet } from "./PetContext";

const mock = vi.hoisted(() => ({ next: null }));
vi.mock("./AuthContext", () => ({ useAuth: () => ({ user: { id: "owner" } }) }));
vi.mock("../services/pets", () => ({ subscribePet: (_id, next) => { mock.next = next; return () => {}; } }));

beforeEach(() => { mock.next = null; });
afterEach(cleanup);

function loadedPet() {
  const hook = renderHook(() => usePet(), { wrapper: PetProvider });
  act(() => mock.next({ src: "blob:mouse", storagePath: "pets/owner/mouse.glb", name: "Mouse", animation: "stand", animations: ["stand", "run"] }));
  return hook;
}

describe("instant animation preview", () => {
  it("changes the displayed animation immediately and can roll back a failed save", () => {
    const { result } = loadedPet();
    let rollback;
    act(() => { rollback = result.current.previewAnimation("run"); });
    expect(result.current.model.animation).toBe("run");
    expect(result.current.model.src).toBe("blob:mouse");
    act(() => rollback());
    expect(result.current.model.animation).toBe("stand");
  });

  it("does not roll back over a newer selection received from another device", () => {
    const { result } = loadedPet();
    let rollback;
    act(() => { rollback = result.current.previewAnimation("run"); });
    act(() => mock.next({ src: "blob:new-pet", storagePath: "pets/owner/new.glb", animation: "Idle", animations: ["Idle"] }));
    act(() => rollback());
    expect(result.current.model.src).toBe("blob:new-pet");
    expect(result.current.model.animation).toBe("Idle");
  });
});
