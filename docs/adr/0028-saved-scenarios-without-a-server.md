# ADR 0028: Saved scenarios stay in the browser; the server waits

Status: proposed, not reviewed · 2026-12-22 (JAY-189)

## Context
The ticket asks for a server (FastAPI, PostGIS, a job queue) so people can save, name, copy and compare scenarios and queue long jobs. The app has
no server today. Anyone can open it without an account, and it costs nothing to host.

A scenario is already one line of text: the part of a link after `#s=`.

## Decision
- **Save, name, copy and compare without a server.** "Save and compare" is on the Dark Sky app's Scenario tab and the Public Art app's Brief tab. Both use
  `web/src/shared/SavedScenarios.tsx`. The list is kept in the visitor's own browser.
- **Only settings are saved.** The figures are worked out again each time, so an old scenario always shows today's data.
- **Nothing is replaced silently.** A name already taken gets a number, and "Remove" can be undone.
- **A link is how you share one.** It needs no account at either end.
- **No server yet.** I would build one when somebody needs one of the things below.

## What this can't do
- Follow a person to another computer or browser. Clearing the browser's data deletes the list.
- Let two people work on one list, or show who saved what.
- Queue long jobs, such as a rebuild or an ILLUMINA run.

## If a server is needed
These are choices for me and the partner, not technical details:

- **Sign-in.** Magic links by email are the least work. A county or UF partner may require its own sign-in. Any sign-in means keeping personal data, with a privacy
  notice and a way to delete it.
- **Who runs it, and pays.** A small managed Postgres and one container, all year. See [hosting options](../hosting-options.md).
- **Public records.** Scenarios that county staff save on a server could be public records in Florida. That is a question for the county's lawyers.

The first version would be one table (id, owner, app, name, settings, data date, copied from) and four requests: list, save, copy, delete. PostGIS isn't
needed for that, because settings hold no shapes. `scenarios.ts` is the only file in the app that would change, and the app would keep working without the server.

## Alternatives not taken
- **Build the server now:** it adds accounts, a bill and upkeep before anyone has asked for them.
- **Save to a file:** a link does the same job and opens with one click.
