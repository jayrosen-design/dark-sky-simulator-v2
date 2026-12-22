# Levy County: what the lighting figures rest on

**For a first meeting:** the [one-page sheet](levy-brief.pdf) ([source](levy-brief.html)), a [three-minute walkthrough](walkthrough.md) and an
[email draft](email-draft.md). None of them has been sent. Jay approves recipients and release.

Checked 2026-12-21. This is a list for County staff and the utilities to correct. Nobody at the County or a utility has reviewed
it. **Read** means I read the document itself; **seen in search** means only a search result showed it, so confirm it first.

## Lights
| Item | In the model | Where it comes from | Standing |
| --- | --- | --- | --- |
| Street lights | 285 in Chiefland, 2,850 elsewhere | A rule of thumb from population in the project's research notes (`Research/ECON.md`) | **A desk estimate, not a count.** No published count was found |
| Who owns them outside Chiefland | Split equally among Duke, Clay Electric and CFEC | Assumption | The research notes name Duke and CFEC as the two main providers and say savings "initially accrue entirely to the utility" |
| State road lights | Spread along state roads | Assumption | No FDOT lighting layer covering Levy County was found |
| Williston | Not modeled apart | [City of Williston](https://willistonfl.org/?p=369) runs its own electric utility | Gap: no rate or count on file |

## Rates
| Utility | In the model | What was found | Standing |
| --- | --- | --- | --- |
| Duke Energy Florida, schedule LS-1 | $0.07541/kWh | 2026 factors add up to about $0.080 (my sum; one rider was still a proposal). Rates change again in January 2027 | Slightly low. Read the current sheet before using it |
| Duke, dimming | Pays nothing | [Florida PSC order PSC-2023-0353-TRF-EI](https://www.floridapsc.com/library/Orders/2023/06126-2023_2023-0353.ord.docx): lights are billed on a fixed dusk-to-dawn schedule, and only metered accounts in an 18-month pilot pay for actual use | Read. The app credited dimming until today. Ask Duke whether the pilot became permanent |
| Clay Electric | $7.10 and $10.35 per light a month | [Rate book, June 2025](https://clayelectric.com/sites/default/files/documents/RateBook0625.pdf). A power cost adjustment is added on top | Read |
| CFEC | $0.343, $0.554 and $0.781 per light a day | [CFEC outdoor light program](https://www.cfec.com/services/outdoor-light-program/) | Seen in search |

## Rules
| Item | What was found | Standing |
| --- | --- | --- |
| Draft 2050 plan, Conservation Element, Policy 8.5 | "The County may implement dark-sky lighting standards through the Land Development Code, including shielded fixtures, downward-directed lighting, lower color-temperature lighting, timers, motion controls, and limits on light trespass." ([draft, May 2026](https://levycounty.org/DocumentCenter/View/1008/Draft-Levy-Conservation-Element-2050)) | Read. A draft that allows standards; it doesn't set any |
| Status of the 2050 plan | [WUFT, October 21, 2026](https://www.wuft.org/heard-on-wuft-fm/2026-10-21/levy-county-sends-2050-comprehensive-plan-to-state-after-isaias-forces-changes): it "is heading to the state for review", and workshops reopen at the end of January 2027 | Read, but it's a news report. No County record was found, and **nobody has confirmed that Policy 8.5 is in the version sent**. No adoption was found |
| Current code, Sec. 50-775(b)(6) | "All lighting shall be directed and shielded so as not cause light pollution or shine directly into or onto adjacent properties." It applies to non-residential site plans | Read only in a third-party copy, because the official site refused automated reading. **Confirm it before saying the County has, or lacks, a lighting rule** |
| Earlier notes | Section 50-460 may cover only signs. "Section 165-201.07" and Chiefland "Ordinance 20-04" were not found. `counties/12075/manifest.yaml` still carries them as an unused note | Unconfirmed: check Municode or ask Planning and Zoning |

## Who to ask, and how the agenda works
| Item | What was found |
| --- | --- |
| Planning and Zoning | 352-486-5198, Planning@LevyCounty.org ([directory](https://www.levycounty.org/m/directory/department?did=27)). No department head is named, so write to the office |
| County Manager | Mary Ellen Harper, 352-486-5218, 310 School Street, Suite 112, Bronson ([page](https://www.levycounty.org/158/County-Manager)) |
| Getting on a Board agenda | County departments submit items by 9 a.m. two Fridays before a regular meeting ([procedure, June 2026](https://www.levycounty.org/DocumentCenter/View/979/CM-2025-2-Procedure-for-Submitting-Agenda-Items-for-BoCC-Meetings-)). It describes no route for the public, so a request would probably go through Planning and Zoning |
| Meetings | Board: January 5 and 19, February 2 and 16, March 2 and 16, 2027. Planning Commission: January 25, February 22, March 22 |

**Ask in this order:** a technical review, introductions to the utilities, then one candidate corridor.

## Replacing the guesses
**The most useful column is `last_changed`.** In a simulated test, a 30% drop in one map cell was found 23% of the time in monthly satellite
data when its date was unknown, and 72% of the time when the date was known to within three months
([monthly-change experiment](../../analysis/monthly_change/README.md)).

Send [levy-lighting-data-request.csv](../../web/public/dark-sky/levy-lighting-data-request.csv) to each lighting owner. Put what comes
back in `data_private/`, which git ignores, and run:

```bash
.venv/Scripts/python -m ingest.light_inventory data_private/levy/returned.csv
```

It counts the lights by place and owner, lists missing rates and compares the total with the model. It never changes the model.
Nothing has been sent to anyone yet.
