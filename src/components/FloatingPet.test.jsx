import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import FloatingPet from "./FloatingPet";
import { DEFAULT_PET } from "../utils/petModel";

const selection = vi.hoisted(() => ({ model: null }));
vi.mock("../contexts/PetContext", () => ({ usePet: () => ({ model: selection.model || DEFAULT_PET }) }));

vi.mock("@google/model-viewer", () => ({}));
vi.mock("../contexts/ThemeContext", () => ({ useTheme: () => ({ t: (th) => th }) }));

beforeEach(() => {
  selection.model = null;
  localStorage.clear();
  vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })));
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

async function getViewer(container) {
  await waitFor(() => expect(container.querySelector("model-viewer")).not.toBeNull());
  return container.querySelector("model-viewer");
}

describe("FloatingPet", () => {
  it("refreshes the renderer for a new animation using the same cached model URL", async () => {
    selection.model = { ...DEFAULT_PET, src: "blob:mouse", name: "Mouse", animation: "attack01" };
    const { container, rerender } = render(<FloatingPet />);
    const viewer = await getViewer(container);
    fireEvent(viewer, new Event("load"));
    selection.model = { ...selection.model, animation: "stand" };
    rerender(<FloatingPet />);
    await waitFor(() => expect(container.querySelector("model-viewer")).not.toBe(viewer));
    const refreshed = await getViewer(container);
    expect(refreshed).toHaveAttribute("src", "blob:mouse");
    expect(refreshed).toHaveAttribute("animation-name", "stand");
    expect(screen.getByRole("status")).toBeInTheDocument();
  });
  it("switches to the account model and resets loading state when it changes", async () => {
    const { container, rerender } = render(<FloatingPet />);
    fireEvent(await getViewer(container), new Event("load"));
    selection.model = { src: "https://storage.example/pet.glb", name: "My pet", animation: "Idle", author: "Me" };
    rerender(<FloatingPet />);
    const viewer = await getViewer(container);
    expect(viewer).toHaveAttribute("src", "https://storage.example/pet.glb");
    expect(viewer).toHaveAttribute("animation-name", "Idle");
    expect(screen.getByRole("status")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Wen Yeh" })).not.toBeInTheDocument();
  });
  it("loads the local model with idle animation and creator attribution", async () => {
    const { container } = render(<FloatingPet />);
    const viewer = await getViewer(container);
    expect(viewer.getAttribute("src")).toBe(`${import.meta.env.BASE_URL}models/bird_orange.glb`);
    expect(viewer.getAttribute("animation-name")).toBe("anim");
    expect(viewer).toHaveAttribute("autoplay");
    fireEvent(viewer, new Event("load"));
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Wen Yeh" })).toHaveAttribute("href", "https://sketchfab.com/wenyeh1110");
    expect(screen.getByRole("link", { name: "CC BY-NC-SA 4.0" })).toHaveAttribute("href", "https://creativecommons.org/licenses/by-nc-sa/4.0/");
  });

  it("removes the renderer when hidden and remembers the choice across remounts", async () => {
    const first = render(<FloatingPet />);
    await getViewer(first.container);
    fireEvent.click(screen.getByRole("button", { name: "ซ่อนสัตว์เลี้ยง" }));
    expect(first.container.querySelector("model-viewer")).toBeNull();
    first.unmount();
    const second = render(<FloatingPet />);
    expect(second.container.querySelector("model-viewer")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "แสดงสัตว์เลี้ยง" }));
    await getViewer(second.container);
  });

  it("offers retry when the model fails to load", async () => {
    const { container } = render(<FloatingPet />);
    fireEvent(await getViewer(container), new Event("error"));
    expect(screen.getByRole("alert")).toHaveTextContent("โหลดสัตว์เลี้ยงไม่สำเร็จ");
    fireEvent.click(screen.getByRole("button", { name: "ลองอีกครั้ง" }));
    await getViewer(container);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("keeps animation paused when reduced motion is requested", async () => {
    window.matchMedia.mockReturnValue({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() });
    const { container } = render(<FloatingPet />);
    expect(await getViewer(container)).not.toHaveAttribute("autoplay");
  });

  it("pauses in a background tab and resumes when visible", async () => {
    const { container } = render(<FloatingPet />);
    const viewer = await getViewer(container);
    viewer.pause = vi.fn();
    viewer.play = vi.fn();
    const visibility = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    fireEvent(document, new Event("visibilitychange"));
    expect(viewer.pause).toHaveBeenCalledOnce();
    expect(viewer).not.toHaveAttribute("autoplay");
    visibility.mockReturnValue(false);
    fireEvent(document, new Event("visibilitychange"));
    expect(viewer.play).toHaveBeenCalledOnce();
  });

  it("still works when browser storage is unavailable", async () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw Error("blocked"); });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw Error("blocked"); });
    const { container } = render(<FloatingPet />);
    await getViewer(container);
    fireEvent.click(screen.getByRole("button", { name: "ซ่อนสัตว์เลี้ยง" }));
    expect(screen.getByRole("button", { name: "แสดงสัตว์เลี้ยง" })).toBeInTheDocument();
  });
});
