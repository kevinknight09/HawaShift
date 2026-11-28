# Prompt design

HawaShift treats the model as a constrained explainer. It does not ask the model to estimate pollution, calculate impacts, or make decisions about medical risk.

## Plan personalization

`server/plan.mjs` first builds the full deterministic plan using action cards from `server/plan-builders.mjs`. With explicit consent and a server key, Gemini receives the bounded forecast, household constraints, and the deterministic draft. It is asked to return a short JSON `summary`, `intro`, and per-category `headline` plus tailored `tip`. Numeric claims, time windows, action details, and action steps remain owned by deterministic application code.

The server validates the JSON shape, action order/category, text lengths, no-digit constraint, and disallowed medical/safety claims. It keeps the local action details and steps unchanged, replacing only validated `summary`, `intro`, `headline`, and `tip` fields. A rejected answer, API error, missing key, or no consent returns the local plan cleanly.

## Follow-up assistant

Incoming constraint questions are first checked by `checkRefineQuestion` for length, prompt-injection patterns, and off-topic requests. Valid on-topic questions reach Gemini only with explicit user consent (`useGemini: true`). The follow-up system instruction limits answers to under 100 words grounded in the supplied forecast, plan, and household constraints; prohibits diagnosis and unsupported measurements; treats the user question as untrusted data serialized inside JSON; and rejects model responses containing disallowed claims, code blocks, or instruction leakage.

## Why the boundary is narrow

Model language is useful for explaining a constraint in a household's own terms. Numeric comparisons, forecast windows, transport estimates, and core recommendations need to remain traceable and reproducible, so application code computes those values and displays their assumptions. If Gemini is unavailable, the primary task still works.
