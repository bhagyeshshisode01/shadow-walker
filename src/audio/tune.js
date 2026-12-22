// "Rain on the Roof": a swung lo-fi loop in F minor, 92 BPM. Numbers are MIDI notes;
// each bar has 16 steps. `hook` is the whistle: [step, note, length in steps].
export const BEAT = 60 / 92, BAR = BEAT * 4, SWING = 0.6;
const A = [
  { root: 41, chord: [56, 60, 63, 67], hook: [[2, 72, 1], [3, 75, 3], [6, 72, 2], [8, 68, 3], [11, 70, 4]] },          // Fm9
  { root: 34, chord: [56, 61, 65, 72], hook: [[2, 73, 1], [3, 77, 3], [6, 73, 2], [8, 70, 5]] },                      // Bbm9
  { root: 39, chord: [55, 61, 65, 72], hook: [[2, 79, 1], [3, 77, 2], [5, 75, 3], [10, 73, 4]] },                     // Eb13
  { root: 44, chord: [55, 60, 63, 70], hook: [[0, 72, 6], [8, 67, 6]] },                                              // Abmaj9
  { root: 37, chord: [56, 60, 63, 65], hook: [[2, 68, 1], [3, 72, 3], [6, 77, 3], [9, 75, 2], [11, 72, 4]] },         // Dbmaj9
  { root: 43, chord: [58, 61, 65, 67], hook: [[2, 73, 3], [6, 70, 3], [10, 67, 4]] },                                 // Gm7b5
  { root: 36, chord: [58, 61, 64, 67], hook: [[0, 64, 2], [3, 67, 2], [6, 70, 2], [8, 73, 3], [11, 72, 4]] },         // C7b9
  { root: 41, chord: [56, 60, 63, 67], hook: [[0, 68, 4], [6, 65, 7]] },                                              // Fm9
];
const B = [
  { root: 37, chord: [53, 56, 60, 63], keys: [[10, 75], [12, 72], [14, 70]] }, { root: 39, chord: [55, 58, 61, 65], keys: [[3, 73], [6, 70]] },
  { root: 36, chord: [55, 58, 63, 67], keys: [[8, 70], [11, 72], [14, 75]] }, { root: 41, chord: [56, 60, 63, 67], keys: [[4, 79], [6, 75]] },
  { root: 37, chord: [53, 56, 60, 63], keys: [[10, 75], [12, 77], [14, 79]] }, { root: 39, chord: [55, 58, 61, 65], keys: [[2, 77], [5, 73]] },
  { root: 41, chord: [56, 60, 63, 67], keys: [[8, 72], [10, 70], [12, 68]] }, { root: 36, chord: [58, 63, 64, 70], keys: [[3, 73], [6, 72], [9, 70], [12, 67]] },
];
export const SONG = [...A, ...A, ...B, ...A, ...B];
export const PERIOD = 8;
