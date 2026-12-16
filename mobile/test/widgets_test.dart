// The screens' rules that matter most, with the API replaced by a fake.
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:kingfisher/core/api.dart';
import 'package:kingfisher/core/data.dart';
import 'package:kingfisher/core/domain.dart';
import 'package:kingfisher/core/i18n.dart';
import 'package:kingfisher/core/models.dart';
import 'package:kingfisher/core/notifications.dart';
import 'package:kingfisher/core/session.dart';
import 'package:kingfisher/core/validation.dart';
import 'package:kingfisher/features/auth/auth_screens.dart';
import 'package:kingfisher/features/home/category_screen.dart';
import 'package:kingfisher/features/orders/order_detail_screen.dart';
import 'package:kingfisher/features/services/drafts.dart';
import 'package:kingfisher/ui/forms.dart';
import 'package:kingfisher/ui/page.dart';
import 'package:kingfisher/ui/theme.dart';
import 'package:material_ui/material_ui.dart';

Catalog catalog({bool passwordOn = false}) => Catalog.fromJson({
  'pricing': {
    'bazarShoppingFee': 150,
    'bazarDeliveryFee': 80,
    'medicineDeliveryFee': 60,
    'parcelDeliveryFee': 60,
    'wagePerLabourer': 150,
    'loadingRatePerFloor': 50,
    'unloadingRatePerFloor': 20,
  },
  'vehicles': [
    {'id': 'v1', 'slug': 'pickup', 'name': {'bn': 'পিকআপ', 'en': 'Pickup'}, 'rate': 1200},
  ],
  'support': {'phone': '+8801700000000', 'whatsapp': 'https://wa.me/8801700000000'},
  'deliveryHours': {'bazar': [], 'shifting': [], 'medicine': [], 'parcel': []},
  'customerAuth': {'password': passwordOn},
  'deliveryOptions': {
    'bazar': [
      {'id': 'normal', 'service': 'bazar', 'name': {'bn': 'নরমাল', 'en': 'Normal'}, 'fee': 80, 'asap': false, 'isActive': true, 'sortOrder': 0},
      {'id': 'emergency', 'service': 'bazar', 'name': {'bn': 'ইমার্জেন্সি', 'en': 'Emergency'}, 'fee': 200, 'asap': true, 'isActive': true, 'sortOrder': 1},
    ],
    'medicine': [],
  },
});

class FakeApi extends Api {
  FakeApi(this.detail) : super(TokenStore(), onSessionEnded: (_) {}, onCustomer: (_) {});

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

/// A Home category's page: মাছ with two fish, without pictures (no network in a test).
class CategoryApi extends Api {
  CategoryApi() : super(TokenStore(), onSessionEnded: (_) {}, onCustomer: (_) {});

  @override
  Future<CategoryProducts> categoryProducts(String id) async => CategoryProducts.fromJson({
    'category': {'id': id, 'name': {'bn': 'মাছ', 'en': 'Fish'}, 'tone': 'blue', 'addsItem': true, 'imageUrl': null, 'productCount': 2},
    'products': [
      {'id': 'p1', 'service': 'bazar', 'name': {'bn': 'রুই', 'en': 'Rohu'}, 'quantity': '1 kg', 'variety': 'Local', 'imageUrl': null},
      {'id': 'p2', 'service': 'bazar', 'name': {'bn': 'ইলিশ', 'en': 'Hilsa'}, 'quantity': '1 kg', 'variety': null, 'imageUrl': null},
    ],
  });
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
      ),
    );
    expect(find.byType(DeliveryOptionPicker), findsNothing);
    expect(find.text('Delivery type'), findsNothing);
    expect(find.byType(ScheduleField), findsOneWidget);
  });

  testWidgets('"Add more" appears only once the last row has its required boxes', (tester) async {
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
    expect(find.text('Add more'), findsNothing);
    await tester.enterText(find.byType(TextField).at(0), 'Rice');
    await tester.pump();
    expect(find.text('Add more'), findsNothing);
    await tester.enterText(find.byType(TextField).at(1), '1 kg');
    await tester.pump();
    expect(find.text('Add more'), findsOneWidget);
    await tester.tap(find.text('Add more'));
    await tester.pump();
    expect(rows.length, 2);
    expect(find.text('Add more'), findsNothing);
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
    expect(container.read(bazarDraftProvider).rows, [
      {'name': 'Rohu', 'quantity': '1 kg', 'variety': 'Local'},
    ]);
    expect(find.text('On the list'), findsOneWidget);
    expect(find.text('Go to the bazar list (1)'), findsOneWidget);

    await tester.tap(find.text('On the list'));
    await tester.pump();
    expect(container.read(bazarDraftProvider).rows, [<String, String>{}]);
    expect(find.text('On the list'), findsNothing);
    expect(find.text('Go to the bazar list (0)'), findsOneWidget);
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
}
