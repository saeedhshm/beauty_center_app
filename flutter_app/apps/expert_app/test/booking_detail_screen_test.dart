import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lamsa_catalog/lamsa_catalog.dart';
import 'package:lamsa_expert/src/booking_detail_screen.dart';
import 'package:lamsa_localization/lamsa_localization.dart';
import 'package:lamsa_networking/lamsa_networking.dart';

void main() {
  for (final kind in [
    ApiFailureKind.unauthorized,
    ApiFailureKind.forbidden,
    ApiFailureKind.notFound,
  ]) {
    testWidgets('refresh $kind hides private data even after a stale success', (
      tester,
    ) async {
      final gateway = _BookingGateway();
      await tester.pumpWidget(
        _app(
          ExpertBookingDetailScreen(
            bookings: gateway,
            bookingId: _bookingId(1),
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.textContaining('12 شارع'), findsOneWidget);
      final refresh = tester
          .widget<RefreshIndicator>(find.byType(RefreshIndicator))
          .onRefresh;
      final pending = Completer<Booking>();
      gateway.pending = pending;
      final stale = refresh();
      gateway.pending = null;
      gateway.failure = ApiFailure(
        kind: kind,
        code: 'READ_DENIED',
        message: 'unavailable',
      );
      await refresh();
      await tester.pump();
      pending.complete(_booking(id: _bookingId(1), status: 'accepted'));
      await stale;
      await tester.pumpAndSettle();
      expect(find.textContaining('12 شارع'), findsNothing);
      expect(find.text('ملاحظة العميلة'), findsNothing);
      expect(find.text('إعادة المحاولة'), findsOneWidget);
    });
  }

  testWidgets('a failed review read offers retry, never another review', (
    tester,
  ) async {
    final reviews = _ReviewsGateway();
    await reviews.submit(_bookingId(1), rating: 4);
    reviews.failRead = true;
    await tester.pumpWidget(
      _app(
        ExpertBookingDetailScreen(
          bookings: _BookingGateway(status: 'completed'),
          bookingId: _bookingId(1),
          currentUserId: reviews.existing.first.reviewerId,
          reviews: reviews,
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.byKey(const ValueKey('expert-review-submit')), findsNothing);
    final retry = find.text('إعادة المحاولة');
    await tester.ensureVisible(retry);
    reviews.failRead = false;
    await tester.tap(retry);
    await tester.pumpAndSettle();
    expect(find.textContaining('تقييمك: '), findsOneWidget);
    expect(find.byKey(const ValueKey('expert-review-submit')), findsNothing);
  });
  testWidgets('pending booking renders from a fresh fetch', (tester) async {
    final gateway = _BookingGateway();
    await tester.pumpWidget(
      _app(
        ExpertBookingDetailScreen(bookings: gateway, bookingId: _bookingId(1)),
      ),
    );
    await tester.pumpAndSettle();

    // The screen fetched the id itself instead of trusting any payload.
    expect(gateway.fetched, [_bookingId(1)]);
    // Once in the status row, once in the fetched history.
    expect(find.text('معلق'), findsNWidgets(2));
    expect(find.textContaining('300.50 EGP'), findsOneWidget);
    expect(find.textContaining('12 شارع'), findsOneWidget);
  });

  testWidgets('confirmed booking renders without actions', (tester) async {
    final gateway = _BookingGateway(status: 'confirmed');
    await tester.pumpWidget(
      _app(
        ExpertBookingDetailScreen(bookings: gateway, bookingId: _bookingId(2)),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('مؤكد'), findsOneWidget);
    expect(find.text('مكتمل'), findsNothing);
  });

  testWidgets('completed booking renders with its history', (tester) async {
    final gateway = _BookingGateway(status: 'completed');
    await tester.pumpWidget(
      _app(
        ExpertBookingDetailScreen(bookings: gateway, bookingId: _bookingId(3)),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('مكتمل'), findsOneWidget);
    expect(find.text('سجل الحالات'), findsOneWidget);
    // No mutation buttons on a read-only detail screen.
    expect(find.byType(FilledButton), findsNothing);
    expect(find.byType(OutlinedButton), findsNothing);
  });

  testWidgets('cancelled booking renders its reason', (tester) async {
    final gateway = _BookingGateway(
      status: 'cancelled',
      cancellationReason: 'ظرف طارئ',
    );
    await tester.pumpWidget(
      _app(
        ExpertBookingDetailScreen(bookings: gateway, bookingId: _bookingId(4)),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('ملغي'), findsOneWidget);
    expect(find.textContaining('ظرف طارئ'), findsOneWidget);
    // History instants render in the booking snapshot zone, not raw.
    expect(find.textContaining('2026-10-14T06:00'), findsNothing);
  });

  testWidgets('historic Riyadh booking keeps its snapshot zone', (
    tester,
  ) async {
    final gateway = _BookingGateway(
      status: 'completed',
      timeZone: 'Asia/Riyadh',
      startsAt: '2026-01-15T10:00:00.000Z',
      endsAt: '2026-01-15T11:00:00.000Z',
    );
    await tester.pumpWidget(
      _app(
        ExpertBookingDetailScreen(bookings: gateway, bookingId: _bookingId(8)),
      ),
    );
    await tester.pumpAndSettle();

    // 10:00Z reads 13:00 in Riyadh (UTC+3), not 12:00 as Cairo would show.
    expect(find.textContaining('13:00'), findsWidgets);
    expect(find.textContaining('12:00'), findsNothing);
    expect(find.textContaining('2026-01-15T10:00'), findsNothing);
  });

  testWidgets('no raw ISO instants leak onto the expert screen', (
    tester,
  ) async {
    final gateway = _BookingGateway(status: 'confirmed');
    await tester.pumpWidget(
      _app(
        ExpertBookingDetailScreen(bookings: gateway, bookingId: _bookingId(9)),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('مؤكد'), findsOneWidget);
    expect(find.textContaining('T07:00:00'), findsNothing);
    expect(find.textContaining('T06:0'), findsNothing);
    // Summer Cairo wall time (+3) renders instead of the stored UTC.
    expect(find.textContaining('10:00'), findsWidgets);
  });

  testWidgets('unowned booking shows a safe not-found message', (tester) async {
    final gateway = _BookingGateway(
      failure: const ApiFailure(
        kind: ApiFailureKind.notFound,
        code: 'NOT_FOUND',
        message: 'gone',
      ),
    );
    await tester.pumpWidget(
      _app(
        ExpertBookingDetailScreen(bookings: gateway, bookingId: _bookingId(5)),
      ),
    );
    await tester.pumpAndSettle();

    expect(
      find.text('الحجز غير موجود أو لا تملكين صلاحية عرضه'),
      findsOneWidget,
    );
    // Retry refetches instead of navigating anywhere.
    await tester.tap(find.text('إعادة المحاولة'));
    await tester.pumpAndSettle();
    expect(gateway.fetched.length, 2);
  });

  testWidgets('expired session shows the session message', (tester) async {
    final gateway = _BookingGateway(
      failure: const ApiFailure(
        kind: ApiFailureKind.unauthorized,
        code: 'UNAUTHORIZED',
        message: 'expired',
      ),
    );
    await tester.pumpWidget(
      _app(
        ExpertBookingDetailScreen(bookings: gateway, bookingId: _bookingId(6)),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('انتهت الجلسة، سجلي الدخول مجددًا'), findsOneWidget);
  });

  testWidgets('forbidden booking shows access-denied', (tester) async {
    final gateway = _BookingGateway(
      failure: const ApiFailure(
        kind: ApiFailureKind.forbidden,
        code: 'FORBIDDEN',
        message: 'denied',
      ),
    );
    await tester.pumpWidget(
      _app(
        ExpertBookingDetailScreen(bookings: gateway, bookingId: _bookingId(7)),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('غير مسموح'), findsOneWidget);
  });

  testWidgets('late review submits from completed detail', (tester) async {
    final gateway = _BookingGateway(status: 'completed');
    final reviews = _ReviewsGateway();
    await tester.pumpWidget(
      _app(
        ExpertBookingDetailScreen(
          bookings: gateway,
          reviews: reviews,
          currentUserId: 'bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb',
          bookingId: _bookingId(8),
        ),
      ),
    );
    await tester.pumpAndSettle();

    await tester.tap(find.byKey(const ValueKey('expert-review-star-4')));
    await tester.pump();
    await tester.enterText(
      find.byKey(const ValueKey('expert-review-comment')),
      'تجربة جيدة',
    );
    // The review block sits below the fold on the detail list.
    await tester.ensureVisible(
      find.byKey(const ValueKey('expert-review-submit')),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const ValueKey('expert-review-submit')));
    await tester.pumpAndSettle();

    expect(reviews.submits, ['${_bookingId(8)}:4:تجربة جيدة']);
    expect(find.textContaining('تقييمك: '), findsOneWidget);
  });

  testWidgets('duplicate review shows already-reviewed', (tester) async {
    final gateway = _BookingGateway(status: 'completed');
    final reviews = _ReviewsGateway()
      ..failSubmitWith = const ApiFailure(
        kind: ApiFailureKind.conflict,
        code: 'DUPLICATE_REVIEW',
        message: 'duplicate',
      );
    await tester.pumpWidget(
      _app(
        ExpertBookingDetailScreen(
          bookings: gateway,
          reviews: reviews,
          currentUserId: 'bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb',
          bookingId: _bookingId(9),
        ),
      ),
    );
    await tester.pumpAndSettle();

    await tester.ensureVisible(
      find.byKey(const ValueKey('expert-review-submit')),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const ValueKey('expert-review-submit')));
    await tester.pumpAndSettle();

    expect(reviews.submits, ['${_bookingId(9)}:5:']);
    expect(find.text('سبق أن قيّمتِ هذا الحجز.'), findsOneWidget);
  });

  testWidgets('no review form before completed', (tester) async {
    final gateway = _BookingGateway(status: 'accepted');
    final reviews = _ReviewsGateway();
    await tester.pumpWidget(
      _app(
        ExpertBookingDetailScreen(
          bookings: gateway,
          reviews: reviews,
          currentUserId: 'bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb',
          bookingId: _bookingId(10),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('مقبول'), findsWidgets);
    expect(find.byKey(const ValueKey('expert-review-submit')), findsNothing);
    expect(find.text('قيّمي التجربة'), findsNothing);
    expect(reviews.submits, isEmpty);
  });
}

String _bookingId(int n) => '00000000-0000-4000-8000-00000000000$n';
Widget _app(Widget child) => MaterialApp(
  locale: const Locale('ar'),
  supportedLocales: LamsaLocalizations.supportedLocales,
  localizationsDelegates: LamsaLocalizations.localizationsDelegates,
  home: Scaffold(body: child),
);

Booking _booking({
  required String id,
  required String status,
  String? cancellationReason,
  String timeZone = 'Africa/Cairo',
  String startsAt = '2026-10-20T07:00:00.000Z',
  String endsAt = '2026-10-20T08:00:00.000Z',
}) => Booking(
  id: id,
  customerId: 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',
  expertId: 'bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb',
  serviceId: 7,
  status: status,
  startsAt: startsAt,
  endsAt: endsAt,
  timeZone: timeZone,
  expiresAt: null,
  addressText: '12 شارع التحرير، القاهرة',
  cityId: 1,
  price: '300.50',
  commissionRate: '20',
  commissionAmount: '60.10',
  expertEarning: '240.40',
  vatRate: '14',
  vatAmount: '42.07',
  totalAmount: '300.50',
  currency: 'EGP',
  notes: 'ملاحظة العميلة',
  cancellationReason: cancellationReason,
  cancelledAt: null,
  createdAt: '2026-10-14T06:00:00.000Z',
  updatedAt: '2026-10-14T06:00:00.000Z',
  statusHistory: const [
    BookingStatusEntry(
      status: 'pending',
      changedAt: '2026-10-14T06:00:00.000Z',
    ),
    BookingStatusEntry(
      status: 'accepted',
      changedAt: '2026-10-14T06:05:00.000Z',
    ),
  ],
);

class _BookingGateway implements BookingGateway {
  _BookingGateway({
    this.status = 'pending',
    this.cancellationReason,
    this.failure,
    this.timeZone = 'Africa/Cairo',
    this.startsAt = '2026-10-20T07:00:00.000Z',
    this.endsAt = '2026-10-20T08:00:00.000Z',
  });

  final String status;
  final String? cancellationReason;
  ApiFailure? failure;
  Completer<Booking>? pending;
  final String timeZone;
  final String startsAt;
  final String endsAt;
  final fetched = <String>[];

  @override
  Future<Booking> booking(String id) async {
    fetched.add(id);
    if (pending != null) return pending!.future;
    final failure = this.failure;
    if (failure != null) throw failure;
    return _booking(
      id: id,
      status: status,
      cancellationReason: cancellationReason,
      timeZone: timeZone,
      startsAt: startsAt,
      endsAt: endsAt,
    );
  }

  @override
  Future<Booking> createBooking({
    required String expertId,
    required int serviceId,
    required String addressId,
    required String startsAt,
    String? notes,
    required String idempotencyKey,
  }) => throw UnimplementedError();

  @override
  Future<CatalogPage<Booking>> bookings({String? status, int page = 1}) =>
      throw UnimplementedError();

  @override
  Future<Booking> accept(String id) => throw UnimplementedError();

  @override
  Future<Booking> reject(String id, {String? reason}) =>
      throw UnimplementedError();

  @override
  Future<Booking> cancel(String id, {String? reason}) =>
      throw UnimplementedError();

  @override
  Future<Booking> complete(String id) => throw UnimplementedError();
}

class _ReviewsGateway implements ReviewGateway {
  final List<BookingReview> existing = [];
  final List<String> submits = [];
  Object? failSubmitWith;
  bool failRead = false;

  @override
  Future<BookingReview> submit(
    String bookingId, {
    required int rating,
    String? comment,
  }) async {
    submits.add('$bookingId:$rating:${comment ?? ''}');
    if (failSubmitWith != null) throw failSubmitWith!;
    final review = BookingReview(
      id: 'r-${submits.length}',
      bookingId: bookingId,
      reviewerId: 'bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb',
      revieweeId: 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',
      rating: rating,
      comment: comment,
      createdAt: '2026-10-21T08:00:00.000Z',
    );
    existing.add(review);
    return review;
  }

  @override
  Future<List<BookingReview>> forBooking(String bookingId) async {
    if (failRead) throw StateError('read unavailable');
    return List.of(existing);
  }
}
