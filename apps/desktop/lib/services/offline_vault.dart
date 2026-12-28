import 'dart:convert';
import 'dart:isolate';
import 'dart:math';

import 'package:crypto/crypto.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

import '../models/app_user.dart';

/// Remembers a salted password verifier and the smallest profile needed for
/// offline sign-in. The password itself is never persisted.
class OfflineCredentialStore {
  static const _key = 'kindness-one-offline-credential-v1';
  static const _secure = FlutterSecureStorage();
  static const _iterations = 180000;

  Future<void> remember(AppUser user, String password) async {
    final salt = _randomBytes(16);
    final verifier = await _derive(password, salt);
    final existingRaw = await _secure.read(key: _key);
    final existing = <Map<String, dynamic>>[];
    if (existingRaw != null) {
      try {
        final decoded = jsonDecode(existingRaw);
        if (decoded is Map && decoded['accounts'] is List) {
          existing.addAll(
            (decoded['accounts'] as List).whereType<Map>().map(
              (item) => Map<String, dynamic>.from(item),
            ),
          );
        } else if (decoded is Map && decoded['user'] is Map) {
          existing.add(Map<String, dynamic>.from(decoded));
        }
      } catch (_) {
        // A malformed local credential record is replaced with the valid sign-in.
      }
    }
    final userContacts = [
      user.email,
      user.phone,
    ].whereType<String>().map((value) => value.toLowerCase()).toSet();
    existing.removeWhere((item) {
      final savedUser = item['user'];
      if (savedUser is! Map) return false;
      if (savedUser['id']?.toString() == user.id) return true;
      return [savedUser['email'], savedUser['phone']].whereType<String>().any(
        (value) => userContacts.contains(value.toLowerCase()),
      );
    });
    existing.add({
      'salt': base64Encode(salt),
      'verifier': base64Encode(verifier),
      'user': user.toJson(),
    });
    await _secure.write(key: _key, value: jsonEncode({'accounts': existing}));
  }

  Future<AppUser?> verify(String identifier, String password) async {
    final raw = await _secure.read(key: _key);
    if (raw == null) return null;
    try {
      final normalized = identifier.trim().toLowerCase();
      final decoded = jsonDecode(raw);
      final records = decoded is Map && decoded['accounts'] is List
          ? (decoded['accounts'] as List).whereType<Map>()
          : decoded is Map && decoded['user'] is Map
          ? [decoded]
          : const <Map>[];
      for (final candidate in records) {
        final record = Map<String, dynamic>.from(candidate);
        final user = AppUser.fromJson(
          Map<String, dynamic>.from(record['user'] as Map),
        );
        final contacts = [
          user.email,
          user.phone,
        ].whereType<String>().map((value) => value.toLowerCase());
        if (!contacts.contains(normalized)) continue;
        final salt = base64Decode(record['salt'] as String);
        final expected = base64Decode(record['verifier'] as String);
        final actual = await _derive(password, salt);
        var difference = expected.length ^ actual.length;
        for (
          var index = 0;
          index < min(expected.length, actual.length);
          index++
        ) {
          difference |= expected[index] ^ actual[index];
        }
        return difference == 0 ? user : null;
      }
      return null;
    } catch (_) {
      return null;
    }
  }

  Future<List<int>> _derive(String password, List<int> salt) =>
      Isolate.run(() => OfflineCredentialStore._deriveSync(password, salt));

  static List<int> _deriveSync(String password, List<int> salt) {
    final hmac = Hmac(sha256, utf8.encode(password));
    final block = [...salt, 0, 0, 0, 1];
    var u = hmac.convert(block).bytes;
    final output = List<int>.from(u);
    for (var round = 1; round < _iterations; round++) {
      u = hmac.convert(u).bytes;
      for (var index = 0; index < output.length; index++) {
        output[index] ^= u[index];
      }
    }
    return output;
  }
}

/// Question/session cache stored through flutter_secure_storage, which protects
/// values with Windows protected storage. Cached question JSON is never plaintext.
class OfflineVault {
  static const _cacheKey = 'kindness-one-encrypted-offline-cache-v1';
  static const _secure = FlutterSecureStorage();
  static const _empty = <String, dynamic>{
    'packs': <dynamic>[],
    'sessions': <dynamic>[],
    'results': <dynamic>[],
  };
  static Future<void> _writes = Future<void>.value();

  Future<void> _mutate(void Function(Map<String, dynamic>) update) {
    final operation = _writes.then((_) async {
      final data = await read();
      update(data);
      await write(data);
    });
    _writes = operation.catchError((Object _) {});
    return operation;
  }

  Future<Map<String, dynamic>> read() async {
    final encoded = await _secure.read(key: _cacheKey);
    if (encoded == null || encoded.isEmpty)
      return Map<String, dynamic>.from(_empty);
    try {
      return Map<String, dynamic>.from(jsonDecode(encoded) as Map);
    } catch (_) {
      // Preserve the app's ability to start if a cache file is damaged.
      return Map<String, dynamic>.from(_empty);
    }
  }

  Future<void> write(Map<String, dynamic> data) async {
    // flutter_secure_storage encrypts values with Windows protected storage.
    await _secure.write(key: _cacheKey, value: jsonEncode(data));
  }

  Future<List<Map<String, dynamic>>> packs(String userId) async {
    final data = await read();
    return _forUser(data['packs'], userId);
  }

  Future<List<Map<String, dynamic>>> sessions(String userId) async {
    final data = await read();
    return _forUser(data['sessions'], userId);
  }

  Future<List<Map<String, dynamic>>> results(String userId) async {
    final data = await read();
    return _forUser(data['results'], userId);
  }

  Future<void> savePack(String userId, Map<String, dynamic> pack) async {
    final snapshot = Map<String, dynamic>.from(
      jsonDecode(jsonEncode(pack)) as Map,
    );
    await _mutate((data) {
      final packs = _forUser(data['packs'], userId)
        ..removeWhere((item) => item['id'] == snapshot['id']);
      packs.insert(0, {...snapshot, 'userId': userId});
      data['packs'] = [
        ...packs.take(6),
        ..._asMaps(data['packs']).where((item) => item['userId'] != userId),
      ];
    });
  }

  Future<void> removePack(String userId, String id) async {
    await _mutate((data) {
      data['packs'] = _asMaps(data['packs'])
        ..removeWhere((item) => item['userId'] == userId && item['id'] == id);
    });
  }

  Future<void> saveSession(String userId, Map<String, dynamic> session) async {
    final snapshot = Map<String, dynamic>.from(
      jsonDecode(jsonEncode(session)) as Map,
    );
    await _mutate((data) {
      final sessions = _forUser(data['sessions'], userId)
        ..removeWhere((item) => item['sessionId'] == snapshot['sessionId']);
      sessions.insert(0, {...snapshot, 'userId': userId});
      data['sessions'] = [
        ...sessions.take(50),
        ..._asMaps(data['sessions']).where((item) => item['userId'] != userId),
      ];
    });
  }

  Future<void> saveResult(String userId, Map<String, dynamic> result) async {
    final snapshot = Map<String, dynamic>.from(
      jsonDecode(jsonEncode(result)) as Map,
    );
    await _mutate((data) {
      final results = _forUser(data['results'], userId)
        ..removeWhere((item) => item['sessionId'] == snapshot['sessionId']);
      results.insert(0, {...snapshot, 'userId': userId});
      data['results'] = [
        ...results.take(100),
        ..._asMaps(data['results']).where((item) => item['userId'] != userId),
      ];
    });
  }

  static List<Map<String, dynamic>> _forUser(dynamic value, String userId) =>
      _asMaps(value).where((item) => item['userId'] == userId).toList();

  static List<Map<String, dynamic>> _asMaps(dynamic value) => value is List
      ? value
            .whereType<Map>()
            .map((item) => Map<String, dynamic>.from(item))
            .toList()
      : <Map<String, dynamic>>[];
}

List<int> _randomBytes(int length) {
  final random = Random.secure();
  return List<int>.generate(length, (_) => random.nextInt(256));
}
