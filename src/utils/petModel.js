export const MAX_PET_BYTES = 20 * 1024 * 1024;

export const DEFAULT_PET = {
  src: `${import.meta.env.BASE_URL}models/bird_orange.glb`,
  name: "Bird Orange", animation: "anim", animations: ["anim"], author: "Wen Yeh",
  authorUrl: "https://sketchfab.com/wenyeh1110",
  sourceUrl: "https://sketchfab.com/3d-models/bird-orange-0d31748606c2499fb652c0c1052b7cfa",
  license: "CC BY-NC-SA 4.0", licenseUrl: "https://creativecommons.org/licenses/by-nc-sa/4.0/",
};

export function petError(code) { return Object.assign(new Error(code), { code }); }

export function safeCreditUrl(value) {
  if (typeof value !== "string" || value.length > 2048) return "";
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) && !url.username && !url.password ? url.href : "";
  } catch { return ""; }
}

function credit(value) {
  const text = typeof value === "string" ? value : "";
  const match = text.match(/^(.*?)\s*\((https?:\/\/[^)]+)\)\s*$/);
  return { label: (match ? match[1] : text).trim().slice(0, 200), url: safeCreditUrl(match?.[2]) };
}

export async function inspectPetFile(file) {
  if (!file || !/\.glb$/i.test(file.name) || file.size < 20) throw petError("pet/invalid-file");
  if (file.size > MAX_PET_BYTES) throw petError("pet/too-large");
  let model;
  try {
    const bytes = await file.arrayBuffer();
    const header = new DataView(bytes);
    const jsonLength = header.getUint32(12, true);
    if (bytes.byteLength !== file.size || header.getUint32(0, true) !== 0x46546c67
      || header.getUint32(4, true) !== 2 || header.getUint32(8, true) !== bytes.byteLength
      || header.getUint32(16, true) !== 0x4e4f534a || jsonLength % 4 !== 0
      || 20 + jsonLength > bytes.byteLength) throw new Error("Invalid GLB header");
    model = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 20, jsonLength)));
    if (model?.asset?.version !== "2.0" || !Array.isArray(model.meshes) || !model.meshes.length
      || (model.buffers !== undefined && !Array.isArray(model.buffers))
      || (model.images !== undefined && !Array.isArray(model.images))
      || (model.animations !== undefined && !Array.isArray(model.animations))) throw new Error("Invalid glTF");
  } catch { throw petError("pet/invalid-file"); }
  if ([...(model.buffers || []), ...(model.images || [])].some((item) => item?.uri !== undefined
    && (typeof item.uri !== "string" || !item.uri.startsWith("data:")))) throw petError("pet/external-files");
  const extras = model.asset.extras || {};
  const author = credit(extras.author);
  const license = credit(extras.license);
  const animations = [...new Set((model.animations || []).map((clip, index) =>
    typeof clip?.name === "string" && clip.name ? clip.name : `animation_${index}`
  ).filter((name) => name.length <= 200))];
  return {
    name: (typeof extras.title === "string" && extras.title.trim() ? extras.title : file.name.replace(/\.glb$/i, "")).slice(0, 120),
    animation: animations[0] || "", animations,
    author: author.label, authorUrl: author.url,
    sourceUrl: safeCreditUrl(extras.source), license: license.label, licenseUrl: license.url,
    size: file.size,
  };
}

export function petErrorMessage(error, t) {
  const messages = {
    "pet/too-large": ["ไฟล์ต้องมีขนาดไม่เกิน 20 MB", "The file must be 20 MB or smaller."],
    "pet/invalid-file": ["กรุณาเลือกไฟล์ GLB 2.0 ที่ถูกต้อง", "Choose a valid GLB 2.0 file."],
    "pet/external-files": ["ไฟล์ GLB ต้องรวม texture และข้อมูลโมเดลไว้ในไฟล์เดียว", "The GLB must contain all textures and model data."],
    "pet/sign-in": ["กรุณาเข้าสู่ระบบอีกครั้ง", "Please sign in again."],
    "pet/model-changed": ["โมเดลถูกเปลี่ยนจากเครื่องอื่นแล้ว กรุณาเลือกแอนิเมชันใหม่", "The model changed on another device. Select an animation again."],
    "pet/invalid-animation": ["กรุณาเลือกแอนิเมชันที่มีในโมเดล", "Choose an animation available in the model."],
    "pet/storage-not-configured": ["การอัปโหลดโมเดลยังไม่เปิดใช้งาน", "Model uploads are not enabled yet."],
    "pet/storage-forbidden": ["ไม่มีสิทธิ์เข้าถึงโมเดล กรุณาเข้าสู่ระบบใหม่ หากยังไม่ได้ให้ติดต่อผู้ดูแล", "Model access was denied. Sign in again or contact the administrator."],
    "pet/storage-not-found": ["ไม่พบพื้นที่เก็บโมเดลหรือไฟล์บนคลาวด์ กรุณาติดต่อผู้ดูแล", "Model storage or the file could not be found. Contact the administrator."],
    "permission-denied": ["ยังไม่มีสิทธิ์บันทึกสัตว์เลี้ยง กรุณาตรวจการตั้งค่าฐานข้อมูล", "Pet settings are not permitted. Check database configuration."],
  };
  return t(...(messages[error?.code] || ["บันทึกหรือโหลดสัตว์เลี้ยงไม่สำเร็จ กรุณาลองอีกครั้ง", "Could not save or load the pet. Please try again."]));
}
