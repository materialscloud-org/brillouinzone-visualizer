// Run with `pnpm test` (Node's built-in test runner; no setup needed).
import assert from "node:assert/strict";
import { test } from "node:test";

import {
  cutPlanes,
  linkDirection,
  matchingPresets,
  NO_CUT,
  niceIndices,
  PRESETS,
  zoneExtent,
} from "./cuts.js";

const basis = (rows) => ({
  rows: 3,
  cols: 3,
  data: Float64Array.from(rows.flat()),
});
// Simple cubic, b = 2: the zone is the cube [-1, 1]³
const cubic = basis([
  [2, 0, 0],
  [0, 2, 0],
  [0, 0, 2],
]);
const cube = [-1, 1].flatMap((x) =>
  [-1, 1].flatMap((y) => [-1, 1].flatMap((z) => [x, y, z])),
);
const close = (a, b) =>
  a.forEach((x, i) => assert.ok(Math.abs(x - b[i]) < 1e-12, `${a} vs ${b}`));

// Hexagonal, built from its real-space axes: a1 = (1, 0, 0), a2 at 120°,
// c = 1.6; bi = 2π (aj × ak) / (a1 · a2 × a3), computed here independently
const r3 = Math.sqrt(3);
const a = [
  [1, 0, 0],
  [-0.5, r3 / 2, 0],
  [0, 0, 1.6],
];
const cross = (u, v) => [
  u[1] * v[2] - u[2] * v[1],
  u[2] * v[0] - u[0] * v[2],
  u[0] * v[1] - u[1] * v[0],
];
const volume = a[0].reduce((s, x, i) => s + x * cross(a[1], a[2])[i], 0);
const hexagonal = basis(
  [0, 1, 2].map((i) =>
    cross(a[(i + 1) % 3], a[(i + 2) % 3]).map(
      (x) => (2 * Math.PI * x) / volume,
    ),
  ),
);
const link = (by, values, b) => linkDirection({ by, values }, b);

test("on a cubic lattice kz, (001) and [001] are one direction", () => {
  for (const [by, values] of [
    ["cartesian", [0, 0, 1]],
    ["hkl", [0, 0, 1]],
    ["uvw", [0, 0, 1]],
  ]) {
    const d = link(by, values, cubic);
    close(d.normal, [0, 0, 1]);
    assert.deepEqual(
      [d.hkl, d.uvw],
      [
        [0, 0, 1],
        [0, 0, 1],
      ],
    );
  }
  const s = Math.SQRT1_2;
  close(link("hkl", [1, 1, 0], cubic).normal, [s, s, 0]);
});

test("on a hexagonal lattice [100] is the (2 -1 0) normal, (100) points along [2 1 0]", () => {
  const field = link("uvw", [1, 0, 0], hexagonal); // a field along a1
  close(field.normal, [1, 0, 0]);
  assert.deepEqual(
    field.hkl,
    [1, -0.5, 0].map((x) => x * 2),
  ); // (2 -1 0)
  const planes = link("hkl", [1, 0, 0], hexagonal); // along b1
  assert.deepEqual(planes.uvw, [2, 1, 0]);
  // The two directions are 30° apart: [100] is not the (100) normal here
  const cos = field.normal.reduce((s, x, i) => s + x * planes.normal[i], 0);
  assert.ok(Math.abs(cos - r3 / 2) < 1e-12);
  // and c is both [001] and the (001) normal
  assert.deepEqual(link("uvw", [0, 0, 1], hexagonal).hkl, [0, 0, 1]);
});

test("the typed form is kept as is; the others are reduced to small whole numbers", () => {
  assert.deepEqual(link("hkl", [2, 0, 0], cubic).hkl, [2, 0, 0]);
  assert.deepEqual(link("hkl", [2, 0, 0], cubic).uvw, [1, 0, 0]);
  assert.deepEqual(niceIndices([0.5, 0.25, 0]), [2, 1, 0]);
  assert.deepEqual(niceIndices([1, Math.SQRT2, 0]), [0.707, 1, 0]);
  assert.equal(link("hkl", [0, 0, 0], cubic).normal, null);
});

test("each preset is recognised, with any others pointing the same way", () => {
  for (const preset of PRESETS) {
    const n = linkDirection(preset, hexagonal).normal;
    assert.ok(matchingPresets(n, hexagonal).includes(preset));
  }
  // Hexagonal with a1 along x: b2 lies along y, a1 along x
  const labels = (n, b) => matchingPresets(n, b).map((p) => p.label);
  assert.deepEqual(labels([0, 1, 0], hexagonal), ["ky", "b₂"]);
  assert.deepEqual(labels([1, 0, 0], hexagonal), ["kx", "a₁"]);
  // Cubic: the axis, the b-vector and the a-vector coincide
  assert.deepEqual(labels([0, 0, 1], cubic), ["kz", "b₃", "a₃"]);
  assert.deepEqual(labels([0.6, 0.8, 0], cubic), []);
});

test("the zone reaches the face at extent 1 along kz, √2 along (110)", () => {
  assert.equal(zoneExtent([0, 0, 1], cube), 1);
  const s = Math.SQRT1_2;
  assert.ok(Math.abs(zoneExtent([s, s, 0], cube) - Math.SQRT2) < 1e-12);
});

test("a half cut sits at offset × extent; flip only turns the normal", () => {
  const cut = { ...NO_CUT, on: true, offset: 0.5 };
  assert.deepEqual(cutPlanes(cut, cubic, cube), [
    { point: [0, 0, 0.5], normal: [0, 0, 1] },
  ]);
  assert.deepEqual(cutPlanes({ ...cut, flip: true }, cubic, cube), [
    { point: [0, 0, 0.5], normal: [-0, -0, -1] },
  ]);
});

test("a slab keeps what lies between two outward planes, flip or not", () => {
  const cut = {
    ...NO_CUT,
    on: true,
    slab: true,
    thickness: 0.2,
  };
  for (const flip of [false, true]) {
    const [top, bottom] = cutPlanes({ ...cut, flip }, cubic, cube);
    close(top.point, [0, 0, 0.1]);
    close(top.normal, [0, 0, 1]);
    close(bottom.point, [0, 0, -0.1]);
    close(bottom.normal, [0, 0, -1]);
  }
});

test("off, or no normal: no planes", () => {
  assert.deepEqual(cutPlanes(NO_CUT, cubic, cube), []);
  const none = {
    ...NO_CUT,
    on: true,
    direction: { by: "hkl", values: [0, 0, 0] },
  };
  assert.deepEqual(cutPlanes(none, cubic, cube), []);
});
