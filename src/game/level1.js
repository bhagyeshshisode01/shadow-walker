// Level 1, "The Shadow Lift". Units: the wall is z = 0, the floor is y = 0.
// The layout was found by searching for rooms with long solutions; `npm run check` guards it.
// Boxes are [x0, x1, y0, y1, z0, z1]. Movable solids are drawn around x = 0 and slid by state[id].
const stand = (hw, top, z, depth, post) => [
  [-hw, hw, top - 0.2, top, z - depth, z + depth],
  [-post, post, 0, top - 0.2, z - post, z + post],
];

export const level = {
  number: 1,
  name: 'The Shadow Lift',
  par: 4,       // fewest rearrangements that solve it
  lampZ: 8,
  bounds: [-9.6, 9.6],
  solids: [
    { id: 'cabL', parts: [[-9.2, -5.7, 0, 3.7, 0.1, 0.85]] },
    { id: 'cabR', parts: [[5, 9.2, 0, 2, 0.1, 0.85]] },
    { id: 'clock', parts: [[1.85, 2.65, 0, 5.2, 0.1, 0.7]] },
    { id: 'shelf', parts: [[-6.9, -5.6, 4.42, 4.6, 0.05, 0.5]] },
    { id: 'book', move: 'x', parts: stand(0.6, 2.9, 3.8, 0.4, 0.08) },
    { id: 'stool', move: 'x', parts: stand(0.7, 4.7, 2.65, 0.35, 0.1) },
  ],
  range: { lx: [1.45, 1.45], ly: [1.8, 5.1], book: [-0.85, 3.15], stool: [-1.8, 1.6] },
  grid: { lx: 1, ly: 8, book: 7, stool: 6 },   // how finely the solver samples each control
  start: { lx: 1.45, ly: 5.1, book: -0.85, stool: -1.8 },
  spawn: { x: -8, y: 3.67 },
  door: { x: 7.8, y: 2, w: 0.9, h: 1.7 },
  keys: [{ x: 7.45, y: 4.75 }, { x: -3.3, y: 2.4 }],
};
export const MOVABLE = ['ly', 'book', 'stool'];
export const solid = (id) => level.solids.find((s) => s.id === id);
export const stars = (turns) => (turns <= level.par ? 3 : turns <= level.par + 3 ? 2 : 1);
