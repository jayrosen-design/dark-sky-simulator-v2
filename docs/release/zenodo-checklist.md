# Zenodo checklist for 2.0.0

**Nothing here has been done. Jay does each step.** A published Zenodo record gets a permanent DOI, so treat publishing as final. Reasons are in
[release-candidate.md](release-candidate.md).

## Decide first
- [ ] **License** for the code, and one for the data and documents. Then add `LICENSE` at the top of the repository.
- [ ] **Authors and affiliation.** The v1 record says University of Florida. The project now describes itself as independent and unfunded. Pick wording that is true for both, and ask UF if its name may be used.
- [ ] **One app or three?** The repository also holds WildSight and the Public Art Policy Simulator. They share code. I suggest archiving all the code, and naming only Dark Sky in the title.
- [ ] **New record or new version of v1?** I suggest a **new record**, type *Software*, linked to v1. v1 is a "Working paper" from another repository, and v2 is a rewrite.

## Steps
1. [ ] Settle the open items in the release candidate. Commit everything on a branch and merge it through a pull request.
2. [ ] On the final commit, rebuild and freeze: `python -m pipeline.baseline`. Commit the new manifest. `python -m pipeline.baseline --check` must pass.
3. [ ] Run `pytest`, `npm test` and `npm run build`. Put the results in the release notes.
4. [ ] Run `git diff --stat 7eca71a` and update the [changelog](CHANGELOG.md).
5. [ ] Copy [CITATION.cff](CITATION.cff) to the top of the repository and fill in the license and the date. GitHub reads it only there.
6. [ ] Search the files for names, email addresses, private places and keys.
7. [ ] Open the deployed site in a private browser window: `/`, `/dark-sky/`, `#t=accuracy`, `#t=levy`, `#t=uf`, and one saved link. Then block `tiles.openfreemap.org` and check that
       the app still draws its own layers on a plain dark background.
8. [ ] Tag the commit: `git tag -a v2.0.0 -m "Dark Sky Simulator 2.0.0"`, then push the tag.
9. [ ] Make the archive by hand, with the command below. **Don't turn on Zenodo's GitHub link for this.** It would probably archive everything in the tag, including the photographs and logo.
10. [ ] Unzip it into an empty folder. Check that the left-out folders are gone, then run `npm ci`, `npm test` and `npm run build` in `web/`.
11. [ ] Run `sha256sum dark-sky-simulator-2.0.0.zip` and put the result in the description.
12. [ ] Try the whole upload on [sandbox.zenodo.org](https://sandbox.zenodo.org) first.
13. [ ] Upload to Zenodo as a **draft**. Check every field below. Then publish.
14. [ ] Put the new DOI in `CITATION.cff`, the README and the app's About panel.

The archive command for step 9:

```bash
git archive --format=zip -o dark-sky-simulator-2.0.0.zip v2.0.0 -- . \
  ':!docs/ai-days-2026' ':!docs/screenshots' ':!docs/uf/*.md' ':!docs/levy/email-draft.md' \
  ':!docs/levy/levy-sky-today.jpg' ':!publicart/docs/january-2027' ':!web/public/home'
```

## Fields
| Field | Value |
| --- | --- |
| Type | Software |
| Title | Dark Sky Simulator 2.0: lighting policy and night-sky brightness in North Florida |
| Creator | Rosen, Jay. ORCID 0009-0001-1804-9297 (as on the v1 record). Affiliation: to be decided |
| Version | 2.0.0 |
| License | To be decided |
| Related | v1, [10.5281/zenodo.17252185](https://doi.org/10.5281/zenodo.17252185), using the relation closest to "continues". The GitHub repository, as "is supplement to" |
| Funding | None |

**Description:**

> A static web app and offline pipeline that estimate how outdoor lighting affects night-sky brightness in eight North Florida counties. Light is spread with a single-scattering model after
> Garstang (1986). All results are uncalibrated planning projections. Against 34 public sky-meter readings that were not used to set it, the model is a median 0.30 mag/arcsec² too dark. The raw input data is not included; a manifest
> lists each input with its source and checksum.

**Never cite v1's DOI for v2.** Until v2 has its own, cite the repository and the commit.
