import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../models/app_user.dart';
import '../screens/workspace_common.dart' show asMap, asRows, textOf, Json;
import 'api_client.dart';

class DesktopNotifications extends ChangeNotifier {
  DesktopNotifications(this.api, this.session, {this.onNew});

  final ApiClient api;
  final AuthSession session;
  final void Function(String title)? onNew;
  final _prefs = SharedPreferencesAsync();
  static const _channel = MethodChannel('kindness.one/notifications');
  Timer? _timer;
  bool _disposed = false, _loading = false;
  bool enabled = false;
  int unreadCount = 0;
  List<Json> items = [];
  String? error;
  String get _prefix => 'desktop.notifications.${session.user.id}.';

  Future<void> start() async {
    try {
      enabled = await _prefs.getBool('${_prefix}enabled') ?? false;
    } catch (_) {}
    if (_disposed) return;
    notifyListeners();
    if (session.isOffline) return;
    if (!_disposed) {
      _timer = Timer.periodic(const Duration(seconds: 30), (_) => refresh());
      unawaited(refresh());
    }
  }

  Future<void> refresh() async {
    if (_disposed ||
        _loading ||
        session.isOffline ||
        session.accessToken.isEmpty)
      return;
    _loading = true;
    try {
      final data = asMap(
        await api.getJson(
          '/notifications',
          token: session.accessToken,
          timeout: const Duration(seconds: 15),
        ),
      );
      if (_disposed) return;
      final rows = asRows(data['items']);
      final previous = await _prefs.getString('${_prefix}lastSeen');
      if (_disposed) return;
      final newest = rows.isEmpty ? '' : textOf(rows.first['id']);
      if (previous != null && newest.isNotEmpty && newest != previous) {
        final index = rows.indexWhere((row) => row['id'] == previous);
        final fresh = index < 0 ? rows.take(3) : rows.take(index).take(3);
        for (final row in fresh.toList().reversed) {
          if (_disposed) return;
          onNew?.call(textOf(row['title']));
          if (enabled) {
            await showWindowsAlert(
              textOf(row['title']),
              textOf(row['message']),
            );
          }
        }
      }
      if (newest.isNotEmpty)
        await _prefs.setString('${_prefix}lastSeen', newest);
      if (_disposed) return;
      items = rows;
      unreadCount = int.tryParse(textOf(data['unreadCount'])) ?? 0;
      error = null;
    } catch (_) {
      if (!_disposed)
        error = 'Notifications could not be refreshed. Check your connection.';
    } finally {
      _loading = false;
      if (!_disposed) notifyListeners();
    }
  }

  Future<bool> showWindowsAlert(String title, String body) async {
    try {
      return await _channel.invokeMethod<bool>('show', [title, body]) ?? false;
    } on MissingPluginException {
      return false;
    } on PlatformException {
      return false;
    }
  }

  Future<void> setEnabled(bool value) async {
    await _prefs.setBool('${_prefix}enabled', value);
    if (_disposed) return;
    enabled = value;
    notifyListeners();
  }

  Future<void> markRead([String? id]) async {
    if (session.isOffline) return;
    try {
      await api.requestJson(
        id == null ? '/notifications/read-all' : '/notifications/$id/read',
        method: 'POST',
        token: session.accessToken,
        body: {},
      );
      await refresh();
    } catch (_) {
      if (!_disposed) {
        error = 'Could not update notification status.';
        notifyListeners();
      }
    }
  }

  @override
  void dispose() {
    _disposed = true;
    _timer?.cancel();
    super.dispose();
  }
}
