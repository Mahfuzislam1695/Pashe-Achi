// The app's API client against a real server, from sign-up to account deletion. Never run against
// production: it creates and deletes a customer and sends prices as a manager.
//
//   (in the project folder) a throwaway database with `npm run db:seed` and `npm run db:seed:demo`,
//   the server on it, then here:
//   $env:KF_API = 'http://localhost:3100/api/v1'; flutter test test/contract_test.dart
@Tags(['contract'])
library;

import 'dart:async';
import 'dart:io';
import 'dart:math';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:kingfisher/core/api.dart';
import 'package:kingfisher/core/domain.dart';
import 'package:kingfisher/core/format.dart';
import 'package:kingfisher/core/i18n.dart';
import 'package:kingfisher/core/messages.dart';
import 'package:kingfisher/core/models.dart';
import 'package:kingfisher/core/pricing.dart';
import 'package:kingfisher/core/referral.dart';
import 'package:kingfisher/core/validation.dart';
import 'package:socket_io_client/socket_io_client.dart' as io;

/// Tokens in memory (the phone's encrypted storage isn't there in a test).
class MemoryTokens extends TokenStore {
  @override
  Future<void> load() async {}

  @override
  Future<void> save(AuthTokens tokens) async {
    access = tokens.accessToken;
    refresh = tokens.refreshToken;
  }

  @override
  Future<void> clear() async => access = refresh = null;
}

void main() {
  final base = Platform.environment['KF_API'];
  if (base == null || base.contains('kingfisherbd24.com')) {
    test('contract (set KF_API to a local server to run)', () {}, skip: 'KF_API is not set to a local server');
    return;
  }

  final tokens = MemoryTokens();
  final ended = <String>[];
  final api = Api(tokens, onSessionEnded: ended.add, onCustomer: (_) {}, dio: Dio(BaseOptions(baseUrl: base)));
  final staff = Dio(BaseOptions(baseUrl: base));
  final mobile = '017${Random().nextInt(90000000) + 10000000}';
  const place = Place(address: 'উত্তরা, ঢাকা', details: 'বাসা ১২');
  final tomorrow = Schedule(date: isoDate(nowInDhaka().add(const Duration(days: 1))), time: '10:30');

  test('public data parses', () async {
    final catalog = await api.catalog();
    expect(catalog.vehicles, isNotEmpty);
    expect(catalog.pricing.bazarDeliveryFee, greaterThanOrEqualTo(0));
    expect(catalog.deliveryHours.keys, containsAll(ServiceId.values));
    await api.offers();
    final home = await api.home();
    expect(home.serviceImages.keys, containsAll(ServiceId.values.map((service) => service.name)));
    expect(home.sections.keys, containsAll(['categories', 'services', 'offers']));
  });

  test('sign up, profile and location', () async {
    final result = await api.signup(name: 'Contract Test', mobile: mobile, location: const Place(address: 'উত্তরা, ঢাকা', details: 'বাসা ১২'), lang: Lang.en);
    await tokens.save(result.tokens);
    expect(result.user.mobile, mobile);
    expect([result.user.location?.address, result.user.location?.details], ['উত্তরা, ঢাকা', 'বাসা ১২']);
    final me = await api.updateProfile(name: 'Contract টেস্ট', mobile: mobile, lang: Lang.bn);
    expect([me.name, me.lang], ['Contract টেস্ট', Lang.bn]);
    final moved = await api.setLocation(const Place(address: 'মিরপুর ১০, ঢাকা'));
    expect([moved.location?.address, moved.location?.details], ['মিরপুর ১০, ঢাকা', '']);
  });

  test('an এখনই delivery type, and product suggestions', () async {
    final catalog = await api.catalog();
    final options = catalog.deliveryOptionsOf(ServiceId.bazar);
    // The migration made নরমাল and ইমার্জেন্সি; staff may have changed them since.
    expect(catalog.pricing.bazarDeliveryFee, defaultDeliveryOption(options)?.fee ?? catalog.pricing.bazarDeliveryFee);
    final asap = options.where((option) => option.asap).firstOrNull;
    // Nothing more to check on a server whose staff removed every এখনই type.
    if (asap == null) return;
    final order = await api.createBazar(place: place, contactMobile: mobile, deliveryOptionId: asap.id, items: const [{'name': 'আলু', 'quantity': '1 কেজি'}]);
    expect([order.deliveryFee, order.delivery?.asap, order.scheduledDate], [asap.fee, true, isoDate(nowInDhaka())]);
    expect((await api.cancelOrder(order.id)).status, OrderStatus.cancelled);
    // পাইকারি needs 10 kg in all, whatever the form checked.
    Future<OrderDetail> wholesale(String quantity) =>
        api.createBazar(wholesale: true, placeName: 'মায়ের দোয়া স্টোর', place: place, contactMobile: mobile, deliveryOptionId: asap.id, items: [{'name': 'আলু', 'quantity': quantity}]);
    await expectLater(wholesale('9 কেজি'), throwsA(isA<ApiError>().having((e) => errorCode(e, formErrorPriority['bazar']!), 'code', 'bazar.wholesale_min')));
    final bulk = await wholesale('10 কেজি');
    expect([order.wholesale, bulk.wholesale, bulk.items.single.price], [false, true, null]);
    expect([order.placeName, bulk.placeName], [null, 'মায়ের দোয়া স্টোর']);
    expect((await api.cancelOrder(bulk.id)).status, OrderStatus.cancelled);
    // Parses, whatever products the server has.
    await api.products(ServiceId.bazar, 'আলু');
    await api.products(ServiceId.bazar, 'আলু', wholesale: true);
    // A Home category with products opens its page (the migration's starting list fills মাছ, মাংস …).
    final category = (await api.home()).categories.where((category) => category.productCount > 0).firstOrNull;
    if (category == null) return;
    final page = await api.categoryProducts(category.id);
    expect((await api.categoryProducts(category.id, wholesale: true)).products.length, lessThanOrEqualTo(page.products.length));
    expect([page.category.id, page.products.length], [category.id, category.productCount]);
  });

  test('LPG is billed at its exact prices, and an old total is refused', () async {
    final products = await api.lpgProducts();
    // Until staff enter prices and switch the items on, there is nothing to order.
    if (products.gas.isEmpty) return;
    final catalog = await api.catalog();
    final size = products.gas.first.variants.first;
    final cylinder = size.cylinderPrice;
    final delivery = defaultDeliveryOption(catalog.deliveryOptionsOf(ServiceId.lpg));
    final total = calcLpg(catalog.pricing, [(unitPrice: size.price!, count: 2), if (cylinder != null) (unitPrice: cylinder, count: 1)], deliveryFee: delivery?.fee).total;
    Future<OrderDetail> send(int total) => api.createLpg(
      place: place,
      contactMobile: mobile,
      deliveryOptionId: delivery?.id,
      schedule: tomorrow,
      items: [
        (productId: products.gas.first.id, variety: size.variety, count: 2, newCylinder: false),
        if (cylinder != null) (productId: products.gas.first.id, variety: size.variety, count: 1, newCylinder: true),
      ],
      total: total,
    );
    await expectLater(send(total - 1), throwsA(isA<ApiError>().having((e) => e.code, 'code', 'lpg.price_changed')));
    final order = await send(total);
    expect([order.service, order.status, order.total], [ServiceId.lpg, OrderStatus.pending, total]);
    final refill = order.items.first;
    expect([refill.variety, refill.count, refill.unitPrice, refill.price], [size.variety, 2, size.price, size.price! * 2]);
    expect([for (final item in order.items.skip(1)) (item.name, item.unitPrice)], [if (cylinder != null) (newCylinderLabel.bn, cylinder)]);
    expect((await api.cancelOrder(order.id)).status, OrderStatus.cancelled);
  });

  test('refer & share: a code is checked, joins one friend, and then is on their list', () async {
    final program = (await api.catalog()).referral;
    final mine = await api.referral();
    expect([isReferralCode(mine.code), mine.pending + mine.qualified, mine.progress.needed], [true, 0, program.referralsNeeded]);
    expect((await api.referralFriends()).items, isEmpty);
    expect((await api.checkReferral('222222')).valid, isFalse);
    // Nobody joins while staff have it off.
    if (!program.enabled) return;
    expect((await api.checkReferral(mine.code)).name, 'Contract');
    await expectLater(api.claimReferral(mine.code), throwsA(isA<ApiError>()));

    final friendTokens = MemoryTokens();
    final friend = Api(friendTokens, onSessionEnded: (_) {}, onCustomer: (_) {}, dio: Dio(BaseOptions(baseUrl: base)));
    final joined = await friend.signup(name: 'Friend Test', mobile: '018${Random().nextInt(90000000) + 10000000}', location: place, referralCode: mine.code, lang: Lang.en);
    await friendTokens.save(joined.tokens);
    expect([(await friend.referral()).referredBy, (await friend.referral()).canClaim], ['Contract', false]);
    expect([for (final row in (await api.referralFriends()).items) row.name], ['Friend']);
    await friend.deleteAccount();
  });

  late OrderDetail bazar;
  test('the other four orders, and a prescription', () async {
    bazar = await api.createBazar(place: place, contactMobile: mobile, schedule: tomorrow, items: const [{'name': 'চাল', 'quantity': '5 কেজি'}, {'name': 'ডাল', 'quantity': '1 কেজি', 'variety': 'মসুর'}]);
    expect([bazar.status, bazar.code.startsWith('PA-'), bazar.items.length], [OrderStatus.pending, true, 2]);
    expect(isAwaitingPrice(bazar.service, bazar.status), isTrue);

    final png = Uint8List.fromList([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d, 0x49, 0x48, 0x44, 0x52]);
    final upload = await api.uploadPrescription(png, 'rx.png');
    final medicine = await api.createMedicine(place: place, contactMobile: mobile, schedule: tomorrow, prescriptionUploadId: upload.id, items: const []);
    expect(medicine.prescription?.id, upload.id);
    expect(await api.prescriptionBytes(upload.id), png);

    final vehicle = (await api.catalog()).vehicles.first;
    final shifting = await api.createShifting(loading: place, unloading: place, schedule: tomorrow, vehicleId: vehicle.id, labourers: 2, loadingFloor: 3, unloadingFloor: 1);
    expect(shifting.shifting?.vehicleRate, isNull);
    final parcel = await api.createParcel(product: 'বই', weight: '২ কেজি', pickup: place, dropoff: const Place(address: 'ধানমন্ডি ২৭, ঢাকা'), receiverMobile: '01711111111', schedule: tomorrow);
    expect(parcel.parcel?.product, 'বই');
    expect([parcel.parcel?.pickupAddress, parcel.parcel?.dropoffAddress], [place.text, 'ধানমন্ডি ২৭, ঢাকা']);

    for (final order in [medicine, shifting, parcel]) {
      expect((await api.cancelOrder(order.id)).status, OrderStatus.cancelled);
    }
    final page = await api.orders();
    expect(page.items.map((o) => o.id), contains(bazar.id));
  });

  test('a price arrives on the socket and is confirmed as seen', () async {
    final arrived = Completer<AppNotification>();
    final socket = io.io(
      '${Uri.parse(base).origin}/ws',
      io.OptionBuilder().setTransports(['websocket']).setAuth({'token': tokens.access}).disableAutoConnect().enableForceNew().build(),
    );
    socket.on('notification:new', (data) {
      if (!arrived.isCompleted) arrived.complete(AppNotification.fromJson(Map<String, dynamic>.from(data as Map)));
    });
    final connected = Completer<void>();
    socket.onConnect((_) => connected.complete());
    socket.connect();
    await connected.future.timeout(const Duration(seconds: 10));

    final login = await staff.post<Map<String, dynamic>>('/admin/auth/login', data: {'mobile': '01822222222', 'password': 'demo1234'});
    final staffToken = (login.data!['tokens'] as Map)['accessToken'] as String;
    await staff.put<dynamic>(
      '/admin/orders/${bazar.id}/quote',
      data: {
        'items': [for (final item in bazar.items) {'id': item.id, 'name': item.name, 'quantity': item.quantity, 'price': 100}],
        'note': 'Contract test price',
      },
      options: Options(headers: {'authorization': 'Bearer $staffToken'}),
    );

    final notification = await arrived.future.timeout(const Duration(seconds: 10));
    socket.dispose();
    expect([notification.type, notification.orderId], ['ORDER_BILL', bazar.id]);

    final quoted = await api.order(bazar.id);
    expect([quoted.status, quoted.canConfirm, quoted.quoteVersion, quoted.quoteNote], [OrderStatus.quoted, true, 1, 'Contract test price']);
    await expectLater(api.confirmOrder(bazar.id, total: quoted.total, quoteVersion: 0), throwsA(isA<ApiError>().having((e) => e.code, 'code', 'order.quote_changed')));
    final booked = await api.confirmOrder(bazar.id, total: quoted.total, quoteVersion: quoted.quoteVersion);
    expect(booked.status, OrderStatus.booked);
  });

  test('notifications, the bell and the phone', () async {
    final page = await api.notifications();
    expect(page.items, isNotEmpty);
    expect(await api.unreadCount(), greaterThan(0));
    await api.markRead(page.items.first.id);
    await api.markAllRead();
    expect(await api.unreadCount(), 0);
    await api.registerDevice(token: 'contract-${DateTime.now().millisecondsSinceEpoch}:APA91b${'x' * 120}', platform: 'android', lang: Lang.bn, appVersion: '1.0.0+1');
  });

  test('an expired access token is refreshed once, transparently', () async {
    final oldRefresh = tokens.refresh;
    tokens.access = 'expired';
    final me = await api.me();
    expect(me.mobile, mobile);
    expect(tokens.refresh, isNot(oldRefresh));
    expect(ended, isEmpty);
  });

  test('deleting the account waits for running orders, then signs out everywhere', () async {
    await expectLater(api.deleteAccount(), throwsA(isA<ApiError>().having((e) => e.code, 'code', 'account.active_orders')));
    final login = await staff.post<Map<String, dynamic>>('/admin/auth/login', data: {'mobile': '01822222222', 'password': 'demo1234'});
    final staffToken = (login.data!['tokens'] as Map)['accessToken'] as String;
    await staff.patch<dynamic>('/admin/orders/${bazar.id}/status', data: {'status': 'COMPLETED'}, options: Options(headers: {'authorization': 'Bearer $staffToken'}));
    await api.deleteAccount();
    await expectLater(api.me(), throwsA(isA<ApiError>()));
    expect(ended, contains('auth.required'));
  });
}
