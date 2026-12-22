# ADR 0024: The night-sky view shows the real stars, planets and Milky Way

Status: accepted for review · 2026-12-22

## Context
The full-screen sky compares a dark site with a town. It drew 35 real stars, 64,000 random ones, and the Milky Way as a smooth gray
band. People who know the sky look for constellations and found none, and there were no planets. In a dark sky most stars were
smaller than a screen pixel and disappeared, so the dark sites looked emptier than they are.

## Decision
- **Stars** come from the Yale Bright Star Catalogue: every star the eye can see, with its color. The random ones are gone.
- **Milky Way** is NASA's map of the light of the stars too faint to see one by one. It is added to the sky in front of it as light, so
  city glow, twilight and the Moon hide it without a special rule.
- **Planets** are placed with JPL's approximate formulas (within about 0.2°). Tests check them against two transits, the 2020 meeting
  of Jupiter and Saturn, and Mars at its 2020 opposition.
- **Precession** is applied, because the catalogs are for the year 2000 and stars have moved about a third of a degree.
- Half a gray level of noise is added, so slow gradients don't show as bands on a projector.

## What is still by eye
- The Milky Way's strength and its softened contrast. I found no brightness values I could read and cite
  ([Leinert et al. 1998](https://aas.aanda.org/10.1051/aas:1998105) should have them).
- Star size and how fast stars fade near the naked-eye limit.
- Saturn is drawn without the light of its rings, up to a magnitude.

None of this feeds a number in the app. The picture is still labeled "illustrative, not a photograph". The recorded slide videos show the
older sky until they are made again.
