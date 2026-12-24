import { expect, it, vi } from "vitest";
import { deleteDoc, getDocs } from "firebase/firestore";
import { auth } from "../lib/firebase";
import { deletePost } from "./api";

vi.mock("../lib/firebase", () => ({ auth: { currentUser: null }, db: {} }));
vi.mock("firebase/firestore", () => ({
  collection: (_, name) => name,
  doc: (_, name, id) => [name, id],
  where: (...args) => args,
  query: (...args) => args,
  getDocs: vi.fn(async () => ({ docs: [] })),
  deleteDoc: vi.fn(),
}));

it("requires login before querying post dependencies", async () => {
  auth.currentUser = null;
  await expect(deletePost("p1")).rejects.toThrow("กรุณาเข้าสู่ระบบ");
  expect(getDocs).not.toHaveBeenCalled();
});

it("limits notification reads to the signed-in recipient even for an empty post", async () => {
  auth.currentUser = { uid: "owner" };
  await deletePost("p1");
  expect(getDocs).toHaveBeenCalledWith([
    "notifications", ["recipient_id", "==", "owner"], ["post_id", "==", "p1"],
  ]);
  expect(deleteDoc).toHaveBeenCalledWith(["posts", "p1"]);
});
