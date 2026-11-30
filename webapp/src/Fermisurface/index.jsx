import { useMemo, useState } from "react";
import { McResults } from "mc-react-library";
import { getBrillouinZone } from "bz-visualizer";

import { BZVisualizer } from "bz-visualizer/react";
import "bz-visualizer/style.css";
import CutBox from "./CutBox";
import { NO_CUT, cutPlanes } from "./cuts";
import { useCutArrow } from "./useCutArrow";
import { FermiInfo, SeekpathInfo } from "./InfoTables";

/**
 * The results for a loaded file (`{ kind, name, data }` from FileUpload):
 * the viewer and a summary, side by side (stacked on narrow screens). BXSF
 * files also get a box for cutting the surfaces open.
 */
export default function Fermisurface({ input, className = "" }) {
  // The cut belongs to one file: a new file starts uncut
  const [saved, setSaved] = useState({ input, cut: NO_CUT });
  const cut = saved.input === input ? saved.cut : NO_CUT;
  const setCut = (next) => setSaved({ input, cut: next });

  const isFermi = input?.kind === "fermi";
  // The zone's corners, for placing cuts relative to the zone face
  const zoneVertices = useMemo(
    () =>
      isFermi ? getBrillouinZone(input.data.reciprocalBasis).vertices : null,
    [input, isFermi],
  );
  const planes = useMemo(
    () =>
      isFermi ? cutPlanes(cut, input.data.reciprocalBasis, zoneVertices) : [],
    [cut, input, isFermi, zoneVertices],
  );

  // The widget itself, for drawing the cut's direction into its scene
  const [vis, setVis] = useState(null);
  useCutArrow(vis, cut, input?.data.reciprocalBasis, zoneVertices);

  // The energy slider spans every band, from the lowest energy to the
  // highest (relative to E_F): we don't know which part the user wants
  const energyRange = useMemo(() => {
    if (!isFermi) return undefined;
    const { bands, fermiEnergy } = input.data;
    let min = Infinity;
    let max = -Infinity;
    for (const band of bands)
      for (const e of band.data) {
        if (e < min) min = e;
        if (e > max) max = e;
      }
    // Outwards to whole slider steps (0.01 eV), so that E_F (0) is one of
    // the slider's stops: a range input only stops at min + n · step
    return [
      Math.floor((min - fermiEnergy) * 100) / 100,
      Math.ceil((max - fermiEnergy) * 100) / 100,
    ];
  }, [input, isFermi]);

  if (!input) return null;

  return (
    <div className={`space-y-3 px-2 sm:px-4 ${className}`}>
      <McResults resultKey={input} className="space-y-3">
        <h2 className="text-lg font-semibold text-slate-900">Results</h2>
        <div className="grid grid-cols-1 items-start gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <BZVisualizer
            ref={setVis}
            seekpath={isFermi ? undefined : input.data}
            fermi={isFermi ? input.data : undefined}
            cutPlanes={planes}
            energyRange={energyRange}
            // No click-to-interact guard: the mouse works on the viewer straight away
            clickToInteract={false}
            className="h-[560px]"
          />
          {isFermi ? (
            <div className="space-y-3">
              <FermiInfo {...input} />
              <CutBox
                cut={cut}
                onChange={setCut}
                reciprocalBasis={input.data.reciprocalBasis}
                zoneVertices={zoneVertices}
              />
            </div>
          ) : (
            <SeekpathInfo {...input} />
          )}
        </div>
      </McResults>
    </div>
  );
}
