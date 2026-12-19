# BudgetSignal

A sales rep sells servers. Which EU projects mention them? BudgetSignal turns project descriptions and tender notices into leads a rep can check, save or dismiss.

## Run locally

Clone or unzip the project. Open a terminal in the BudgetSignal folder. Use Node.js 24. No npm install, paid account, third-party services or API credentials are required.

```sh
node serve.mjs
```

Open [the local demo](http://127.0.0.1:4182/) in a browser. Stop the server with Ctrl+C. Keep the same browser and port when restarting. The HTML file expects this local server.

## Replay the film

1. Search for **servers**. Three matches appear. Open **Demo A**.
2. Read the purchase excerpt. The test project specifies two servers and a network switch. **PLN 360,000** covers the full investment. The individual purchase budget is unknown.
3. Choose **Full details**. Check the original Polish wording and the absence of a matching tender. A supplier may already have been chosen.
4. Choose **I'm on it**, then **My companies**. Reload to verify the decision. Reopen the case to see the timestamp and change the decision.
5. Search again for **pallet trucks** or **AI agents**. Change the stage or switch to Polish.

## Scope and implementation

The jury build uses the same search UI and matching modules as the team application, with a small local server. All twelve projects and fifteen purchase records are synthetic. The review date is fixed at 19 December 2026 for repeatability. The package excludes the team database, full register, external website fetching, Slack delivery and team credentials. No messages are sent.

- `serve.mjs` serves the demo on loopback. `index.html` contains the bilingual sales interface.
- `sample.json` contains prepared test records. `search/` handles ranking, notice dates, duplicate buyers and shortlists.
- `reader/` contains extraction code from the full pipeline. A model extracts items and selects matching notices. The reader checks quotations against source text. The demo searches prepared results. It does not call the model. The adapter needs credentials only if invoked separately.

## Check the code

```sh
node --test reader/test.mjs search/test.mjs
```

18 tests cover quotation checks, model errors, retries, deduplication, bilingual search, closed notices, separate items in a project, saved leads, hiring, self-built items and shortlist selection. Model responses are simulated. The separate team suite passed 60 checks. A browser walkthrough covered search, details, decisions, refresh and the saved list.

## Data and history

The jury build stores case decisions and timestamps in browser localStorage for this origin. The local server receives current selections to compute the shortlist. Nothing is written to a team account. Clearing site data clears the records. The team version separately keeps case snapshots and timestamped history in local JSON or Cloudflare D1. It rejects conflicting changes made against stale decisions.

## Business value

Assume a rep screens 100 projects at two minutes each. That takes 200 minutes. Searching a prepared index for one minute and checking ten results at two minutes each takes 21 minutes. The estimate is 179 minutes saved, or 89.5%. This excludes preparation, refresh costs and missed opportunities. It is an assumption-based model, not a measured productivity result.

## Codex and limitations

The team defined the workflow and reviewed the evidence. Codex helped implement the bilingual UI, ranking, filters, Slack integration in the team version, tests and packaging. Other AI coding tools helped develop and review the project.

A grant does not prove that an item has an available budget. A missing notice does not establish that the purchase is still open. Translations and matches can be wrong. Before production, refresh sources, measure accuracy and time saved with sales teams, and review access controls, retention and sharing.
