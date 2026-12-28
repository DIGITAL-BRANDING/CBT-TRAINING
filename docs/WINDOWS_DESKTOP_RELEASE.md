# Kindness One Windows release guide

## Direct installer distribution

The desktop API defaults to https://cbt.k-tech.com.ng/v1. The existing website backend serves desktop requests through the same API. Network access is required for account and online service operations. No update server is required for direct installer distribution.

Install NSIS 3 and the Visual Studio C++ x64 tools. From apps/desktop run the following, adjusting the compiler path to your installation.

~~~powershell
flutter pub get
.\scripts\New-KindnessSetup.ps1 -NsisPath 'C:\Program Files (x86)\NSIS\makensis.exe'
~~~

The installer is written to build/desktop-installer/. It installs for the current user, creates shortcuts and registers an uninstaller. The script bundles the licensed Visual Studio x64 CRT files from the redist directory. Use -RedistDirectory to specify that directory if automatic detection fails. Review the applicable [Visual Studio redistribution terms](https://learn.microsoft.com/en-us/cpp/windows/redistributing-visual-cpp-files) before distribution.

For a trusted signed installer, provide -CertificateThumbprint, -SignToolPath and optionally -TimestampUrl using a certificate in the current user's store. The unsigned installer is suitable for testing and Windows may warn about its publisher. Test installation, upgrade and uninstall on clean Windows 10/11 x64 devices before public release.

## Build and package

Run from `apps/desktop` in PowerShell. The release script reads the version and build number from `pubspec.yaml`.

```powershell
flutter pub get
flutter analyze
flutter test
.\scripts\New-KindnessDesktopRelease.ps1 -AllowUnsigned
```

The last command creates a portable ZIP and a Windows package under `build/desktop-release/`. If Inno Setup 6 is available, it creates an EXE installer. Otherwise it uses the Windows SDK `makeappx.exe` to create an MSIX. The SDK is required for this fallback. An unsigned MSIX requires a trusted signature before normal installation. For local testing, extract the entire portable ZIP and launch `app/kindness_one.exe`.

## Signed releases and updates

Install Inno Setup 6 and the Windows SDK. Use a trusted code-signing certificate with an accessible private key in the current user's certificate store. Keep private keys and passwords out of the repository. Replace the example values below with your own certificate thumbprint and HTTPS URLs.

```powershell
.\scripts\New-KindnessDesktopRelease.ps1 `
  -CertificateThumbprint 'YOUR_40_HEX_THUMBPRINT' `
  -TimestampUrl 'https://YOUR_TIMESTAMP_SERVICE' `
  -FeedUrl 'https://YOUR_HOST/releases/desktop-release.json' `
  -InstallerUrl 'https://YOUR_HOST/releases/Kindness-One-1.0.0-Setup.exe'
```

The script signs and verifies the application and installer, then generates `desktop-release.json` with the installer SHA-256. Publish the signed installer and JSON to the specified HTTPS URLs through your release process. The feed and installer must share a host and port. The application checks the feed at startup when configured and offers a manual check in Updates and diagnostics. It verifies the downloaded checksum and leaves execution to the user. Verify the Windows publisher before running the installer.

For each release, increment the version and/or build number in `pubspec.yaml`, rebuild with the feed URL, and publish the new files. Builds without a feed do not check for updates. A checksum protects against corrupted downloads; protect the HTTPS feed and signing key as release infrastructure.

## Release verification

- On clean Windows 10 and 11 x64 machines, verify the publisher, install, launch, shortcuts, uninstall, and upgrade from the previous signed release.
- Check sign-in and sign-out for each role, theme selection, and protected session storage.
- Save a CBT pack online, disconnect, complete practice and exam sessions, inspect results, reconnect, and verify synchronization.
- Use a test environment for wallet and provider orders. Check interrupted responses and reconciliation, and verify NIN and BVN PDF downloads.
- Verify update detection and checksum failure handling against a test HTTPS feed. Confirm no installer launches automatically.
- Open Updates and diagnostics, check copy and clear, and confirm logs contain only event codes and UTC timestamps. Native Windows crashes may require Event Viewer.

Windows 8 and 8.1 are outside the current Flutter Windows target. The MSIX manifest requires Windows 10 version 2004 or later. Clean-install and upgrade checks require actual Windows test machines and a trusted signing certificate.
