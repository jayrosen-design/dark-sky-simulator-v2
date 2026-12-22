# A small observing pilot: how close is the model to the real sky?

**Draft for discussion, December 21, 2026.** Written by Jay Rosen for review by UF Astronomy. UF hasn't reviewed or agreed
to it, and nothing here assumes access, equipment or an endorsement.

**The question.** At three places in Levy County, how far is the Dark Sky Simulator from what a sky-quality meter reads? The
app has never been checked with its own measurements. Against 34 public readings it looks about 0.3 magnitude too
dark, but 14 of those come from one place and most weren't taken in the hours the model describes.

## Plan
| | |
| --- | --- |
| **Sites** (subject to access) | Rosemary Hill Observatory; one site near Chiefland; one brighter control, such as a public place in Bronson |
| **When** | 1 to 4 am local time, Moon down, Sun at least 18° below the horizon, no cloud. In 2027 the Moon is down for that whole window on Feb 2–13, Mar 3–14, Apr 1–11 and May 2–11 (computed for Rosemary Hill) |
| **How often** | At least three clear nights in each of three windows, all three sites on the same night when possible |
| **Meter** | A narrow-angle Unihedron SQM (SQM-L, LE, LU or LR). Record the serial number. If more than one is used, read them side by side at the start and end, and record the difference |
| **Each visit** | Point at the zenith, wait two minutes, discard the first reading, then record five. No headlights or lamps nearby |
| **Record** | [sqm-template-v1.csv](sqm-template-v1.csv): UTC and local time, position and how precise it is, meter, conditions, and what may be shared |
| **People** | One observer per site. Alachua Astronomy Club members could help if the club is interested; it hasn't been asked |

A reading is refused, with the reason given, if the Moon is up, the Sun is above −18°, there's cloud or a light nearby, the
meter wasn't pointed at the zenith, the units or time zone are missing, or it repeats another. Photos and phone apps can
illustrate a night but don't count as measurements. The full list is in [README.md](README.md).

## What counts as a result, decided before anyone observes
- **Nothing is fitted in this pilot.** The model is tested as it stands, and its version is frozen first ([baseline](../baseline/README.md)).
- **Bias:** the median of model minus observed, one value per site and night, reported for each site.
- **Typical miss:** the mean absolute difference over site-nights.
- **Compared with a simple guess:** the same two numbers for "every site is as dark as the average reading from the other two". If
  the model doesn't beat that, the report says so.
- **If a correction is tried later** (JAY-36), the test is already fixed in [calibration-plan.md](calibration-plan.md). It needs at
  least five places in each county, so this pilot alone gets "insufficient data"; its readings count toward that total.
- Three sites can't show that the model is accurate across the county. The project's own standard is a typical error (RMSE) of 0.25
  mag or less at five or more stations per county.

## What it leads to
1. This pilot, which measures the bias at three sites.
2. A blind test: does the siting tool rank Rosemary Hill and Chiefland above sites known to be poor, without being told?
3. A three-site field campaign at candidate locations, with a target of ±0.20 mag.

## Decisions for UF
1. Is the site open to a visitor at 1 to 4 am, and under what safety rules?
2. Does the department have a meter to lend, or existing readings that could be shared? Even a few dated ones would help.
3. Who owns the readings, who may publish them, and how precisely may a position be shown?
4. Would someone review this protocol before the first night?

**Smallest useful request:** any past sky-quality readings from Rosemary Hill, with dates, or a 20-minute conversation.
