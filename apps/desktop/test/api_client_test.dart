import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:kindness_one_desktop/services/api_client.dart';

void main() {
  test('authenticated requests include the bearer token', () async {
    final api = ApiClient(
      client: MockClient((request) async {
        expect(request.method, 'GET');
        expect(request.headers['Authorization'], 'Bearer test-token');
        return http.Response('{"balanceKobo":1200}', 200);
      }),
    );
    expect(await api.getJson('/wallet', token: 'test-token'), {
      'balanceKobo': 1200,
    });
  });

  test('server errors retain the status and message', () async {
    final api = ApiClient(
      client: MockClient(
        (_) async => http.Response('{"message":"Sign in again"}', 401),
      ),
    );
    await expectLater(
      api.getJson('/wallet', token: 'expired'),
      throwsA(
        isA<ApiException>()
            .having((e) => e.statusCode, 'statusCode', 401)
            .having((e) => e.message, 'message', 'Sign in again'),
      ),
    );
  });

  test('invalid JSON is reported as an invalid response', () async {
    final api = ApiClient(
      client: MockClient((_) async => http.Response('oops', 200)),
    );
    await expectLater(
      api.getJson('/wallet'),
      throwsA(
        isA<ApiException>().having(
          (e) => e.message,
          'message',
          contains('invalid response'),
        ),
      ),
    );
  });

  test('posts encode JSON and reject unexpected response shapes', () async {
    final api = ApiClient(
      client: MockClient((request) async {
        expect(request.method, 'POST');
        expect(jsonDecode(request.body), {'reference': 'test-reference'});
        return http.Response('[]', 200);
      }),
    );
    await expectLater(
      api.postJson('/orders', {
        'reference': 'test-reference',
      }, token: 'test-token'),
      throwsA(isA<ApiException>()),
    );
  });
}
