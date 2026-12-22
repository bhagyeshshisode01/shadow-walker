// Level 1, "The Shadow Lift". Units: the wall is z = 0, the floor is y = 0.
// The layout was found by searching for rooms with long solutions; `npm run check` guards it.
// Props are real models: size is [width, height, depth], at is the middle of the base. A prop's shadow
// comes from its outline in shapes.js. Boxes are [x0, x1, y0, y1, z0, z1].
// Movable solids are placed around x = 0 and slid by state[id]; their first prop is the handle.
export const level = {
  number: 1,
  name: 'The Shadow Lift',
  par: 4,       // fewest rearrangements that solve it
  lampZ: 8,
  bounds: [-9.6, 9.6],
  solids: [
    { id: 'left', props: [
      { model: 'GothicCommode_01', size: [3.5, 3.7, 0.95], at: [-7.547, 0, 0.6], fill: [1, 0.97] },
    ] },
    { id: 'right', props: [
      { model: 'GothicCommode_01', size: [2, 2.191, 0.9], at: [5.982, 0, 0.55], fill: [1, 0.97] },
      { model: 'ClassicNightstand_01', size: [1.9, 2.191, 0.9], at: [7.952, 0, 0.55], fill: [1, 0.97] },
    ] },
    { id: 'clock', props: [
      { model: 'vintage_grandfather_clock_01', size: [1.35, 5.2, 0.7], at: [2.25, 0, 0.45], fill: [1, 0.84] },
    ] },
    { id: 'shelf', boxes: [[-6.9, -5.6, 4.42, 4.6, 0.05, 0.5]] },
    { id: 'low', move: 'x', props: [
      { model: 'side_table_tall_01', size: [1.3, 2.9, 0.975], at: [0, 0, 3.8] },
    ] },
    { id: 'tall', move: 'x', props: [
      { model: 'side_table_tall_01', size: [1.5, 4.7, 1.125], at: [0, 0, 2.215] },
    ] },
  ],
  range: { lx: [1.45, 1.45], ly: [2.061, 4.489], low: [-0.85, 3.15], tall: [-2.02, 1.076] },
  grid: { lx: 1, ly: 8, low: 7, tall: 6 },   // how finely the solver samples each control
  start: { lx: 1.45, ly: 4.489, low: -0.85, tall: -2.02 },
  spawn: { x: -8, y: 3.687 },
  door: { x: 7.782, y: 2.191, w: 0.9, h: 1.7 },
  keys: [{ x: 7.4, y: 4.55 }, { x: -3.3, y: 2.4 }],
};
export const MOVABLE = ['ly', 'low', 'tall'];
export const solid = (id) => level.solids.find((s) => s.id === id);
export const stars = (turns) => (turns <= level.par ? 3 : turns <= level.par + 3 ? 2 : 1);
