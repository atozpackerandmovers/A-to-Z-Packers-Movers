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

## 25 Dec 2026 IST — Mahesh vehicle handover verification (owner approved investigation)
- Production admin: Mahesh's OD-33-AR-8855 reported RUNNING, last sync 22 December 2026 at 12:52 AM IST, pending queue 0 as last reported; trip identifier begins TEST_TRIP_. Staleness or a test-like identifier does not prove a trip has ended. The trip-history UI indicated access denied/no history, so used authorized console to read the exact existing trip.
- Authoritative RTDB live and exact trip status both remain RUNNING, and live vehicle ID remains VEHICLE_OD33AR8855. The trip record contains routePoints and original identifiers. It must not be deleted, reset, or reassigned while running. No remote STOP command was sent; device availability and actual trip completion are not established.
- Safe cutover gate: driver parked; recover the existing session; sync the pending queue and confirm it is empty; close the old trip through supported STOP and verify acknowledgement, live/old-trip terminal states, and preservation of route history. Confirm the signed build can use Mahesh's new vehicle and the production security validations are updated together; authorize exact new assignments and ensure no overlap before rolling out Santosh. Do not issue blind STOP or change stale records to STOPPED to simulate success.
- The selected new vehicle for Mahesh in Execution is OD-02-BY-8855; Santosh is OD-33-AR-8855. Sanjay remains OD-05-BS-8855 / Sanjay_Drv and should be independently tested with his new Firebase identity, not made dependent on the Mahesh handover. Existing production database rules and device app must be compatible before enabling access.
- No live GPS write or rule change in this step. User/device confirmation of whether Mahesh's old trip is finished, correct installed build and a parked acceptance test are required.

## 25 Dec 2026 IST — owner changed final assignments (supersedes earlier proposed vehicle swap)
- Owner explicitly instructed to preserve Mahesh's OD-33-AR-8855 GPS mapping and assign Santosh OD-02-BY-8855 instead. Sanjay_Drv remains OD-05-BS-8855.
- Execution Vehicle Master updated and verified with Firebase Connected • Live Data Synced: OD-33-AR-8855 → Mahesh; OD-02-BY-8855 → Santosh; OD-05-BS-8855 → Sanjay_Drv. Mahesh's Driver Master assigned_vehicle changed from OD-02-BY-8855 to OD-33-AR-8855, saved and read back in edit form. No other driver settings changed.
- Santosh is present as a Driver in Staff Salary Master but absent from Driver Master and Staff Login Password listing; Santosh CSC is a different record. Add New Driver Master form includes name, mobile, driver login password, and assigned vehicle. Confirm Santosh driver's mobile and authorized login setup before creating a new Driver Master, to prevent wrong identity/duplicate access.
- Existing Mahesh Production GPS trip and mapping retained unchanged. This revised assignment eliminates the specific OD-33-AR-8855 collision; Santosh's OD-02-BY-8855 production mapping still needs exact device compatibility, scoped access/registry provisioning, and testing. No live GPS rule or trip changes.

### Santosh Driver Master — completed
Owner provided and confirmed Santosh's mobile number. No duplicate Santosh Driver Master entry or same phone was found. Created Santosh with the owner-confirmed number and assigned_vehicle OD-02-BY-8855; saved successfully, verified the new record and assignment by reopening edit form, with Firebase Connected • Live Data Synced. Staff Login Password was left blank; no new credential was supplied, generated or transmitted for Execution. Existing Mahesh and Sanjay mappings unchanged. Production GPS enablement and real device acceptance still pending.

## 25 Dec 2026 IST — owner requested production mapping and live tracking
- Created two actual Production RTDB profile-only nodes, each previously null, at gpsProduction/v1/drivers/DRIVER_SANJAY_001/profile and gpsProduction/v1/drivers/DRIVER_SANTOSH_001/profile. Verified readback: driverName Sanjay_Drv, vehicleId VEHICLE_OD05BS8855, vehicleNumber OD-05-BS-8855; driverName Santosh, vehicleId VEHICLE_OD02BY8855, vehicleNumber OD-02-BY-8855. Each driverUid exactly matched the individually verified distinct Firebase Authentication account. Both pilotEnabled and resetEnabled were written as Boolean false; no location, trip, command, access or fake heartbeat created. Existing Mahesh, Ajay and Somnath data untouched.
- Review branch (not deployed) adds exact Sanjay_Drv and Santosh registry entries in Driver and Execution GPS/ETA mapping lists, blocks unapproved pilot and missing pinned UID, prevents new drivers' saved route from leaking across names, and retains old driver assignments. Raw new UID values not committed to code. This is an interim fail-closed review, not an activated feature: the new mapping is intentionally blocked pending production-specific UID pinning, proper rules and runtime tests, including replacement of the temporary saved-ETA suppression after acceptance.
- Local test run: 12 passed (9 pure observation/ETA tests + 3 static mapping/gate checks using exact relevant code excerpts). Full browser integration, APK signature/runtime and security-rule emulator tests not performed. No deploy or security rule change. Customer tracking link is not active and no real location/ETA received for these drivers.
- Next: obtain authoritative signed production APK builds/source and ensure secure per-driver credential setup, restrict access changes to the two exact UID/driver/vehicle pairs, verify parked device start/network-off/reconnect/stop/ETA and cross-driver denial, then owner-specific approval before production rules publication. No full rollout or global permissions change.
