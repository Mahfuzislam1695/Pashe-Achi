// The screens' rules that matter most, with the API replaced by a fake.
import 'package:dio/dio.dart' show CancelToken;
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:kingfisher/core/api.dart';
import 'package:kingfisher/core/data.dart';
import 'package:kingfisher/core/domain.dart';
import 'package:kingfisher/core/format.dart';
import 'package:kingfisher/core/i18n.dart';
import 'package:kingfisher/core/models.dart';
import 'package:kingfisher/core/notifications.dart';
import 'package:kingfisher/core/session.dart';
import 'package:kingfisher/core/validation.dart';
import 'package:kingfisher/features/auth/auth_screens.dart';
import 'package:kingfisher/features/home/category_screen.dart';
import 'package:kingfisher/features/home/home_screen.dart';
import 'package:kingfisher/features/orders/order_detail_screen.dart';
import 'package:kingfisher/features/refer/refer_screen.dart';
import 'package:kingfisher/features/services/bazar_screen.dart';
import 'package:kingfisher/features/services/drafts.dart';
import 'package:kingfisher/features/services/lpg_screen.dart';
import 'package:kingfisher/features/services/parcel_screen.dart';
import 'package:kingfisher/features/shell/main_shell.dart';
import 'package:kingfisher/ui/forms.dart';
import 'package:kingfisher/ui/lucide.dart';
import 'package:kingfisher/ui/page.dart';
import 'package:kingfisher/ui/theme.dart';
import 'package:kingfisher/ui/widgets.dart' show FormErrorBox, LabeledField;
import 'package:material_ui/material_ui.dart';

Catalog catalog({bool passwordOn = false, bool referral = false}) => Catalog.fromJson({
  'pricing': {
    'bazarShoppingFee': 150,
    'bazarDeliveryFee': 80,
    'medicineDeliveryFee': 60,
    'parcelDeliveryFee': 60,
    'lpgDeliveryFee': 80,
    'wagePerLabourer': 150,
    'loadingRatePerFloor': 50,
    'unloadingRatePerFloor': 20,
  },
  'vehicles': [
    {'id': 'v1', 'slug': 'pickup', 'name': {'bn': 'পিকআপ', 'en': 'Pickup'}, 'rate': 1200},
  ],
  'support': {'phone': '+8801700000000', 'whatsapp': 'https://wa.me/8801700000000'},
  'deliveryHours': {'bazar': [], 'shifting': [], 'medicine': [], 'parcel': [], 'lpg': []},
  'customerAuth': {'password': passwordOn},
  'referral': program(enabled: referral),
  'deliveryOptions': {
    'bazar': [
      {'id': 'normal', 'service': 'bazar', 'name': {'bn': 'নরমাল', 'en': 'Normal'}, 'fee': 80, 'asap': false, 'isActive': true, 'sortOrder': 0},
      {'id': 'emergency', 'service': 'bazar', 'name': {'bn': 'ইমার্জেন্সি', 'en': 'Emergency'}, 'fee': 200, 'asap': true, 'isActive': true, 'sortOrder': 1},
    ],
    'medicine': [],
    'lpg': [
      {'id': 'lpg_normal', 'service': 'lpg', 'name': {'bn': 'নরমাল', 'en': 'Normal'}, 'fee': 80, 'asap': false, 'isActive': true, 'sortOrder': 0},
      {'id': 'lpg_emergency', 'service': 'lpg', 'name': {'bn': 'ইমার্জেন্সি', 'en': 'Emergency'}, 'fee': 200, 'asap': true, 'isActive': true, 'sortOrder': 1},
    ],
  },
});

Map<String, Object?> program({bool enabled = true, int needed = 10, int? maxDiscount}) => {
  'enabled': enabled,
  'referralsNeeded': needed,
  'rewardDeliveries': 2,
  'repeat': true,
  'qualifyOn': 'completed',
  'friendDeliveries': 0,
  'maxDiscount': maxDiscount,
  'expiryDays': null,
  'services': ['bazar', 'medicine', 'lpg', 'parcel'],
};

/// A customer's refer & share: seven friends count and two wait, unless told otherwise.
ReferralSummary referralOf({bool enabled = true, int available = 0, int needed = 10, int count = 7, int pending = 2, int? maxDiscount, bool canClaim = false}) => ReferralSummary.fromJson({
  'code': 'K7M2QP',
  'program': program(enabled: enabled, needed: needed, maxDiscount: maxDiscount),
  'pending': pending,
  'qualified': count,
  'rewards': 0,
  'progress': {'count': count, 'needed': needed, 'left': needed - count, 'open': true},
  'freeDeliveries': {'available': available, 'used': 0, 'nextExpiresAt': null},
  'referredBy': null,
  'canClaim': canClaim,
});

/// The API without a server. Refer & share is off and empty unless [summary] is set.
class TestApi extends Api {
  TestApi() : super(TokenStore(), onSessionEnded: (_) {}, onCustomer: (_) {});

  ReferralSummary summary = referralOf(enabled: false, count: 0, pending: 0);

  @override
  Future<ReferralSummary> referral() async => summary;
}

class FakeApi extends TestApi {
  FakeApi(this.detail);

  OrderDetail detail;
  final confirmed = <(int, int)>[];

  @override
  Future<OrderDetail> order(String id) async => detail;

  @override
  Future<OrderDetail> confirmOrder(String id, {required int total, required int quoteVersion}) async {
    confirmed.add((total, quoteVersion));
    return detail;
  }
}

/// A Home category's page: মাছ with two fish, one of them (ইলিশ) also sold পাইকারি, without pictures
/// (no network in a test).
class CategoryApi extends TestApi {
  @override
  Future<CategoryProducts> categoryProducts(String id, {bool wholesale = false}) async => CategoryProducts.fromJson({
    'category': {'id': id, 'name': {'bn': 'মাছ', 'en': 'Fish'}, 'tone': 'blue', 'addsItem': true, 'imageUrl': null, 'productCount': 2, 'wholesaleCount': 1},
    'products': [
      if (!wholesale) {'id': 'p1', 'service': 'bazar', 'name': {'bn': 'রুই', 'en': 'Rohu'}, 'quantity': '1 kg', 'variety': 'Local', 'imageUrl': null},
      {'id': 'p2', 'service': 'bazar', 'name': {'bn': 'ইলিশ', 'en': 'Hilsa'}, 'quantity': '1 kg', 'variety': null, 'imageUrl': null},
    ],
  });
}

/// The LPG price list at [price]. Orders are refused as out of date while [refuse], after which the
/// list is dearer, as when staff change a price while the form is open.
class LpgApi extends TestApi {
  LpgApi({this.price = 1450});

  int price;
  final totals = <int>[];

  /// Whether the last order's bill had the delivery free.
  bool? free;

  /// The new cylinders of the last order.
  List<(String, int)> cylinders = const [];

  @override
  Future<LpgProducts> lpgProducts() async => LpgProducts.fromJson({
    'gas': price == 0
        ? const []
        : [
            {'id': 'igas', 'name': {'bn': 'আই গ্যাস', 'en': 'iGas'}, 'variants': [{'variety': '12 kg', 'price': price, 'cylinderPrice': price + 1400}]},
            {'id': 'jamuna', 'name': {'bn': 'যমুনা গ্যাস', 'en': 'Jamuna Gas'}, 'variants': [{'variety': '15 kg', 'price': 1780, 'cylinderPrice': 3380}]},
          ],
    'accessories': price == 0
        ? const []
        : [
            {'id': 'regulator', 'name': {'bn': 'রেগুলেটর', 'en': 'Regulator'}, 'variants': [{'variety': null, 'price': 350}]},
            {'id': 'pipe', 'name': {'bn': 'পাইপ', 'en': 'Pipe'}, 'variants': [{'variety': '5 ft', 'price': 107}, {'variety': '10 ft', 'price': 128}]},
          ],
  });

  @override
  Future<OrderDetail> createLpg({
    required Place place,
    required String contactMobile,
    String? deliveryOptionId,
    Schedule? schedule,
    bool freeDelivery = false,
    required List<({String productId, String? variety, int count, bool newCylinder})> items,
    required int total,
  }) async {
    totals.add(total);
    free = freeDelivery;
    cylinders = [
      for (final item in items)
        if (item.newCylinder) ('${item.productId} ${item.variety}', item.count),
    ];
    price = 1500;
    throw ApiError(409, 'lpg.price_changed');
  }
}

/// Records the bazar orders sent, and fails each so the form stays on the screen.
class BazarApi extends CategoryApi {
  final sent = <({bool wholesale, String? placeName, List<Map<String, String>> items})>[];

  /// Whether each order's bill had the delivery free, and how it is refused.
  final free = <bool>[];
  String refusal = 'server';

  @override
  Future<HomeContent> home() async => HomeContent.fromJson(const {});

  @override
  Future<List<Offer>> offers() async => const [];

  @override
  Future<List<Product>> products(ServiceId service, String query, {bool wholesale = false, CancelToken? cancel}) async => const [];

  @override
  Future<OrderDetail> createBazar({
    bool wholesale = false,
    String? placeName,
    required Place place,
    required String contactMobile,
    String? deliveryOptionId,
    Schedule? schedule,
    bool freeDelivery = false,
    required List<Map<String, String>> items,
  }) async {
    sent.add((wholesale: wholesale, placeName: placeName, items: items));
    free.add(freeDelivery);
    throw ApiError(refusal == 'server' ? 503 : 409, refusal);
  }
}

/// Home with staff's bazar categories: Fish has products ([wholesale] of them also sold পাইকারি), More
/// has none. No banners or pictures.
class HomeApi extends BazarApi {
  HomeApi({this.wholesale = 1});

  final int wholesale;

  @override
  Future<HomeContent> home() async => HomeContent.fromJson({
    'categories': [
      {'id': 'home_cat_fish', 'name': {'bn': 'মাছ', 'en': 'Fish'}, 'tone': 'blue', 'addsItem': true, 'productCount': 2, 'wholesaleCount': wholesale},
      {'id': 'home_cat_more', 'name': {'bn': 'আরও', 'en': 'More'}, 'tone': 'neutral', 'addsItem': false, 'productCount': 0},
    ],
    'sections': {
      'categories': {'heading': {'bn': 'কাঁচা বাজার', 'en': 'Fresh market'}, 'visible': true},
    },
  });
}

/// A fish with two varieties, priced per kg; only the first has a পাইকারি price.
final rohu = Product.fromJson({
  'id': 'p1',
  'service': 'bazar',
  'name': {'bn': 'রুই', 'en': 'Rohu'},
  'quantity': '1 kg',
  'variants': [
    {'variety': 'Pond', 'price': 345, 'wholesalePrice': 300},
    {'variety': 'River', 'price': 480},
  ],
});

/// Two friends, a code that is Karim's and one that is nobody's; records the codes used.
class ReferralApi extends TestApi {
  final claimed = <String>[];
  final signups = <String?>[];

  @override
  Future<CursorPage<ReferralFriend>> referralFriends({String? cursor}) async => CursorPage([
    for (final (id, name, status) in const [('r2', 'Salma', 'PENDING'), ('r1', 'রহিম', 'QUALIFIED')])
      ReferralFriend.fromJson({'id': id, 'name': name, 'status': status, 'joinedAt': '2027-01-02T08:05:00.000Z'}),
  ], null);

  @override
  Future<ReferralCheck> checkReferral(String code) async => code == 'K7M2QP' ? const ReferralCheck(valid: true, name: 'Karim') : const ReferralCheck(valid: false);

  @override
  Future<ReferralSummary> claimReferral(String code) async {
    claimed.add(code);
    return summary = referralOf(count: 0, pending: 0);
  }

  @override
  Future<AuthResult> signup({required String name, required String mobile, required Place location, String? password, String? referralCode, required Lang lang}) async {
    signups.add(referralCode);
    throw ApiError(503, 'server');
  }
}

class FakeUnread extends UnreadCountNotifier {
  @override
  Future<int> build() async => 0;
}

const customer = Customer(id: 'c1', name: 'Rahim', mobile: '01811111111', location: Place(address: 'Mirpur 10, Dhaka'), points: 0, lang: Lang.en, createdAt: '2026-10-27T08:05:00.000Z');

/// A phone's screen, tall enough to show a whole form. Wider than most phones, because the test font
/// draws every letter as a full square.
void phone(WidgetTester tester, {double width = 480, double height = 2400}) {
  tester.view.physicalSize = Size(width * 2, height * 2);
  tester.view.devicePixelRatio = 2;
  addTearDown(tester.view.reset);
}

/// The app's own fonts in place of the test font, for a check of a real phone's width.
Future<void> realFonts() async {
  const files = {
    'Inter': ['Inter-Regular', 'Inter-Medium', 'Inter-SemiBold', 'Inter-Bold'],
    'HindSiliguri': ['HindSiliguri-Regular', 'HindSiliguri-Medium', 'HindSiliguri-SemiBold', 'HindSiliguri-Bold'],
    'Lucide': ['Lucide'],
  };
  for (final MapEntry(:key, :value) in files.entries) {
    final loader = FontLoader(key);
    for (final file in value) {
      loader.addFont(rootBundle.load('assets/fonts/$file.ttf'));
    }
    await loader.load();
  }
}

class FakePush extends PushService {
  FakePush(super.ref);

  @override
  Future<PushStatus> status() async => PushStatus.on;
}

Widget app(Widget child, {List overrides = const []}) => ProviderScope(
  overrides: [...overrides],
  child: MaterialApp(theme: buildTheme(), home: child),
);

OrderDetail quoted() => OrderDetail.fromJson({
  'id': 'ord_1',
  'code': 'PA-1042',
  'service': 'bazar',
  'status': 'QUOTED',
  'summary': 'চাল',
  'total': 300,
  'scheduledDate': '2026-10-28',
  'scheduledTime': '10:00',
  'createdAt': '2026-10-27T08:05:00.000Z',
  'contactMobile': '01712345678',
  'itemsTotal': 70,
  'serviceFee': 150,
  'deliveryFee': 80,
  'items': [
    {'id': 'it_1', 'name': 'চাল', 'quantity': '1', 'price': 70},
  ],
  'events': [
    {'id': 'e1', 'to': 'PENDING', 'createdAt': '2026-10-27T08:05:00.000Z'},
    {'id': 'e2', 'to': 'QUOTED', 'createdAt': '2026-10-27T09:00:00.000Z'},
  ],
  'canCancel': true,
  'canConfirm': true,
  'quoteVersion': 2,
});

void main() {
  testWidgets('an এখনই delivery type takes the place of the date and time', (tester) async {
    final options = catalog().deliveryOptionsOf(ServiceId.bazar);
    String? chosen;
    await tester.pumpWidget(
      app(
        StatefulBuilder(
          builder: (context, setState) => Scaffold(
            body: ListDeliveryField(
              options: options,
              option: pickDeliveryOption(options, chosen),
              onOption: (id) => setState(() => chosen = id),
              schedule: const Schedule(),
              onSchedule: (_) {},
              tone: ServiceTone.of(ServiceId.bazar),
            ),
          ),
        ),
        overrides: [langProvider.overrideWith(() => LangController(Lang.en))],
      ),
    );
    expect(find.text('Delivery type'), findsOneWidget);
    expect(find.byType(ScheduleField), findsOneWidget);
    await tester.tap(find.text('Emergency'));
    await tester.pump();
    expect(chosen, 'emergency');
    expect(find.byType(ScheduleField), findsNothing);
    expect(find.text('We will deliver as soon as possible. No date or time needed.'), findsOneWidget);
    // One type is no choice: no picker, just the date and time.
    await tester.pumpWidget(
      app(
        Scaffold(
          body: ListDeliveryField(options: [options.first], option: options.first, onOption: (_) {}, schedule: const Schedule(), onSchedule: (_) {}, tone: ServiceTone.of(ServiceId.bazar)),
        ),
        overrides: [langProvider.overrideWith(() => LangController(Lang.en))],
      ),
    );
    expect(find.byType(DeliveryOptionPicker), findsNothing);
    expect(find.text('Delivery type'), findsNothing);
    expect(find.byType(ScheduleField), findsOneWidget);
  });

  testWidgets('"Add more" is always there, and works once the last row has its required boxes', (tester) async {
    var rows = <Map<String, String>>[{}];
    await tester.pumpWidget(
      app(
        StatefulBuilder(
          builder: (context, setState) => Scaffold(
            body: LineTable(
              tone: ServiceTone.of(ServiceId.bazar),
              columns: const [LineColumn('name', 'Item'), LineColumn('quantity', 'Quantity'), LineColumn('variety', 'Variety', optional: true)],
              priceLabel: 'Price',
              rows: rows,
              addLabel: 'Add more',
              onChanged: (next) => setState(() => rows = next),
            ),
          ),
        ),
      ),
    );
    // Three rows to start with; the last one (boxes 6 to 8) decides.
    bool enabled() => tester.widget<ButtonStyleButton>(find.ancestor(of: find.text('Add more'), matching: find.bySubtype<ButtonStyleButton>())).enabled;
    expect(find.byType(TextField), findsNWidgets(9));
    expect(enabled(), isFalse);
    await tester.enterText(find.byType(TextField).at(6), 'Rice');
    await tester.pump();
    expect(enabled(), isFalse);
    await tester.enterText(find.byType(TextField).at(7), '1 kg');
    await tester.pump();
    expect(enabled(), isTrue);
    await tester.tap(find.text('Add more'));
    await tester.pump();
    expect(rows.length, 4);
    expect(enabled(), isFalse);
  });

  testWidgets('the password box shows only while the Catalog asks for one', (tester) async {
    await tester.pumpWidget(app(const AuthScreen(signup: false), overrides: [catalogProvider.overrideWith((ref) async => catalog())]));
    await tester.pumpAndSettle();
    expect(find.text('পাসওয়ার্ড'), findsNothing);
    // A fresh scope, so the catalog is read again.
    await tester.pumpWidget(const SizedBox());
    await tester.pumpWidget(app(const AuthScreen(signup: false), overrides: [catalogProvider.overrideWith((ref) async => catalog(passwordOn: true))]));
    await tester.pumpAndSettle();
    expect(find.text('পাসওয়ার্ড'), findsOneWidget);
  });

  testWidgets('Chat and Call step aside while the keyboard is up', (tester) async {
    addTearDown(tester.view.resetViewInsets);
    await tester.pumpWidget(
      app(const PageScaffold(title: 'Profile', body: SizedBox.expand()), overrides: [catalogProvider.overrideWith((ref) async => catalog())]),
    );
    await tester.pumpAndSettle();
    expect(find.text('Chat'), findsOneWidget);
    tester.view.viewInsets = const FakeViewPadding(bottom: 800);
    await tester.pumpAndSettle();
    expect(find.text('Chat'), findsNothing);
    tester.view.resetViewInsets();
    await tester.pumpAndSettle();
    expect(find.text('Call'), findsOneWidget);
  });

  testWidgets('a category page puts a product on the bazar list with its quantity, and a second tap takes it off', (tester) async {
    await tester.pumpWidget(
      app(
        const CategoryScreen(id: 'home_cat_fish'),
        overrides: [apiProvider.overrideWithValue(CategoryApi()), langProvider.overrideWith(() => LangController(Lang.en))],
      ),
    );
    await tester.pumpAndSettle();
    final container = ProviderScope.containerOf(tester.element(find.byType(CategoryScreen)));
    expect(find.text('Fish'), findsWidgets);
    expect(find.text('Rohu'), findsOneWidget);
    expect(find.text('1 kg · Local'), findsOneWidget);
    expect(find.text('Go to the bazar list (0)'), findsOneWidget);

    await tester.tap(find.text('Add').first);
    await tester.pump();
    final row = container.read(bazarDraftProvider).rows.single;
    expect([row['name'], row['quantity'], row['variety'], row['productId']], ['Rohu', '1 kg', 'Local', 'p1']);
    expect(find.text('On the list'), findsOneWidget);
    expect(find.text('Go to the bazar list (1)'), findsOneWidget);
    // Nothing was chosen yet and these are the খুচরা products, so the list is a খুচরা one.
    expect(container.read(bazarDraftProvider).wholesale, isFalse);

    await tester.tap(find.text('On the list'));
    await tester.pump();
    expect(container.read(bazarDraftProvider).rows, [<String, String>{}]);
    expect(find.text('On the list'), findsNothing);
    expect(find.text('Go to the bazar list (0)'), findsOneWidget);
  });

  testWidgets('bazar: পাইকারি has its own prices and needs 10 kg in all and a name; খুচরা is its own list, at retail prices', (tester) async {
    await tester.runAsync(realFonts);
    phone(tester, width: 360);
    final api = BazarApi();
    await tester.pumpWidget(
      app(
        const Scaffold(body: BazarScreen()),
        overrides: [
          apiProvider.overrideWithValue(api),
          catalogProvider.overrideWith((ref) async => catalog()),
          customerProvider.overrideWithValue(customer),
          langProvider.overrideWith(() => LangController(Lang.en)),
        ],
      ),
    );
    await tester.pumpAndSettle();
    final container = ProviderScope.containerOf(tester.element(find.byType(BazarScreen)));
    BazarDraft draft() => container.read(bazarDraftProvider);

    // Opened without the menu, the form asks first.
    expect(find.text('How do you want to buy?'), findsOneWidget);
    await tester.tap(find.text('Fresh market - Wholesale'));
    await tester.pumpAndSettle();
    expect(find.text('How do you want to buy?'), findsNothing);
    expect(draft().wholesale, isTrue);
    expect(find.text('At least 10 kg, the whole list together'), findsOneWidget);
    expect(find.text('0 kg in all · 10 kg more needed'), findsOneWidget);
    final placeName = find.descendant(of: find.widgetWithText(LabeledField, 'Name of the shop, organisation or house'), matching: find.byType(TextField));
    expect(placeName, findsOneWidget);

    // A picked fish shows its পাইকারি price, also in the quick picks, which are larger.
    container.read(bazarDraftProvider.notifier).set(draft().copyWith(rows: [{...productRow(rohu, 'Rohu'), 'quantity': '6 kg'}], deliveryOptionId: 'emergency'));
    await tester.pumpAndSettle();
    expect(find.textContaining('৳2070'), findsNothing);
    expect(find.text('৳1800'), findsOneWidget);
    expect(find.text('Tk 2150'), findsOneWidget);
    expect(find.text('6 kg in all · 4 kg more needed'), findsOneWidget);
    final boxes = find.descendant(of: find.byType(LineTable), matching: find.byType(TextField));
    await tester.tap(boxes.at(1));
    await tester.pumpAndSettle();
    expect(find.descendant(of: find.widgetWithText(ListTile, '50 kg'), matching: find.text('৳15000')), findsOneWidget);
    await tester.tap(find.text('Type it yourself'));
    await tester.pumpAndSettle();

    // A variety without a পাইকারি price is left to staff: its খুচরা price never shows here.
    final rows = draft().rows;
    container.read(bazarDraftProvider.notifier).set(draft().copyWith(rows: [{...rows.first, 'variety': 'River'}]));
    await tester.pumpAndSettle();
    expect(find.textContaining('৳2880'), findsNothing);
    expect(find.text('Tk 350 + goods'), findsOneWidget);
    container.read(bazarDraftProvider.notifier).set(draft().copyWith(rows: rows));
    await tester.pumpAndSettle();

    // Under 10 kg nothing is sent; eggs don't count.
    await tester.enterText(boxes.at(3), 'Eggs');
    await tester.enterText(boxes.at(4), '10 hali');
    await tester.pumpAndSettle();
    expect(find.text('Only amounts written in kg are counted, like 10 kg.'), findsOneWidget);
    // Without the shop's, organisation's or house's name nothing is sent either.
    await tester.tap(find.text('Send order'));
    await tester.pumpAndSettle();
    expect(find.text('Enter the name of the shop, organisation or house.'), findsOneWidget);
    await tester.enterText(placeName, ' Mayer Doa Store ');
    await tester.pumpAndSettle();
    expect(find.text('A wholesale order needs at least 10 kg in all. Write the amounts in kg (like 10 kg).'), findsOneWidget);
    expect(api.sent, isEmpty);

    await tester.enterText(boxes.at(3), 'Potatoes');
    await tester.enterText(boxes.at(4), '4 kg');
    await tester.pumpAndSettle();
    expect(find.text('10 kg in all'), findsOneWidget);
    await tester.tap(find.text('Send order'));
    await tester.pumpAndSettle();
    expect([api.sent.single.wholesale, api.sent.single.placeName, api.sent.single.items.length, api.sent.single.items.first['productId']], [true, 'Mayer Doa Store', 2, 'p1']);

    // The switch brings out the খুচরা list: empty, at its own prices, and no least weight, name or message.
    final failed = find.byType(FormErrorBox);
    expect(failed, findsOneWidget);
    await tester.tap(find.text('Retail'));
    await tester.pumpAndSettle();
    expect([bazarNames(draft()), placeName.evaluate().length, failed.evaluate().length], [<String>{}, 0, 0]);
    expect(find.textContaining('kg in all'), findsNothing);
    container.read(bazarDraftProvider.notifier).set(draft().copyWith(rows: [{...productRow(rohu, 'Rohu'), 'quantity': '6 kg'}]));
    await tester.pumpAndSettle();
    expect(find.text('৳2070'), findsOneWidget);
    await tester.tap(find.text('Send order'));
    await tester.pumpAndSettle();
    expect([api.sent.last.wholesale, api.sent.last.placeName, api.sent.last.items.length, api.sent.length], [false, null, 1, 2]);

    // And back: the পাইকারি list and the name are as they were.
    await tester.tap(find.text('Wholesale'));
    await tester.pumpAndSettle();
    expect([bazarNames(draft()), draft().placeName.trim(), draft().otherRows.length], [{'Rohu', 'Potatoes'}, 'Mayer Doa Store', 1]);
    expect(find.text('10 kg in all'), findsOneWidget);
  });

  testWidgets('the menu\'s কাঁচা বাজার asks পাইকারি or খুচরা each time', (tester) async {
    await tester.runAsync(realFonts);
    phone(tester, width: 412, height: 860);
    final router = GoRouter(
      initialLocation: '/home',
      routes: [
        StatefulShellRoute.indexedStack(
          builder: (_, _, shell) => MainShell(shell: shell),
          branches: [
            for (final path in ['/home', '/bazar', '/shifting', '/medicine', '/parcel', '/lpg'])
              StatefulShellBranch(routes: [GoRoute(path: path, builder: (_, _) => path == '/bazar' ? const BazarScreen() : Center(child: Text('screen $path')))]),
          ],
        ),
      ],
    );
    addTearDown(router.dispose);
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          apiProvider.overrideWithValue(BazarApi()),
          catalogProvider.overrideWith((ref) async => catalog()),
          customerProvider.overrideWithValue(customer),
          pushProvider.overrideWith(FakePush.new),
          unreadCountProvider.overrideWith(FakeUnread.new),
          langProvider.overrideWith(() => LangController(Lang.en)),
        ],
        child: MaterialApp.router(theme: buildTheme(), routerConfig: router),
      ),
    );
    await tester.pumpAndSettle();
    final container = ProviderScope.containerOf(tester.element(find.byType(MainShell)));
    final question = find.text('How do you want to buy?');
    expect(find.text('screen /home'), findsOneWidget);

    // Closed without a choice: still on Home, nothing chosen.
    await tester.tap(find.text('Bazar'));
    await tester.pumpAndSettle();
    expect(question, findsOneWidget);
    await tester.tapAt(const Offset(20, 20));
    await tester.pumpAndSettle();
    expect([question.evaluate().length, find.byType(BazarScreen).evaluate().length, container.read(bazarDraftProvider).wholesale], [0, 0, null]);

    // A choice opens the form, which doesn't ask again.
    await tester.tap(find.text('Bazar'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Fresh market - Wholesale'));
    await tester.pumpAndSettle();
    expect([question.evaluate().length, find.byType(BazarScreen).evaluate().length, container.read(bazarDraftProvider).wholesale], [0, 1, true]);

    // The menu asks again, from the form too.
    await tester.tap(find.text('Bazar'));
    await tester.pumpAndSettle();
    expect(question, findsOneWidget);
    await tester.tap(find.text('Fresh market - Retail'));
    await tester.pumpAndSettle();
    expect([find.byType(BazarScreen).evaluate().length, container.read(bazarDraftProvider).wholesale], [1, false]);
  });

  GoRouter homeRouter() {
    final router = GoRouter(
      initialLocation: '/home',
      routes: [
        StatefulShellRoute.indexedStack(
          builder: (_, _, shell) => Scaffold(body: shell),
          branches: [
            StatefulShellBranch(routes: [GoRoute(path: '/home', builder: (_, _) => const HomeScreen())]),
            StatefulShellBranch(routes: [GoRoute(path: '/bazar', builder: (_, _) => const BazarScreen())]),
          ],
        ),
        GoRoute(path: '/category/:id', builder: (_, state) => CategoryScreen(id: state.pathParameters['id']!)),
      ],
    );
    addTearDown(router.dispose);
    return router;
  }

  testWidgets('Home has a পাইকারি section with only what is sold so and a খুচরা one with everything, each with its own list', (tester) async {
    phone(tester);
    final router = homeRouter();
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          apiProvider.overrideWithValue(HomeApi()),
          catalogProvider.overrideWith((ref) async => catalog()),
          customerProvider.overrideWithValue(customer),
          langProvider.overrideWith(() => LangController(Lang.en)),
        ],
        child: MaterialApp.router(theme: buildTheme(), routerConfig: router),
      ),
    );
    await tester.pumpAndSettle();
    final container = ProviderScope.containerOf(tester.element(find.byType(HomeScreen)));
    bool? kind() => container.read(bazarDraftProvider).wholesale;

    // পাইকারি first: Fish has something sold so and More hasn't.
    final parts = [find.text('Fresh market - Wholesale'), find.text('Fish').first, find.text('Fresh market - Retail'), find.text('Fish').last, find.text('Our services')];
    final tops = [for (final part in parts) tester.getTopLeft(part).dy];
    expect(tops, [...tops]..sort());
    expect([find.text('Fish').evaluate().length, find.text('More').evaluate().length, kind()], [2, 1, null]);

    // Each opens the category's page with that kind's products.
    await tester.tap(find.text('Fish').first);
    await tester.pumpAndSettle();
    expect([find.byType(CategoryScreen).evaluate().length, find.text('Fresh market - Wholesale').evaluate().length, kind()], [1, 1, true]);
    expect([find.text('Rohu').evaluate().length, find.text('Hilsa').evaluate().length], [0, 1]);
    await tester.tap(find.text('Add').first);
    await tester.pump();
    router.pop();
    await tester.pumpAndSettle();
    await tester.tap(find.text('Fish').last);
    await tester.pumpAndSettle();
    expect([find.byType(CategoryScreen).evaluate().length, find.text('Fresh market - Retail').evaluate().length, kind()], [1, 1, false]);
    expect([find.text('Rohu').evaluate().length, find.text('Hilsa').evaluate().length], [1, 1]);
    // Two lists: what went on the পাইকারি one isn't on this one.
    expect(find.text('Go to the bazar list (0)'), findsOneWidget);

    // A category without products opens the form, which doesn't ask again.
    router.pop();
    await tester.pumpAndSettle();
    await tester.tap(find.text('More'));
    await tester.pumpAndSettle();
    expect([find.byType(BazarScreen).evaluate().length, find.text('How do you want to buy?').evaluate().length, kind()], [1, 0, false]);
    expect(bazarNames(container.read(bazarDraftProvider).copyWith(wholesale: true)), {'Hilsa'});
  });

  testWidgets('until staff choose what is sold পাইকারি, Home has no section for it, and the form still takes the list', (tester) async {
    phone(tester);
    final router = homeRouter();
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          apiProvider.overrideWithValue(HomeApi(wholesale: 0)),
          catalogProvider.overrideWith((ref) async => catalog()),
          customerProvider.overrideWithValue(customer),
          langProvider.overrideWith(() => LangController(Lang.en)),
        ],
        child: MaterialApp.router(theme: buildTheme(), routerConfig: router),
      ),
    );
    await tester.pumpAndSettle();
    final container = ProviderScope.containerOf(tester.element(find.byType(HomeScreen)));
    expect([find.text('Fresh market - Wholesale').evaluate().length, find.text('Fresh market - Retail').evaluate().length, find.text('Fish').evaluate().length], [0, 1, 1]);
    // The form opens for a পাইকারি list as before, without chips: no category has anything sold so.
    container.read(bazarDraftProvider.notifier).set(container.read(bazarDraftProvider).copyWith(wholesale: true));
    router.go('/bazar');
    await tester.pumpAndSettle();
    expect([find.byType(BazarScreen).evaluate().length, find.text('How do you want to buy?').evaluate().length, bazarNames(container.read(bazarDraftProvider))], [1, 0, <String>{}]);
    expect(find.text('Pick from a category'), findsNothing);
  });

  testWidgets('the bazar form opened another way asks, and closing the question means খুচরা', (tester) async {
    phone(tester);
    await tester.pumpWidget(
      app(
        const Scaffold(body: BazarScreen()),
        overrides: [
          apiProvider.overrideWithValue(BazarApi()),
          catalogProvider.overrideWith((ref) async => catalog()),
          customerProvider.overrideWithValue(customer),
          langProvider.overrideWith(() => LangController(Lang.en)),
        ],
      ),
    );
    await tester.pumpAndSettle();
    final container = ProviderScope.containerOf(tester.element(find.byType(BazarScreen)));
    await tester.tapAt(const Offset(20, 20));
    await tester.pumpAndSettle();
    expect(find.text('How do you want to buy?'), findsNothing);
    expect(container.read(bazarDraftProvider).wholesale, isFalse);
  });

  testWidgets('LPG: the bill follows the choices, and a changed price is shown before ordering again', (tester) async {
    phone(tester);
    final api = LpgApi();
    await tester.pumpWidget(
      app(
        const Scaffold(body: LpgScreen()),
        overrides: [
          apiProvider.overrideWithValue(api),
          catalogProvider.overrideWith((ref) async => catalog()),
          customerProvider.overrideWithValue(customer),
          langProvider.overrideWith(() => LangController(Lang.en)),
        ],
      ),
    );
    await tester.pumpAndSettle();
    // Two gas rows and the new cylinder's; the fixed names are always there.
    expect(find.text('Company or kg'), findsNWidgets(3));
    for (final name in ['Regulator', 'New cylinder + gas', 'Pipe']) {
      expect(find.text(name), findsOneWidget);
    }
    expect(find.text('Tk 80'), findsWidgets);
    // Where and when come first, as in the other services, then the refill note and the list.
    final tops = [
      for (final part in [
        for (final label in ['Delivery address', "Receiver's mobile", 'Delivery type', 'Delivery date']) find.text(label),
        find.textContaining('Gas prices are for a refill'),
        find.byType(LpgTable),
        find.text('LPG cost'),
      ])
        tester.getTopLeft(part).dy,
    ];
    expect(tops, [...tops]..sort());

    Future<void> pick(Finder box, String choice) async {
      await tester.tap(box);
      await tester.pumpAndSettle();
      await tester.tap(find.widgetWithText(ListTile, choice));
      await tester.pumpAndSettle();
    }

    await pick(find.text('Company or kg').first, 'iGas = 12 kg');
    await pick(find.text('1 pcs').first, '2 pcs');
    expect(find.text('৳2900'), findsOneWidget);
    expect(find.text('Tk 2980'), findsOneWidget);
    // The gas of the first row can't be chosen again in the second.
    await tester.tap(find.text('Company or kg').first);
    await tester.pumpAndSettle();
    expect(find.widgetWithText(ListTile, 'iGas = 12 kg'), findsNothing);
    // Typing finds a gas, and the keyboard's button takes the only one left.
    await tester.enterText(find.byType(TextField).last, 'xyz');
    await tester.pumpAndSettle();
    expect(find.text('Nothing with this name or kg'), findsOneWidget);
    // Searching for the first row's gas says where it is.
    await tester.enterText(find.byType(TextField).last, 'igas');
    await tester.pumpAndSettle();
    expect(find.text('Already in another row'), findsOneWidget);
    await tester.enterText(find.byType(TextField).last, 'যমুনা ১৫');
    await tester.testTextInput.receiveAction(TextInputAction.search);
    await tester.pumpAndSettle();
    expect(find.text('৳1780'), findsOneWidget);
    // The regulator's price counts as soon as there is one.
    await pick(find.text('0 pcs').first, '1 pcs');
    expect(find.text('Tk 5110'), findsOneWidget);
    // A new cylinder: choosing the company and size fills 1 pcs and its price; Remove empties the row.
    await pick(find.text('Company or kg'), 'Jamuna Gas = 15 kg');
    expect(find.text('৳3380'), findsOneWidget);
    expect(find.text('Tk 8490'), findsOneWidget);
    await tester.tap(find.textContaining('Jamuna Gas = 15').last);
    await tester.pumpAndSettle();
    await tester.tap(find.text('Remove'));
    await tester.pumpAndSettle();
    expect(find.text('Tk 5110'), findsOneWidget);
    await pick(find.text('Company or kg'), 'iGas = 12 kg');
    expect(find.text('Tk 7960'), findsOneWidget);

    await tester.tap(find.text('Confirm order'));
    await tester.pumpAndSettle();
    expect(find.text('Choose the delivery date and time.'), findsOneWidget);
    expect(api.totals, isEmpty);
    // An এখনই type needs no date.
    await tester.tap(find.text('Emergency'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Confirm order'));
    await tester.pumpAndSettle();
    expect(api.totals, [8080]);
    expect(api.cylinders, [('igas 12 kg', 1)]);
    expect(find.text('The price has changed. Check the new bill, then order again.'), findsOneWidget);
    expect(find.text('৳3000'), findsOneWidget);
    // Both of the changed prices: 2 × 50 more for the refills, 50 for the cylinder.
    expect(find.text('Tk 8230'), findsOneWidget);
    await tester.tap(find.text('Confirm order'));
    await tester.pumpAndSettle();
    expect(api.totals, [8080, 8230]);
  });

  testWidgets('LPG without prices yet says the list is coming', (tester) async {
    phone(tester);
    await tester.pumpWidget(
      app(
        const Scaffold(body: LpgScreen()),
        overrides: [
          apiProvider.overrideWithValue(LpgApi(price: 0)),
          catalogProvider.overrideWith((ref) async => catalog()),
          customerProvider.overrideWithValue(customer),
          langProvider.overrideWith(() => LangController(Lang.en)),
        ],
      ),
    );
    await tester.pumpAndSettle();
    expect(find.textContaining('The LPG price list is coming soon.'), findsOneWidget);
    expect(find.text('Confirm order'), findsNothing);
  });

  testWidgets('Confirm sends the total and quote version on screen', (tester) async {
    tester.view.physicalSize = const Size(1080, 4000);
    tester.view.devicePixelRatio = 2.5;
    addTearDown(tester.view.reset);
    final api = FakeApi(quoted());
    await tester.pumpWidget(
      app(
        const OrderDetailScreen(id: 'ord_1'),
        overrides: [
          apiProvider.overrideWithValue(api),
          catalogProvider.overrideWith((ref) async => catalog()),
          pushProvider.overrideWith(FakePush.new),
          langProvider.overrideWith(() => LangController(Lang.en)),
        ],
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Your price is ready'), findsOneWidget);
    expect(find.text('Tk 300'), findsWidgets);
    await tester.tap(find.text('Confirm'));
    await tester.pumpAndSettle();
    expect(api.confirmed, [(300, 2)]);
  });

  /// Pumps [child] for a signed-in customer.
  Future<void> open(WidgetTester tester, Widget child, Api api, {Lang lang = Lang.en, Catalog? prices}) async {
    await tester.pumpWidget(
      app(
        child,
        overrides: [
          apiProvider.overrideWithValue(api),
          catalogProvider.overrideWith((ref) async => prices ?? catalog(referral: true)),
          customerProvider.overrideWithValue(customer),
          pushProvider.overrideWith(FakePush.new),
          langProvider.overrideWith(() => LangController(lang)),
        ],
      ),
    );
    await tester.pumpAndSettle();
  }

  testWidgets('Refer & share shows the code, the way to the reward and the friends, and copies the code', (tester) async {
    await tester.runAsync(realFonts);
    phone(tester, width: 360);
    final copied = <String>[];
    tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(SystemChannels.platform, (call) async {
      if (call.method == 'Clipboard.setData') copied.add((call.arguments as Map)['text'] as String);
      return null;
    });
    addTearDown(() => tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(SystemChannels.platform, null));
    await open(tester, const ReferScreen(), ReferralApi()..summary = referralOf(available: 2));
    for (final text in ['Bring 10 friends, get 2 free deliveries', 'K7M2QP', '7/10 3 to go', '2 joined and will count when their first order is delivered.', 'Salma', 'Waiting', 'রহিম']) {
      expect(find.text(text), findsOneWidget, reason: text);
    }
    // Counted: the friend's chip, and the total's name.
    expect(find.text('Counted'), findsNWidgets(2));
    expect(find.text("Have a friend's code?"), findsNothing);
    await tester.tap(find.text('Copy'));
    await tester.pump();
    expect(find.text('Copied'), findsOneWidget);
    await tester.tap(find.text('Copy link'));
    await tester.pump();
    expect(copied, ['K7M2QP', allOf(startsWith('http'), endsWith('/r/K7M2QP'))]);
    await tester.pump(const Duration(seconds: 3));
    expect(find.text('Copied'), findsNothing);
  });

  testWidgets('Refer & share fits a small phone in Bangla, with larger text and any number of friends', (tester) async {
    await tester.runAsync(realFonts);
    phone(tester, width: 320, height: 3200);
    tester.platformDispatcher.textScaleFactorTestValue = 1.3;
    addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
    // A stop each, two rows of them, then a bar; an overflow fails the test.
    for (final (needed, stops) in const [(1, 1), (15, 15), (40, 0)]) {
      await tester.pumpWidget(const SizedBox.shrink());
      await open(tester, const ReferScreen(), ReferralApi()..summary = referralOf(needed: needed, count: 0, pending: 1, available: 12, maxDiscount: 90, canClaim: true), lang: Lang.bn);
      expect(find.text('১২টি'), findsOneWidget);
      expect(find.text(toBnDigits('0/$needed আর $needed জন')), findsOneWidget);
      expect(find.byType(AspectRatio), findsNWidgets(stops));
    }
  });

  testWidgets("a friend's code is added before the first order, however it is typed", (tester) async {
    phone(tester);
    final api = ReferralApi()..summary = referralOf(count: 0, pending: 0, canClaim: true);
    await open(tester, const ReferScreen(), api);
    await tester.enterText(find.byType(TextField), 'K7');
    await tester.tap(find.text('Add'));
    await tester.pumpAndSettle();
    expect(find.text("That referral code isn't right. Correct it, or leave the box empty."), findsOneWidget);
    await tester.enterText(find.byType(TextField), 'https://kingfisherbd24.com/r/k7m2qp');
    await tester.tap(find.text('Add'));
    await tester.pumpAndSettle();
    expect(api.claimed, ['K7M2QP']);
    expect([find.text('Code added.').evaluate().length, find.byType(TextField).evaluate().length], [1, 0]);
  });

  testWidgets('with the program off, Refer & share shows only what was already earned', (tester) async {
    phone(tester);
    await open(tester, const ReferScreen(), ReferralApi()..summary = referralOf(enabled: false, available: 1));
    expect(find.textContaining('The referral offer is off right now.'), findsOneWidget);
    expect([find.text('K7M2QP').evaluate().length, find.text('Your free deliveries').evaluate().length], [0, 1]);
  });

  testWidgets('sign-up takes a friend\'s code while the program is on, and says whose it is', (tester) async {
    phone(tester);
    final api = ReferralApi();
    const label = 'Referral code (if you have one)';
    await open(tester, const AuthScreen(signup: true), api, prices: catalog());
    expect(find.text(label), findsNothing);
    await tester.pumpWidget(const SizedBox.shrink());
    await open(tester, const AuthScreen(signup: true), api);
    final code = find.descendant(of: find.widgetWithText(LabeledField, label), matching: find.byType(TextField));
    Future<void> type(String value) async {
      await tester.enterText(code, value);
      await tester.pump(const Duration(milliseconds: 400));
      await tester.pumpAndSettle();
    }

    await tester.enterText(find.byType(TextField).at(0), 'Rahim');
    await tester.enterText(find.byType(TextField).at(1), '01712345678');
    await tester.enterText(find.byType(TextField).at(2), 'Mirpur 10, Dhaka');
    await type('ZZZZZZ');
    expect(find.text("This code isn't anyone's. Please check it."), findsOneWidget);
    await type('K7');
    await tester.tap(find.widgetWithText(FilledButton, 'Sign up'));
    await tester.pumpAndSettle();
    expect(find.text("That referral code isn't right. Correct it, or leave the box empty."), findsOneWidget);
    expect(api.signups, isEmpty);
    await type('k7m-2qp');
    expect(find.text('✓ Invited by Karim'), findsOneWidget);
    await tester.tap(find.widgetWithText(FilledButton, 'Sign up'));
    await tester.pumpAndSettle();
    await type('');
    await tester.tap(find.widgetWithText(FilledButton, 'Sign up'));
    await tester.pumpAndSettle();
    expect(api.signups, ['K7M2QP', null]);
    // A code that came with the link, or from the login screen, is already in the box.
    await tester.pumpWidget(const SizedBox.shrink());
    await open(tester, const AuthScreen(signup: true, referralCode: 'k7m-2qp'), api);
    await tester.pump(const Duration(milliseconds: 400));
    await tester.pumpAndSettle();
    expect(tester.widget<TextField>(code).controller?.text, 'K7M2QP');
    expect(find.text('✓ Invited by Karim'), findsOneWidget);
  });

  testWidgets('the delivery hours run past in a loop, and a tap holds them still', (tester) async {
    phone(tester);
    const words = 'Fresh market delivery hours: 8:00 AM to 10:00 AM and 6:00 PM to 9:00 PM.';
    await tester.pumpWidget(app(const Scaffold(body: RunningNote(text: words))));
    await tester.pump();
    double left() => tester.getTopLeft(find.text(words).first).dx;
    final start = left();
    await tester.pump(const Duration(seconds: 2));
    final moved = left();
    expect(moved, lessThan(start));
    await tester.tap(find.byType(RunningNote));
    await tester.pump(const Duration(seconds: 2));
    expect(left(), moved);
    await tester.tap(find.byType(RunningNote));
    await tester.pump();
    await tester.pump(const Duration(seconds: 1));
    expect(left(), lessThan(moved));
  });

  testWidgets('a free delivery comes off the bazar bill, and one used meanwhile is said with the new bill', (tester) async {
    phone(tester);
    final api = BazarApi()
      ..summary = referralOf(available: 1, maxDiscount: 90)
      ..refusal = 'free_delivery.unavailable';
    await open(tester, const Scaffold(body: BazarScreen()), api);
    await tester.tap(find.text('Fresh market - Retail'));
    await tester.pumpAndSettle();
    expect([find.text('80 Free').evaluate().length, find.text('Tk 150 + goods').evaluate().length, find.text('Your free delivery saves Tk 80').evaluate().length], [1, 1, 1]);
    // ইমার্জেন্সি costs 200, of which one waives 90 at most.
    await tester.tap(find.text('Emergency'));
    await tester.pumpAndSettle();
    expect([find.text('200 110').evaluate().length, find.text('Tk 260 + goods').evaluate().length], [1, 1]);

    final container = ProviderScope.containerOf(tester.element(find.byType(BazarScreen)));
    container.read(bazarDraftProvider.notifier).set(container.read(bazarDraftProvider).copyWith(rows: [{'name': 'Potatoes', 'quantity': '1 kg'}]));
    await tester.pumpAndSettle();
    api.summary = referralOf();
    await tester.tap(find.text('Send order'));
    await tester.pumpAndSettle();
    expect(api.free, [true]);
    expect(find.text('Your free delivery is no longer available. Check the new bill, then order again.'), findsOneWidget);
    expect([find.text('Tk 350 + goods').evaluate().length, find.textContaining('Your free delivery saves').evaluate().length], [1, 0]);
    await tester.tap(find.text('Send order'));
    await tester.pumpAndSettle();
    expect(api.free, [true, false]);
  });

  testWidgets('a free delivery comes off the LPG total sent and the parcel charge', (tester) async {
    phone(tester);
    final api = LpgApi()..summary = referralOf(available: 1);
    await open(tester, const Scaffold(body: LpgScreen()), api);
    await tester.tap(find.text('0 pcs').first);
    await tester.pumpAndSettle();
    await tester.tap(find.widgetWithText(ListTile, '1 pcs'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Emergency'));
    await tester.pumpAndSettle();
    expect(find.text('200 Free'), findsOneWidget);
    await tester.tap(find.text('Confirm order'));
    await tester.pumpAndSettle();
    expect([api.totals, api.free], [[350], true]);

    await tester.pumpWidget(const SizedBox.shrink());
    await open(tester, const Scaffold(body: ParcelScreen()), api);
    expect([find.text('Tk 60 Free').evaluate().length, find.text('Your free delivery saves Tk 60').evaluate().length], [1, 1]);
  });

  testWidgets('an order shows the charge its free delivery waived', (tester) async {
    phone(tester);
    // What the API sends: the fee paid (0) and the amount waived (80).
    final order = OrderDetail.fromJson({
      'id': 'ord_2', 'code': 'PA-1043', 'service': 'parcel', 'status': 'PENDING', 'summary': 'Books', 'total': 0,
      'scheduledDate': '2026-10-28', 'scheduledTime': '10:00', 'createdAt': '2026-10-27T08:05:00.000Z', 'contactMobile': '01712345678',
      'itemsTotal': 0, 'serviceFee': 0, 'deliveryFee': 0, 'deliveryDiscount': 80,
      'items': <Object>[],
      'events': [{'id': 'e1', 'to': 'PENDING', 'createdAt': '2026-10-27T08:05:00.000Z'}],
      'canCancel': true, 'canConfirm': false, 'quoteVersion': 0,
    });
    await open(tester, const OrderDetailScreen(id: 'ord_2'), FakeApi(order));
    expect([find.text('80 Free').evaluate().length, find.text('Tk 0').evaluate().length, find.text('Your free delivery saves Tk 80').evaluate().length], [1, 1, 1]);
  });

  testWidgets('Home invites to refer, or says a free delivery is waiting; nothing while the program is off', (tester) async {
    for (final (summary, title) in [
      (referralOf(), 'Bring 10 friends, get 2 free deliveries'),
      (referralOf(available: 2), 'You have 2 free deliveries'),
      (referralOf(enabled: false), null),
    ]) {
      await tester.pumpWidget(const SizedBox.shrink());
      await open(tester, const Scaffold(body: Column(children: [InviteCard()])), ReferralApi()..summary = summary);
      expect(find.byIcon(LucideIcons.gift), title == null ? findsNothing : findsOneWidget);
      if (title != null) expect(find.text(title), findsOneWidget);
    }
  });
}
