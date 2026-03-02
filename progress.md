Original prompt: I need to improve the mask system, so masks can be rigid cardboard cutouts that do not bend or stretch, or dynamic  rubberhose style, or rotoscoped realism. The goal is full possibilities.

Audit the entire system from the ground up, making our current skelton and its mode functional and discnernible from each. Add helpful tips to the menu with ? buttons. Suggest changes, refinements.

---

## Notes / audit findings
- `stepPosePhysics()` currently hard-overrides options to `cardboard` + `stretchEnabled=false`, so Rigidity/Elasticity toggles don’t function.
- `CONNECTIONS` is duplicated (`client/src/App.tsx` vs `client/src/engine/model.ts`), so Bone Dynamics UI changes don’t reach physics.
- Video export (`client/src/engine/export/video.ts`) draws bones/joints only; masks aren’t rendered into WebM.
- `client/src/engine/types.ts` was missing several engine types used elsewhere (timeline/video exports) and `jointMasks` was typed as `any`.

## 2026-03-02
- Background cleanup: removed duplicate overlay grid/rings and replaced `SystemGrid` with a subtle, sparse grid + reach rings + ground strip (skips the dense `finger` plot lines that read like background artifacts).
- Removed nipple `X` markers from the viewport (they were reading as background artifacts in the default pose).
