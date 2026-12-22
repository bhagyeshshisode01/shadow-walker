# Shadow Walker — build brief (Session 1: vertical slice)

Concept page (look, levels, art notes): https://claude.ai/artifact/6nACame1XyEQhjTDeygec6

## What it is
A short browser puzzle game for **oddbloop** (theoddbloop.in, a portfolio of small web games and tools).
The hero, **Wisp**, is a shadow-puppet creature living on an attic wall. The player arranges a lamp and furniture in **3D**, then presses one button to switch to **2D** and run/jump across the **shadows** those objects cast on the wall. Shadows are the only solid ground.

Full game: 4 levels, each solvable in under ~1 minute once the trick is found. **This session builds Level 1 only, at final quality.**

## Session 1 goal
Level 1 fully playable, **challenging** (a real "aha", not one obvious lever) and **visually polished**. Gate: it must be both fun and beautiful before we build more levels.

## Tech
- Vite + plain JavaScript (ES modules) + Three.js (current stable) + Three.js post-processing (EffectComposer, bloom).
- No backend, no stored data. One static build.
- Vite `base: './'` so the build works when served under a sub-path.
- Target 60 fps on a mid-range phone; keep total download small (no huge models; prefer primitives + small CC0 assets).

## Player journey
- oddbloop card → title page (`src/home.js`) → Play → three guide frames (`src/guide.js`) → Level 1.
- Title page: a lit wall where the light follows the pointer and the title's shadow carries Wisp. Game files load behind it.
- Guide frames are the real room held still, with labels pinned to real objects; OK, OK, Start (or Skip). A level with a new twist should get its own frame.

## Core mechanics
- **3D mode (arrange):** drag the lamp along its rail; drag/slide marked objects; (later levels: rotate). Shadows update live.
- **Switch:** Space on desktop, a big pill button bottom-centre on phones. ~1 s animated transition: camera swoops flat onto the wall; furniture fades out; shadows "set" into ink.
- **2D mode (walk):** run left/right, jump. Collision shapes = shadow outlines computed analytically, not from pixels: project each object corner from the light onto the wall plane z=0 (`p = L + t·(v − L)`, `t = L.z / (L.z − v.z)`), take the 2D outline. Objects are boxes/cylinders.
- **Light hurts Wisp:** Wisp must stay in shadow. Lit wall is passable only by a short jump (~0.4 s grace); longer exposure = Wisp dissolves and returns to the last 2D entry.
- **Wisp rides shadows (added after playtest feedback that the first version was far too easy):** switching back to 3D leaves Wisp on the wall, and he is carried by the shadow he stands on. Lowering the lamp lifts shadows, near objects most. If a drag would squash him, the object refuses to move ("Wisp is in the way").
- **Free switching instead of a move budget:** a level is a chain of arrange → walk → arrange. Stars (1–3) come from the number of rearrangements against par.
- Dying returns Wisp to where he stood at the last switch to 2D. Restart: R / restart icon.

## Level 1 — "The Shadow Lift" (replaces "The Book Bridge")
- Three controls, one axis each: the lamp moves up/down; the book lectern and the plant stand slide sideways. A tall clock splits the wall.
- The door is locked: collect two keys first.
- The layout came from an automated search. The shortest solution found takes 4 rearrangements (par), and all three controls are needed. `npm run check` guards this; run it after any change to the level, the models or the physics.
- The user confirmed the difficulty of the box-furniture version on 2026-12-22. This version uses real models and was re-tuned to the same measure; every later level should be slightly harder.

## Real models (from the user's feedback, 2026-12-22)
- Every level gets different props, chosen because their silhouettes matter to the puzzle. Use public CC0 models (Poly Haven), not hand-built boxes.
- Workflow: compress with `gltf-transform optimize` (meshopt, WebP, 1024 px) → `public/models/` → `node scripts/outline.mjs` → use in the level's `props`. Aim for 2–3 MB per level.
- `fill` on a prop squares off its mouldings for collision only, so slivers never act as footholds. Shadows topping out below 0.6 are not ground.
- `library/` holds the models already picked for Levels 2–4.

## Sound
- All sound is synthesised in code (`src/audio/`), no audio files. `tune.js` holds the notes, `engine.js` the instruments, `index.js` the browser side. The engine also runs in an `OfflineAudioContext`, which is how levels are measured.
- The first version, a slow music-box waltz with in-key action sounds, was rejected as boring, lullaby-like and hard to tell apart from the actions. Don't go back to it.
- Music: a swung lo-fi loop at 92 BPM (electric piano, round bass, lazy drums, vinyl crackle, tape wobble) with a hook played by dusty piano in 3D and a whistling ghost in 2D. Busier drums in 2D; each key adds a layer; lamp height opens the electric piano.
- Weather: rain, wind and random thunder; dull inside the wall. The window shows the same storm, and lightning comes just before its thunder.
- Actions: dry, close and brighter than the music, never notes or music instruments: paper flicks, wood, metal, and Wisp's small chirps. The music dips briefly under them.
- Later levels: keep a groove and a personality, with a different weather and lead sound each.

## Visual targets (the main focus)
- Warm night attic: pale wall, deep plum shadows (#2a2238), lamp/exit glow (#f3c35c), movable objects vermilion (#e8553a) so players know what they can touch.
- Soft real-time shadows in 3D (PCF soft / VSM), crisp shadow edges in 2D.
- Lamp: bloom glow, visible light beam with floating dust particles, subtle warm flicker; lamp sways slightly on its cord.
- Props: better than plain boxes — rounded/bevelled furniture, wood texture, a few CC0 assets (Poly Haven, Kenney, Quaternius) if small.
- The switch is a moment: camera ease, shadows turn into animated ink with softly moving edges; reverse on the way back.
- Wisp: squash-and-stretch on jump/land, reactive ears, faint ink trail, dissolves at the edges when touching light.
- UI: level name top-left, timer top-right, mode pill bottom-centre, move counter; springy micro-interactions. Minimal text.

## Controls
| Action | Desktop | Phone |
|---|---|---|
| Switch 3D ⇄ 2D | Space | Pill button |
| Move lamp / object | Drag | Drag |
| Walk / jump (2D) | ←/→ or A/D, W or ↑ to jump | Arrows under the left thumb, Jump button under the right (tapping the top half also jumps) |
| Restart | R | Restart icon |
| Sound on/off | M | Speaker icon |
| Exit to title page | Esc or exit icon | Exit icon or the back button |

## Quality bar (required before calling anything done)
Review the rendered game in a real browser at **desktop (1280×800) and phone (375×812)** widths, in **light and dark** OS colour scheme; fix layout, alignment, colour and performance issues first. Check that it actually plays: reachable solution, no stuck states, no sideways page scroll.

- The app's browser pane sometimes caps any page at about 1 frame a second (seen on Feel a Minute too). Before chasing a slowdown there, compare with another page in the same tab.

## Deploy
- Vercel project `shadow-walker`, live at https://shadow-walker-sigma.vercel.app. (`shadow-walker.vercel.app` belongs to someone else; never point at it.) Release by pushing to `main` on https://github.com/bhagyeshshisode01/shadow-walker; Vercel publishes it. Never upload from the laptop with `vercel deploy`.
- The public address is https://theoddbloop.in/shadow-walker, through rewrites in the `oddbloop` repo's `vercel.json`. On Vercel the build uses base `/shadow-walker/`, elsewhere `./`.
- Optional later: a "tries so far" counter using the existing feel-a-minute API pattern (fixed-size storage only).

## Later sessions
- Session 2: Level 2 "The Rocking Horse" (stepladder, rocking chair, horse statue; new twist: objects can be turned) and Level 3 "The Restless Lamp" (chandelier, spinning wheel, vase; new twist: some shadows move while you walk).
- Session 3: Level 4 "The Face in the Wall" (marble bust, mirror and earlier props; combine several shadows into one shape to make the way out), end screen ("One object can cast endless different shadows. You only ever saw the wall."), performance pass, deploy.
