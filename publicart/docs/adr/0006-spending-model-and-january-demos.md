# ADR 0006: A smaller, stricter spending estimate, and the January 2027 demos

Status: accepted · 2026-12-21 (JAY-15 to JAY-21; Jay to review the assumptions marked below)

## Context
Two short talks are planned for January 2027, to the Alachua County Arts Council and to the City's Art in Public Places
Trust. The visitor-spending estimate was the weakest thing either board would see:
- It multiplied stops by 365, so weekdays, weekends and events all counted the same.
- It added visits "by destination" to every work, with no local evidence. For a medium work that was 500 visits a year,
  more than half the total.
- Each stop counted as a full visit, including people who pass every day. Works side by side each counted the same crowd.
- Residents' spending counted as new money, although most of it would have been spent in the county anyway.
- A retail sales lift near the art had no local source.

## Decision
**Spending** (`web/src/publicart/engine/economics.ts`, assumptions in `seed.yaml`):
- A year is 261 weekdays and 104 weekend days, weighted by the City's counters. Event days replace weekend days.
- A year's stops are split into repeats, new trips made for the work, and people who were already there. Only a new trip
  brings a whole visit's spending; any other stop adds only its minutes.
- Works within 500 ft share their visitors: the busiest counts, not the sum.
- Destination visits appear only in the high case, in place of new trips when larger.
- "Nearby sales" and "new to the county" are separate lines. Residents' spending is mostly moved, not new (90% assumed).
- Lodging and its 5% tax are shown beside spending and never added, because the per-visitor average already includes
  lodging. The retail lift is gone.
- Every result is a range: low, base, high.

**Policy tab:** the Trust's six priorities beside the 1989 code, each marked as a change, a new duty or a clarification
of authority the code already has, and one project run through both versions.

**Streatery tab:** three views with the same camera, date and light (street, one illustrative work, work plus market),
and a table that crosses art with the market. The market is credited with the crowd and the art with the stops. On the
map each dot is 20 people passing that Saturday, spread along the block, so views 2 and 3 can be told apart. The
street was still a road in the traffic data, so the pipeline now sets its through traffic to zero.

**County cases tab:** example timelines for a commission under review, and example late grant payments. Dates and dollars the
user types in, with invented recipients. No City rule is applied, and nothing says why a hold happened or whether it is
lawful. See the [state-law reading note](../state-law-reading-note.md).

**Trust page prototype:** a separate static page (`/public-art/trust-demo.html`) with made-up calls. No sign-in, no
submissions, no scoring, not indexed by search engines.

## Result
One illustrative medium work on the Streatery, no market days:

| | Before | Now, base | Now, range |
| --- | --- | --- | --- |
| New trips or visits a year | 969 | 178 | |
| Spending a year | $9,377 | $1,410 new to the county ($3,094 nearby) | $35 to $23,805 |

"Now" uses the walking model of [ADR 0007](0007-walking-model-counts.md), which lowered it by about 5%. "Before" is the earlier formula run on the stops of that time. It did not separate new county spending from nearby sales. Seven
market Saturdays move the base from $1,410 to $1,436.

One $30 million building, unrestricted money, FY2027: $100,000 for art under the 1989 code; $300,000 under the draft, of
which $45,000 goes to the reserve.

## Consequences
- The range spans almost three orders of magnitude. That is the finding: without a local count, spending should not be
  used to argue for a work. The City talk asks for a count instead.
- Assumptions with no local evidence, for Jay to review: repeats 60%, new trips 10% of first stops, resident
  displacement 90%, a 120-minute visit, a market crowd of 3 times an ordinary Saturday.
- In the sample capital program every project that owes the allocation uses some restricted money, so the draft's reserve
  collects nothing by default, and about $34,000 over five years if surtax counts as unrestricted.
- Shared links made before this change still open. They keep their policy settings and proposals; the spending figures
  use the new method.
- The talks' figures are checked by `web/src/publicart/test/talks.test.ts`.
