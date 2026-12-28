import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:kindness_one_desktop/screens/catalog_workspace.dart';
import 'package:kindness_one_desktop/screens/desktop_service_routes.dart';
import 'package:kindness_one_desktop/screens/support_contact.dart';
import 'package:kindness_one_desktop/services/api_client.dart';

void main() {
  test('public services have destinations and role restrictions', () {
    expect(DesktopServiceRoute.routes, hasLength(22));
    expect(DesktopServiceRoute.routes['CBT Practice & Exams']!.roles, [
      'STUDENT',
    ]);
    expect(DesktopServiceRoute.routes['Teacher Assessments']!.roles, [
      'TEACHER',
    ]);
    expect(DesktopServiceRoute.routes['Agent & Reseller']!.roles, ['AGENT']);
    expect(
      DesktopServiceRoute.routes['Student Help Desk']!.workspace,
      'Student help desk',
    );
  });

  testWidgets('support offers contacts and opens help requests', (
    tester,
  ) async {
    var requested = false;
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          floatingActionButton: SupportFloatingButton(
            onRequestHelp: () => requested = true,
          ),
        ),
      ),
    );
    await tester.tap(find.byTooltip('WhatsApp and support'));
    await tester.pumpAndSettle();
    expect(find.text('WhatsApp chat'), findsOneWidget);
    expect(find.text('WhatsApp channel'), findsOneWidget);
    expect(find.text('WhatsApp group'), findsOneWidget);
    expect(find.text('Email support'), findsOneWidget);
    await tester.tap(find.text('Request help'));
    await tester.pumpAndSettle();
    expect(requested, isTrue);
  });

  testWidgets('news reads published API results without a session', (
    tester,
  ) async {
    final api = ApiClient(
      client: MockClient((request) async {
        expect(request.url.path, endsWith('/news'));
        return http.Response(
          '[{"title":"Education update","category":"GENERAL","summary":"Summary"}]',
          200,
        );
      }),
    );
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(body: EducationNewsPage(api: api)),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Education update'), findsOneWidget);
  });
}
