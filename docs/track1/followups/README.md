# Track-1 follow-up verification renders

Verification screenshots for the three follow-up branches forked from
`track1-3d-lighting` (PR #14). Each was produced with Playwright + Chromium
(`--no-sandbox --use-gl=angle --use-angle=swiftshader`) against the real app.

- `followup-ground.png` — branch `followup/ground-concrete-grey`. The 3D ground
  reads as neutral concrete grey with the debug grid off; the cream stucco
  island separates crisply and still catches the contact shadow.

- `followup-export-light-trio.png` — branch `followup/export-light-sheets`. The
  exported plan, elevation and 3D view side by side, now a coherent light set
  (the plan and elevation render in the light print palette instead of dark).

- `followup-3dres-export.png` — branch `followup/3d-export-sheet-res`. The
  default WebGL 3D export now renders at sheet resolution (1600x1000), non-black
  and well framed, matching the plan and elevation sheets.
