# Where the site should live (JAY-192)

**Nothing is decided here.** This compares the three choices in the ticket. Jay decides. Checked December 22, 2026.

One build serves the homepage and all three apps, so this covers the Dark Sky Simulator, the Public Art simulator and WildSight together. The
build uses relative paths and share links use whatever address the page is on, so it can run at any address or in any subfolder.

**One fact limits every choice.** The printed AI Days poster and the talk carry `dark-sky-simulator-v2.vercel.app`. Paper can't be updated.
That address has to keep working, or keep redirecting, whatever is chosen.

| | 1. Stay on Vercel | 2. jayrosen.design/dark-sky/v2 | 3. GitHub Pages |
| --- | --- | --- | --- |
| Good | Works today. Nothing to change. Redirects already set in `vercel.json` | Easy to remember. Belongs to Jay, so the host can change later without a new address | Free. `.github/workflows/pages.yml` already builds, tests and deploys on every push to `main` |
| Bad | Long address, owned by Vercel. The free plan pauses a site that goes over its limits | Depends on how jayrosen.design is hosted, which I haven't checked. A subfolder needs that host to pass requests on or hold a copy of the build. A subdomain is simpler | Address is still not Jay's own. `vercel.json` redirects don't apply there |
| Limits found | [Hobby plan](https://vercel.com/docs/plans/hobby): free, first 100 GB of transfer a month. Pro is $20 a user each month | Those of its host | [Site up to 1 GB, about 100 GB a month](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits). The build is about 43 MB |
| Not checked | Whether the free plan allows this use. I didn't find its non-commercial rule on the pages I read | Who hosts the domain, and whether it can point a subdomain elsewhere | Whether Pages is switched on, and how the apps behave there |

## What would change in the repository
**Choice 1:** only README's open item, which becomes a decision.

**Choices 2 and 3:** the address appears in these files.

- **Pages people open:** `README.md`, `wildsight/README.md`, `docs/demo_script.md`, `docs/uf/astronomy-brief.md`,
  `docs/uf/campus-collaboration-proposal.md`, `docs/levy/email-draft.md`, `docs/levy/walkthrough.md`
- **Sheets to edit and print again:** `docs/alachua/epac-brief.html`, `docs/levy/levy-brief.html`, `publicart/docs/one-pager.html`,
  `publicart/docs/january-2027/city-trust-brief.html`, `publicart/docs/january-2027/county-arts-council-brief.html`
- **Code and data:** `web/src/test/baseline.test.ts` and `docs/baseline/levy-scenario.json` (change together, then print the baseline PDF again),
  `tools/presentations/sample.yaml`, `tools/presentations/tour.json`, `docs/release/CITATION.cff`
- **Leave alone:** the files in `docs/ai-days-2026/`, kept as presented, and `web/src/shared/test/staleBuild.test.ts`, which uses a made-up address

To list them again, new files and one PDF included: `git grep -l --untracked "vercel\.app"`. It misses most PDFs, whose text is compressed.

**Redirects.** If the main address moves, `vercel.json` needs a redirect from the old host to the new one that keeps the path. Browsers normally
carry the part after `#` across a redirect, and saved scenarios live there. Test that with one `#s=` link and one `#t=levy` link before announcing anything.

**Choice 3 also needs** a check that `/dark-sky`, `/wildsight` and `/public-art` open without the final slash.

## Recommendation
**Keep Vercel as the host now. If a shorter address is wanted, add a subdomain of jayrosen.design to the same Vercel project**, for example
`darksky.jayrosen.design`. Keep the `vercel.app` address redirecting to it. Leave GitHub Pages as the fallback.

- The poster keeps working, and no hosting work is needed.
- An address Jay owns can move to another host later. This is the main reason to do it, and it matters most before a DOI or a paper prints an address.
- The subfolder form, `jayrosen.design/dark-sky/v2`, gives the same benefit with more to maintain.

## Questions for Jay
1. Is a shorter address worth reprinting five sheets? If so, before or after the January meetings?
2. Where is jayrosen.design hosted, and can you add a subdomain there?
3. Is GitHub Pages switched on for this repository? (Settings, then Pages.)
4. Does your use fit Vercel's free plan? Read its terms before sharing the site with agencies.
