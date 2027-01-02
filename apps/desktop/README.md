# Kindness One Desktop

Flutter Windows client for Kindness One. The app opens maximized, shows a first-run onboarding screen, then provides branded sign-in and account creation, protected session storage, saved Reading/Light/Dark theme choice, and role-aware workspace navigation.

## Offline sign-in and CBT

- Sign in online once on this Windows account. The app stores a salted PBKDF2 password verifier and the minimal user profile in Windows protected storage; it never stores the password. After sign-out, the same identifier and password can unlock the saved profile offline.
- While connected, open **CBT Practice and Exam**, choose the exam, subjects, mode and optional year, then save a question pack. Question text, choices, answer keys, settings, in-progress answers and local results are stored through Windows protected storage.
- Start a saved pack without a connection. Practice feedback appears only after **Check answer**. Exam mode keeps answers hidden until submit and calculates the result locally as soon as the user submits or the timer expires.
- A session started while online also caches that exact session for offline completion. If the network is unavailable on submit, the local result remains available and the server session can be synced after reconnecting.
- Open **CBT Practice** from the public home or the student workspace. Choose a board, subjects, session or subject years, mode and time limit. Practice counts support up to 60 English questions and 40 for other subjects, subject to the available question bank. Per-subject years require the updated API.
- Use **Previous** and **Next**, the question navigator or keyboard shortcuts. Arrow keys and P/N move between questions, A–E or 1–5 select answers, F flags a question and S opens submit confirmation. Practice feedback appears when **Check answer** is pressed. The result page includes subject scores and corrections.
- The desktop flow opens separate subject selection, session settings, question, submission review and result screens. On the submission review screen, Y confirms and R or Esc returns to the questions.
- Creating a new pack and registering an account still need a connection. Wallet, service orders and identity-provider requests remain online-only.

## Role workspaces and services

- Students can browse published questions and science subjects, view results saved on this device, find approved teachers and request lessons.
- Teachers can maintain their profile, upload an ID or certificate for review, submit a separate teaching assessment, and manage lesson requests.
- Agents can access exam tokens, result portals, airtime, data, NIN and BVN services. Guardians can find teachers, request lessons and use the service and wallet pages.
- Wallet balances, funding, bank transfers, service purchases and verification slips require an online session. Service orders retain a request reference for reconciliation after an interrupted response. Wallet actions without a client idempotency key require review of transaction history after an interrupted request.
- Verification PDFs are saved to the Windows Downloads folder when selected from My service orders. The API authorizes each download.
- The existing API has no guardian-to-learner linking endpoint. Guardian progress across linked learner accounts is therefore unavailable.

## Help, news and notifications

- Public service cards open the corresponding workspace after sign-in, subject to account role. Education news is also available without signing in.
- Help Desk submits requests to the existing assistance API. The floating WhatsApp button offers chat, channel, group and email links.
- Education news saves the latest unfiltered first page locally after a successful connection. Offline reading and filtering use that saved page and exclude items past their expiry. Connect to refresh or browse further pages.
- The workspace notification bell opens the server inbox. The desktop checks for updates every 30 seconds while signed in online. Users can opt into Windows alerts and test them from Notifications. Windows may suppress alerts according to system settings.
- Windows alerts currently require the desktop app to be running. Delivery while the app is closed requires a separately configured background delivery mechanism.

## Run on Windows

From this directory:

```powershell
flutter pub get
flutter run -d windows
```

The default API is `https://cbt.k-tech.com.ng/v1`. To point at a local API, pass its `/v1` URL:

```powershell
flutter run -d windows --dart-define=KINDNESS_API_URL=http://localhost:3000/v1
```

Flutter's current Windows desktop target is for Windows 10/11. Windows 8/8.1 support remains a separate compatibility investigation and is not claimed by this client yet.

## Release and maintenance

See the [Windows release guide](../../docs/WINDOWS_DESKTOP_RELEASE.md) for packaging, signing, update feed configuration and the release verification checklist. The Updates and diagnostics button opens the local release centre.

For direct distribution, build the standalone installer with NSIS 3:

~~~powershell
.\scripts\New-KindnessSetup.ps1 -NsisPath 'C:\Program Files (x86)\NSIS\makensis.exe'
~~~

The script uses the Visual Studio x64 CRT redistributable directory and writes the installer to build/desktop-installer/. Add -CertificateThumbprint and -SignToolPath for a signed release. Without a certificate the installer is unsigned and may trigger Windows warnings. The installer supports Windows 10/11 x64 and installs for the current user.

For 32-bit Windows, use Kindness-One-Web-Setup.exe from build/desktop-installer. This small x86 installer creates Start menu and desktop links to the hosted web app. It needs a browser that supports the site and a connection for sign-in and online services. It does not install the native Flutter desktop client. The current Flutter Windows client is built for x64 and ARM64 only.

## Getting Started

This project is a starting point for a Flutter application.

A few resources to get you started if this is your first Flutter project:

- [Learn Flutter](https://docs.flutter.dev/get-started/learn-flutter)
- [Write your first Flutter app](https://docs.flutter.dev/get-started/codelab)
- [Flutter learning resources](https://docs.flutter.dev/reference/learning-resources)

For help getting started with Flutter development, view the
[online documentation](https://docs.flutter.dev/), which offers tutorials,
samples, guidance on mobile development, and a full API reference.
