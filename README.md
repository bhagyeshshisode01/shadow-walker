# Shadow Walker

A short browser puzzle game. Arrange a lamp and furniture in 3D, then switch to 2D and walk across the shadows they cast on the attic wall. Switch back at any time: Wisp stays on the wall and rides whichever shadow he is standing on.

Built with Vite and Three.js for [oddbloop](https://theoddbloop.in). Work in progress.

```bash
npm install
npm run dev
```

## Models and shadows

Furniture and surfaces come from [Poly Haven](https://polyhaven.com) (CC0). `node scripts/outline.mjs public/models/*.glb` cuts each model into convex pieces and writes `src/game/shapes.js`, so the shadows Wisp walks on follow the real outline. `library/` holds compressed models waiting for later levels.

`npm run check` solves Level 1 with the real physics. It confirms the level still takes at least four rearrangements, needs all three movable objects, and can be won with imperfect jumps. Add `STORY=1` in front to print a solution (spoiler).
