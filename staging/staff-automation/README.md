# Restricted Staff App automation (draft)
This is a non-deployed domain core, not a connector. The normal Staff App login remains unchanged. Do not point the draft at production or use the browser's remembered name/role, anonymous app identity, or a public API as machine credentials.
 
Required before enabling:
1. An owner-controlled isolated test environment, with a server-verified short-lived identity restricted to the exact two operations and an immutable staff assignment. Fail closed if the staff identity cannot be mapped uniquely. Do not accept a staff identity from a request.
2. A supported adapter over the authoritative Staff App task source: scoped queries, no bulk exports, and atomic writes of only schedule fields plus a source receipt. Verify current staff ownership and uniqueness in the transaction. Match each clear report row to a unique open task; hold unmatched or conflicting rows for review. Exclude unrelated personnel/financial records. It must not send SMS, reassign tasks or edit Calendar.
3. Validate with mock staff and tasks first, including correct date rollover at midnight IST, no time values, exact authorized scope, replay/idempotency, and different staff denied. Then verify normal Staff App rendering and the Slack/Calendar handoff end to end before rollout.
 
Daily delivery uses today's IST date and the configured verified private recipient. Multiple dates are an explicit owner request only (up to three per request), grouped by date. The existing Google Calendar workflow remains separate and unchanged; mirror only clear dated and uniquely matched rows, once, and record each destination's independently verified outcome. Do not change scheduled times already agreed with a customer.
