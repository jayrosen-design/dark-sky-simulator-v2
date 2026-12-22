# Three things UF could do about light at night

**Draft for discussion, December 22, 2026.** By Jay Rosen. [Jay: confirm the affiliation line.] **Nobody listed here has been contacted.** UF
hasn't reviewed or agreed to any of this. Every modeled number is an uncalibrated planning projection.

I built the [Dark Sky Simulator](https://dark-sky-simulator-v2.vercel.app/dark-sky/) independently, without funding. It could be useful to UF
in three ways. Each part stands alone. The first two would also give the model its first real test.

## 1. A campus lighting study
**Question.** Which campus lights send light where nobody needs it, and what would it take to fix them without making anyone feel less safe?

- In January 2023 UF reported that nearly 60% of its pole-mounted lights had been converted to LED, and that 2,434 exterior lights had been
  upgraded ([UF News](https://news.ufl.edu/2023/01/campus-safety-enhancements/)). I found no public inventory of what is there now.
- **Step 1:** a list of campus lights with type, shielding, color, brightness and hours. **Step 2:** choose a small area, measure light on
  the ground and in the sky, change the lights, and measure again. **Step 3:** report cost, energy and what people say about safety.
- Safety comes first. Police and students should help choose the area, and any place people find too dark is left out.

**Result:** a verified inventory and a before-and-after measurement that other campuses could use.

## 2. A sensor pilot
**Question.** How far is the model from the real sky?

- Against 34 public meter readings, the model is a median 0.30 mag/arcsec² darker than the real sky. A larger number is a darker sky.
- **Start small:** three sites in Levy County with one good meter ([draft protocol](../observing/uf-pilot-protocol.md)).
- **Then, if that works:** 50 low-cost sensors, checked side by side against two reference meters before anyone trusts them.
- The model may be called calibrated only after enough places have been measured and someone qualified has reviewed the result
  ([rules set in advance](../observing/calibration-plan.md)). Three sites won't be enough.

**Result:** an open set of readings, and an honest error figure for the model.

## 3. Observatory siting
**Question.** If UF ever wants another observing site, where should it look first?

- The simulator ranks land in 11 counties by sky, expected growth, distance from cities, flooding, drive time and land.
- This is exploratory. UF hasn't said it wants a new site. **Protecting Rosemary Hill is a separate question.**
- The first useful step is a blind test. Does the tool rank Rosemary Hill and Chiefland above places known to be poor, without being told?

**Result:** either a tool worth using or a clear reason not to.

## Who, and why
Offices and public roles only, from official UF pages. "Opened" means I read the page on December 22, 2026.

| Office | Why | Parts | Public contact | Checked |
| --- | --- | --- | --- | --- |
| [Astronomy](https://astro.ufl.edu/), College of Liberal Arts and Sciences | Knows Rosemary Hill and what observing needs | 2, 3 | Department office, 211 Bryant Space Science Center, (352) 294-1870 | **Not opened**: the site timed out. From search results |
| [Facilities Services](https://facilitiesservices.ufl.edu/), including [Utilities and Energy](https://www.facilitiesservices.ufl.edu/departments/utilities/) | Probably holds the light inventory and the power bills | 1 | 3280 Radio Road, Building 700, (352) 294-0559 | Opened |
| [Planning, Design & Construction](https://pdc.ufl.edu/) | Campus master plan, campus planning, sustainability | 1 | 245 Gale Lemerand Drive, 352-273-4000, pdc@admin.ufl.edu | Opened |
| UF Police Department | Works on where campus needs more light, according to the 2023 article | 1 | Look up before use | Article opened, office page not |
| [Electrical & Computer Engineering](https://www.ece.ufl.edu/) | Sensor design and checking | 2 | 5000 Malachowsky Hall, 1889 Museum Road | Opened; no phone or email shown |
| [Wildlife Ecology and Conservation](https://wec.ifas.ufl.edu/), UF/IFAS | What light does to animals, and where that matters most | 1, 2 | 110 Newins-Ziegler Hall, (352) 846-0643 | Opened |
| [Urban and Regional Planning](https://dcp.ufl.edu/urp/), College of Design, Construction and Planning | Ordinances, siting method, GIS. Its page carries a November 2026 story about UF interns doing GIS work for Levy County | 1, 3 | Antevy Hall, 1480 Inner Road | Opened; no phone or email shown |
| [Research Computing](https://it.ufl.edu/rc/), UFIT | Heavier sky models, which need more computing | 2 | [Support page](https://it.ufl.edu/rc/get-support/) | Opened |
| [College of the Arts](https://arts.ufl.edu/about/contact/) | Showing people what a dark sky looks like | 1 | Dean's office, Fine Arts Building A, Suite 101, 352-392-0207 | Opened |
| [Astraeus Space Institute](https://astraeus.ufl.edu/contact/) | Links space research across colleges. The weakest fit: its listed programs are about space, not the night sky | 3 | 460 Grinter Hall, 352-294-3971, space@research.ufl.edu | Opened |

## What it might cost
| Part | Range | Source |
| --- | --- | --- |
| Campus study | To be set with partners | None |
| Campus retrofit, if the study supports it | To be set with partners. My October 2026 talk showed about $984,000 once and $198,000 saved a year for 4,100 pole lights. That is a rough model result, not a quote. It needs a verified count and UF's own rates | [Talk slides](../ai-days-2026/README.md), slide 11 |
| Three-site pilot | To be set with partners. Close to nothing if a meter can be borrowed | [Protocol](../observing/uf-pilot-protocol.md) |
| 50-sensor pilot, hardware only | About $5,300 to $5,900. The listed parts add up to $5,262, but the plan's total says $5,942. Labor, housings and data plans aren't included | [Design document](../../Dark_Sky_Simulator_v2_v3_PRD_TRD.md), 6.7 |
| Siting blind test | To be set with partners. It is mostly time | None |

Possible funding is in the [funding one-pager](../v3_funding_onepager.md). None of it is secured.

## First step
One meeting with whoever is interested in one part. I'd bring the inventory template and the protocol, and leave with a yes, a no or a better
person to ask.
