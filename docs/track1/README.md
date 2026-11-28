# Track-1 3D lighting — before / after (preview only)

WebGL 3D view of the outdoor-kitchen designer. This branch exists only to host the images; it is NOT meant to be merged.

- `before.png` — WebGL view before Track-1 (indoor IBL, no grounded contact shadow).
- `after.png` — Track-1 overhaul (PR #14): procedural outdoor sky + IBL, sun-aligned soft shadows, grounded contact shadow, daylight fill.

Captured headless via Playwright/Chromium. Stainless currently reads darker/warmer under outdoor IBL; mirror-bright stainless + ambient occlusion are the planned follow-up (GTAO + materials).
