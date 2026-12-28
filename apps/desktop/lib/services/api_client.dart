import 'dart:convert';
import 'dart:io';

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
    defaultValue: 'https://cbt.k-tech.com.ng/v1',
  );

  final http.Client _client;

  Future<AuthSession> signIn({
    required String identifier,
    required String password,
  }) async {
    final data = await _post('/auth/login', {
      'identifier': identifier.trim(),
      'password': password,
    }, timeout: const Duration(seconds: 8));
    return AuthSession.fromJson(data);
  }

  Future<AuthSession> refresh(AuthSession current) async {
    final data = await _post('/auth/refresh', {
      'refreshToken': current.refreshToken,
    }, timeout: const Duration(seconds: 8));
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
    await _post('/auth/logout', {
      'refreshToken': session.refreshToken,
    }, token: session.accessToken);
  }

  Future<dynamic> getJson(
    String path, {
    String? token,
    Duration timeout = const Duration(seconds: 30),
  }) => _request(path, method: 'GET', token: token, timeout: timeout);

  Future<dynamic> requestJson(
    String path, {
    required String method,
    required String token,
    Map<String, dynamic>? body,
    Duration timeout = const Duration(seconds: 30),
  }) => _request(
    path,
    method: method,
    token: token,
    body: body,
    timeout: timeout,
  );

  Future<void> uploadDocument(
    String path,
    String token,
    String filePath,
  ) async {
    final file = File(filePath);
    if (await file.length() > 15 * 1024 * 1024) {
      throw const ApiException('The document must be 15 MB or smaller.');
    }
    final request = http.MultipartRequest(
      'POST',
      Uri.parse('${baseUrl.replaceAll(RegExp(r'/+$'), '')}$path'),
    )..headers['Authorization'] = 'Bearer $token';
    request.files.add(await http.MultipartFile.fromPath('file', filePath));
    try {
      final stream = await _client
          .send(request)
          .timeout(const Duration(seconds: 60));
      final response = await http.Response.fromStream(
        stream,
      ).timeout(const Duration(seconds: 60));
      if (response.statusCode < 200 || response.statusCode >= 300) {
        throw ApiException(
          'Document upload failed. Check the file and try again.',
          statusCode: response.statusCode,
        );
      }
    } on ApiException {
      rethrow;
    } on Exception {
      throw const ApiException(
        'Upload status is unknown. Refresh your profile before retrying.',
      );
    }
  }

  Future<List<int>> authenticatedPdf(String path, String token) async {
    final uri = Uri.parse('${baseUrl.replaceAll(RegExp(r'/+$'), '')}$path');
    try {
      final response = await _client
          .get(
            uri,
            headers: {
              'Authorization': 'Bearer $token',
              'Accept': 'application/pdf',
            },
          )
          .timeout(const Duration(seconds: 45));
      if (response.statusCode != 200 ||
          !response.headers['content-type'].toString().contains(
            'application/pdf',
          )) {
        throw ApiException(
          'The PDF is not ready. Check My service orders later.',
          statusCode: response.statusCode,
        );
      }
      return response.bodyBytes;
    } on ApiException {
      rethrow;
    } on Exception {
      throw const ApiException(
        'Could not download the PDF. Please retry when online.',
      );
    }
  }

  Future<Map<String, dynamic>> postJson(
    String path,
    Map<String, dynamic> body, {
    required String token,
    Duration timeout = const Duration(seconds: 60),
  }) async {
    final data = await _request(
      path,
      method: 'POST',
      body: body,
      token: token,
      timeout: timeout,
    );
    if (data is! Map<String, dynamic>)
      throw const ApiException('The server returned an invalid response.');
    return data;
  }

  Future<List<int>?> downloadBytes(
    Uri uri, {
    Duration timeout = const Duration(seconds: 20),
  }) async {
    try {
      final target = uri.hasScheme ? uri : Uri.parse(baseUrl).resolveUri(uri);
      final response = await _client
          .get(target, headers: const {'Accept': 'image/*'})
          .timeout(timeout);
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
    final data = await _request(
      path,
      method: 'POST',
      body: body,
      token: token,
      timeout: timeout,
    );
    if (data is! Map<String, dynamic>)
      throw const ApiException('The server returned an invalid response.');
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
          if (token != null && token.isNotEmpty)
            'Authorization': 'Bearer $token',
        });
      if (body != null) request.body = jsonEncode(body);
      final streamed = await _client.send(request).timeout(timeout);
      response = await http.Response.fromStream(streamed).timeout(timeout);
    } on Exception {
      throw const ApiException(
        'Could not reach the server. Check the internet connection or API URL and try again.',
      );
    }

    dynamic decoded;
    try {
      decoded = jsonDecode(response.body);
    } catch (_) {
      decoded = null;
    }

    if (response.statusCode < 200 || response.statusCode >= 300) {
      final message = decoded is Map<String, dynamic>
          ? decoded['message']
          : null;
      final normalized = message is List
          ? message.join('. ')
          : message?.toString();
      throw ApiException(
        normalized?.isNotEmpty == true
            ? normalized!
            : 'The server could not complete the request.',
        statusCode: response.statusCode,
      );
    }
    if (decoded == null) {
      throw const ApiException('The server returned an invalid response.');
    }
    return decoded;
  }
}
