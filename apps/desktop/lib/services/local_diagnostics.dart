import 'dart:async';
import 'dart:convert';
import 'package:shared_preferences/shared_preferences.dart';

class LocalDiagnostics {
  static const _key = 'kindness-desktop-diagnostics-v1';
  static Future<void> _queue = Future<void>.value();
  static const allowed = {
    'flutter_error',
    'uncaught_async_error',
    'release_check_failed',
  };
  static void record(String code) {
    if (!allowed.contains(code)) return;
    _queue = _queue
        .then((_) async {
          final prefs = SharedPreferencesAsync();
          final entries = await prefs.getStringList(_key) ?? <String>[];
          entries.add(
            jsonEncode({
              'time': DateTime.now().toUtc().toIso8601String(),
              'code': code,
            }),
          );
          await prefs.setStringList(
            _key,
            entries.length > 50
                ? entries.sublist(entries.length - 50)
                : entries,
          );
        })
        .catchError((Object _) {});
  }

  static Future<List<String>> read() async {
    await _queue;
    return (await SharedPreferencesAsync().getStringList(_key) ?? <String>[])
        .reversed
        .toList();
  }

  static Future<void> clear() async {
    await _queue;
    await SharedPreferencesAsync().remove(_key);
  }
}
