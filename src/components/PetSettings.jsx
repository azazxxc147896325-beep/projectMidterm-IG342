import { useRef, useState } from "react";
import { useAuth } from "../contexts/AuthContext";
import { usePet } from "../contexts/PetContext";
import { useTheme } from "../contexts/ThemeContext";
import { resetPet, setPetAnimation, uploadPet } from "../services/pets";
import { petErrorMessage } from "../utils/petModel";
import { isPetStorageConfigured } from "../lib/supabase";
import Icon from "./Icon";

export default function PetSettings() {
  const { user } = useAuth();
  const { model, custom, loading, error: syncError, previewAnimation } = usePet();
  const { t } = useTheme();
  const [file, setFile] = useState(null);
  const [operation, setOperation] = useState("");
  const busy = !!operation;
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState(null);
  const [message, setMessage] = useState("");
  const inputRef = useRef(null);
  const storageReady = isPetStorageConfigured();
  const animations = model.animations || [];

  const changeAnimation = async (event) => {
    const animation = event.target.value;
    if (busy || loading || !custom || !animations.includes(animation)) return;
    setOperation("animation"); setError(null); setMessage("");
    const rollback = previewAnimation(animation);
    try {
      await setPetAnimation(user?.id, model.storagePath, animation);
      setMessage(t("บันทึกแอนิเมชันแล้ว", "Animation saved."));
    } catch (failure) { rollback(); setError(failure); }
    finally { setOperation(""); }
  };

  const save = async (event) => {
    event.preventDefault();
    if (!file || busy || loading) return;
    setOperation("upload"); setError(null); setMessage(""); setProgress(null);
    try {
      const result = await uploadPet(user?.id, file, setProgress);
      setFile(null);
      if (inputRef.current) inputRef.current.value = "";
      setMessage(result.cleanupFailed
        ? t("บันทึกสัตว์เลี้ยงแล้ว แต่ลบไฟล์เก่าไม่สำเร็จ", "Pet saved, but the previous file could not be removed.")
        : t("บันทึกสัตว์เลี้ยงแล้ว ใช้บัญชีเดียวกันเพื่อโหลดบนเครื่องอื่น", "Pet saved. Sign into the same account on another device to load it."));
    } catch (failure) { setError(failure); }
    finally { setOperation(""); }
  };

  const restoreDefault = async () => {
    if (busy || loading) return;
    setOperation("reset"); setError(null); setMessage("");
    try {
      const result = await resetPet(user?.id);
      setMessage(result.cleanupFailed
        ? t("ใช้สัตว์เลี้ยงเริ่มต้นแล้ว แต่ลบไฟล์เก่าไม่สำเร็จ", "Default pet restored, but the previous file could not be removed.")
        : t("ใช้สัตว์เลี้ยงเริ่มต้นแล้ว", "Default pet restored."));
    } catch (failure) { setError(failure); }
    finally { setOperation(""); }
  };

  return <section id="pet" className="settings-card card">
    <header><span><Icon name="heart" /></span><div>
      <h2>{t("สัตว์เลี้ยงของฉัน", "My pet")}</h2>
      <p>{t("อัปโหลดโมเดลแล้วใช้ได้ทุกเครื่องที่เข้าสู่ระบบด้วยบัญชีเดียวกัน", "Upload a model to use on any device signed into your account.")}</p>
    </div></header>
    <p className="pet-current">{t("ตัวปัจจุบัน: ", "Current pet: ")}<strong>{model.name}</strong></p>
    <div className="pet-animation-controls">
      <label htmlFor="pet-animation">{t("แอนิเมชัน", "Animation")}</label>
      <select id="pet-animation" value={animations.includes(model.animation) ? model.animation : (animations[0] || "")}
        disabled={busy || loading || !custom || animations.length < 2} onChange={changeAnimation}>
        {animations.length ? animations.map((name) => <option key={name} value={name}>{name}</option>)
          : <option value="">{t("โมเดลนี้ไม่มีแอนิเมชัน", "This model has no animations")}</option>}
      </select>
      {operation === "animation" && <p>{t("กำลังบันทึกแอนิเมชัน…", "Saving animation…")}</p>}
    </div>
    <form className="pet-upload-form" onSubmit={save} aria-busy={busy}>
      <label htmlFor="pet-model-file">{t("ไฟล์โมเดล .glb", "Model file .glb")}</label>
      <input ref={inputRef} id="pet-model-file" type="file" accept=".glb" disabled={busy || !storageReady}
        aria-describedby="pet-file-help" onChange={(event) => { setFile(event.target.files?.[0] || null); setError(null); setMessage(""); }} />
      <p id="pet-file-help">{t("ไม่เกิน 20 MB และรวม texture ในไฟล์เดียว เครดิตที่อยู่ในไฟล์จะถูกเก็บไว้ด้วย", "Up to 20 MB, with textures included. Embedded creator credits are preserved.")}</p>
      {!storageReady && <p>{t("การอัปโหลดโมเดลยังไม่เปิดใช้งาน", "Model uploads are not enabled yet.")}</p>}
      {operation === "upload" && <div className="pet-upload-progress"><progress aria-label={t("ความคืบหน้าการอัปโหลด", "Upload progress")} value={progress ?? undefined} max="100" /><span>{progress === 100 ? t("กำลังบันทึก…", "Saving…") : progress === null ? t("กำลังอัปโหลด…", "Uploading…") : `${progress}%`}</span></div>}
      {loading && <p>{t("กำลังโหลดข้อมูลสัตว์เลี้ยง…", "Loading pet settings…")}</p>}
      {(error || syncError) && <p className="alert error" role="alert">{petErrorMessage(error || syncError, t)}{error?.cleanupFailed && t(" อาจมีไฟล์ที่ไม่ได้ใช้งานค้างใน Storage", " An unused file may remain in Storage.")}</p>}
      {message && <p className="pet-save-message" role="status">{message}</p>}
      <div className="pet-upload-actions">
        <button type="submit" className="primary-button" disabled={!file || busy || loading || !storageReady}>{t("อัปโหลดและใช้โมเดลนี้", "Upload and use this model")}</button>
        {custom && <button type="button" className="secondary-button" disabled={busy || loading} onClick={restoreDefault}>{t("ใช้สัตว์เลี้ยงเริ่มต้น", "Restore default pet")}</button>}
      </div>
    </form>
  </section>;
}
