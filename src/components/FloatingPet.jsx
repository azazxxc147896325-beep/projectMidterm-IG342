import { useEffect, useRef, useState } from "react";
import { useTheme } from "../contexts/ThemeContext";
import { usePet } from "../contexts/PetContext";
import { applyPetFraming, fitPetAnimation } from "../utils/petFraming";

const HIDDEN_KEY = "quotemate:petHidden";

export default function FloatingPet() {
  const { model } = usePet();
  return <PetDisplay key={JSON.stringify([model.src, model.animation])} model={model} />;
}

function PetDisplay({ model }) {
  const { t } = useTheme();
  const [hidden, setHidden] = useState(() => {
    try { return localStorage.getItem(HIDDEN_KEY) === "true"; }
    catch { return false; }
  });
  const [ready, setReady] = useState(false);
  const [status, setStatus] = useState("loading");
  const [attempt, setAttempt] = useState(0);
  const [playing, setPlaying] = useState(() => !document.hidden && !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
  const viewerRef = useRef(null);
  const framingRef = useRef(false);

  useEffect(() => {
    const media = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    const sync = () => setPlaying(!document.hidden && !media?.matches);
    document.addEventListener("visibilitychange", sync);
    media?.addEventListener("change", sync);
    return () => {
      document.removeEventListener("visibilitychange", sync);
      media?.removeEventListener("change", sync);
    };
  }, []);

  useEffect(() => {
    if (hidden) return;
    let cancelled = false;
    import("@google/model-viewer")
      .then(() => { if (!cancelled) setReady(true); })
      .catch(() => { if (!cancelled) setStatus("error"); });
    return () => { cancelled = true; };
  }, [hidden, attempt]);

  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer) return;
    const loaded = () => setStatus("loaded");
    const failed = () => setStatus("error");
    viewer.addEventListener("load", loaded);
    viewer.addEventListener("error", failed);
    return () => {
      viewer.removeEventListener("load", loaded);
      viewer.removeEventListener("error", failed);
    };
  }, [ready, hidden, attempt]);

  useEffect(() => {
    const viewer = viewerRef.current;
    if (playing && !framingRef.current) viewer?.play?.();
    else viewer?.pause?.();
  }, [playing, ready, hidden, attempt, status]);

  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer || status !== "loaded") return;
    let cancelled = false;
    let frames = [];
    let frameId;
    let trackingVersion = 0;
    const stopTracking = () => { trackingVersion++; if (frameId !== undefined) cancelAnimationFrame(frameId); };
    const track = async (version) => {
      if (cancelled || viewer.paused || !frames.length || version !== trackingVersion) return;
      applyPetFraming(viewer, frames, viewer.currentTime);
      await viewer.updateComplete;
      if (cancelled || viewer.paused || version !== trackingVersion) return;
      viewer.jumpCameraToGoal();
      frameId = requestAnimationFrame(() => track(version));
    };
    const startTracking = () => { stopTracking(); const version = trackingVersion; frameId = requestAnimationFrame(() => track(version)); };
    viewer.addEventListener("play", startTracking);
    viewer.addEventListener("pause", stopTracking);
    framingRef.current = true;
    viewer.style.visibility = "hidden";
    const restore = () => {
      if (cancelled) return;
      framingRef.current = false;
      viewer.style.visibility = "";
      if (!document.hidden && !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) viewer.play?.();
      else viewer.pause?.();
    };
    // If framing is unavailable, keep the existing camera and still show the pet.
    fitPetAnimation(viewer, () => cancelled).then((result) => { frames = result; restore(); }, restore);
    return () => {
      cancelled = true; framingRef.current = false; stopTracking();
      viewer.removeEventListener("play", startTracking);
      viewer.removeEventListener("pause", stopTracking);
    };
  }, [model.animation, status, ready, hidden, attempt]);

  const toggle = () => {
    const next = !hidden;
    setHidden(next);
    setStatus("loading");
    try { localStorage.setItem(HIDDEN_KEY, String(next)); }
    catch { /* The pet remains usable when storage is blocked. */ }
  };

  return <aside className={`floating-pet${hidden ? " is-hidden" : ""}`} aria-label={t("สัตว์เลี้ยงของฉัน", "My pet")}>
    <button type="button" className="pet-toggle" onClick={toggle} aria-expanded={!hidden} aria-controls="floating-pet-content"
      aria-label={hidden ? t("แสดงสัตว์เลี้ยง", "Show pet") : t("ซ่อนสัตว์เลี้ยง", "Hide pet")}>
      {hidden ? t("แสดงสัตว์เลี้ยง", "Show pet") : t("ซ่อน", "Hide")}
    </button>
    {!hidden && <div id="floating-pet-content">
      <div className="pet-stage">
        {ready && <model-viewer key={attempt} ref={viewerRef}
          src={model.src}
          alt={t(`สัตว์เลี้ยง 3D ${model.name}`, `${model.name} 3D pet`)}
          animation-name={model.animation || undefined} autoplay={playing ? true : undefined}
          animation-crossfade-duration="0" camera-orbit="0deg 80deg 125%" shadow-intensity="0.5" interaction-prompt="none" loading="eager" reveal="auto">
          <span slot="progress-bar" />
        </model-viewer>}
        {status === "loading" && <p className="pet-status" role="status">{t("กำลังโหลดสัตว์เลี้ยง…", "Loading pet…")}</p>}
        {status === "error" && <div className="pet-status" role="alert">
          <p>{t("โหลดสัตว์เลี้ยงไม่สำเร็จ", "Could not load pet")}</p>
          <button type="button" onClick={() => { setStatus("loading"); setAttempt((value) => value + 1); }}>{t("ลองอีกครั้ง", "Retry")}</button>
        </div>}
      </div>
      <div className="pet-credit">
        {[[model.name, model.sourceUrl], [model.author, model.authorUrl], [model.license, model.licenseUrl]]
          .filter(([label]) => label).map(([label, url], index) => <span key={index}>
            {index > 0 && " · "}{url ? <a href={url} target="_blank" rel="noopener noreferrer">{label}</a> : label}
          </span>)}
      </div>
    </div>}
  </aside>;
}
