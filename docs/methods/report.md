# Dark Sky Simulator v2: methods

**Draft, December 22, 2026. Not reviewed by anyone outside the project.** By Jay Rosen. [Jay: confirm authors and affiliation.]

Every number the model produces is an **uncalibrated planning projection**. Brightness is in mag/arcsec²; **a larger number is a darker sky**.
Tags such as [E] name the file a number comes from; the list is in [section 12](#12-sources-for-the-numbers). Parts marked **[to update]**
describe checks from December 22 that nobody has reviewed. Results of the scattering and calibration studies are from just before the
Earth's-curve correction of the same day (section 3.3), which moves the ten sites by 0.03 mag at most.

## 1. Abstract
The Dark Sky Simulator estimates how bright the night sky is over eight counties in North Florida, and how it would change with different
outdoor lighting. Public and private lights are placed from public data. Their light is spread through the air with a single-scattering
model after Garstang (1986). One overall brightness scale is set so that the model comes as close as possible to ten reference values. The
typical miss at those ten is 0.38 mag, which isn't a test, because they set the scale. Against 34 public sky-meter readings that were never
used, the model is a median 0.30 mag too dark, and 0.44 mag with one vote for each of the 14 places. A test on 13 years of satellite data
flags sudden changes in light, but it finds few changes the size of a lighting retrofit. A machine-learning forecast of growth is barely better
than "no change" (21.1% typical error against 21.7%) and no better on total light, though it has some skill at ranking places. A first check of light that scatters
more than once suggests the model is too dark at middle distances, by up to 0.25 mag at the ten sites. A weighted score ranks land
for a possible observatory. The first five sites are too close to call. The model hasn't been calibrated, and no site has a margin of error.

## 2. Data
| Source | Used for | State |
| --- | --- | --- |
| NASA Black Marble VNP46A2, 2012–2024, through Google Earth Engine | Yearly median radiance of cloud-free nights; places private and outside light; step test; growth | 13 yearly medians, at least 180 clear nights per pixel and year [A11] |
| Census 2020, TIGER roads | Housing, county lines, roads | Pulled [R] |
| OpenStreetMap | Roads, street lamps, sports venues | 88,957 road segments, 2,494 tagged as lit; 744 lamps [R] |
| Gainesville open data | Surveyed streetlights | 267 points [R] |
| Streetlight counts by owner, Alachua and Levy | Number of public lights | From the design document, not from utilities [R] |
| Florida tax roll 2025 and recorded sales | Land ownership and price | 91,929 parcels of 5 acres or more; 1,205 vacant-land sales [R] |
| USGS elevation, NLCD 2021 land cover, FEMA floodplain, WRI Aqueduct 2080 | Siting rules | Pulled [A14] |
| Globe at Night | Check only, never fitted | 20 yearly files [S] |

**What is missing.** No utility has given an inventory. The six neighbor counties have no public count at all, so theirs come from rates fitted to
Alachua and Levy: 0.464 lights per urban home and 0.148 per rural home [E]. FDOT's lighting layer for this district is no longer
published, and Alachua County's test layer never answered [R]. Private lights are the least certain part.

**The satellite's limits.** The sensor records roughly 500 to 900 nm and misses the blue peak of white LEDs [R]. A change to white LED can look
like a drop from orbit when it isn't one on the ground (see Sánchez de Miguel et al. 2021). It also records airglow, a faint natural light that
follows the solar cycle. I remove it as the median of the darkest fifth of each grid, year by year. On the region grid it was 0.10 nW cm⁻² sr⁻¹ in 2020 and 0.33
in 2023 [E]. Without that step, unlit forest seems to brighten by 70 to 120% between those years [A11].

```math
\tilde L_t(x) = \max\big(L_t(x) - b_t,\ 0\big), \qquad b_t = \mathrm{median}_{x \in \mathcal{D}} L_t(x)
```

*L*<sub>t</sub> is the yearly median radiance of cell *x* in year *t*, and 𝒟 the darkest fifth of the grid.

## 3. The sky-brightness model
### 3.1 Placing the lights
Public streetlights are spread along roads. Roads tagged as lit count fully, others in proportion to the housing around them:

```math
w_{\text{road}}(x) = \ell_{\text{lit}}(x) + \big(\ell_{\text{all}}(x) - \ell_{\text{lit}}(x)\big)\,\min\!\left(1,\ \frac{\rho(x)}{\rho_{\text{full}}}\right)
```

*ℓ* is road length in the cell and *ρ* is housing density. Private light, and light from outside the eight counties, follows the 2024 satellite
radiance. The lights are grouped into 51 components by owner, county and distance from the two observing sites [E].

### 3.2 From a lamp to the sky
Each lamp sends light up in two ways: directly, mostly near the horizon, and after reflection from the ground.

```math
I_{\text{dir}}(\theta) = \frac{0.554\,\theta^{4}}{2\pi}, \qquad I_{\text{refl}}(\theta) = \frac{\cos\theta}{\pi} \qquad [\text{cd per lm}]
```

The brightness overhead at distance *D* from one lumen is an integral up the line of sight, with light scattered once:

```math
K_t(D) = \int_{h_{\min}}^{h_{\max}} \frac{I_t(\theta)\, e^{-\tau_s(h)}}{r^{2}}
\Big[\beta_R\, e^{-h/H_R}\, P_R(\psi) + \beta_M\, e^{-h/H_M}\, P_{HG}(\psi)\Big]\, e^{-\tau(h)}\ dh
```

```math
\delta = \frac{D^{2}}{2R_{\oplus}}, \quad r = \sqrt{D^{2} + (h + \delta)^{2}}, \quad \cos\theta = \frac{h - \delta}{r}, \quad \cos\psi = -\frac{h + \delta}{r}
```

```math
\tau(h) = \beta_R H_R\big(1 - e^{-h/H_R}\big) + \beta_M H_M\big(1 - e^{-h/H_M}\big), \quad
P_R(\psi) = \frac{3}{16\pi}\big(1 + \cos^{2}\psi\big), \quad
P_{HG}(\psi) = \frac{1 - g^{2}}{4\pi\,\big(1 + g^{2} - 2g\cos\psi\big)^{3/2}}
```

The first part is light reaching height *h*, dimmed by the haze and air along its straight path over a round Earth (*τ*<sub>s</sub>). *δ* is the Earth's curve: air less than *δ* above the
observer is below the lamp's horizon and gets no light; the bracket is scattering by air molecules (Rayleigh) and by haze (Henyey-Greenstein); the last part
is what is lost on the way down. The settings are assumptions, not local measurements [R]:

| Setting | Value |
| --- | --- |
| Rayleigh optical depth at 555 nm; scale height | 0.097; 8 km |
| Turbidity, summer and winter; haze scale height | 3.5 and 2.5; 1.5 km |
| Haze asymmetry *g* | 0.80 |
| Ground reflection *a* | 0.15 |
| Farthest light counted | 100 km |
| Natural sky | 22.0 mag/arcsec² |

The integral is averaged over the two seasons and replaced by a smooth curve. The largest error of that curve is 3.5% for direct light and
3.1% for reflected light [E]. Lamp color enters as one factor per lamp type, from five bands between 415 and 680 nm.

The light leaving *n* lamps, in groups *k* with share *f*, lumens *ℓ*, uplight ratio ULOR, color factor *S* and lit share of the night *o*, is

```math
\Phi_{\text{dir}} = n \sum_k f_k\, \ell_k\, \mathrm{ULOR}_k\, S_{\text{dir},k}\, o_k, \qquad
\Phi_{\text{refl}} = n \sum_k f_k\, \ell_k\, (1 - \mathrm{ULOR}_k)\, a\, S_{\text{refl},k}\, o_k
```

and the sky at *x* is the sum over all components *c*, plus the natural sky:

```math
m(x) = 12.6 - 2.5 \log_{10}\Big(\alpha \sum_{c,t} \Phi_{c,t}\, B_{c,t}(x) + L_{\text{nat}}\Big), \qquad L_{\text{nat}} = 1.74\times 10^{-4}\ \text{cd m}^{-2}
```

*B* is a component's light map after spreading with *K*. A scenario changes only *Φ*, so the browser can redraw the map without a server.
Values stand for 1 to 4 am, with no Moon and no cloud.

### 3.3 [to update] What scattering once leaves out
I checked the formula with a separate simulation that follows single photons (Monte Carlo), in the same air, for green light. It isn't in the app, and nobody has
reviewed it. The ILLUMINA runs that were planned for this haven't been done [A22].

- **Light scattered more than once matters.** All light divided by light scattered once is 1.2 to 1.4 at 1 km, 1.8 to 2.9 at 10 km and 3.3 to 5.7 at 50 km [A22].
- **Fitting the brightness scale hides most of that, not all.** Five of the ten reference sites move by more than 0.15 mag, the limit set beforehand. Paynes Prairie would go
  from 20.72 to 20.47 and Rosemary Hill from 21.62 to 21.45 [C22]. (Worked out before the small corrections of [A29].)
- **The measurements don't settle it.** The typical miss at the reference sites goes from 0.38 to 0.40 mag. The median gap to the public meters goes from +0.30 to +0.20, but
  simply making the sky 21% brighter gives +0.19 [A22].
- **It found a mistake, now corrected.** For light leaving the lamp, *δ* was added instead of subtracted. That made direct light from 50 km about
  30% too bright, and from 100 km 2 to 2.5 times. Correcting it moved the ten sites by 0.03 mag at most [A25].

Repeated scattering isn't in the app. Adding it would change every number, and the measurements can't yet say whether that would be better.

### 3.4 The one brightness scale
*α* is the only number fitted to sky brightness. It gives the smallest typical miss at ten reference sites:

```math
\alpha^{*} = \arg\min_{\alpha}\ \sqrt{\frac{1}{10}\sum_{i=1}^{10}\big( m_{\alpha}(x_i) - m_i^{\text{ref}} \big)^2} = 0.575, \qquad \text{RMSE} = 0.38\ \text{mag}
```

| Site [S] | Reference | Model | Difference |
| --- | --- | --- | --- |
| Downtown Gainesville | 18.30 | 18.19 | −0.11 |
| Suburban Gainesville | 19.30 | 18.97 | −0.33 |
| Paynes Prairie Overlook | 20.90 | 20.72 | −0.18 |
| San Felasco Hammock entrance | 20.40 | 20.62 | +0.22 |
| Newberry town center | 21.00 | 20.33 | −0.67 |
| Chiefland Astronomy Village | 21.85 | 21.83 | −0.02 |
| Rosemary Hill Observatory | 21.45 | 21.63 | +0.18 |
| Chiefland city center | 19.80 | 20.32 | +0.52 |
| Bronson | 20.30 | 20.78 | +0.48 |
| West of US 19, south of Chiefland | 21.20 | 21.73 | +0.53 |

These ten values are weak ground. They come from the design document, and I found no published reading behind any of them [S]. Four of the ten
positions were wrong until December 21, 2026. Fixing them moved Paynes Prairie from 20.98 to 20.70 and Rosemary Hill from 21.69 to 21.60 [A17], before the small curve correction above.

### 3.5 What it projects
The largest scenario shields every public and private light in Alachua and Levy, limits color to 3000 K and dims to half from 10 pm. It takes Paynes Prairie from
20.72 to 21.52, Rosemary Hill from 21.63 to 21.87 and Chiefland Astronomy Village from 21.83 to 21.94 [R]. At the two observing sites the change
is smaller than the 0.38 mag typical miss. With the fuller scattering of section 3.3, Paynes Prairie would reach about 21.35 [A22].

## 4. Finding sudden changes in light
For each lit cell I ask whether 13 yearly values are better described by a straight line, or by a line with one sudden step.

```math
\text{M}_1:\ z_t = a + b\,t + \varepsilon_t, \qquad
\text{M}_2^{(k)}:\ z_t = a + b\,t + d\,\mathbf{1}[\,t \ge k\,] + \varepsilon_t, \qquad k \in \{2015, \dots, 2022\}
```

```math
F_k = \frac{\mathrm{RSS}_1 - \mathrm{RSS}_2^{(k)}}{\mathrm{RSS}_2^{(k)} / (n - 3)}, \qquad F^{*} = \max_k F_k
```

*z* is log radiance after the region's shared movement is removed. Picking the best of eight years makes *F\** larger than an ordinary *F* (Andrews
1993 treats the general problem), so the cutoff comes from 200,000 simulated series of pure noise: *F\** ≥ 36.3 for a false alarm once in 1,000. A step
must also be at least 20% [E].

| Result [E] | |
| --- | --- |
| Lit cells tested | 28,986 |
| Flagged | 1,493, in 635 groups: 491 rises and 144 drops |
| Expected by chance if years were independent | about 29 |
| Expected by chance with the measured carry-over from year to year | about 370, probably an upper estimate |
| Typical year-to-year noise | 9.7% (middle half 6.9 to 14.8%) |
| Simulated +50% step found | about 10% of the time |
| Simulated −30% step found | about 6% of the time |

**The count of false alarms was wrong at first.** I had reported 29. Years aren't independent: part of one year's deviation returns the next
(correlation +0.26, where independent years would give −0.16). So up to a quarter of the flags may be chance [A18].

**What it can't do.** It finds large new development and misses most retrofits. A flag says that light changed, not why. In simulations, a monthly version
finds 23% of 30% drops when the date is unknown and 72% when it is known to three months, against 3% for the yearly test with the same noise. That is an
experiment on made-up data and isn't in the app [A18].

## 5. Growth forecast and its back-test
A gradient-boosted tree model (LightGBM, Ke et al. 2017) learns each cell's yearly growth in log radiance from its state at the start of a period: distance to
towns and roads, housing, elevation, conservation land and radiance. It uses 300 trees, a learning rate of 0.05, at most 31 leaves and at least 40 cells per leaf [R].

The back-test is run as a real forecast would be. Fit on 2012 to 2018, apply to 2018, score on 2024:

```math
\hat F = \text{fit}\big(\mathbf{s}_{2012} \mapsto r_{2012 \to 2018}\big), \qquad \hat L_{2024} = L_{2018}\, e^{6\, \hat F(\mathbf{s}_{2018})}
```

| Score over 30,689 lit cells [E] | Model | No change | Each cell's own trend |
| --- | --- | --- | --- |
| Median error | 21.1% | 21.7% | 25.5% |
| Typical miss in log radiance (RMSE) | 0.443 | 0.467 | not reported |
| Correlation of predicted and real growth | 0.35 | none | not reported |

The model's rates are held between −1% and +6% a year before scoring, as they are on the map.

**The model has almost no skill on the amount of light.** Lit areas dimmed by 3.7% from 2012 to 2018 and brightened by 20.6% from 2018 to 2024 [E], and nothing
in the first period predicted the second. In every tenth of cells, real growth was higher than predicted. The order was right: from about 0% a year in the lowest tenth
to 8.3% in the highest [E]. When whole blocks of land are held out, the model explains 18% of the variation in growth [E].

The forecast in the app is refitted on 2018 to 2024 and carries that pace forward ten years, held between −1% and +6% a year [R]. If
the recent rise stops, it will be too bright. An independent product from the same satellite shows the same rise [A11], so a change in the sensor can't be ruled out.

**[to update] A wider test.** One back-test can't show whether the period was unusual. So the forecast was scored again in 16 tests, starting in 2015 to 2021 and looking 3 to 6
years ahead. Nobody has reviewed this yet [A23], [C23].

- No simple method beats both "no change" and the model. The best of them beats "no change" in 10 of 16 tests, by 0.4 points at most on average.
- The model still doesn't predict total light. It has no advantage in cells over 10 nW, which hold 75% of the light and so drive sky glow.
- It does rank places (correlation of ranks 0.32 on average, 0.26 for places it wasn't fitted on).
- Light rose in all 16 tests, so none shows what happens if light falls. Ten years ahead can't be tested with this record.

## 6. Observatory siting
This part is exploratory. It ranks land for a possible future site and is separate from protecting Rosemary Hill.

Cells of about 1 km in 11 counties are first ruled out if they are more than half water or wetland, within 5 km of the Gulf, below 5 m, in a projected
2080 flood, more than 25% in FEMA's 100-year floodplain, or more than about 90 minutes from campus. That removes 20,728 of 27,072 land cells [E]. The rest get a weighted score:

```math
S(x) = \frac{\sum_k w_k\, n_k(x)}{\sum_k w_k}, \qquad 0 \le n_k(x) \le 1
```

| Criterion | Weight before scaling to 1 [M] | Full marks | No marks [M] |
| --- | --- | --- | --- |
| Sky today | 0.30 | 22.0 mag/arcsec² | 20.5 or brighter |
| Growth over ten years | 0.25 | none | 50% or more |
| Clear nights (a rough stand-in) | 0.15 | 75% | 40% |
| Drive time from campus | 0.15 | 45 minutes | 90 minutes |
| Distance from towns of 10,000 or more | 0.10 | S-shaped curve, half marks at 30 km | |
| Land type | 0.10 | public or conservation | residential scores 0.1 |
| Elevation and horizon | 0.05 | highest, flat horizon | lowest, 10° horizon |
| Road access | 0.05 | within 3 km | 15 km |
| Land cost | 0 | not used by default | |

Sites are groups of at least four touching cells. The first is about 6 km west of Chiefland, at 29.463, −82.921. The first five
score 0.784 to 0.777, so I treat them as a group [A16]. A small correction on December 22, 2026 moved the site that had been first, beside Chiefland Astronomy
Village, to third [A29].

**Do the weights decide the answer?** I moved each weight by ±20%, one at a time, which gives 16 tests. The first two sites stay in the top five in all 16, and the
next three in 14 or 15 [A16]. These counts describe the tests. They aren't probabilities, and moving two weights at once wasn't tried.

**Cautions.**
- The best cell of the first site is private land under a conservation easement, which usually limits building. Whether it should get full marks is undecided. Scoring
  it as ordinary farmland puts another site first [A16].
- Rosemary Hill scores below all 20 sites in every test. That isn't a finding about its sky: one cell is being compared with averages of the best cells on the map [A16].
- The growth criterion rests on the forecast in section 5.
- The limits (5 km, 5 m, 90 minutes) are my design choices. A site visit, a flood map check and a wetland survey would still decide.

## 7. What the County's +19% measured
A January 2026 presentation to Alachua County's advisory committee reported that night light in the county rose 19% from 2012 to 2024. The original
analysis code is lost. I rebuilt the measurement from the two slide images [A13].

| Area [A13] | Reported | Same images, real boundary | Same images, rectangle | NOAA radiance 2013–2024 | NASA radiance 2013–2024 |
| --- | --- | --- | --- | --- | --- |
| Alachua County | +19% | +11.4% | +12.8% | +6.1% (boundary) | +2.9% (boundary) |
| Whole map view, 212 × 131 km | | | +18.6% | +20.5% | +12.8% |
| Gainesville | +6% | +1.5% | +7.4% | +5.0% | +4.8% |
| City of Alachua | +10% | +12.7% | +10.7% | −0.1% | −7.5% |
| Paynes Prairie area | +15% | +9% to +22% | +13.8% | +21.8% | +27.5% |

Town and prairie radiance is for the rectangles. The whole map view, with a rectangle around each place, comes close to all four reported numbers (typical miss 1.0 point). None of 24 other ways of
measuring the county, listed before I looked, reached 19% [A13]. So the 19% most likely describes the brightness of a picture of the wider region, not the county's
light. The app quotes +2.9% to +6.1% for the county. This is a reconstruction. If the original used other images, the answer could differ.

## 8. Checks against observations
![Model minus meter for 34 public sky-meter readings. Most dots are above zero, so the model is usually darker than the meter](../uf/residuals.svg)

The public readings have to pass the same rules as the project's own: Sun at least 18° down, Moon down, and a possible value. Of 53 meter readings, 19 failed and 34 were
kept, from 2013 to 2024 [A20].

| Model minus meter [S], [A20] | Median |
| --- | --- |
| All 34 readings | +0.30 mag (typical spread 0.37) |
| One vote for each of the 14 places | +0.44 mag |
| 11 readings after midnight | +0.22 mag |
| 15 readings before 11 pm | +0.70 mag |
| 19 readings from 11 pm on | +0.25 mag |

A positive number means the real sky was brighter than the model. The model probably flatters the sky. One place gave 14 of the 34 readings, so they aren't 34
separate checks. Lights that go off late could explain why evening readings differ more, but the places differ too.

**[to update] Calibration.** No field reading has been taken, so there is no calibration result. The rules were fixed in advance [A21]: one correction factor, scored only on places
and nights it wasn't fitted to, one vote per place, and no answer at all below five places per county. The project's own standard is a typical miss of 0.25 mag or
less and an R² of 0.85 or more. The plan warns that ten places would usually be too few to find an error of the size suspected.

**[to update] Why does the model read dark?** I rebuilt it with one assumption changed at a time: haze, ground reflection, private light and natural sky. The brightness scale was fitted again each time.
None removes the gap, which stays between +0.24 and +0.39 mag. Drawing the 14 places again at random puts the median gap anywhere from +0.19 to +0.68 mag, so its size isn't well known. The
public readings and the ten reference values also disagree with each other: closing the gap would take 1.84 times the artificial light, and the typical miss at the reference sites would rise from 0.38 to 0.61 mag [C21].

## 9. Limitations
1. **Not calibrated.** One scale, set on ten values with no traceable source.
2. **Probably too dark**, by about 0.3 to 0.4 mag against public readings.
3. **Light counts are estimates.** No utility inventory. Private light is inferred from housing and satellite radiance.
4. **Light is scattered once** (section 3.3). One set of haze values for each of two seasons. No terrain blocking, no cloud.
5. **The satellite misses blue light**, so LED changes are hard to see in it.
6. **The forecast barely predicts the amount of light** better than "no change", and total light no better.
7. **The step test misses most retrofits**, and up to a quarter of its flags may be chance.
8. **Siting reflects chosen weights and limits.** It isn't a survey.
9. **Costs use unit prices and rates from documents**, not quotes. They aren't covered in this report.

## 10. Reproducing the results
| Step | Command |
| --- | --- |
| Check that the data package is the one described here | `.venv/Scripts/python -m pipeline.baseline --check` |
| Rebuild it with the network blocked, about one minute | `.venv/Scripts/python -m pipeline.baseline` |
| Python tests | `.venv/Scripts/python -m pytest` |
| Browser tests, from `web/` | `npm test` |
| Redraw the plot in section 8 | `.venv/Scripts/python docs/uf/residuals.py` |

The package is version 2.0.0, built on December 22, 2026, from satellite data [E]. [docs/baseline](../baseline/README.md) holds a checksum for every input and output. The inputs
themselves aren't in the repository because of their size, so a rebuild needs a copy of them. Fetching them again may give newer data. The current baseline was made from uncommitted
changes, so no commit reproduces it yet.

## 11. References
Titles and DOIs were checked in Crossref on December 22, 2026, except LightGBM, which was read on the conference's own page.

- Andrews, D. W. K. (1993). Tests for parameter instability and structural change with unknown change point. *Econometrica* 61(4), 821. [10.2307/2951764](https://doi.org/10.2307/2951764)
- Cinzano, P., Falchi, F., Elvidge, C. D., Baugh, K. E. (2000). The artificial night sky brightness mapped from DMSP satellite Operational Linescan System measurements. *MNRAS* 318(3), 641–657. [10.1046/j.1365-8711.2000.03562.x](https://doi.org/10.1046/j.1365-8711.2000.03562.x)
- Coesfeld, J., et al. (2018). Variation of individual location radiance in VIIRS DNB monthly composite images. *Remote Sensing* 10(12), 1964. [10.3390/rs10121964](https://doi.org/10.3390/rs10121964)
- Garstang, R. H. (1986). Model for artificial night-sky illumination. *PASP* 98, 364. [10.1086/131768](https://doi.org/10.1086/131768)
- Ke, G., et al. (2017). LightGBM: a highly efficient gradient boosting decision tree. *Advances in Neural Information Processing Systems* 30. [Conference page](https://papers.nips.cc/paper_files/paper/2017/hash/6449f44a102fde848669bdd9eb6b76fa-Abstract.html)
- Kyba, C. C. M., et al. (2023). Citizen scientists report global rapid reductions in the visibility of stars from 2011 to 2022. *Science* 379(6629), 265–268. [10.1126/science.abq7781](https://doi.org/10.1126/science.abq7781)
- Román, M. O., et al. (2018). NASA's Black Marble nighttime lights product suite. *Remote Sensing of Environment* 210, 113–143. [10.1016/j.rse.2018.03.017](https://doi.org/10.1016/j.rse.2018.03.017)
- Sánchez de Miguel, A., et al. (2021). First estimation of global trends in nocturnal power emissions reveals acceleration of light pollution. *Remote Sensing* 13(16), 3311. [10.3390/rs13163311](https://doi.org/10.3390/rs13163311)

Cinzano et al. is an early map of night-sky brightness made from satellite light. Coesfeld et al. covers month-to-month variation in the satellite record. Román et al. describes the satellite product. Kyba et al.
uses the Globe at Night program, whose naked-eye reports I treat as too coarse to test this model.

## 12. Sources for the numbers
| Tag | File |
| --- | --- |
| [E] | [web/public/dark-sky/data/engine.json](../../web/public/dark-sky/data/engine.json) |
| [S] | [docs/sanity_check.md](../sanity_check.md) |
| [R] | [README.md](../../README.md) |
| [M] | [seed/mcda_defaults.yaml](../../seed/mcda_defaults.yaml), with curves in `engine/mcda.py` |
| [A11] | [ADR 0011](../adr/0011-viirs-first-run.md), first satellite run |
| [A13] | [ADR 0013](../adr/0013-alachua-trend-figure.md), and [analysis/epac_reconstruction](../../analysis/epac_reconstruction/README.md) |
| [A14] | [ADR 0014](../adr/0014-siting-water-wetland-exclusion.md), siting rules |
| [A16] | [ADR 0016](../adr/0016-siting-sensitivity-export-easements.md), sensitivity to weights |
| [A17] | [ADR 0017](../adr/0017-reference-site-positions.md), site positions |
| [A18] | [ADR 0018](../adr/0018-monthly-change-experiment.md), monthly test and false alarms |
| [A20] | [ADR 0020](../adr/0020-screen-public-readings.md), which public readings count |
| [A21] | [ADR 0021](../adr/0021-calibration-benchmark.md), and the [calibration plan](../observing/calibration-plan.md) |
| [C21] | [analysis/calibration](../../analysis/calibration/README.md) |
| [A25] | [ADR 0025](../adr/0025-earth-curve.md) |
| [A29] | [ADR 0029](../adr/0029-outside-ballfields-coast-resampling.md) |
| [A22], [C22] | [ADR 0022](../adr/0022-multiple-scattering-check.md); [analysis/multiple_scattering](../../analysis/multiple_scattering/README.md) |
| [A23], [C23] | [ADR 0023](../adr/0023-growth-forecast-benchmark.md); [analysis/growth_benchmark](../../analysis/growth_benchmark/README.md) |
