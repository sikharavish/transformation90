# transformation90

An AI-first, 90-day fitness and wellness tracker with editable plans, daily check-ins, training, nutrition, hair-care adherence, measured progress, and an agent-ready Python service.

## Repository layout

| Directory | Purpose |
| --- | --- |
| `web/` | Responsive tracker, server API, private database and optional Google Sheets bridge |
| `agent/` | Python FastAPI service, domain model, local storage and agent orchestration |
| `notebooks/` | Runnable Python notebook demonstrating check-ins, analytics and read-only agent proposals |
| `pages/` | Public GitHub Pages project entrance; no personal tracker data |
| `.github/workflows/` | Automated validation on commits and pull requests |

## Development workflow

1. Create a branch for a feature or fix.
2. Develop with synthetic or local test data.
3. Open a pull request and pass the automated checks.
4. Merge changes to `main` after review.
5. Deploy the validated build through a configured hosting provider.

The initial web adapter targets the ChatGPT Sites gateway and its trusted identity headers. **Do not deploy this server directly to an unrelated host** without replacing that authentication boundary with independently verified sessions and configuring its private storage. GitHub Pages alone cannot execute the server, Python API, or live Sheets bridge. A separate backend host and authenticated deployment connection are required for a fully independent GitHub-driven deployment. Until that is configured, GitHub CI validates the code but does not publish to production.

## Run checks locally

For the web app, use Node.js 22 or later and run from `web/`:

```sh
npm run install:ci
node --test integrations/tests/bridge.test.cjs
npm run build
```

For the Python agent, use Python 3.11 or later and follow [`agent/README.md`](agent/README.md).

The starter notebook is [`notebooks/transformation90_agent_demo.ipynb`](notebooks/transformation90_agent_demo.ipynb). Install the agent package first with `python -m pip install -e agent`, then open the notebook from the repository root.

## Published links

- Project entrance (available after GitHub Pages is enabled): <https://sikharavish.github.io/transformation90/>
- Source repository: <https://github.com/sikharavish/transformation90>
- Authenticated tracker: <https://transformation90.alkalicinch32.chatgpt.site>

The Pages entrance is intentionally static. It links to the authenticated tracker because GitHub Pages cannot execute the private API, database, photo storage or Google Sheets bridge.

## Privacy and extensibility

- The repository is private initially; do not store actual fitness journal entries, personal images, workbook IDs, access tokens, or deployment secrets in Git.
- Use runtime secrets for the optional Google Sheets bridge. Without the bridge, the Web app saves to the Site database.
- Keep the Python reasoning layer read-only for recommendations. Users must confirm plan changes.
- Before any public release, review the current tree and history for identifiers, dependencies and licensing; choose an open-source license deliberately.
