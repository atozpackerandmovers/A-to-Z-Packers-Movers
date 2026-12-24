# Sanjay and Santosh GPS recovery — 24 Dec 2026

Owner request: recover and start both drivers' GPS. Status: preflight only; production recovery blocked on verified assignments, installed versions and latest source.

## Evidence from the two preserved inactive review APKs
Read-only ZIP-integrity and DEX-string analysis, not a runtime or signing verification.

| Driver | APK name | Size (bytes) | SHA-256 | DEX package marker | Version marker |
|---|---|---:|---|---|---|
| Sanjay | sanjay-INACTIVE-SESSION-FIXES.apk | 6281009 | 3c7c430dbfd5fe54e92d33973edb557a1bf53671b24bbd880cb64314d31bb6a6 | com.atozpackersmovers.drivertracker.staging.review.sanjay | 5.0.19-inactive-session-fixes |
| Santosh | santosh-INACTIVE-SESSION-FIXES.apk | 6281069 | cabc85c1adb8ee85d580f90459d8f2018faa54c200018828982a7cfa743dde49 | com.atozpackersmovers.drivertracker.staging.review.santosh | 5.0.19-inactive-session-fixes |

Both APK ZIP CRC checks passed. DEX strings contain recovery, ordered queue, foreground tracking, boot/connectivity receiver, generic upload and control markers. This establishes packaged code indicators only, not enabled flags, correctness, deployed app identity, authorization or live GPS acceptance. Do not activate, sideload, cross-install or treat as production builds. No signing key or private credential retrieved.

## Mandatory recovery sequence (separate for each driver)
1. Locate the authoritative Codex 5.0.19 source / latest source and the exact installed package/version/signing identity. The older general GPS and Mahesh/Ajay/Somnath source branches are not a substitute. Preserve app data and pending local trip.
2. Confirm actual driver master identity and current assigned vehicle with owner; historical assignments are not sufficient. Do not guess a UID, GPS driver ID, or vehicle binding. Check that the account/driver/vehicle combination is exclusive and authorized, and driver is active for the job. Read production records only through authorized access.
3. Resolve existing incomplete trip/acknowledgements before issuing a new start. Use the existing app's recovery flow and restore the same active trip ID when appropriate; do not reset trip or clear data to repair the app.
4. Validate scoped authenticated Firebase rules, real location timestamp separate from server sync, monotonic live updates, route-point backfill, bounded offline queue drain, trip-specific ETA. Test with isolated synthetic records first; no paid quota changes.
5. Once installed app and identity are verified, conduct a parked authorized device test before a real trip: normal start, screen lock, network loss, reconnect, remaining queue drain and unchanged trip ID. Confirm fresh real GPS in both Driver and Execution software, correct ETA and stale/offline status; no cross-driver leakage. Verify stop and revocation of customer tracking link. Do not remotely issue duplicate START.
6. Release only driver-specific signed build/update or approved existing recovery, after actual device acceptance. Do not widen public RTDB access, expose passenger/customer data, uninstall or clear app storage.

## Open blockers
- Production GPS source mapping reviewed so far includes only Mahesh, Ajay, Somnath; no verified Sanjay/Santosh GPS mapping.
- The currently installed Android app versions, device authorization and assignment for both drivers are unknown. Existing review packages must stay inactive until it is established they are the intended app.
- No latest 5.0.19 source in inspected GPS/driver branches; access to relevant Codex session needed. No authenticated production live GPS records verified in this work.
- Need owner-confirmed current vehicle registration for each driver and current app About/diagnostics screenshot while parked (no credentials), or authorized access to existing device/driver master records, plus access to relevant Codex source.
- No device, Firebase, deployment or live operation changed; no new spend.

## 25 Dec 2026 IST — owner-approved account provisioning
- Execution Vehicle Master mappings verified: Sanjay_Drv → OD-05-BS-8855; Santosh → OD-33-AR-8855. Mahesh's Execution assignment is OD-02-BY-8855; his old production GPS vehicle mapping still uses OD-33-AR-8855. Do not overwrite an active or stale trip.
- Firebase Authentication: exact company-format email searches initially returned no account; owner explicitly approved provisioning the two accounts. Both new email/password accounts verified in Firebase Authentication after creation: sanjay@atozpackers.com and santosh@atozpackers.com. The Execution login Sanjay_Drv remains unchanged. Temporary strong random passwords were not shared or committed; secure credential setup/reset via a verified authorized recipient must precede device login. No account was disabled, and no database permission granted.
- Production RTDB registry still has only the three legacy driver nodes; live deployed rules use explicit UID and vehicle validation. Do not broaden access or grant new UIDs blindly. New accounts alone are not GPS identities or proof of active tracking.
- Next: verify exact installed APK and authoritative native source, reconcile Mahesh's existing stale trip/vehicle with owner before binding Santosh, prepare narrowly scoped rules and test cross-driver denial and owner access in isolated test environment. Explicit approval for production rule deployment required. No changes to existing GPS driver data, controls or rules, no billing changes.
