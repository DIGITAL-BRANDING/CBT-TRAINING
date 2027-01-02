# Kindness One Legacy Desktop (x86)

This is a native WPF desktop client for 32-bit Windows. It is separate from the existing Flutter x64 desktop app and installs to its own folder.

## Build

Prerequisites:

- Visual Studio MSBuild and the .NET Framework 4.6.1 Developer Pack / targeting assemblies.
- .NET Framework 4.6.1 or later installed on the target computer. Windows 7 requires Service Pack 1.
- NSIS 3 to create the installer.

Build the native x86 executable from this folder:

```powershell
& 'C:\Program Files\Microsoft Visual Studio\18\Community\MSBuild\Current\Bin\MSBuild.exe' '.\KindnessOne.Legacy.csproj' /p:Configuration=Release /p:Platform=x86 /verbosity:minimal
```

Create the installer after installing NSIS:

```powershell
.\scripts\New-KindnessLegacySetup.ps1 -NsisPath 'C:\Program Files (x86)\NSIS\makensis.exe'
```

This workstation has no NSIS compiler or .NET 4.6.1 targeting pack installed. The current build output was compiled as x86 while using the installed .NET 4.8 reference pack; for repeatable builds, install the .NET 4.6.1 Developer Pack and use the normal command above. The installer script also accepts `-FrameworkPathOverride` for a local reference-pack path.

The setup output is `build\installer\Kindness-One-Legacy-Setup-x86.exe`. It is an x86 installer and installs under the current Windows user at `%LOCALAPPDATA%\Programs\Kindness One Legacy`.

## Offline behavior

- Registering without a network creates a local profile and lets the user sign in on that Windows account.
- The local password verifier and encrypted pending registration secret use Windows DPAPI for the current Windows user. The plaintext password is not stored.
- Pending accounts retry registration in the background when the network becomes available. A registration timeout is recovered by trying a server login before reporting an account conflict.
- A small set of original starter questions is bundled locally for both practice and a timed offline exam. Online users can download more WAEC, NECO, or JAMB practice and exam packs for offline use.
- CBT shortcuts: Right / `N` for next, Left / `P` for previous, `1`–`4` for an option, `C` to check a practice answer, and `S` to submit.
- Answers, practice score, and recent result are saved locally. The API currently has no endpoint to sync results for locally created offline packs, so these results remain on that computer.
- Paid services and identity verification are online only. The services button opens the hosted service page.

## Compatibility

This client targets .NET Framework 4.6.1 and is compiled as x86. It is intended for Windows 7 SP1, Windows 8/8.1, Windows 10, and Windows 11. It needs .NET Framework 4.6.1 or later installed. Windows 7 and Windows 8.1 are out of support from Microsoft.

The installer is unsigned until a code-signing certificate is configured. The x86 build and installer do not depend on Flutter or a browser engine.
