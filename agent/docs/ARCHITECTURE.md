# AI-first architecture and development roadmap

## Layers

| Layer | Module | Contract |
|---|---|---|
| Experience | Existing Transform 90 Site | Mobile check-ins, charts, photos, editable plans |
| API | transform90/api.py | Pydantic request validation, token protection, HTTP errors |
| Application | transform90/service.py | Transactional intent, optimistic revision, explicit plan changes |
| Domain | transform90/domain.py | Site-compatible plan/entry schema, day calculations, targets |
| Agent tools | transform90/analytics.py | Adherence, seven-day metrics, actual milestone snapshots |
| Agent orchestrator | transform90/agent.py | Read-only evidence, reasoner interface and proposals |
| Data | transform90/storage.py | Repository contract; local JSON or signed Sheets endpoint |
| Tests | tests/test_project.py | Data integrity, approvals, recovery rules, missing values, signed protocol |

This is a modular monolith, not a microservice swarm. Split services only after knowing where independent scale, isolation or governance is necessary.

## Proposed phases

### 1 — Agent-ready foundation (implemented)
- Event-driven review after an explicit check-in save.
- Deterministic foundation: date and adherence calculations, explicit missing vs missed, measurement coverage, body/hair separation.
- Local demo, typed data contracts, stable backend API, test suite.
- Human-approved plan changes and preserved target snapshots.

### 2 — AI reasoning layer (next)
- Define a JSON proposal schema: domain, evidence, suggested action, uncertainty, requires_approval.
- Implement an approved LLM provider adapter to Reasoner. Use aggregate facts only by default. Refuse made-up measurements, medical diagnosis, guaranteed results, compensatory workouts and extreme dietary suggestions.
- Add model evaluations: hallucinated milestone results, prompt injection in free-text notes, recovery days, data gaps, contradictory signals, and safe target suggestions.
- Log event id, source revision, tool names, model version, proposal decision and reviewer; no raw private health notes in telemetry.

### 3 — Proactive agents (after approval)
- Check-in monitor: identify a missing day's actuals, never assume it was skipped.
- Body progress agent: track running distance, strength workload, body measurements and target adherence.
- Nutrition agent: summarize recorded grams/intakes and identify missing fields; a diet change is a proposal, not automatic.
- Hair-care agent: track mask/serum adherence and comparable observations without promising regrowth.
- Weekly supervisor: combine outputs, prioritize recovery and review, keep body/hair evidence separate, avoid repeated notifications.
- Scheduled actions require explicit permission and an approved notification destination. Run scheduler in a reliable service after deployment, not in a temporary notebook.

### 4 — Production hardening
- Replace loopback API auth with a secure trusted identity provider and owner-based access.
- Deploy Python separately; a ChatGPT Site is not a Python application server.
- Keep Google bridge secret only in approved server-side stores; rotate when required.
- Validate and constrain all LLM-generated structured output before human review.
- Add persistent event/audit store, idempotency keys for tasks, retries and dead-letter handling.
- Evaluate API/tool latency, refusal behavior, privacy, consistency and recovery.
- Keep manual export/restore and a tested backup process. Do not use Sheets as a high-throughput event queue.

## Data safety

The Google Sheet is intended to be the authoritative entry store after connection is verified. Live Python mode uses the same optimistic revisions and refuses initialization before the Site's first successful migration. Local sample data is isolated. Keep model calls opt-in; use no external provider at all until the owner authorizes the data destination. Never expose health notes, images, keys or tokens in debug logs. Exact checkpoints are observed, not visual forecasts.

## Definition of done for live integration

1. Google recognizes the deployment and the script's access is authorized.
2. Bridge secrets configured on both servers, with no client exposure.
3. Signed read verifies the existing workbook.
4. Site performs a real acknowledged save and a reload independently confirms persistence in Google Sheets.
5. Python read confirms the same saved revision; an intentionally stale write returns conflict.
6. Agent produces a sourced proposal, human can accept or reject; no automatic plan change.
