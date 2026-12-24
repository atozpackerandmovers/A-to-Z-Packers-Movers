# Codex GPS source recovery and integration handoff — 24 Dec 2026

Status: source inspection only; no deployment or device changes.

## Verified repository sources
- Mahesh source candidate: `staging/driver-ack-protocol-20261016` (ea1de93fce978a791a3ef3439ab5310d57506f40), `integrations/driver-android-ack`. README describes baseline 5.0.9 and candidate 5.0.14; not proof of installed version.
- Ajay and Somnath source candidates: `staging/driver-variants-20261016` (6588a32780669b0da8d5b2338dda19c3734cc9d4), `integrations/driver-android-ajay`, `integrations/driver-android-somnath`. README documents separate 5.0.16 driver-specific builds and an installation hold. Do not interchange them.
- Admin transport: `release/gps-transport-only-20261016`, `integrations/gps-admin-transport-only`.
- Web fixes: draft PR #130, `review/gps-eta-reliability-20261224`.
- ETA-related web branches: `fix/eta-diagnostics-stability-20261021`, `fix/execution-eta-named-session-20261022`, `staging/eta-web-live-20261021`. Their trees did not contain the callable server source. Remaining source needed: currently deployed Android version/commit for each driver, Firebase callable `calculateRouteDistance` and current relevant RTDB rules, GPS-to-job mapping and any newer private/local project source. Obtain from the existing Codex workspace; do not expose credentials or private signing material.

## Concrete source observations (Ajay 5.0.16 candidate, not verified on live phone)
1. The live payload in `ProductionFirebaseRepository.uploadLive` uses `lastSyncAt: ServerValue.TIMESTAMP` but omits the actual fix timestamp and sequence. The route point contains `timestampMs`. Backlog replay can therefore make an old GPS coordinate look newly synced. The web observation guard in PR #130 intentionally rejects a sync-only timestamp; do not deploy it alone until a compatible real fix timestamp is produced. Do not treat lastSyncAt as last location time.
2. `FirebaseGpsUploader.upload` writes trip summary, route point and then live for every replayed point. Old queued points may overwrite live, including from a different trip. Add server-enforced monotonic fix ordering and active-trip identity; maintain historical points separately. Confirm allowed fields with the deployed schema/rules before coding.
3. `UploadWorker` processes one batch (DAO default 100), uses unique work KEEP, and returns success if that batch did not fail. A larger backlog can remain without another enqueue; connectivity receiver only enqueues. Test drain across multiple batches, a point inserted while worker exits, process death, network reconnect and retries; demonstrate no data loss, starvation or false queuePending=0.
4. The candidate already has a foreground TrackingService, Room offline queue, recovery gap logic and WorkManager; preserve them and establish whether the actual installed app differs. Do not build a replacement from a fixture.
5. The reviewed candidate hardcodes queuePending=0 during upload; derive reliable pending count or omit it instead of showing a false zero.

## Next engineering gate
- Recover latest authoritative source in Codex, confirm APK metadata/driver assignment and deployed function/rules source without fetching or publishing credentials. Compare source schema against synthetic fixtures and authorized redacted device evidence.
- Implement backward-compatible fix timestamps, monotonic sequence, an authenticated single writer, durable bounded backlog drain and safe reconnect with same trip ID. Keep observed versus estimated recovery distance distinct.
- ETA should be calculated server-side when correct active job stage and fresh matching GPS sample exist; cache, debounce and cap calls; recover on restart. No paid API activation or quota change without owner approval.
- One opaque expiring revocable token per job for customer tracking; return only assigned vehicle's fresh position during authorized trip and validated route ETA; never publish raw RTDB, history, staff details or off-duty position. Test expiry, wrong trip, stale and offline cases.
- Pilot one parked/test driver after actual installed build identity is verified, then controlled trip: screen locked, network drop, reconnect, same trip ID, ordered current location, route refresh without office page open, and test customer link. No live GPS commands, app installs, rules edits or deployment from this handoff. No additional spend approved.

Use this handoff with PR #130; do not merge historical branches indiscriminately or call the existing candidate the production APK.
