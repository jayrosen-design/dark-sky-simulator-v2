# Policy 5.3.7: what a lighting code would have to decide

[comparison.pdf](comparison.pdf) ([source](comparison.html)) is a one-page comparison for Alachua County (JAY-186): today's code, a
Groveland-style example, and the draft regulations, which don't exist yet. To reprint it: `bash tools/print_pdf.sh docs/policy-5.3.7/comparison.html`.
It hasn't been sent to anyone. Jay approves its release.

It gives no legal conclusion and recommends no rule. Every modeled number is an uncalibrated planning projection.

**Not done:** the ticket also asks for a preset that matches the draft regulations. There is no draft to match.

## What was read
| Statement | Source | Standing |
| --- | --- | --- |
| Policy 5.3.7: adoption, wording, state review, "where the rules apply" still open | [docs/alachua/README.md](../alachua/README.md), with links and page numbers | The wording comes from an **unsigned hearing copy**. No effective date was found |
| No draft regulations exist | No code amendment was found. Five Commission agendas from October and November 2026 were not opened (same page) | Unconfirmed: ask County staff |
| Today's code | Chapter 407, Article 14, pp. 407-175 to 407-177 of the County's [March 2018 copy](https://growth-management.alachuacounty.us/formsdocs/Ch400-410_03_13_2018.pdf) | Read. It may have changed since |
| Groveland's rules | [Article 7, Dark Sky Lighting](https://www.groveland-fl.gov/DocumentCenter/View/9970/Article-7-Dark-Sky-Lighting), on the City's site | Read December 22, 2026. The file has no date, so check it is the current version |

"No limit found" means I read the article and found none. It doesn't mean that no other County rule sets one. The article also bans mercury vapor
lamps and any fixture aimed so that light leaves at more than 85 degrees from straight down, and it limits light at the property line. The home
exemption is for single-family fixtures mounted more than three feet up that give less than 2,250 lumens.

## The example is not Groveland's ordinance
The app's preset (`groveland` in [seed/presets.yaml](../../seed/presets.yaml)) is simpler than the text, and differs from it in ways that matter:

| Topic | The app's preset | Groveland's Article 7 |
| --- | --- | --- |
| Hours | Every covered light at half power, 10 p.m. to 6:30 a.m. | Business and industrial lights off outside business hours, except security lights on adaptive controls. 24-hour businesses are "encouraged" to halve their light. Dimmers are "recommended" for new street lights (7.4.F, 7.4.G) |
| Color | 3000 K | 3000 K for highways, sales areas and recreation, 2700 K for local streets, parking, walkways and security (7.3.B) |
| Amount | No limit | 450 lumens per home fixture, and lumens-per-acre limits elsewhere |
| Existing lights | Shown as if all were changed | Must comply from August 15, 2032, ten years after adoption. The City plans to update its own within five (7.1.B.4) |

The row "Businesses off, others not dimmed" is closer to Groveland on hours, but it switches off every business light, security lights included.
So the preset probably overstates what Groveland's street-light rule does, and understates its limits on homes and brightness.

## Where each number comes from
All of them come from the app's own TypeScript engine and the data in `web/public/dark-sky/data` on December 22, 2026. I ran it in a temporary
test file, now deleted. `web/src/test/briefs.test.ts` recomputes the rows the app can make by itself (7 of 12 rows); rerun the others when the data changes. Most rows can be repeated in the app: Scenario tab,
"Groveland-style ordinance", Alachua only, then change one setting.

- **Less light overhead** = 1 − 10^(−0.4 × (magnitude after − magnitude today)), natural sky included. The [EPAC sheet](../alachua/epac-brief.html)
  uses the same measure, and the unchanged example gives the same 52% and 68%.
- **Cost** is the public capital cost, middle case, with the low and high unit prices as the range.

| Row on the sheet | What was changed | Paynes Prairie | Downtown | Public cost |
| --- | --- | --- | --- | --- |
| Today | Nothing covered | 20.72 mag | 18.19 mag | – |
| The example | Preset, Alachua only: 222,605 lights, 43,517 of them public | 21.51 mag, 52.0% | 19.43 mag, 68.0% | $24.1M ($19.0–29.2M) |
| Public lights only | Private group off | 30.3% | 45.6% | $24.1M |
| All but GRU | GRU group off | 32.9% | 28.9% | $10.8M |
| About 1% upward | Uplight class U1, then U2 (0.3%, 1.2%). The sheet shows U2 | 51.7%, 50.9% | 67.8%, 67.1% | $24.1M |
| 6%, 18% upward | Each replaced lamp set to class U3, U4 (not an app setting; worked out before [ADR 0029](../adr/0029-outside-ballfields-coast-resampling.md), which adds about 0.2 points at Paynes Prairie) | 45.1%, 31.8% | 62.4%, 51.4% | – |
| 4000 K | Color cap | 51.5% | 67.3% | $22.0M |
| 2700 K | Color cap | 52.2% | 68.4% | $34.9M |
| Amber | Color cap | 53.3% | 70.5% | $34.9M |
| No dimming | Curfew off | 36.8% | 39.2% | $15.3M |
| Businesses off, others not dimmed | Curfew off, business lights at zero (not an app setting) | 42.4% | 47.1% | – |
| Dimming from midnight | Curfew starts at 00:00 | 52.0% | 68.0% | $24.1M |
| Half of the lights changed | Half of each group's light changed (not an app setting) | 26.0% | 34.0% | – |
| Homes exempt | Home lights left alone (not an app setting) | 41.5% | 57.3% | $24.1M |
| Businesses exempt | Business lights left alone (not an app setting) | 40.8% | 56.4% | $24.1M |
| Before 10:30 p.m., ball fields exempt | Evening view, 8:30 to 10:30 p.m. | 25.7% | 34.7% | $24.1M |
| Before 10:30 p.m., ball fields covered | Evening view, sports group on | 50.9% | 51.3% | $52.9M |
| New lights as bright as the old | `retrofit_lumen_ratio` 1 instead of 0.5 (worked out before ADR 0029) | 46.6% | 58.0% | $24.1M |

- **Eyes used to the dark** (64%, 70%, 88%): the change in *artificial* light only, in the app's night-vision (scotopic) mode, over Paynes Prairie
  at 4000 K, 3000 K and amber. Unrounded: 64.2, 69.5, 87.8. These can't be compared with the table's percentages, which include the natural sky.
- **18,000 street lights:** the model assumes 60% of GRU's 30,000 are already shielded 3000 K LEDs. The example leaves them in place and adds a
  $202 dimming control. A 2700 K limit replaces them at $600 each.
- **Real skies about 1.3 times brighter:** 34 public meter readings, [ADR 0020](../adr/0020-screen-public-readings.md).

## Limits to keep in mind
- **Homes and businesses come out nearly equal because I assumed it.** The model sets total business light equal to total home light.
- Dimming from midnight costs nothing in darkness *only* because the sky is judged from 1 to 4 a.m. Earlier in the night it would.
- Ball fields are assumed off by 1 a.m., so covering them changes only the evening.
- The exemption and half-changed rows keep each group's light in the same places. Totals are right; the split between places is approximate.
- Private costs are not included.
