import { createClient } from "@supabase/supabase-js";
import { auth } from "./firebase";
import { petError } from "../utils/petModel";

const projectUrl = import.meta.env.VITE_SUPABASE_URL?.trim() || "";
const publicKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() || "";
let client;

export function isPetStorageConfigured() {
  try {
    const url = new URL(projectUrl);
    if (url.protocol !== "https:" || url.username || url.password || url.pathname !== "/" || url.search || url.hash) return false;
    if (publicKey.startsWith("sb_publishable_") && publicKey.length > 15) return true;
    // Legacy browser keys are JWTs; never bundle a service_role key.
    const claims = JSON.parse(atob(publicKey.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    return claims.role === "anon";
  } catch { return false; }
}

export function getPetBucket() {
  if (!isPetStorageConfigured()) throw petError("pet/storage-not-configured");
  client ||= createClient(projectUrl, publicKey, {
    accessToken: async () => (await auth.currentUser?.getIdToken()) ?? null,
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return client.storage.from("pet-models");
}
