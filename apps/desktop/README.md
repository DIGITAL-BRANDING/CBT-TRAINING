# Kindness One Desktop

Flutter Windows client for Kindness One. The app opens maximized, shows a first-run onboarding screen, then provides branded sign-in and account creation, protected session storage, saved Reading/Light/Dark theme choice, and role-aware workspace navigation.

## Offline sign-in and CBT

- Sign in online once on this Windows account. The app stores a salted PBKDF2 password verifier and the minimal user profile in Windows protected storage; it never stores the password. After sign-out, the same identifier and password can unlock the saved profile offline.
- While connected, open **CBT Practice and Exam**, choose the exam, subjects, mode and optional year, then save a question pack. Question text, choices, answer keys, settings, in-progress answers and local results are stored through Windows protected storage.
- Start a saved pack without a connection. Practice feedback appears only after **Check answer**. Exam mode keeps answers hidden until submit and calculates the result locally as soon as the user submits or the timer expires.
- A session started while online also caches that exact session for offline completion. If the network is unavailable on submit, the local result remains available and the server session can be synced after reconnecting.
- Open **CBT Practice** from the public home or the student workspace. Choose a board, subjects, session or subject years, mode and time limit. Practice counts support up to 60 English questions and 40 for other subjects, subject to the available question bank. Per-subject years require the updated API.
- Use **Previous** and **Next**, the question navigator or keyboard shortcuts. Arrow keys and P/N move between questions, A–E or 1–5 select answers, F flags a question and S opens submit confirmation. Practice feedback appears when **Check answer** is pressed. The result page includes subject scores and corrections.
- Creating a new pack and registering an account still need a connection. Wallet, service orders and identity-provider requests remain online-only.

## Run on Windows

From this directory:

```powershell
flutter pub get
flutter run -d windows
```

The default API is the Kindness One Railway deployment. To point at a local API, pass its `/v1` URL:

```powershell
flutter run -d windows --dart-define=KINDNESS_API_URL=http://localhost:3000/v1
```

Flutter's current Windows desktop target is for Windows 10/11. Windows 8/8.1 support remains a separate compatibility investigation and is not claimed by this client yet.

## Getting Started

This project is a starting point for a Flutter application.

A few resources to get you started if this is your first Flutter project:

- [Learn Flutter](https://docs.flutter.dev/get-started/learn-flutter)
- [Write your first Flutter app](https://docs.flutter.dev/get-started/codelab)
- [Flutter learning resources](https://docs.flutter.dev/reference/learning-resources)

For help getting started with Flutter development, view the
[online documentation](https://docs.flutter.dev/), which offers tutorials,
samples, guidance on mobile development, and a full API reference.
