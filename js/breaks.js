// The five breaks. All of them are lefts: the surfer goes left, with the wave on their left hand side of the picture. Pure data.
// Directions: x along the wave the way it peels, y up, z towards the shore. Colours are light, not paint: linear, 0 to 1.
export const BREAKS = [
  {
    id: 'waikiki', name: 'Waikiki', where: 'Hawaii', about: 'Soft and slow. The place to learn', time: 70, v: 7.0, c: 6.2,
    wave: { H: 2.6, L: 3, B: 0.85, ratio: 1.12, reach: 1.3, lip: 0.10, vary: 0.7 },
    look: { sun: [0.30, 0.74, 0.42], mie: 5e-6, exposure: 0.215, haze: 0.0011, cloud: { cover: 0.33, base: 900, deep: 850, size: 1400, high: 0.35, seed: 3 }, grade: [1.04, 1.16, 1.18, 0.5], tint: [1.0, 1.0, 1.0] },
    sea: { deep: [0.009, 0.092, 0.112], glow: [0.11, 0.54, 0.49], abs: [0.80, 0.190, 0.155], bed: 2.6, sand: [0.62, 0.56, 0.42], reef: [0.10, 0.12, 0.08], reefy: 0.42, foam: 0.42, wind: 1.0 },
    land: 'waikiki', shore: [330, 190],
    goals: [['snap', 3, 'Three snaps off the lip'], ['score', 8000, 'Score 8,000'], ['clean', 3000, 'Score 3,000 without a fall']],
  },
  {
    id: 'uluwatu', name: 'Uluwatu', where: 'Bali', about: 'Long walls under the cliffs, end of the day', time: 80, v: 8.2, c: 7.2,
    wave: { H: 3.7, L: 9, B: 3.17, ratio: 1.12, reach: 1.45, lip: 0.12, vary: 1 },
    look: { sun: [0.60, 0.20, -0.66], mie: 9e-6, exposure: 0.33, haze: 0.0016, cloud: { cover: 0.34, base: 1500, deep: 700, size: 1700, high: 0.62, seed: 11 }, grade: [1.03, 1.17, 1.14, 0.55], tint: [1.03, 1.0, 0.97] },
    sea: { deep: [0.012, 0.070, 0.088], glow: [0.20, 0.50, 0.40], abs: [0.80, 0.24, 0.28], bed: 1.9, sand: [0.52, 0.46, 0.34], reef: [0.10, 0.10, 0.06], reefy: 0.62, foam: 0.5, wind: 0.95 },
    land: 'uluwatu', shore: [260, 170],
    goals: [['cut', 3, 'Three cutbacks'], ['tube', 2, 'Stay barreled for 2 seconds'], ['score', 25000, 'Score 25,000']],
  },
  {
    id: 'pipeline', name: 'Pipeline', where: 'Hawaii', about: 'Heavy, hollow and close to the beach', time: 75, v: 9.2, c: 8.0,
    wave: { H: 4.7, L: 15, B: 3.17, ratio: 1.18, reach: 1.45, lip: 0.13, vary: 0.9 },
    look: { sun: [0.62, 0.50, 0.34], mie: 5e-6, exposure: 0.215, haze: 0.0013, cloud: { cover: 0.27, base: 1000, deep: 900, size: 1500, high: 0.35, seed: 23 }, grade: [1.04, 1.17, 1.18, 0.5], tint: [1.0, 1.0, 1.0] },
    sea: { deep: [0.007, 0.082, 0.120], glow: [0.085, 0.50, 0.50], abs: [0.85, 0.200, 0.145], bed: 1.7, sand: [0.66, 0.58, 0.42], reef: [0.09, 0.10, 0.07], reefy: 0.5, foam: 0.62, wind: 0.95 },
    land: 'pipeline', shore: [170, 95],
    goals: [['tube', 3.5, 'Stay barreled for 3.5 seconds'], ['spat', 1, 'Get spat out of a barrel'], ['score', 35000, 'Score 35,000']],
  },
  {
    id: 'teahupoo', name: "Teahupo'o", where: 'Tahiti', about: 'A thick slab on a shallow reef', time: 75, v: 9.6, c: 8.4,
    wave: { H: 5.4, L: 17, B: 3.17, ratio: 1.30, reach: 1.40, lip: 0.20, vary: 0.6 },
    look: { sun: [-0.20, 0.52, 0.62], mie: 4e-6, exposure: 0.215, haze: 0.0010, cloud: { cover: 0.40, base: 1100, deep: 1200, size: 1600, high: 0.25, seed: 31 }, grade: [1.04, 1.18, 1.2, 0.5], tint: [0.99, 1.0, 1.01] },
    sea: { deep: [0.004, 0.072, 0.125], glow: [0.065, 0.50, 0.56], abs: [0.85, 0.185, 0.120], bed: 1.4, sand: [0.60, 0.58, 0.46], reef: [0.12, 0.13, 0.09], reefy: 0.68, foam: 0.42, wind: 0.8 },
    land: 'teahupoo', shore: [620, 520],
    goals: [['tube', 5, 'Stay barreled for 5 seconds'], ['clean', 15000, 'Score 15,000 without a fall'], ['score', 40000, 'Score 40,000']],
  },
  {
    id: 'skeleton', name: 'Skeleton Bay', where: 'Namibia', about: 'A sand barrel that never seems to end', time: 115, v: 10.4, c: 8.0,
    wave: { H: 4.1, L: 22, B: 3.17, ratio: 1.08, reach: 1.45, lip: 0.11, vary: 0.8 },
    look: { sun: [0.90, 0.20, -0.30], mie: 17e-6, exposure: 0.33, haze: 0.0034, cloud: { cover: 0, base: 600, deep: 300, size: 900, high: 0.35, fog: 0.8, seed: 47 }, grade: [1.02, 1.15, 1.06, 0.55], tint: [1.03, 1.0, 0.96] },
    sea: { deep: [0.030, 0.072, 0.066], glow: [0.34, 0.48, 0.34], abs: [0.62, 0.27, 0.40], bed: 1.3, sand: [0.50, 0.40, 0.25], reef: [0.30, 0.25, 0.17], reefy: 0.15, foam: 0.75, wind: 0.8 },
    land: 'skeleton', shore: [62, 48],
    goals: [['tube', 9, 'Stay barreled for 9 seconds'], ['spat', 2, 'Get spat out twice'], ['score', 90000, 'Score 90,000']],
  },
];
