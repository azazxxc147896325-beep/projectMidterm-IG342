# Floating pet implementation plan

**Goal:** Show the supplied Monster Plant GLB on every authenticated page, with a transparent background, idle animation, attribution, and a persistent hide/show control.

**Architecture:** A single FloatingPet component in AppLayout uses a dynamically imported model-viewer web component. The existing GLB stays in public/models and uses Vite's base URL. No Sketchfab connection is part of this step.

**Checks:** Hide/show survives remounts; unavailable storage does not break the app; reduced motion and background tabs pause animation; loading errors offer retry; mobile placement clears navigation; credits use metadata embedded in the model.

- [x] Add behavioral tests and confirm failure before implementation.
- [x] Implement FloatingPet, responsive styles, and AppLayout integration.
- [x] Run tests, lint, build, and inspect rendering if a browser is available.

Verified: original suite 23/23 passed, then expanded pet suite 6/6 passed; lint and Windows-compatible production build passed. Browser preview confirmed GLB loaded, PlantIdle playing, transparent rendering and mobile controls. Fixed the existing Unix-only copy command in the build script with Node's copyFileSync. Browser preview used an isolated component without signing into Firebase.
