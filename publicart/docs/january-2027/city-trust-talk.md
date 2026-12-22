# Five minutes for the Art in Public Places Trust

Planned for Wednesday, January 6, 2027, 4:30 p.m. Eastern. **Confirm the date, the room and the speaking time against
the published agenda.** Written December 21, 2026. The figures come from the simulator, and a test
(`web/src/publicart/test/talks.test.ts`) fails if they stop matching it.

**What I'm asking for:** that the Trust ask staff whether a small count of people could be part of the Streatery art
project, before and after the work goes in.

## Script (about 5 minutes)

### 1. One building, two versions of the code (about 1 minute 30)
*Screen: Policy tab, "One project, side by side", budget at $30 million.*

Good afternoon. My name is Jay Rosen, and I built this simulator on my own. It isn't a City project, and every number
in it is a planning estimate.

I'd like to start with one building. Say the City puts up something with a $30 million construction budget. Both
versions of Chapter 5.5 begin with one percent for art, which here is $300,000. Under the 1989 code, the contribution
stops at $100,000, with no adjustment for inflation. Under your August discussion draft the cap is $300,000, so the full
one percent goes to public art. Of that, $45,000 goes into a reserve to take care of the collection, and $255,000 is
left for the artwork. The cap already matters here. The public art fence at the police department's property and
evidence building is a $100,000 project, and the news report traces that figure to the cap in the 1989 ordinance.

There is one limit I want to point out. The reserve only fills from unrestricted money. In the sample five-year program
I put together from City budget documents, every project that would owe money for art is paid for at least partly with
restricted funds, such as surtax, bonds or grants. If all of that stays restricted, the reserve gets nothing over those
five years. That is a question for City staff and the City Attorney, and I think it's one of the most important ones in
the draft.

### 2. The Streatery, before and after (about 1 minute 45)
*Screen: Streatery tab. Click 1, 2 and 3 slowly; the camera, date and light stay the same.*

Next is the Streatery. It's now a pedestrian-only street, and the City has said a request for proposals for interactive
art there is on the way. This is the street with no new art, and each dot stands for 20 people passing on a Saturday.
This is the same street with one illustrative work, which is only a stand-in shape and not a proposal. And this is the
same work during the Saturday market, with more dots because there are more people.

What I wanted to do here is keep the credit straight. The market brings the crowd. The art gives some of those people a
reason to stop. My estimate is about 13 stops on an ordinary Saturday and about 38 on a market Saturday.

For spending, my middle estimate for one medium-sized work is about $1,400 a year that is new to the county, and the
range runs from about $30 to about $24,000. That range is wide because nobody has counted the people on this street. I
wouldn't use a number like that to argue for an artwork. I would use it to argue for counting.

### 3. One page for the Trust (about 45 seconds)
*Screen: the prototype page, public view, then the member view.*

The third thing is a small one. This is a mock-up of a single page for the Trust, and the calls on it are made up. The
public sees open calls, where each project stands, and the rules in force. Members see each review they've been
assigned, with its own ID, the deadline, and whether it's done, so that nobody opens the wrong call. There's no
sign-in and nothing is submitted here.

### 4. The request (about 45 seconds)
*Screen: back to the Streatery, view 2.*

What I'd like to ask is whether the Trust would ask staff about a small measurement pilot on the Streatery. Someone
would count people walking by, how many stop, and for how long, on a few ordinary days and a few market days, before
the art goes in and again after. No cameras and no personal information. The next time someone asks what public art does
for downtown, the Trust would have a local answer. Thank you.

## If someone asks
| Question | Short answer |
| --- | --- |
| Is the draft adopted? | No. It's the Trust's discussion draft from August 31, 2026. Staff and the City Attorney would write any ordinance. |
| Doesn't the 1989 code already allow pooling? | Yes. The draft says so more clearly and keeps restricted money in separate accounts. |
| What if the building is smaller? | Up to a $10 million budget both versions collect the same one percent, and the draft moves part of it to the reserve. |
| What if surtax isn't restricted? | In the same sample program the reserve would collect about $34,000 over five years. Those budgets are illustrative and partly estimated. |
| Is there a current example under the 1989 code? | The City's call to artists for the Southwest Public Safety Center, published November 30 and due December 23, gives a total project budget of $84,000 from the trust fund. The app's reading of the 1989 rule gives that building the full $100,000. The City's page doesn't explain the difference, so that's a question for staff. |
| How good is the foot-traffic estimate? | It's rough. No counter stands on the Streatery. The nearest is on the 6th Street trail, 439 meters away. Only four streets in town have a count I could test against. The model was typically off by a factor of 2.9 there, and by 5 at the worst one, which is why I'm asking for a count. |
| Where does the market crowd come from? | It's an assumption of three times an ordinary Saturday. The City hasn't published attendance. |
| Why is the spending so low? | Most people who stop were already downtown, and most residents would have spent the money in the county anyway. The model counts only new trips from outside, plus a few extra minutes. |
| Does it handle utility (GRU) money, private development or the County? | Those are left to staff and legal study. They sit in a separate, exploratory tab. |
| Does the new state law affect the draft? | That's for the City Attorney. The dated reading note lists what the statute says and what I don't know. |

## Click path
1. `/public-art/#t=policy`. Check that the budget slider says 30 and "restricted" is off.
2. Streatery tab: view 1, view 2, view 3. Leave a second between clicks for the camera.
3. `/public-art/trust-demo.html`, public view, then "For Trust members".
4. Back to the Streatery tab, view 2.

**If the connection or the 3D map fails:** use the saved pictures in `screens/` and the one-page brief,
`city-trust-brief.pdf`. Neither needs the internet. In order: `city-1-one-project`, `city-2-street`, `city-3-one-work`,
`city-4-work-and-market`, `city-5-trust-page-public`, `city-6-trust-page-members`.

## Sources
- Trust discussion handout, "Modernizing Chapter 5.5", August 31, 2026; Gainesville Code of Ordinances, Chapter 5.5.
- [City Streatery project page](https://www.gainesvillefl.gov/Government-Pages/Government/Departments/Gainesville-Community-Reinvestment-Area/GCRA-Streatery-Project)
  and [Winter Market news](https://www.gainesvillefl.gov/News-articles/2026-Downtown-Winter-Market-Series), read December 21, 2026.
- Police property and evidence building: [WCJB, July 17, 2026](https://www.wcjb.com/2026/07/17/gainesville-residents-invited-weigh-new-public-art-fence-design-outside-police-facility/).
- Southwest Public Safety Center call: [City news, November 30, 2026](https://www.gainesvillefl.gov/News-articles/SW-Public-Safety-Center-art), read December 21, 2026.
- City bike and pedestrian counters, 2025. Spending per visitor: Americans for the Arts, AEP6, Alachua County (2023).
- Every assumption, with its source: `publicart/seed.yaml` and
  [ADR 0006](../adr/0006-spending-model-and-january-demos.md).
