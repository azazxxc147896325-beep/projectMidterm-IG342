# Supabase pet storage migration

Goal: keep Firebase login and Firestore selection while storing private GLB files in Supabase Free; no Firebase Storage, Functions, billing, or custom-claim provisioning.

Design: a lazy Supabase client uses a public publishable/anon key and current Firebase ID token. Supabase Third-party Auth verifies tokens for quotemate-7efa1. Owner policies explicitly verify issuer, audience and Firebase sub/path for both anon and authenticated database roles (Firebase tokens without a role claim default to anon). No unauthenticated key-only request meets these predicates. Download via authenticated SDK into a temporary blob URL, revoked on replacement/unsubscribe. Keep the existing 20 MiB validator and Firestore transactions. Standard upload has an indeterminate progress bar until upload completion.

- [x] Add failing tests for Supabase uploads, cleanup, authenticated downloads, URL cleanup and configuration.
- [x] Replace the storage adapter, remove unused Firebase Storage wiring, prepare private bucket SQL and configuration documentation.
- [x] Run tests and lint/build. 45 tests passed; lint/build passed. Project URL/public key returned HTTP 200 from the read-only auth settings endpoint, and .env.local is ignored by Git. The existing form layout was not rechecked; standard upload progress now uses an indeterminate state. Live uploads, RLS enforcement and cross-device rendering still require dashboard setup and Firestore rule deployment.

User input requested: Supabase Project URL and publishable/anon key only. Never request service_role, secret keys, or database passwords. Do not create or upgrade paid resources.
