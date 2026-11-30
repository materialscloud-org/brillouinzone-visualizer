import { useMemo } from "react";

import { PRESETS, linkDirection, matchingPresets, zoneExtent } from "./cuts";

function Segmented({ options, value, onChange, disabled }) {
  return (
    <div className="inline-flex overflow-hidden rounded border border-slate-300">
      {options.map((option) => (
        <button
          key={option}
          type="button"
          disabled={disabled}
          onClick={() => onChange(option)}
          className={`px-2 py-0.5 text-xs ${
            option === value
              ? "bg-slate-700 text-white"
              : "bg-white text-slate-700 hover:bg-slate-100"
          } disabled:opacity-50`}
        >
          {option}
        </button>
      ))}
    </div>
  );
}

/** Three index inputs, e.g. (hkl); NaN while typing ("-") is ignored. */
function IndexRow({ label, names, values, onChange, disabled, title }) {
  return (
    <div className="flex items-center gap-2" title={title}>
      <span className="w-16 font-mono text-slate-400">{label}</span>
      {values.map((m, i) => (
        <input
          key={i}
          type="number"
          step={1}
          value={m}
          onChange={(e) => {
            const value = Number(e.target.value);
            if (e.target.value !== "" && !Number.isNaN(value))
              onChange(values.map((x, j) => (j === i ? value : x)));
          }}
          disabled={disabled}
          className="w-14 rounded border border-slate-300 px-1 text-xs"
          aria-label={`${label} index ${names[i]}`}
        />
      ))}
    </div>
  );
}

/**
 * Cut the Fermi surfaces open: pick a direction and slide the plane through
 * the zone, removing one side or keeping a slab.
 *
 * The direction is one thing written three ways, kept in sync (see
 * `linkDirection` in cuts.js): a preset, the Miller indices (hkl) of the
 * planes it is normal to, and the crystal direction [uvw] — for dHvA, the
 * field direction, whose orbits lie in the cut planes. Editing any of them
 * updates the others. Distances are fractions of the way from Γ to the zone
 * face along the normal (0: through Γ, ±1: at the face).
 */
export default function CutBox({
  cut,
  onChange,
  reciprocalBasis,
  zoneVertices,
}) {
  const linked = useMemo(
    () => linkDirection(cut.direction, reciprocalBasis),
    [cut.direction, reciprocalBasis],
  );
  const active = useMemo(
    () => matchingPresets(linked.normal, reciprocalBasis).map((p) => p.label),
    [linked, reciprocalBasis],
  );
  // How far the zone reaches along this normal, to show distances in k units
  const extent = linked.normal ? zoneExtent(linked.normal, zoneVertices) : 0;
  const set = (change) => onChange({ ...cut, ...change });
  const setDirection = (by, values) => set({ direction: { by, values } });
  const off = !cut.on;

  return (
    <section className="rounded border border-slate-200 p-3 text-sm">
      <label className="mb-2 flex items-center gap-2 font-semibold text-slate-900">
        <input
          type="checkbox"
          checked={cut.on}
          onChange={(e) => set({ on: e.target.checked })}
        />
        Cut the Fermi surfaces
      </label>

      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="w-16 text-slate-400">Normal</span>
          {[0, 3, 6].map((start) => (
            <div
              key={start}
              className="inline-flex overflow-hidden rounded border border-slate-300"
            >
              {PRESETS.slice(start, start + 3).map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  disabled={off}
                  onClick={() => setDirection(preset.by, preset.values)}
                  className={`px-2 py-0.5 text-xs ${
                    active.includes(preset.label)
                      ? "bg-slate-700 text-white"
                      : "bg-white text-slate-700 hover:bg-slate-100"
                  } disabled:opacity-50`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          ))}
        </div>
        <IndexRow
          label="(hkl)"
          names="hkl"
          values={linked.hkl}
          onChange={(values) => setDirection("hkl", values)}
          disabled={off}
          title="Miller indices of the cut planes: normal ∥ h b₁ + k b₂ + l b₃"
        />
        <IndexRow
          label="[uvw]"
          names="uvw"
          values={linked.uvw}
          onChange={(values) => setDirection("uvw", values)}
          disabled={off}
          title="Crystal direction of the normal: u a₁ + v a₂ + w a₃ (for dHvA, the field direction)"
        />
        {!linked.normal && (
          <p className="text-xs text-amber-600">
            (0 0 0) has no direction: nothing is cut.
          </p>
        )}

        <div className="flex items-center gap-2">
          <span className="w-16 text-slate-400">Offset</span>
          <input
            type="range"
            min={-1}
            max={1}
            step={0.005}
            value={cut.offset}
            onChange={(e) => set({ offset: Number(e.target.value) })}
            onDoubleClick={() => set({ offset: 0 })}
            disabled={off}
            className="min-w-0 flex-1"
            aria-label="Plane offset from Γ"
            title="0: through Γ, ±1: at the zone face (double-click: through Γ)"
          />
          <span
            className="w-24 text-right font-mono text-xs text-slate-600"
            title="Distance from Γ, in the file's k units"
          >
            {cut.offset.toFixed(2)} · {(cut.offset * extent).toFixed(3)}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="w-16 text-slate-400">Keep</span>
          <Segmented
            options={["half", "slab"]}
            value={cut.slab ? "slab" : "half"}
            onChange={(keep) => set({ slab: keep === "slab" })}
            disabled={off}
          />
          {!cut.slab && (
            <button
              type="button"
              disabled={off}
              onClick={() => set({ flip: !cut.flip })}
              className="rounded border border-slate-300 px-2 py-0.5 text-xs text-slate-700 hover:bg-slate-100 disabled:opacity-50"
            >
              Other side
            </button>
          )}
        </div>

        <label className="flex items-center gap-2 text-slate-700">
          <input
            type="checkbox"
            checked={cut.showVector}
            onChange={(e) => set({ showVector: e.target.checked })}
            disabled={off}
          />
          Show cut vector
        </label>

        {cut.slab && (
          <div className="flex items-center gap-2">
            <span className="w-16 text-slate-400">Thickness</span>
            <input
              type="range"
              min={0.01}
              max={2}
              step={0.01}
              value={cut.thickness}
              onChange={(e) => set({ thickness: Number(e.target.value) })}
              disabled={off}
              className="min-w-0 flex-1"
              aria-label="Slab thickness"
              title="As a fraction of the way from Γ to the zone face"
            />
            <span className="w-24 text-right font-mono text-xs text-slate-600">
              {cut.thickness.toFixed(2)} · {(cut.thickness * extent).toFixed(3)}
            </span>
          </div>
        )}

        <p className="text-xs text-slate-400">
          Offset and thickness are fractions of the way from Γ to the zone face
          along the normal, then the same in the file&apos;s k units. The view
          updates without recomputing the surfaces.
        </p>
      </div>
    </section>
  );
}
