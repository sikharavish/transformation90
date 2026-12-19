# Transform 90 — AI & Agentic Python

A runnable, API-first Python companion to the 90-day transformation dashboard. This directory is the **agent development workspace**, not a replacement for the published mobile-friendly Site.

- Site and workbook URLs are deployment-specific; keep them in your own private configuration.
- Units: strength/body weight kg, circumference cm, distance km, protein g, sea buckthorn ml.
- Local synthetic demo never modifies Google Sheets or the Site.

## Run locally

Python 3.11 or newer.

```sh
python -m venv .venv
source .venv/bin/activate
# Windows: .venv\Scripts\activate
python -m pip install -e .
python -m unittest discover -s tests -v
python -m transform90.cli demo
python -m transform90.cli serve
```

Open **http://127.0.0.1:8000/docs** for the interactive API. The server binds to loopback; do not expose it publicly without production identity/authentication and authorization. For a clean local journal, access `GET /state`, then use the returned revision in a check-in or plan update. The demo writes only `.local/demo-synthetic.json`; standard local API state is `.local/state.json`.

## How the agent works

```text
Daily check-in (explicit save)
      |
      v
Validation + revision gate -> Repository -> local JSON OR Google Sheets bridge
      |                                      |
      |                              confirmed saved revision
      v
Event: checkin.saved -> tool calls: weekly(), milestones(), checks()
      |
      v
Reasoner: deterministic baseline / pluggable LLM Reasoner
      |
      v
Evidence + proposals (body / nutrition / hair)
      |
      v
Human review -> explicit plan change only (confirmed=true)
```

Agent observations are generated after each successful check-in; failures in review never undo a saved entry. Rules distinguish an explicit missed habit from one not logged. Recovery days are respected. Historical target snapshots are kept at first entry. There are no made-up photos, unrecorded weight changes, or promised hair regrowth. Training and nutrition targets are editable logging targets, not a clinical recommendation.

### Key API routes

| Method | Route | Function |
|---|---|---|
| GET | /health | Service health, configured storage mode |
| GET | /state | Current state and optimistic revision |
| PUT | /checkins/{ISO date} | Merge actuals, save, then return agent review |
| PUT | /plan | Update settings with explicit confirmed=true |
| GET | /weekly?day=2027-01-11 | Seven-day review ending on specified date |
| GET | /milestones | Exact recorded days 1/30/60/90; missing is null |
| GET | /agent/review?day=2027-01-11 | Generate read-only recommendations |

Example **synthetic local** check-in:

```json
{
  "expected_revision": null,
  "patch": {
    "weight": "105",
    "runKm": "3.2",
    "protein": "90",
    "habits": {"abc": true, "serum": true},
    "sets": [{"exercise": "Bench press", "weight": "30", "sets": "2", "reps": "8"}]
  }
}
```

PUT to `/checkins/2027-01-05` after checking current revision. If already saved, replace null with the exact revision returned by GET /state. A 409 means reload and review the newer version, not overwrite.

## Google Sheets adapter (configuration required)

Native ChatGPT Sites uses JavaScript/TypeScript; this Python companion can run in an external Python environment. It calls the approved Google Apps Script bridge using the same wire format, signed POST requests, revision semantics and owner fingerprint. The workbook remains private. The bridge endpoint is reachable but rejects unsigned and stale requests.

**Do not use live mode until the published Site has successfully saved and initialized the workbook.** This avoids overwriting or bypassing migration of the Site's existing database. The local demo is fully runnable without Google credentials.

Configure the following in your development environment's secret store or exported environment variables (see .env.example; that template is not automatically loaded).

- `TRANSFORM90_STORAGE=sheets`
- `GOOGLE_SHEETS_BRIDGE_URL`: the deployed official Apps Script HTTPS /exec URL.
- `GOOGLE_SHEETS_BRIDGE_SECRET`: same 32+ character server-only shared secret as the Apps Script property.
- `TRANSFORM90_OWNER_FINGERPRINT`: existing owner fingerprint from the initialized canonical Site Check-ins metadata row, column AH. Do not guess or invent a new owner. Treat it as configuration, not an account identifier to publish.
- `TRANSFORM90_API_TOKEN`: independent strong API bearer token for the local Python API when using live mode.

The bridge read/write adapter is implemented and signing protocol tested offline. A **live connection is not asserted** by the Python project's local tests. Only an authenticated read and successful verified save can establish real connectivity. Read before write, preserve revision and do not directly alter the hidden canonical JSON. Photo metadata is preserved; image files stay in the Site's private upload storage.

## AI-first evolution

Start with rule-based orchestration because it is inspectable and works offline. The `Reasoner` protocol (transform90/agent.py) is the model integration boundary. Introduce a model-backed reasoner only after choosing an approved provider, deciding what data can leave the workspace, and configuring its credentials. Aggregate observations (counts/averages) only; raw notes and photos are not sent by the existing agent. A model may propose actions, not change records or plans. The project does not contact an external model today.

Read [Architecture and development backlog](docs/ARCHITECTURE.md) for concrete next steps.
