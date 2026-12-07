import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import PetSettings from "./PetSettings";

const mock = vi.hoisted(() => ({ upload: vi.fn(), reset: vi.fn(), animation: vi.fn(), preview: vi.fn(), rollback: vi.fn(), selection: {} }));
vi.mock("../lib/supabase", () => ({ isPetStorageConfigured: () => true }));
vi.mock("../contexts/ThemeContext", () => ({ useTheme: () => ({ t: (th) => th }) }));
vi.mock("../contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "owner" } }) }));
vi.mock("../contexts/PetContext", () => ({ usePet: () => ({ ...mock.selection, previewAnimation: mock.preview }) }));
vi.mock("../services/pets", () => ({ uploadPet: mock.upload, resetPet: mock.reset, setPetAnimation: mock.animation }));

beforeEach(() => {
  vi.clearAllMocks();
  mock.selection = { model: { name: "Bird Orange" }, custom: false, loading: false, error: null };
  mock.upload.mockResolvedValue({ cleanupFailed: false }); mock.reset.mockResolvedValue({ cleanupFailed: false });
  mock.animation.mockResolvedValue(undefined);
  mock.preview.mockReturnValue(mock.rollback);
});
afterEach(cleanup);

function chooseFile() {
  fireEvent.change(screen.getByLabelText("ไฟล์โมเดล .glb"), { target: { files: [new File(["data"], "bird.glb")] } });
}

describe("pet upload settings", () => {
  it("lets the user choose a saved model's animation and saves it to the account", async () => {
    mock.selection.custom = true;
    mock.selection.model = { name: "Mouse", storagePath: "pets/owner/mouse.glb", animation: "stand", animations: ["attack01", "run", "skill01", "stand"] };
    render(<PetSettings />);
    fireEvent.change(screen.getByRole("combobox", { name: "แอนิเมชัน" }), { target: { value: "run" } });
    await waitFor(() => expect(mock.animation).toHaveBeenCalledWith("owner", "pets/owner/mouse.glb", "run"));
    expect(mock.preview).toHaveBeenCalledWith("run");
    expect(mock.preview.mock.invocationCallOrder[0]).toBeLessThan(mock.animation.mock.invocationCallOrder[0]);
    expect(screen.getByRole("option", { name: "skill01" })).toBeInTheDocument();
  });

  it("rolls back the instant preview when saving the animation fails", async () => {
    mock.selection.custom = true;
    mock.selection.model = { name: "Mouse", storagePath: "pets/owner/mouse.glb", animation: "stand", animations: ["stand", "run"] };
    mock.animation.mockRejectedValue({ code: "permission-denied" });
    render(<PetSettings />);
    fireEvent.change(screen.getByRole("combobox", { name: "แอนิเมชัน" }), { target: { value: "run" } });
    await waitFor(() => expect(mock.rollback).toHaveBeenCalledOnce());
    expect(screen.getByRole("alert")).toBeInTheDocument();
  });

  it("does not offer choices when a model has no animations", () => {
    mock.selection.custom = true;
    mock.selection.model.animations = [];
    render(<PetSettings />);
    expect(screen.getByRole("combobox", { name: "แอนิเมชัน" })).toBeDisabled();
    expect(screen.getByText("โมเดลนี้ไม่มีแอนิเมชัน")).toBeInTheDocument();
  });
  it("uploads for the signed-in account and displays progress until the save completes", async () => {
    let finish;
    mock.upload.mockImplementation((_id, _file, progress) => new Promise((resolve) => { progress(50); finish = resolve; }));
    render(<PetSettings />); chooseFile();
    fireEvent.click(screen.getByRole("button", { name: "อัปโหลดและใช้โมเดลนี้" }));
    expect(screen.getByRole("progressbar")).toHaveAttribute("value", "50");
    expect(screen.getByLabelText("ไฟล์โมเดล .glb")).toBeDisabled();
    expect(mock.upload).toHaveBeenCalledWith("owner", expect.objectContaining({ name: "bird.glb" }), expect.any(Function));
    finish({ cleanupFailed: false });
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("บันทึกสัตว์เลี้ยงแล้ว"));
  });

  it("explains validation errors and keeps the selected file for retry", async () => {
    mock.upload.mockRejectedValue({ code: "pet/too-large" });
    render(<PetSettings />); chooseFile();
    fireEvent.click(screen.getByRole("button", { name: "อัปโหลดและใช้โมเดลนี้" }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("20 MB"));
    expect(screen.getByRole("button", { name: "อัปโหลดและใช้โมเดลนี้" })).toBeEnabled();
  });

  it("supports restoring the default model for a custom selection", async () => {
    mock.selection.custom = true;
    render(<PetSettings />);
    fireEvent.click(screen.getByRole("button", { name: "ใช้สัตว์เลี้ยงเริ่มต้น" }));
    await waitFor(() => expect(mock.reset).toHaveBeenCalledWith("owner"));
  });

  it("does not allow replacing a pet before its cloud settings finish loading", () => {
    mock.selection.loading = true;
    render(<PetSettings />); chooseFile();
    expect(screen.getByRole("button", { name: "อัปโหลดและใช้โมเดลนี้" })).toBeDisabled();
  });
});
