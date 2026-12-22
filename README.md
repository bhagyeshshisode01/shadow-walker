# Shadow Walker

A short browser puzzle game. Arrange a lamp and furniture in 3D, then switch to 2D and walk across the shadows they cast on the attic wall. Switch back at any time: Wisp stays on the wall and rides whichever shadow he is standing on.

Built with Vite and Three.js for [oddbloop](https://theoddbloop.in). Work in progress.

```bash
npm install
npm run dev
```

`npm run check` solves Level 1 with the real physics. It confirms the level still takes at least four rearrangements, needs all three movable objects, and can be won with imperfect jumps. Add `STORY=1` in front to print a solution (spoiler).
