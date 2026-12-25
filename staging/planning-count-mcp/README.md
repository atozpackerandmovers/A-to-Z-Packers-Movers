# Isolated Planning Sheet count MCP — review candidate

**Not deployed. Not connected to ChatGPT. Integration NOT VERIFIED.**
No production changes, merge or deployment are authorized in this stage.
Start with [source and access gaps](SOURCE-AND-ACCESS-GAPS.md).

## Fixed acceptance contract

- Proposed new project ID: `azp-planning-mcp-test-20261205`. NOT created/verified.
  Do not attach an existing production Firebase project, copy production records,
  import production configuration, or reuse production service identities.
- Fictional-only collection: `fictionalPlanningSheets` in the default database.
- Test date: **6 December 2026, Asia/Kolkata**, `2026-12-06`.
- Expected count declared before tests: **3 distinct job_id values**. fixtures.json
  has four rows that day (one duplicate), plus one row on each adjacent date.
- Count is scheduled work date, a date-only IST business value. It is not creation
  time, UTC day or a sum of duplicate documents. No production date migration.
- Neighbor dates: 5 December = 1, 7 December = 1, 8 December = 0.
  Invalid dates such as 2026-02-30 must be errors, never today's data.
- Returns only date, timezone, count, fictional-source label and count basis.
  No names, phone numbers, salary, receipts, payment fields or document contents.

## Candidate design

Standalone Node service; no root Firebase configuration or existing UI is changed.
Only tool: `count_planning_sheets({date:"YYYY-MM-DD"})`. Stateless MCP Streamable
HTTP JSON responses, initialize, ping, tools/list, tools/call. Unsupported methods,
write tool names and extra arguments fail. GET/PUT/PATCH/DELETE on /mcp fail.

All MCP requests require a signed OAuth access JWT before tool discovery or reads.
JWT issuer, exact MCP resource audience, asymmetric signature, expiration, issued-at,
maximum age, allowed subject and planning:read scope are required. Shared API
keys, Firebase browser passwords and ChatGPT discussion links are not substitutes.
OAuth protected-resource metadata is public; it contains no business data.
The approved authorization server must support authorization-code + PKCE and the
ChatGPT client registration method. This code does not implement that authorization
server or prove that a particular provider's sign-in flow works with ChatGPT.

Runtime must use a dedicated managed staging service identity with **no Firestore
write permissions** and no access to production. Admin SDK bypasses Firestore
rules, so IAM restrictions are essential; app annotations alone are not a security
boundary. Use a separate seeding identity. Read cap is 500; errors/over-cap are not
zero. No production collection is queried. No token or body is logged.

## Local verification (not an integration claim)

Node >=22, from this directory: `npm ci --ignore-scripts`, then `npm test`.
Tests use in-memory synthetic rows and a loopback HTTP server with a fake verifier.
No Firebase/GCP project or user sign-in is used. JWT cryptographic checks are
separate from those HTTP fixtures. No public test endpoint is started.

## Remaining acceptance steps — after access and separate staging authorization

These are a review/runbook, **not permission to deploy now**.

1. Supply old Report API task/new Cloud Run handover if available. Exact handover
   filename is unknown: no matching handover file exists in fetched main or PR #1.
   Owner supplied discussion https://chatgpt.com/c/6a9714ea-9ec8-83ee-a475-8d1639d2d6dd
   is reference only; not read or treated as the task/handover.
2. Provision a genuinely separate test project and record its verified ID, project
   number and managed identity. Confirm the proposed ID is available first; if a
   different ID is necessary, review and update the hardcoded project guard.
   Only fictional fixture data may be loaded, once, using separate seed identity.
   Do not import existing a-to-z-gps-staging data or any production records.
3. Establish approved OAuth provider configuration and user subject allowlist via
   secure managed connections. Configure STAGING_ONLY=true, STAGING_PROJECT_ID and
   GOOGLE_CLOUD_PROJECT to the exact fixed project; MCP_RESOURCE to the exact HTTPS
   /mcp URL; OAUTH_ISSUER, OAUTH_JWKS_URL and OAUTH_ALLOWED_SUBJECTS. PORT defaults 3000.
   No credential file or production Firebase config is accepted.
4. Review IAM for the runtime account: staging read-only, no production access.
   Verify actual principal permissions and denied direct staging writes using the
   runtime identity. Provisioning APIs/billing/hosting need separate authorization.
5. After an approved staging deployment, record the actual HTTPS /mcp link; don't
   substitute localhost or a made-up URL. In ChatGPT add a custom MCP connector,
   finish provider sign-in privately, then ask:
   “6 December 2026 IST को staging में कितनी Planning Sheets हैं?” Expected **3**.
   Save timestamp, deployed commit, actual tool result and sign-in evidence without
   capturing tokens. Tooling alone cannot perform the user's interactive sign-in.
6. Using an independent unsigned client: tools/list and tools/call must return 401
   with no data. Test invalid signature, expired token, wrong audience/issuer,
   denied user and absent scope against the actual HTTPS endpoint.
7. Test 2026-02-30 (error), 2026-12-05 (1), 2026-12-07 (1), 2026-12-08 (0), unknown
   write tools and HTTP write methods (rejected). Confirm direct staging writes
   denied to the runtime principal and re-read fixture state unchanged. A denied
   tool call alone does not prove IAM write denial.
8. Report expected vs actual ChatGPT count separately from local test count.
   Keep integration pending until full sign-in/HTTPS/Firestore/ChatGPT evidence
   exists. Owner exact release approval still required for any production release.

## Evidence at preparation

| Item | Status |
|---|---|
| Separate Firebase/GCP project | Not created; access missing |
| Staging records | fixtures.json only; not seeded into Firestore |
| OAuth sign-in | Not configured / not tested with ChatGPT |
| Secure MCP test link | Not available; no deployment |
| Expected count | 3 on 2026-12-06 IST |
| Actual ChatGPT count | NOT VERIFIED |
| Newer handover comparison | Pending actual file |
| Production/merge/deploy | None performed |

Preparation checks on 2026-12-05 UTC: `npm test` **8/8 passed**;
`npm audit --omit=dev --audit-level=moderate` **0 vulnerabilities**;
server/auth syntax and staged diff whitespace checks passed. Local synthetic actual
count = **3**. Firestore actual and ChatGPT actual remain **NOT VERIFIED**.
