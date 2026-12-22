# Stars and Milky Way

Used by the night-sky view through `../stars.ts`. Made by `node tools/sky/build.mjs`, which says where to save the source files.

| File | What it is | From |
| --- | --- | --- |
| `stars.bin` | the 8,932 stars to magnitude 6.7: position (J2000), V magnitude and B−V color, 6 bytes each | Yale Bright Star Catalogue, 5th revised edition (Hoffleit & Warren 1991), Harvard copy, downloaded 2026-12-22 |
| `milkyway.png` | light of the stars too faint to see one by one, 1024 × 512, softened over about a degree | [NASA Deep Star Maps 2020](https://science.nasa.gov/svs/deep-star-maps-2020) (Scientific Visualization Studio, visualization 4851), made from ESA Gaia DR2, Hipparcos-2 and Tycho-2; downloaded 2026-12-22 |

- The catalog is complete to about magnitude 6.5. The darkest natural sky the app shows has a naked-eye limit of 6.6.
- The gray level of `milkyway.png` is brightness to the power 0.6, not brightness.
- NASA's page carries no license statement. NASA media are generally free to use with credit, and Gaia data need ESA/Gaia/DPAC credited;
  both are named on the app's About page.
