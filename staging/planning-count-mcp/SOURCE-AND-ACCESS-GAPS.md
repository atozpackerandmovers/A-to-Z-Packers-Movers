# Source comparison and access gaps — 2026-12-05 UTC

Status: preparation only; no staging deployment or ChatGPT integration verified.

- Repository: atozpackerandmovers/A-to-Z-Packers-Movers.
- Latest remote main checked: e26c7268df38e1c91e0d32fcf332c7a7b8c0b3c6.
- PR #1: https://github.com/atozpackerandmovers/A-to-Z-Packers-Movers/pull/1
  fetched head: 9af7ea6f87a746ab8bb846b566d2400b27d798b5 (open, unmerged).
  Adds report-api/, root firebase.json and .firebaserc, absent from latest main.
  Uses a shared DAILY_REPORT_API_TOKEN and broad operational reports; .firebaserc
  pins az-packers-quotation. Do not reuse that target, shared-token auth, or broad modules.
- Current main executions.html: jobs is Planning Sheet; planningJobs selects module
  or collection == jobs. azpPlanningDate prioritizes work_date, work_start_date,
  shifting_date, shiftingDate, date. Source collection is azpExecutionRecords.
- This candidate uses an explicitly separate fictional collection, normalized
  work_date and unique job_id, with no production import or connection.
  Count means unique scheduled Planning Sheets for a work date in Asia/Kolkata,
  including all statuses. It does not mean sheets created on that date.
- Existing Report API task URL/content: NOT PROVIDED / NOT VERIFIED.
- New handover URL/content: NOT PROVIDED / NOT VERIFIED. Owner confirmed no verified links available; proceeding with repository comparison only.
  Comparison of these two sources remains pending; candidate cannot be release-ready.

## Access gaps (not credentials to send in chat)

1. Separate Firebase/GCP test project creation/admin access via approved cloud identity.
   Proposed ID: azp-planning-mcp-test-20261205; existence/ownership unverified.
2. Cloud runtime has no configured GCP identity, secrets or cloud CLI. No staging
   Firestore, APIs, billing or deployment permissions have been established.
3. OAuth authorization server supporting ChatGPT MCP sign-in (authorization code
   with PKCE), approved client registration, issuer/JWKS, audience/resource binding,
   allowed test-user subjects and planning:read scope. No identity bypass permitted.
4. HTTPS staging MCP hosting and dedicated service identity restricted to read-only
   staging data; separate fixture-seeding identity must not be the runtime identity.
5. ChatGPT custom MCP connector setup and an authorized test-user sign-in session.
6. Repository write permission is reported by GitHub; branch push/PR creation will
   be separately checked. No merge or deployment (including staging) authorized in the owner’s latest instruction.

Do not ask for passwords, OTPs, tokens or service-account keys in chat. Configure
identities through provider sign-in / managed environment connections.
