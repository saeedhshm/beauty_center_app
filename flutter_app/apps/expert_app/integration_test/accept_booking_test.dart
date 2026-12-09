import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';
import 'package:lamsa_authentication/lamsa_authentication.dart';
import 'package:lamsa_expert/src/app.dart';
import 'package:lamsa_networking/lamsa_networking.dart';

void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();
  const base = String.fromEnvironment('LAMSA_E2E_BASE_URL');
  const phone = String.fromEnvironment('LAMSA_E2E_EXPERT_PHONE');
  const id = String.fromEnvironment('LAMSA_E2E_BOOKING_ID');
  testWidgets(
    'expert accepts the customer UI journey booking',
    (tester) async {
      const config = AppConfig(
        environment: AppEnvironment.development,
        apiBaseUrl: base,
      );
      final manager = SessionManager(
        expectedRole: AuthRole.expert,
        gateway: AuthApi(ApiClient(config: config)),
        store: MemorySessionStore(),
      );
      addTearDown(manager.dispose);
      await manager.login(phone: phone, password: 'E2ePassword-12345!');
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            appConfigProvider.overrideWithValue(config),
            sessionManagerProvider.overrideWithValue(manager),
            networkStateProvider.overrideWith((ref) => Stream.value(true)),
          ],
          child: const ExpertApp(),
        ),
      );
      await tester.pumpAndSettle();
      await tester.tap(find.byIcon(Icons.inbox_outlined));
      await tester.pumpAndSettle();
      final accept = find.byKey(const ValueKey('request-accept-$id'));
      await tester.ensureVisible(accept);
      await tester.tap(accept);
      await tester.pumpAndSettle();
      expect(accept, findsNothing);
      expect(find.byKey(const ValueKey('accepted-$id')), findsOneWidget);
    },
    skip: base.isEmpty || phone.isEmpty || id.isEmpty,
  );
}
