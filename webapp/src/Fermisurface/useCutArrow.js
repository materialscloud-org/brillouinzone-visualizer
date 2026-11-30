import { useEffect } from "react";
import { ArrowHelper, Color, Vector3 } from "three";
import { CSS2DObject } from "three/addons/renderers/CSS2DRenderer.js";

import { linkDirection, zoneExtent } from "./cuts";

const COLOR = 0xe8590c;

/**
 * While the cut is on (and `showVector`), draw its direction as an arrow
 * labelled "v" from Γ to a little past the zone face (for dHvA: the field
 * direction), on top of everything. It goes straight into the viewer's
 * three.js scene, and is left out of the camera framing.
 */
export function useCutArrow(vis, cut, reciprocalBasis, zoneVertices) {
  useEffect(() => {
    if (!vis || !cut.on || !cut.showVector || !zoneVertices) return;
    const { normal } = linkDirection(cut.direction, reciprocalBasis);
    if (!normal) return;
    const length = 1.25 * zoneExtent(normal, zoneVertices);
    const arrow = new ArrowHelper(
      new Vector3(...normal),
      new Vector3(),
      length,
      COLOR,
      0.12 * length,
      0.06 * length,
    );
    arrow.userData.excludeFromFit = true;
    // Drawn over everything: it mostly runs inside the zone and the surfaces
    for (const part of [arrow.line, arrow.cone]) {
      part.material.depthTest = false;
      part.renderOrder = 10;
    }
    // The label: an HTML element drawn by the viewer's label layer, styled
    // like the others; the arrow points along its local +y, so the tip is there
    const div = document.createElement("div");
    div.className = "bzv-label";
    div.style.color = `#${new Color(COLOR).getHexString()}`;
    div.innerHTML = "<b><i>v</i></b>";
    const label = new CSS2DObject(div);
    label.position.set(0, 1.06 * length, 0);
    label.visible = vis.labelsShown; // follow the Labels switch
    arrow.add(label);

    const { viewer } = vis;
    viewer.content.add(arrow);
    viewer.render();
    return () => {
      viewer.content.remove(arrow);
      arrow.dispose();
      div.remove(); // the label layer leaves removed labels' elements behind
      // Redraw, unless the widget itself is gone (a rebuild or a new file)
      if (viewer.renderer.domElement.isConnected) viewer.render();
    };
  }, [
    vis,
    cut.on,
    cut.showVector,
    cut.direction,
    reciprocalBasis,
    zoneVertices,
  ]);
}
