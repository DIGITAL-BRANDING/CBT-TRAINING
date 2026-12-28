import 'dart:convert';

import 'package:http/http.dart' as http;

import '../models/app_user.dart';

class ApiException implements Exception {
  const ApiException(this.message, {this.statusCode});
  final String message;
  final int? statusCode;

  @override
  String toString() => message;
}

class ApiClient {
  ApiClient({http.Client? client}) : _client = client ?? http.Client();

  static const baseUrl = String.fromEnvironment(
    'KINDNESS_API_URL',
    defaultValue: 'https://cbt-training-production.up.railway.app/v1',
  );

  final http.Client _client;

  Future<AuthSession> signIn({required String identifier, required String password}) async {
    final data = await _post('/auth/login', {
      'identifier': identifier.trim(),
      'password': password,
    }, timeout: const Duration(seconds: 8));
    return AuthSession.fromJson(data);
  }

  Future<AuthSession> refresh(AuthSession current) async {
    final data = await _post(
      '/auth/refresh',
      {'refreshToken': current.refreshToken},
      timeout: const Duration(seconds: 8),
    );
    return AuthSession.fromJson(data);
  }

  Future<AuthSession> register({
    required String name,
    required String identifier,
    required String password,
    required String role,
  }) async {
    final contact = identifier.trim();
    final data = await _post('/auth/register', {
      'name': name.trim(),
      if (contact.contains('@')) 'email': contact,
      if (!contact.contains('@')) 'phone': contact,
      'password': password,
      'role': role,
    });
    return AuthSession.fromJson(data);
  }

  Future<void> signOut(AuthSession session) async {
    await _post('/auth/logout', {'refreshToken': session.refreshToken}, token: session.accessToken);
  }

  Future<dynamic> getJson(String path, {String? token, Duration timeout = const Duration(seconds: 30)}) =>
      _request(path, method: 'GET', token: token, timeout: timeout);

  Future<Map<String, dynamic>> postJson(String path, Map<String, dynamic> body, {required String token, Duration timeout = const Duration(seconds: 60)}) async {
    final data = await _request(path, method: 'POST', body: body, token: token, timeout: timeout);
    if (data is! Map<String, dynamic>) throw const ApiException('The server returned an invalid response.');
    return data;
  }

  Future<List<int>?> downloadBytes(Uri uri, {Duration timeout = const Duration(seconds: 20)}) async {
    try {
      final target = uri.hasScheme ? uri : Uri.parse(baseUrl).resolveUri(uri);
      final response = await _client.get(target, headers: const {'Accept': 'image/*'}).timeout(timeout);
      if (response.statusCode < 200 || response.statusCode >= 300) return null;
      return response.bodyBytes;
    } on Exception {
      return null;
    }
  }

  Future<Map<String, dynamic>> _post(
    String path,
    Map<String, dynamic> body, {
    String? token,
    Duration timeout = const Duration(seconds: 30),
  }) async {
    final data = await _request(path, method: 'POST', body: body, token: token, timeout: timeout);
    if (data is! Map<String, dynamic>) throw const ApiException('The server returned an invalid response.');
    return data;
  }

  Future<dynamic> _request(
    String path, {
    required String method,
    Map<String, dynamic>? body,
    String? token,
    Duration timeout = const Duration(seconds: 30),
  }) async {
    final uri = Uri.parse('${baseUrl.replaceAll(RegExp(r'/+$'), '')}$path');
    late http.Response response;
    try {
      final request = http.Request(method, uri)
        ..headers.addAll({
          'Accept': 'application/json',
          if (body != null) 'Content-Type': 'application/json',
          if (token != null && token.isNotEmpty) 'Authorization': 'Bearer $token',
        });
      if (body != null) request.body = jsonEncode(body);
      final streamed = await _client.send(request).timeout(timeout);
      response = await http.Response.fromStream(streamed).timeout(timeout);
    } on Exception {
      throw const ApiException('Could not reach the server. Check the internet connection or API URL and try again.');
    }

    dynamic decoded;
    try {
      decoded = jsonDecode(response.body);
    } catch (_) {
      decoded = null;
    }

    if (response.statusCode < 200 || response.statusCode >= 300) {
      final message = decoded is Map<String, dynamic> ? decoded['message'] : null;
      final normalized = message is List ? message.join('. ') : message?.toString();
      throw ApiException(
        normalized?.isNotEmpty == true ? normalized! : 'The server could not complete the request.',
        statusCode: response.statusCode,
      );
    }
    if (decoded == null) {
      throw const ApiException('The server returned an invalid response.');
    }
    return decoded;
  }
}
