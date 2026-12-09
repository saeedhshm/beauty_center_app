import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';
import 'package:lamsa_authentication/lamsa_authentication.dart';
import 'package:lamsa_catalog/lamsa_catalog.dart';
import 'package:lamsa_customer/src/app.dart';
import 'package:lamsa_networking/lamsa_networking.dart';

void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();
  const base = String.fromEnvironment('LAMSA_E2E_BASE_URL');
  const phone = String.fromEnvironment('LAMSA_E2E_CUSTOMER_PHONE');
  const id = String.fromEnvironment('LAMSA_E2E_BOOKING_ID');
  testWidgets(
    'customer opens her accepted booking and pays in demo mode',
    (tester) async {
      const config = AppConfig(
        environment: AppEnvironment.development,
        apiBaseUrl: base,
      );
      final manager = SessionManager(
        expectedRole: AuthRole.customer,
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
          child: const CustomerApp(),
        ),
      );
      await tester.pumpAndSettle();
      final container = ProviderScope.containerOf(
        tester.element(find.byType(CustomerApp)),
      );
      await container
          .read(appRouterProvider)
          .routeInformationProvider
          .didPushRouteInformation(
            RouteInformation(uri: Uri.parse('lamsa://booking/$id')),
          );
      await tester.pumpAndSettle();
      final pay = find.byKey(const ValueKey('booking-pay'));
      await tester.ensureVisible(pay);
      await tester.tap(pay);
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const ValueKey('demo-success')));
      await tester.pumpAndSettle();
      final bookings = BookingApi(
        ApiClient(config: config, authenticator: manager),
      );
      expect((await bookings.booking(id)).status, 'confirmed');
      expect(pay, findsNothing);
    },
    skip: base.isEmpty || phone.isEmpty || id.isEmpty,
  );
}
