# ADR 0008: Simplified 3D models for well-known works, and light by the hour

Status: accepted · 2026-12-22 (JAY-207)

## Context
Every work in the 3D view was a procedural shape chosen by type: Sankofa, a bird, was drawn as a person. JAY-207 asks for
glTF models of the best-known works, at street level, without slowing the map. Looking closely at the scene also showed:
- murals were never visible: the painted face sat behind its own wall slab, so each one showed bare concrete;
- after sunset every work was black on black, and shadows did not show on the dark basemap;
- *Bounce* stood inside the Sports & Events Center, because a place search gives the middle of the building.

## Decision
**Models.** An entry in `registry.yaml` may carry `model_url`, a `.glb` in `web/public/public-art/models/`.
- **Our own, schematic.** `tools/public_art_models/build_models.mjs` makes them from the registry's facts. No photographs,
  scans or downloaded models: the works are copyrighted, and no licensed scan exists. The map legend says "simplified
  models, not scans".
- **Sized by the registry.** The app scales a model to the work's height, so a measured height corrects the model too.
- **On demand.** A model loads at zoom 15 or more, within 600 m of the view centre, once however many works share it. It is
  freed beyond 900 m or in 2D. The procedural shape stays while it loads or if it
  fails; a failed file is tried again only after the view has left and come back.
- **The whole Three.js layer now loads when 3D is first switched on.** The glTF loader would otherwise have added
  33 KB to the first page load.

| Work | From the registry | Guessed |
| --- | --- | --- |
| Sankofa | the Sankofa bird; a 12 x 12 ft concrete slab | height (2.5 m), pose, proportions, dark metal finish |
| Bounce | stainless arcs topped with balls and pompoms about 3 times life size; a 36 in basketball | height (3 m), number and layout of arcs, every colour, base |
| Station 80 firefighter | bronze; "a young female firefighter ready for duty" | height (2.5 m with plinth), pose, helmet, coat, boots, plinth |
| Alachua ("The French Fries") | yellow painted metal, 9.75 m, lit | number, thickness and angles of the beams, footprint |

**Light.** One table by Sun altitude (`map/light.ts`) sets the Sun, the sky, the lamps on lit works, and the colour of the
map's buildings, which now also take the Sun's direction. Unlit works stay readable as dark shapes at night.

**Ground.** Each work stands on a faint patch of ground with a soft contact shadow. By day the patch shows the work's shadow;
at night it shows the pool of light under a lit work.

**Speed.** MapLibre's combined matrix is split at the camera's position, so works off screen are skipped (ADR 0001 had this
off). Building outlines are read once per pass instead of once per work.

**Placement.** A work whose coordinates fall inside a building is drawn 3 m outside the nearest wall (a wall piece: on the
wall), on the side the registry says it faces if known. Only the 3D drawing moves; the marker and the figures do not.

**Not done:** mirrored sky on metal. It looked better, but preparing it froze the first 3D view for about 0.7 s.

## Consequences
- After changing `model_url`, run `python -m publicart.build`: the app reads it from `artworks.geojson`.
- Heights of Sankofa, Bounce and the firefighter are the registry's defaults. Measure them on site.
- *Bounce* needs real coordinates; its place outside the building is a guess.
- Other statues still use the plain standing figure, even the alligators and the lion.
- Common Light gets a model when it is installed (JAY-208).
