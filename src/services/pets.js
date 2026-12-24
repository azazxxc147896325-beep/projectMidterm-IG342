import { doc, onSnapshot, runTransaction, serverTimestamp } from "firebase/firestore";
import { auth, db } from "../lib/firebase";
import { getPetBucket } from "../lib/supabase";
import { inspectPetFile, MAX_PET_BYTES, petError, safeCreditUrl } from "../utils/petModel";
import { repairClockModel } from "../utils/repairClockModel";

function storageError(error) {
  const status = Number(error.statusCode || error.status);
  if (status === 401 || status === 403) return petError("pet/storage-forbidden");
  if (status === 404) return petError("pet/storage-not-found");
  if (status === 413) return petError("pet/too-large");
  return error;
}

export async function setPetAnimation(userId, storagePath, animation) {
  requireOwner(userId);
  if (!ownsPath(userId, storagePath) || typeof animation !== "string" || !animation || animation.length > 200) throw petError("pet/invalid-animation");
  const document = doc(db, "pets", userId);
  await runTransaction(db, async (transaction) => {
    const current = await transaction.get(document);
    if (current.data()?.storagePath !== storagePath) throw petError("pet/model-changed");
    transaction.update(document, { animation, updatedAt: serverTimestamp() });
  });
}

function ownsPath(userId, path) {
  const prefix = `pets/${userId}/`;
  return typeof path === "string" && path.startsWith(prefix) && /^[a-f0-9-]{36}\.glb$/.test(path.slice(prefix.length));
}

function requireOwner(userId) {
  if (!userId || auth.currentUser?.uid !== userId) throw petError("pet/sign-in");
}

async function removeUnused(userId, path) {
  if (!ownsPath(userId, path)) return false;
  try { const { error } = await getPetBucket().remove([path]); return !!error; }
  catch { return true; }
}

export function subscribePet(userId, onChange, onError) {
  let sequence = 0;
  let stopped = false;
  let objectUrl = "";
  let loadedPath = "";
  let pendingPath = "";
  let pendingDownload;
  let availableAnimations = [];
  const release = () => { if (objectUrl) URL.revokeObjectURL(objectUrl); objectUrl = ""; loadedPath = ""; availableAnimations = []; };
  const unsubscribe = onSnapshot(doc(db, "pets", userId), async (snapshot) => {
    const version = ++sequence;
    const data = snapshot.data();
    try {
      if (!data?.storagePath) {
        if (!stopped) { release(); pendingPath = ""; pendingDownload = null; onChange(null); }
        return;
      }
      if (!ownsPath(userId, data.storagePath)) throw petError("pet/invalid-file");
      if (loadedPath !== data.storagePath || !objectUrl) {
        if (pendingPath !== data.storagePath) {
          pendingPath = data.storagePath;
          pendingDownload = (async () => {
            const { data: blob, error } = await getPetBucket().download(data.storagePath);
            if (error) throw storageError(error);
            if (!blob || blob.size > MAX_PET_BYTES) throw petError("pet/too-large");
            const metadata = await inspectPetFile(new File([blob], "pet.glb"));
            const bytes = await blob.arrayBuffer();
            const fixed = repairClockModel(bytes);
            return { blob: fixed === bytes ? blob : new Blob([fixed], { type: "model/gltf-binary" }), animations: metadata.animations || [] };
          })();
        }
        const { blob, animations } = await pendingDownload;
        if (stopped || version !== sequence) return;
        release();
        objectUrl = URL.createObjectURL(blob);
        loadedPath = data.storagePath;
        availableAnimations = animations;
      }
      if (!stopped && version === sequence) onChange({
        ...data, src: objectUrl, animations: availableAnimations,
        sourceUrl: safeCreditUrl(data.sourceUrl), authorUrl: safeCreditUrl(data.authorUrl), licenseUrl: safeCreditUrl(data.licenseUrl),
      });
    } catch (error) {
      if (stopped || version !== sequence) return;
      pendingPath = "";
      pendingDownload = null;
      if (error?.code === "pet/storage-not-found") {
        release();
        onChange(null);
      } else {
        onError(error);
      }
    }
  }, (error) => { ++sequence; if (!stopped) onError(error); });
  return () => { stopped = true; ++sequence; release(); unsubscribe(); };
}

async function replaceSelection(userId, next) {
  requireOwner(userId);
  const document = doc(db, "pets", userId);
  return runTransaction(db, async (transaction) => {
    const previous = await transaction.get(document);
    transaction.set(document, { ...next, updatedAt: serverTimestamp() });
    return previous.data()?.storagePath;
  });
}

export async function uploadPet(userId, file, onProgress = () => {}) {
  requireOwner(userId);
  // Animation choices are read from the file; only the selected name is persisted.
  const { animations: _animations, ...info } = await inspectPetFile(file);
  requireOwner(userId);
  const storagePath = `pets/${userId}/${crypto.randomUUID()}.glb`;
  onProgress(null);
  // Multipart uploads use the Blob's type, not the contentType option.
  const body = new Blob([file], { type: "model/gltf-binary" });
  const { error: uploadError } = await getPetBucket().upload(storagePath, body, { contentType: "model/gltf-binary", upsert: false });
  if (uploadError) throw storageError(uploadError);
  onProgress(100);
  let previous;
  try { previous = await replaceSelection(userId, { ...info, storagePath }); }
  catch (error) {
    // A failed selection change must leave the existing pet untouched.
    error.cleanupFailed = await removeUnused(userId, storagePath);
    throw error;
  }
  return { cleanupFailed: await removeUnused(userId, previous) };
}

export async function resetPet(userId) {
  const previous = await replaceSelection(userId, { storagePath: "" });
  return { cleanupFailed: await removeUnused(userId, previous) };
}
