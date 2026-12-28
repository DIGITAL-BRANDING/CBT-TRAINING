# KINDNESS ONE Windows Desktop Plan

## Product direction

Build a separate Flutter desktop client in `apps/desktop`. It will use the existing Kindness One API (`/v1`) and account roles. The current React PWA remains the browser client; the API and database remain the source of truth. This avoids a second backend or a second set of business rules.

The Windows app should start with the highest-value desktop flows:

1. Sign in and role-aware workspace navigation.
2. CBT practice, saved question packs, answer persistence, offline scoring and later sync.
3. Results and question review.
4. Wallet, exam PINs, result checks and other transactions while online.
5. Desktop notifications and update handling after the core flows are stable.

Financial and identity-provider requests must retain the existing server-side authorization, idempotency and transaction reconciliation. Store credentials using Windows-protected storage and never put provider secrets in the desktop app.

## Windows support policy

The requested OS range is Windows 8, Windows 8.1, Windows 10 and Windows 11. The installed Flutter SDK (3.44.4) is suitable for the modern Windows 10/11 client, but Flutter's current supported-platform matrix does not include Windows 8 or 8.1.

Do not advertise Windows 8/8.1 support yet. Phase 0 must verify whether a separate native legacy client can meet the actual required feature set and security expectations. Current Tauri distributions target Windows 10+, while Electron 22 was the last line for Windows 8/8.1 and has been end-of-support since 2023. A frozen Chromium runtime is not suitable for an app that signs into accounts or calls wallet and identity services.

The implementation will keep one API and separate desktop clients only if the legacy requirement is confirmed. Flutter remains the modern client candidate for Windows 10/11. Windows 8/8.1 compatibility must be field-tested on those OS versions and documented as supported only after that validation.

## Build phases

### Phase 0 — Toolchain and compatibility readiness

- Finish installing Visual Studio's **Desktop development with C++** workload.
- Confirm MSVC, a Windows 10/11 SDK and CMake are installed.
- Run `flutter doctor -v` and resolve the Windows toolchain section.
- Confirm `flutter devices` lists Windows desktop.
- Decide which flows Windows 8/8.1 must support: offline learning only, or the full account and API service set.
- Prototype and test a legacy native option on actual Windows 8 and 8.1 machines before selecting it. Include TLS, protected token storage, offline data and update delivery in the review.

### Phase 1 — Desktop foundation

- [x] Create the Flutter app at `apps/desktop` with Windows x64 enabled.
- [x] Set the Kindness One app name, use the existing supplied logo in the app, and configure a Windows executable name.
- [x] Add Reading, Light and Dark themes with a saved preference, and role-aware navigation for student, teacher, agent and guardian accounts.
- [x] Add login and registration against the existing `/v1/auth` API, with refresh-token handling and Windows-protected session storage.
- [x] Add full-window startup/onboarding screens with the rotating brand mark and `FORWARDED BY IMAM MUSA FAMILY`.
- [ ] Run `flutter pub get`, build, and verify install/launch on Windows 10 and 11.

The web logo is copied to `apps/desktop/assets/brand/kindness-one-logo.png`.

### Phase 2 — Student CBT workflow

- [x] Connect exam and subject catalogues to the API.
- [x] Implement question-year and session setup, with per-subject years, practice counts, time limits and shuffle settings.
- [x] Save question packs, images, answers and local results through Windows-protected storage.
- [x] Run saved practice and mock-exam packs fully offline, and show the result immediately after submit or timer expiry.
- [x] Cache an exact online-started session and queue its answer result for sync after reconnecting.
- [x] Add CBT keyboard navigation, answer selection, flags, submit confirmation and result corrections.

The public desktop home opens CBT setup after student sign-in. Its 22 services use compact cards, and unfinished services show their development status. CBT uses separate subject selection, settings, question, submission review and result screens. The question screen includes subject tabs and keyboard navigation. Results include expandable corrections. Windows runtime verification is still pending.

### Phase 3 — Role workspaces and services

- Add student, teacher, agent and guardian workspaces with role-aware navigation.
- Add wallet and services by calling existing API routes only.
- Keep provider purchases online and preserve server-side idempotency/reconciliation.

Desktop workspaces use the existing teacher, wallet and student-service endpoints. Teacher assessment is separate from student CBT. Service-order request IDs are retained on the device until a response or matching order is found. Wallet funding and payout endpoints generate their own references, so interrupted actions require a wallet-history review before another attempt. Guardian learner linking and cross-account progress require an API that is not currently available.

### Phase 4 — Release and maintenance

- [x] Add Windows installer and portable packaging, with signing support. A local unsigned MSIX and ZIP were generated successfully.
- [x] Add configurable HTTPS update checks, checksum-verified downloads, local diagnostic codes and a release checklist in `WINDOWS_DESKTOP_RELEASE.md`.
- [ ] Sign and validate a production installer using a trusted certificate and configure a live release feed.
- [ ] Validate clean install, upgrade, offline practice, reconnect sync, sign-out and role access on Windows 10/11. Windows 8/8.1 remain outside the current Flutter target.

The Windows x64 release build completed successfully. Production signing and installation testing remain pending.

## Setup commands

Run these from the repository root after the Visual Studio workload finishes:

```powershell
cd apps/desktop
flutter doctor -v
flutter pub get
flutter devices
flutter run -d windows
```

The project has already been scaffolded. To use a local API instead of the configured Railway API, run `flutter run -d windows --dart-define=KINDNESS_API_URL=http://localhost:3000/v1`.

`flutter_secure_storage` requires the C++ ATL libraries from Visual Studio's optional components. Add them if the Windows build reports missing ATL headers or libraries.

### Repair a missing Windows engine artifact

If the build reports `Unsupported file type "notFound"` for `C:\flutter\bin\cache\artifacts\engine\windows-x64\flutter_windows.dll.pdb`, force Flutter to redownload the Windows desktop artifacts, then retry the app build:

```powershell
flutter precache --windows --force
cd E:\New folder\projects\CBT-TRAINING\apps\desktop
flutter run -d windows
```

## Current environment notes

- `flutter` and `dart` resolve from `C:\flutter\bin`.
- The user confirmed `flutter doctor -v` reports no issues and `flutter devices` lists Windows desktop on Windows 10, with Visual Studio Community 2026 and Windows 10 SDK installed.
- The Flutter app has been scaffolded at `apps/desktop`; the user confirmed the create command completed successfully.
- The Windows x64 release build completed successfully. See the release guide for remaining installation and device checks.
- The Windows 8/8.1 request is recorded as a compatibility requirement, not a confirmed support claim. The selected legacy runtime must receive a security review before it handles account, wallet, NIN or BVN flows.
