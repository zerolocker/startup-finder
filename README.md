# startup-finder

Finds recently-funded startups worth your time, researches every one of them, and
scores them against what you care about.

```bash
pnpm install
pnpm sf run
```

There are exactly **two** things to run, ever:

| I want to… | Do this |
|---|---|
| Get a new issue, every day | A **Claude Desktop Routine** running `pnpm sf run` — [set up below](#run-it-daily) |
| Read and grade an issue | **Open the digest on your phone** — [set up once below](#read-and-grade-an-issue) |

Everything else (`ingest`, `research`, `report`) is an internal stage you can
call by hand while developing, but never need to.

---

## What it produces

One day: **222 SEC Form D filings → 62 companies → all 62 researched on the web
and scored**. About 15 minutes and a few dollars of your Claude plan's usage.

Each run is a self-contained issue, read as a swipeable deck on your phone: a
cover page that sums up the day in charts, then one slide per company with a
picture from its own website, its fit score, what it does and why it scored
that — best first.

## Why it exists

SEC Form D is the only comprehensive record of US private funding: every round,
public within 15 days, free. It is also nearly unusable — about four in five
filers are funds and real-estate vehicles, and a real company's filing gives you a
name, a dollar amount, and an industry code. Nothing about what they do.

News is the opposite: rich, but only covers companies that already have PR.

So: **Form D for coverage, news for context, and a model that actually reads the
web for the judgement in between.**

## How it works

```mermaid
flowchart TD
    A["SEC Form D — 222 filings in one day"] -->|"drop 170 funds, SPVs, real estate"| C
    B["funding news RSS — 7 feeds"] --> C
    C["merge — 62 companies, joined by exact name"] --> D
    D["research — web search on every one of the 62"]
    D --> M["media — each company's own homepage, for pictures"]
    M --> S[("data/runs/2026-08-11.jsonl — one self-contained issue")]
    S --> H["the digest page on GitHub Pages — read and grade on your phone"]
    H -->|"grades"| L[("data/labels.jsonl")]
```

- **ingest** — pulls one day of Form D filings and funding headlines. A filter
  drops funds, SPVs and real-estate vehicles, which are most of what gets filed.
  It also drops anything an earlier issue already researched, so **you are asked
  to rate a company once**. A filing can be amended, and a headline can sit in a
  feed for a week; before this, 28% of everything the app ever researched was a
  company it had already researched on an earlier day. The back issues were
  rewritten once to match — 1,321 repeats removed, no grade lost.
- **merge** — one record per company, joining a filing and a headline when the
  names match exactly.
- **research** — the only LLM stage, and the whole point. It searches the web for
  **every** company: what they build, who founded it, open roles, links — and
  scores the fit while it is there. Nothing is filtered out before this, so a
  company is never dismissed on the basis of its name.
- **media** — free. Reads each researched company's homepage for the picture it
  shares on social media, its logo and any demo video. Never asked of the model,
  which would invent image links.
- **dashboard** — `index.html`, served by GitHub Pages, loads one issue and ranks
  it. Every company in the run is shown; there is no top-N cut.

## Configure it

[`config/profile.yaml`](config/profile.yaml) defines what "worth my time" means —
themes and weights, round-size window, geography, and a free-text description of
you that is passed to the model verbatim.

It also records **where you live** — companies headquartered elsewhere score
lower, since relocation or a permanent time-zone gap is a real cost.

**If results feel wrong, edit that file first.** Then sample the effect on an
existing issue for about a dollar, before re-scoring everything:

```bash
pnpm sf research --refresh --limit 5
```

## Run it daily

The daily workflow is a **Claude Desktop Routine**. Create one that runs on your
schedule with a prompt like:

```
In ~/git/startup-finder, run `pnpm sf run`.
Then tell me the top 3 companies it found and what they do.
```

That is the whole setup. The prompt stays that short because `pnpm sf run`
decides everything for itself:

- **It researches until your usage window runs out, then stops cleanly** and
  says what is left. That is the intended stopping point, not a failure: a day's
  filings are worth roughly one Claude Pro window, so the limit is the natural
  unit of work and needs no tuning.
- **A missed day is backfilled** without you asking, and an issue that a rate
  limit interrupted is resumed. Both are the same thing to it — a day with
  companies still unresearched — so there is no separate recovery step.
- **A run with nothing outstanding makes no LLM calls at all**, so it is free.
- It is **idempotent**. Running it twice costs nothing the second time.

### Getting through a backlog faster

Five-hour windows reset on their own, so **schedule two or three routines more
than five hours apart** — 07:00, 13:00, 19:00. Each continues where the last
stopped; on an ordinary day the first finishes everything and the rest exit free.

Weekly and monthly caps do not reopen in hours, so check the log for which limit
stopped a run before adding more routines.

To leave window in reserve: `pnpm sf run --limit 30`.

Days older than a week are dropped, newest first.

If you would rather not use Routines, any scheduler works — it is one command
with no arguments. `launchd`, `cron`, or running it by hand are all equivalent.

## Read and grade an issue

Open **https://zerolocker.github.io/startup-finder/** on your phone. Each new issue
appears there on its own once the daily run lands.

**Swipe** between companies. **★ Save** or **✕ Not interested** grades one and
moves on; **Everything research found** opens the full dossier, which counts as
*opened*. Swiping past records nothing — it cannot tell reading from skimming — so
a company you skip stays ungraded rather than rejected. **List** switches to a
searchable, filterable list of the same issue.

No issue asks you about a company twice — every back issue was rewritten to hold
each company once, keeping whichever copy you had already graded. Eleven older
issues turned out to be nothing but repeats and are no longer offered in the
issue picker.

Those grades are the only ground truth the app has: the model can tell you what a
company does, but not whether its taste matches yours.

### One-time setup

1. **Turn on GitHub Pages**: the repo's *Settings → Pages*, source *Deploy from a
   branch*, branch `main`, folder `/ (root)`. The address above works a minute
   later.
2. **Open it on your phone** and, if you like, *Share → Add to Home Screen*.
3. **Let it save your grades.** Tap **Not synced** at the top right and follow the
   link: it opens GitHub's token form already filled in, except that under
   *Repository access* you pick *Only select repositories → startup-finder*.
   Generate, copy, paste, **Connect**. Once per device — and on an iPhone, the
   home-screen icon keeps its own storage, so paste it there.

After that there is nothing to log in to. Grades save themselves: each sitting
becomes one small pull request that the page merges on its own when you reach the
end of the deck or leave the page. The pill at the top says **Saved** when GitHub
has everything; a grade made offline waits on the phone and goes next time.

Without a token the page still works; grades stay in that browser, and
**Download grades file** in the same panel hands them to the `review-startups`
skill on your computer.

## Inspecting things by hand

Not workflows — diagnostics, for when something looks wrong:

```bash
pnpm sf runs                       # what is on disk, and what it cost
pnpm sf show <company-id>          # everything known about one company
pnpm sf prompt                     # the exact research prompt, no LLM call
```

## Cost

Runs on your Claude subscription. **Nothing is billed to a card.** Researching one
company measured at **~$0.25-0.30-equivalent**, so a 60-company day is **~$15-18**.
That is the price of scoring everything rather than guessing from names.

**A full day can exhaust a Claude Pro 5-hour window.** Measured: 20 companies
researched over seven minutes, then every remaining call refused. The run detects
that, stops cleanly rather than marking the rest as failures, and says how many it
missed. Tomorrow's routine picks them up — there is nothing to do by hand.

That is now the intended stopping point rather than a problem: a run researches
until the window is spent and leaves the rest for next time. Schedule a second
routine more than five hours later if you want more done in a day, or pass
`--limit` to keep some window in reserve.

## Requirements

Node 22+, pnpm, and the [Claude Code CLI](https://claude.com/claude-code) on your
PATH. Optionally set `SF_CONTACT` to your email — the SEC asks automated clients to
identify themselves.

## Repo layout

```
config/profile.yaml     what you care about — the only file most users edit
src/sources/            EDGAR and RSS ingestion
src/pipeline/           merge, research-and-score, then media
src/report/html.ts      the dashboard shell
src/report/web/         the dashboard's logic and style, inlined into the shell
src/llm/claude.ts       the claude -p wrapper (caching, cost accounting, retries)
data/runs/<date>.jsonl  one self-contained issue per run, committed
data/index.json         the list of issues
data/labels.jsonl       your grades, one per company per issue
index.html              the dashboard; reads data/, so it must be served
docs/                   how it works, and where the data comes from
```

## Limitations

- **The ingest filter is the only thing that drops a company.** It is a heuristic
  over the filer's own industry code and entity type. Measured against a model
  re-judging everything it dropped on a real day, its recall was **97.9%** — the
  one miss was an operating company structured as an LP, which is now handled.
- **US-centric.** Form D is a US filing; non-US startups appear only via press.
- **Name matching is exact-only** by design, so one company can appear twice under
  different spellings. A wrong merge is far worse than a duplicate. (The same
  company turning up on day after day is a different thing, and fixed: see below.)
- **Research can be wrong.** It is a model reading the web. Anything not backed by
  a link in the dashboard should be verified before you act on it. The model is
  asked to say "Unknown" rather than guess, and to flag entities that turn out not
  to be real operating companies.

## For agents and contributors

Start with [`CLAUDE.md`](CLAUDE.md), then
[`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) and
[`docs/DATA_SOURCES.md`](docs/DATA_SOURCES.md).

```bash
pnpm test        # 242 tests, no network required
pnpm typecheck
```
