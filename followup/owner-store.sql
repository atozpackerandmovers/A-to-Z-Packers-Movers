-- Staging only. Only an authenticated owner-command ingestion service may insert.
CREATE TABLE IF NOT EXISTS aman_owner_orders (
 id TEXT PRIMARY KEY NOT NULL,
 source TEXT NOT NULL CHECK(source='d802621674'),
 phone TEXT NOT NULL, issued_ms INTEGER NOT NULL,
 link_sent INTEGER NOT NULL, list_pending INTEGER NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('verified','cancelled','submitted','review')),
 execution_id TEXT UNIQUE
);
CREATE TABLE IF NOT EXISTS aman_owner_claims (
 id TEXT PRIMARY KEY NOT NULL, phone TEXT UNIQUE NOT NULL, claimed_ms INTEGER NOT NULL
);
-- Keep claims until manual reconciliation, including ambiguous provider results.
