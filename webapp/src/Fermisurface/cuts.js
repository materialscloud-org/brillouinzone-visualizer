// The cut kernel: the cut box's settings, and the cut planes they stand for.
// Plain functions with no imports, so they can be tested on their own
// (cuts.test.js); the zone's corners are passed in.

/**
 * The preset directions. Each is one of the three ways to give a direction:
 * Cartesian (kx, ky, kz), a Miller plane normal (hkl) — b₁ is (100) — or a
 * real-space crystal direction [uvw] — a₁ is [100], the field direction
 * people quote in dHvA. Every direction can be written all three ways (see
 * `linkDirection`).
 */

// TODO: decide how much of this information can be placed directly inside matsci-parse?

export const PRESETS = [
  { label: "kx", by: "cartesian", values: [1, 0, 0] },
  { label: "ky", by: "cartesian", values: [0, 1, 0] },
  { label: "kz", by: "cartesian", values: [0, 0, 1] },
  { label: "b₁", by: "hkl", values: [1, 0, 0] },
  { label: "b₂", by: "hkl", values: [0, 1, 0] },
  { label: "b₃", by: "hkl", values: [0, 0, 1] },
  { label: "a₁", by: "uvw", values: [1, 0, 0] },
  { label: "a₂", by: "uvw", values: [0, 1, 0] },
  { label: "a₃", by: "uvw", values: [0, 0, 1] },
];

/** The default cut: off, along kz, through Γ. */
export const NO_CUT = {
  on: false,
  // The direction, as last given: "cartesian", "hkl" or "uvw", and its three
  // numbers. The other two forms are derived from it (see `linkDirection`).
  direction: { by: "cartesian", values: [0, 0, 1] },
  offset: 0, // along the normal, as a fraction of the way to the zone face
  flip: false, // cut away the other side
  slab: false, // keep a slab between two planes instead of a half
  thickness: 0.2, // slab thickness, as a fraction of the way to the zone face
  showVector: true, // draw the direction as an arrow (useCutArrow)
};

// --- vector helpers -------------------------------------------------------------
const dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
const cross = (u, v) => [
  u[1] * v[2] - u[2] * v[1],
  u[2] * v[0] - u[0] * v[2],
  u[0] * v[1] - u[1] * v[0],
];
const combine = (weights, vectors) =>
  [0, 1, 2].map((i) => weights.reduce((s, w, j) => s + w * vectors[j][i], 0));
const unitOf = (v) => {
  const length = Math.hypot(...v);
  return length ? v.map((x) => x / length) : null;
};

/** b1, b2, b3: the rows of the (row-major) reciprocal basis. */
function basisRows(reciprocalBasis) {
  return [0, 1, 2].map((i) =>
    Array.from(reciprocalBasis.data.slice(3 * i, 3 * i + 3)),
  );
}

/**
 * The real-space axes a1, a2, a3 from b1, b2, b3: ai · bj = 2π δij, so
 * ai = 2π (bj × bk) / (b1 · b2 × b3).
 */
function realAxes(b) {
  const volume = dot(b[0], cross(b[1], b[2]));
  return [0, 1, 2].map((i) =>
    cross(b[(i + 1) % 3], b[(i + 2) % 3]).map(
      (x) => (2 * Math.PI * x) / volume,
    ),
  );
}

/**
 * Indices for display: the smallest whole numbers in the same ratio when
 * there are some (up to 12), otherwise decimals with the largest at ±1.
 */
export function niceIndices(v) {
  const biggest = Math.max(...v.map(Math.abs));
  if (biggest < 1e-12) return [0, 0, 0];
  const scaled = v.map((x) => x / biggest);
  for (let m = 1; m <= 12; m++) {
    const whole = scaled.map((x) => x * m);
    if (whole.every((x) => Math.abs(x - Math.round(x)) < 1e-6))
      return whole.map((x) => Math.round(x) || 0);
  }
  return scaled.map((x) => Math.round(x * 1000) / 1000 || 0);
}

/**
 * One direction, written all three ways: the unit `normal` in Cartesian k,
 * the Miller indices `hkl` of the planes it is normal to (normal ∥ h b1 +
 * k b2 + l b3), and the crystal direction `uvw` (normal ∥ u a1 + v a2 +
 * w a3). Because ai · bj = 2π δij, hkl ∝ (n · a1, n · a2, n · a3) and
 * uvw ∝ (n · b1, n · b2, n · b3). The form it was given in is kept as typed;
 * the others are shown as `niceIndices`. `normal` is null for (0, 0, 0).
 */
export function linkDirection({ by, values }, reciprocalBasis) {
  const b = basisRows(reciprocalBasis);
  const a = realAxes(b);
  const vector =
    by === "hkl"
      ? combine(values, b)
      : by === "uvw"
        ? combine(values, a)
        : values;
  const normal = unitOf(vector);
  if (!normal) return { normal: null, hkl: values, uvw: values };
  return {
    normal,
    hkl: by === "hkl" ? values : niceIndices(a.map((ai) => dot(normal, ai))),
    uvw: by === "uvw" ? values : niceIndices(b.map((bi) => dot(normal, bi))),
  };
}

/**
 * The presets pointing the same way as the unit `normal` (several can: on a
 * cubic lattice kz, b₃ and a₃ coincide).
 */
export function matchingPresets(normal, reciprocalBasis) {
  if (!normal) return [];
  return PRESETS.filter((preset) => {
    const n = linkDirection(preset, reciprocalBasis).normal;
    return dot(n, normal) > 1 - 1e-9;
  });
}

/**
 * How far the zone reaches from Γ along the unit vector `n`: the largest
 * corner · n. A plane at that distance touches the zone face.
 */
export function zoneExtent(n, zoneVertices) {
  let extent = 0;
  for (let i = 0; i < zoneVertices.length; i += 3)
    extent = Math.max(
      extent,
      zoneVertices[i] * n[0] +
        zoneVertices[i + 1] * n[1] +
        zoneVertices[i + 2] * n[2],
    );
  return extent;
}

/**
 * The planes for `setCutPlanes`: one plane (it cuts away the side its
 * normal points to), or two facing planes keeping a slab.
 */
export function cutPlanes(cut, reciprocalBasis, zoneVertices) {
  if (!cut.on) return [];
  const unit = linkDirection(cut.direction, reciprocalBasis).normal;
  if (!unit) return [];
  const extent = zoneExtent(unit, zoneVertices);
  // Points are placed along the unflipped normal: `offset` means the same either way
  const at = (fraction) => unit.map((x) => x * fraction * extent);
  const minus = unit.map((x) => -x);

  if (!cut.slab)
    return [{ point: at(cut.offset), normal: cut.flip ? minus : unit }];
  // Two planes facing outwards keep what lies between them (flip has no say)
  const half = cut.thickness / 2;
  return [
    { point: at(cut.offset + half), normal: unit },
    { point: at(cut.offset - half), normal: minus },
  ];
}
