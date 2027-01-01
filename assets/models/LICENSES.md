# Hardware model sources and licenses

## esp32-devkit-v1.glb
Derived from **ESP32 Dev Kit Clone** by Brij Modi, https://github.com/BrijModi/ESP32-Dev-Kit-Clone
(`View/ESP32 Dev Kit.step` and `ESP32 Dev Kit.kicad_pcb`).

The project's README states that it is released under the MIT License. The repository did not include a separate
LICENSE file when it was retrieved on 2026-12-30, so the standard MIT text is given here with the author's name.

Changes: converted to GLB; all rear printed text and logos removed; copper traces, pads and vias baked into textures
from the KiCad board file; front pin labels kept; materials adjusted. Component geometry is unchanged.
It is a reference board, not a confirmed match for the exact ESP32 variant in ClearSkies units.

> MIT License
>
> Copyright (c) Brij Modi
>
> Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated
> documentation files (the "Software"), to deal in the Software without restriction, including without limitation the
> rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to
> permit persons to whom the Software is furnished to do so, subject to the following conditions:
>
> The above copyright notice and this permission notice shall be included in all copies or substantial portions of the
> Software.
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE
> WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR
> COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR
> OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

## radoneye-rd200.glb
Original approximation made for this site from published dimensions (80 x 120 mm) and the manufacturer's product photos,
split into base, shell and top cap. Not manufacturer CAD and not for manufacturing. RadonEye and RD200 are names of their
owner; the RadonEye logo is not reproduced and no endorsement is implied.
Assumed, not verified: where the case separates, wall thickness, all inside faces, standoffs, vent count (3 x 12).

## detector-internals.glb
Original illustrative model made for this site. Not a copy of the RD200's real internal assembly.
- Ionization chamber: arrangement (perforated cylinder, main probe, shorter auxiliary probe, guard ring) follows the
  description and figures of US patent 10,132,936 B2. Sizes follow RD200M module figures supplied in the project brief:
  60.5 mm chamber, 64 mm cap, 76.1 mm length. The source drawing itself could not be opened when this was built.
  Hole pattern, wall and probe thickness, insulators and spacing are assumed. The RD200M mounting flange is omitted.
- Signal board: a generic, procedurally generated 62 mm board. It is not FTLab's circuit or layout. Its resistor,
  capacitor, diode, transistor and QFN shapes are reused from the MIT-licensed ESP32 project above.

## suburban-house.glb
House derived from **City Kit (Suburban) 2.0**, model `building-type-h`, by Kenney, https://kenney.nl/assets/city-kit-suburban
License: Creative Commons Zero (CC0 1.0), as stated on that page and in the pack's License.txt. Credit is optional.
Retrieved 2026-12-31. The official download could not be reached from the build machine, so the file came from a copy of the
same pack in the public repository https://github.com/neilsh/stunt-reel, which includes Kenney's License.txt.

Changes: scaled to about 7.2 m wide, turned so the gable faces forward, solar panels removed, recolored to the ClearSkies
palette, split into named parts, texture dropped.
Added, original to this site: interior floor and ceiling, stairwell, basement walls, slab with a crack, wall joint and pipe
gap, table, three-layer soil block, section faces. These are illustrative, not engineering drawings, and the three openings
are drawn wider than real ones so they can be seen.

## js/vendor/three-showcase.min.js
three.js r188, MIT License, (c) 2010-2026 three.js authors; see js/vendor/three-LICENSE.txt. Prebuilt with only the parts this page uses.

## Rebuilding the models (optional, needs Python with cadquery-ocp 7.8, numpy, pillow, shapely, mapbox_earcut, matplotlib)
Run from assets/models/source:
    python step.py "ESP32 Dev Kit.step" 0.05 0.6      (writes parts.pkl, used by the next two)
    python esp32.py "ESP32 Dev Kit.kicad_pcb" ../esp32-devkit-v1.glb
    python internals.py ../detector-internals.glb
    python radoneye.py ../radoneye-rd200.glb
    python house.py building-type-h.glb ../suburban-house.glb      (also needs trimesh, networkx)
