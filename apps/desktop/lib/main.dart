import 'dart:async';
import 'dart:ui';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'app_theme.dart';
import 'models/app_user.dart';
import 'screens/auth_screen.dart';
import 'screens/public_home_screen.dart';
import 'screens/workspace_screen.dart';
import 'services/api_client.dart';
import 'services/offline_vault.dart';
import 'services/secure_session_store.dart';
import 'services/local_diagnostics.dart';
import 'services/desktop_releases.dart';
import 'widgets/kindness_loading.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  FlutterError.onError = (details) {
    LocalDiagnostics.record('flutter_error');
    if (kDebugMode) FlutterError.presentError(details);
  };
  PlatformDispatcher.instance.onError = (error, stack) {
    LocalDiagnostics.record('uncaught_async_error');
    return !kDebugMode;
  };
  unawaited(DesktopReleases.checkInBackground());
  runApp(const KindnessOneDesktopApp());
}

class KindnessOneDesktopApp extends StatefulWidget {
  const KindnessOneDesktopApp({super.key});

  @override
  State<KindnessOneDesktopApp> createState() => _KindnessOneDesktopAppState();
}

class _KindnessOneDesktopAppState extends State<KindnessOneDesktopApp> {
  final ApiClient _api = ApiClient();
  final SecureSessionStore _sessions = SecureSessionStore();
  final OfflineCredentialStore _offlineCredentials = OfflineCredentialStore();
  final OfflineVault _offlineVault = OfflineVault();
  final SharedPreferencesAsync _preferences = SharedPreferencesAsync();
  ThemePreference _theme = ThemePreference.reading;
  AuthSession? _session;
  bool _loading = true;
  bool _authOpen = false;
  bool _registerOnOpen = false;
  String? _serviceAfterAuth;

  @override
  void initState() {
    super.initState();
    _restoreState();
  }

  Future<void> _restoreState() async {
    final startedAt = DateTime.now();
    try {
      final savedTheme = await _preferences.getString('kindness-desktop-theme');
      _theme = ThemePreference.values.firstWhere(
        (value) => value.name == savedTheme,
        orElse: () => ThemePreference.reading,
      );
      final savedSession = await _sessions.read();
      if (savedSession != null) {
        try {
          _session = await _api.refresh(savedSession);
          await _sessions.write(_session!);
        } on ApiException catch (error) {
          if (error.statusCode == 401 || error.statusCode == 403) {
            await _sessions.clear();
          } else {
            _session = savedSession.copyWith(isOffline: true);
          }
        } catch (_) {
          _session = savedSession.copyWith(isOffline: true);
        }
      }
    } catch (_) {
      // A damaged local preference must not prevent the app from opening.
    }
    final elapsed = DateTime.now().difference(startedAt);
    if (elapsed < const Duration(seconds: 8)) {
      await Future<void>.delayed(const Duration(seconds: 8) - elapsed);
    }
    if (mounted) setState(() => _loading = false);
  }

  Future<void> _setTheme(ThemePreference theme) async {
    setState(() => _theme = theme);
    await _preferences.setString('kindness-desktop-theme', theme.name);
  }

  Future<void> _signIn({
    required String identifier,
    required String password,
  }) async {
    try {
      final session = await _api.signIn(
        identifier: identifier,
        password: password,
      );
      await _offlineCredentials.remember(session.user, password);
      await _sessions.write(session);
      if (mounted) setState(() => _session = session);
    } on ApiException catch (error) {
      if (error.statusCode != null) rethrow;
      final user = await _offlineCredentials.verify(identifier, password);
      if (user == null) rethrow;
      final offlineSession = AuthSession(
        accessToken: '',
        refreshToken: '',
        user: user,
        isOffline: true,
      );
      if (mounted) setState(() => _session = offlineSession);
    }
  }

  Future<void> _register({
    required String name,
    required String identifier,
    required String password,
    required String role,
  }) async {
    final session = await _api.register(
      name: name,
      identifier: identifier,
      password: password,
      role: role,
    );
    await _offlineCredentials.remember(session.user, password);
    await _sessions.write(session);
    if (mounted) setState(() => _session = session);
  }

  Future<void> _signOut() async {
    final current = _session;
    if (current != null) {
      try {
        await _api.signOut(current);
      } catch (_) {
        // Local sign-out still works when the API is unavailable.
      }
    }
    await _sessions.clear();
    if (mounted)
      setState(() {
        _session = null;
        _serviceAfterAuth = null;
      });
  }

  void _openAuth({bool register = false}) {
    setState(() {
      _authOpen = true;
      _registerOnOpen = register;
    });
  }

  void _openServiceFromPublicHome(String service) {
    setState(() {
      _serviceAfterAuth = service;
      _authOpen = true;
      _registerOnOpen = false;
    });
  }

  void _returnToPublicHome() {
    setState(() {
      _authOpen = false;
      _serviceAfterAuth = null;
    });
  }

  @override
  Widget build(BuildContext context) {
    final selectedTheme = themeFor(_theme);
    return MaterialApp(
      title: 'Kindness One',
      debugShowCheckedModeBanner: false,
      theme: selectedTheme,
      home: _loading
          ? const KindnessLoadingScreen(
              title: 'WELCOME TO KINDNESS ONE',
              subtitle: 'YOUR ALL IN ONE STUDENT AND TEACHER CENTER',
              message: 'GETTING YOUR KINDNESS ONE WORKSPACE READY',
            )
          : _session == null
          ? _authOpen
                ? AuthScreen(
                    initiallyRegistering: _registerOnOpen,
                    onBackToHome: _returnToPublicHome,
                    themePreference: _theme,
                    onThemeChanged: _setTheme,
                    onSignIn: _signIn,
                    onRegister: _register,
                  )
                : PublicHomeScreen(
                    themePreference: _theme,
                    onThemeChanged: _setTheme,
                    onSignIn: () => _openAuth(),
                    onRegister: () => _openAuth(register: true),
                    api: _api,
                    onOpenService: _openServiceFromPublicHome,
                  )
          : WorkspaceScreen(
              session: _session!,
              api: _api,
              vault: _offlineVault,
              themePreference: _theme,
              onThemeChanged: _setTheme,
              onSignOut: _signOut,
              initialService: _serviceAfterAuth,
            ),
    );
  }
}
