// Trail junctions and landmarks use world coordinates, shared by the atlas,
// the walking surface and the forest clearings.
const overlook = { x: 313, z: -499 }
export const caveMouth = { name: 'Harrenhal', x: -335, z: -542, level: 18, radius: 10 }
export const trailheads = [
  { name: caveMouth.name, x: caveMouth.x, z: -529, pitch: 0.018 },
  { name: 'The Frostfangs', x: 174, z: -370 },
  { name: 'Last Hearth', x: -560, z: -430 },
  { name: 'Skagos', x: -124, z: -424, pitch: 0.012 },
  { name: 'Bloody Gate', ...overlook, heading: 2.42, pitch: 0.335 },
  { name: 'Stoney Sept', x: 542, z: -408 },
  { name: 'Casterly Rock', x: -584, z: -94 },
  { name: 'Driftmark', x: 598, z: 204 },
  { name: 'Dornish Marshes', x: -481, z: 434 },
  { name: 'Hellholt', x: 76, z: 468 },
  { name: 'Sunspear', x: 558, z: 475 },
]
export const ponds = [
  { x: -284, z: -457, w: 78, d: 49 },
  { x: 545, z: -483, w: 89, d: 58 },
  { x: 360, z: -290, w: 36, d: 51 },
  { x: -560, z: 41, w: 66, d: 95 },
  { x: -500, z: 371, w: 88, d: 51 },
  { x: -595, z: 399, w: 45, d: 39 },
  { x: -378, z: 388, w: 23, d: 31 },
  { x: -246, z: 473, w: 44, d: 54 },
  { x: 301, z: 417, w: 81, d: 65 },
  { x: 650, z: -139, w: 67, d: 55 },
  { x: 546, z: 266, w: 58, d: 37 },
]
export const crossings = [
  { x: 19, z: -450, w: 5, d: 36, y: 2.6, rise: 0, arch: 1.36, across: true },
  { x: 520, z: 58, w: 5, d: 30, y: 2.6, rise: 0, arch: 1.14, stone: true },
]
export const lodges = [
  { x: -560, z: -442, level: 7, radius: 11, name: 'Last Hearth', style: 'cabin' },
  { x: 406, z: -485, level: 6, radius: 10, name: 'Spruce Cabin', style: 'cabin' },
  { x: -599, z: -104, level: 7, radius: 11, name: 'Casterly Rock Inn', style: 'round' },
  { x: 606, z: 190, level: 5, radius: 10, name: 'Fern Cottage', style: 'round' },
  { x: -117, z: 411, level: 7, radius: 10, name: 'Hazel Farm', style: 'farm' },
  { x: 573, z: 461, level: 9, radius: 10, name: 'Suncrest Farm', style: 'farm' },
]
export const outposts = [
  { x: -406, z: -403, level: 5, radius: 7 },
  { x: 197, z: -498, level: 6, radius: 7 },
  { x: 666, z: -308, level: 8, radius: 7 },
  { x: -487, z: 444, level: 3, radius: 7 },
  { x: -668, z: 175, level: 6, radius: 8 },
  { x: 396, z: 412, level: 4, radius: 7 },
  { x: 633, z: 296, level: 7, radius: 7 },
]
export const shelter = { x: -124, z: -459, level: 5, radius: 13 }
// Castles stand on levelled ground beside a trail. `turn` is the way the gate
// faces: 0 looks south, a quarter turn looks east, a half turn north.
const east = Math.PI / 2, north = Math.PI
export const castles = [
  { name: 'Casterly Rock', x: -604, z: -159, level: 9, radius: 26, turn: east, plan: 'court', from: [-565.7, -146.6] },
  { name: 'Driftmark', x: 663, z: 184, level: 9, radius: 24, turn: 0, plan: 'round', from: [632, 223.3] },
  { name: 'Riverrun', x: -139, z: -107, level: 4.2, radius: 24, turn: north, plan: 'court', from: [-130.6, -145.7] },
  { name: 'Sunspear', x: 483, z: 475, level: 11.6, radius: 26, turn: east, plan: 'round', from: [511.6, 455.6] },
  { name: 'Last Hearth', x: -515, z: -365, level: 5.2, radius: 24, turn: north, plan: 'keep', from: [-513, -399.6] },
  { name: 'Harrenhal', x: -390, z: -564, level: 21, radius: 28, turn: 0, plan: 'ruin', from: [-410, -520.4] },
  { name: 'Moat Cailin', x: 170, z: -100, level: 6, radius: 22, turn: east, plan: 'ruin', from: [194, -112] },
  { name: 'Stoney Sept', x: 507, z: -378, level: 13, radius: 20, turn: north, plan: 'abbey', from: [503.6, -401.2] },
  { name: 'Shipbreaker Bay', x: 125, z: 245, level: 6.2, radius: 24, turn: north, plan: 'keep', from: [120.6, 213.6] },
  { name: 'Skagos', x: -87, z: -433, level: 5.1, radius: 19, turn: 0, plan: 'keep', from: [-101.1, -413.8] },
  { name: 'The Frostfangs', x: 262, z: -390, level: 5.2, radius: 20, turn: 0, plan: 'court', from: [251.5, -367.3] },
  { name: 'Dornish Marshes', x: -483, z: 490, level: 5.6, radius: 20, turn: north, plan: 'round', from: [-499.3, 440] },
  { name: 'Hellholt', x: 99, z: 523, level: 21.6, radius: 22, turn: north, plan: 'ruin', from: [113.4, 500.2] },
  { name: 'Oldtown', x: -300, z: 108, level: 3.7, radius: 22, turn: east, plan: 'keep', from: [-274.5, 112.4] },
  { name: 'Rosby', x: 269, z: 294, level: 6.6, radius: 22, turn: 0, plan: 'court', from: [277, 321.4] },
]
export const landmarks = [
  ...castles,
  caveMouth,
  shelter,
  { ...overlook, level: 39, radius: 5 },
  { x: 76, z: 454, level: 30, radius: 16 },
  { x: 558, z: 457, level: 9, radius: 12 },
  { x: -584, z: -104, level: 7, radius: 9 },
  { x: 542, z: -408, level: 3, radius: 9 },
  { x: 174, z: -370, level: 5, radius: 13, wooded: true },
]

// Round the bends without moving intersections at either end of a trail.
function trail(points, junctions) {
  const path = [points[0]]
  for (let i = 1; i < points.length - 1; i++) {
    const [x, z] = points[i]
    if (junctions.has(points[i].join())) {
      path.push(points[i])
      continue
    }
    const toward = ([a, b]) => {
      const t = Math.min(0.38, 18 / Math.hypot(a - x, b - z))
      return [(a - x) * t, (b - z) * t]
    }
    const [ax, az] = toward(points[i - 1]),
      [bx, bz] = toward(points[i + 1])
    for (let k = 0; k <= 5; k++) {
      const a = (1 - k / 5) ** 2,
        b = (k / 5) ** 2
      path.push([x + ax * a + bx * b, z + az * a + bz * b])
    }
  }
  path.push(points.at(-1))
  return path
}

// prettier-ignore
const routes = [
  // The high road, the tarn circuits and two approaches from the valley.
  [[127,-210],[134,-246],[165,-265],[146,-306],[174,-344],[174,-370]],
  [[174,-370],[174,-382],[169,-395],[180,-409],[175,-426],[185,-446],[219,-474],[213,-501]],
  [[213,-501],[170,-538],[99,-532],[79,-476],[52,-450],[37,-450],[1,-450],[-18,-450],[-79,-389],[-161,-398],[-217,-369],[-282,-377],[-322,-355],[-395,-389]],
  [[-395,-389],[-466,-411],[-517,-396],[-560,-430]],
  [[-560,-430],[-662,-402],[-710,-474],[-649,-545],[-561,-522],[-483,-554],[-383,-508],[-335,-529],[-292,-546],[-175,-519],[-117,-482],[-161,-398]],
  [[-317,-133],[-325,-184],[-369,-248],[-343,-298],[-395,-389]],
  [[-343,-298],[-281,-314],[-218,-300],[-165,-335],[-102,-312],[-79,-389]],
  [[174,-370],[236,-375],[292,-347],[341,-390],[412,-371],[469,-395],[542,-408]],
  [[213,-501],[273,-453],[362,-491],[417,-466],[461,-548],[542,-565],[679,-548],[692,-450],[633,-389],[542,-408]],
  [[417,-466],[415,-421],[469,-395]],
  [[292,-347],[278,-274],[300,-174],[339,-101],[331,-22],[263,-29],[240,-45]],
  [[633,-389],[598,-340],[657,-295],[594,-249],[554,-192],[512,-204],[459,-151],[407,-111],[339,-101]],
  [[412,-371],[447,-321],[427,-247],[459,-151]],
  // Western woodland and marshes.
  [[-350,-83],[-421,-105],[-466,-75],[-535,-112],[-584,-94]],
  [[-584,-94],[-643,-88],[-687,16],[-652,87],[-678,185]],
  [[-584,-94],[-552,-186],[-634,-237],[-662,-306],[-662,-402]],
  [[-552,-186],[-493,-233],[-411,-205],[-369,-248]],
  [[-330,63],[-386,22],[-453,48],[-422,136],[-480,177],[-569,172],[-617,214],[-678,185]],
  [[-466,-75],[-439,-50],[-453,48]],
  [[-678,185],[-701,274],[-655,333],[-680,418],[-613,479],[-542,454],[-481,434]],
  [[-263,175],[-283,247],[-351,288],[-419,266],[-480,177]],
  [[-419,266],[-470,299],[-589,280],[-655,333]],
  [[-481,434],[-432,449],[-373,438],[-321,481],[-308,539],[-204,560],[-143,497],[-117,419]],
  [[-351,288],[-317,352],[-333,415],[-373,438]],
  // The south ridge and eastern canopy.
  [[-54,287],[-108,341],[-172,352],[-213,389],[-117,419]],
  [[-117,419],[-39,394],[38,442],[76,468]],
  [[76,468],[127,512],[182,500],[220,539],[301,511],[369,538],[432,487],[413,417]],
  [[111,216],[83,247],[124,313],[85,368],[105,409],[76,468]],
  [[124,313],[196,354],[290,316],[346,341],[413,417]],
  [[335,174],[393,205],[402,276],[346,341]],
  [[413,417],[466,384],[496,430],[521,471],[558,475]],
  [[558,475],[645,516],[705,474],[677,396],[699,348],[643,314]],
  [[643,314],[566,339],[506,316],[466,384]],
  [[643,314],[669,255],[629,220],[598,204]],
  [[393,205],[468,171],[530,206],[598,204]],
  [[598,204],[566,152],[523,128],[520,84],[520,32],[500,-17],[538,-74],[554,-192]],
  [[520,32],[596,6],[664,27],[735,-53],[739,-177],[693,-210],[594,-249]],
  [[331,-22],[406,5],[458,-42],[500,-17]],
  // Skagos, the pass and the short spur to the overlook.
  [[-161,-398],[-146,-414],[-124,-424]],
  [[-79,-389],[-94,-411],[-124,-424]],
  [[-124,-424],[-124,-451]],
  [[273,-453],[255,-479],[273,-504],[303,-522]],
  [[303,-522],[332,-511],[362,-491]],
  [[303,-522],[overlook.x,overlook.z]],
  [[-335,-529],[caveMouth.x,caveMouth.z]],
  // A short spur from the trail through each castle gate.
  ...castles.map(({ x, z, turn, radius, from, plan }) => {
    const out = (d) => [Math.round(x + d * Math.sin(turn)), Math.round(z + d * Math.cos(turn))]
    return [from, out(radius + 2), out(plan === 'abbey' ? 9 : 5)]
  }),
]
const junctions = new Set(routes.flatMap((path) => [path[0].join(), path.at(-1).join()]))
export const trails = routes.map((path) => trail(path, junctions))
