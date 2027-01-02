import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/i18n.dart';
import '../../core/lpg.dart';
import '../../core/models.dart';
import '../../core/product_rows.dart';
import '../../core/session.dart';
import '../../core/validation.dart';

/// A half-filled form that survives switching services (the website's lib/drafts.tsx). It starts
/// from the customer's location and mobile, and resets when a different customer signs in.
class DraftController<T> extends Notifier<T> {
  DraftController(this._initial);

  final T Function(Customer? customer) _initial;

  @override
  T build() {
    ref.watch(customerIdProvider);
    return _initial(ref.read(customerProvider));
  }

  void set(T value) => state = value;

  /// After an order is sent: a fresh form (each draft decides what it keeps).
  T fresh() => _initial(ref.read(customerProvider));
}

typedef Rows = List<Map<String, String>>;

/// The bazar form's draft. It has two lists (owner's request: পাইকারি and খুচরা are apart): [rows] is the
/// one for the kind chosen and [otherRows] the other kind's, which waits until the customer switches.
class BazarDraft {
  const BazarDraft({
    this.wholesale,
    this.placeName = '',
    this.place,
    this.mobile = '',
    this.deliveryOptionId,
    this.schedule = const Schedule(),
    this.rows = const [{}],
    this.otherRows = const [{}],
  });

  /// পাইকারি (true) or খুচরা (false); null until the customer chooses.
  final bool? wholesale;

  /// A পাইকারি list: its own prices, 10 kg at least, and a [placeName].
  bool get isWholesale => wholesale ?? false;

  /// The shop, organisation or house a পাইকারি order is for.
  final String placeName;
  final Place? place;
  final String mobile;

  /// The delivery type chosen; null (or one no longer offered) is the default type.
  final String? deliveryOptionId;
  final Schedule schedule;
  final Rows rows;
  final Rows otherRows;

  /// Changing [wholesale] brings out that kind's list; what was added before the first choice goes with
  /// it. [rows] and [otherRows] are then the new kind's and the other's.
  BazarDraft copyWith({bool? wholesale, String? placeName, Place? place, String? mobile, String? deliveryOptionId, Schedule? schedule, Rows? rows, Rows? otherRows}) {
    final switched = wholesale != null && this.wholesale != null && wholesale != this.wholesale;
    return BazarDraft(
      wholesale: wholesale ?? this.wholesale,
      placeName: placeName ?? this.placeName,
      place: place ?? this.place,
      mobile: mobile ?? this.mobile,
      deliveryOptionId: deliveryOptionId ?? this.deliveryOptionId,
      schedule: schedule ?? this.schedule,
      rows: rows ?? (switched ? this.otherRows : this.rows),
      otherRows: otherRows ?? (switched ? this.rows : this.otherRows),
    );
  }
}

class ShiftingDraft {
  const ShiftingDraft({this.loading, this.unloading, this.schedule = const Schedule(), this.vehicleId, this.labourers = 1, this.loadingFloor = 1, this.unloadingFloor = 1});

  final Place? loading;
  final Place? unloading;
  final Schedule schedule;
  final String? vehicleId;
  final int labourers;
  final int loadingFloor;
  final int unloadingFloor;

  ShiftingDraft copyWith({Place? loading, Place? unloading, Schedule? schedule, String? vehicleId, int? labourers, int? loadingFloor, int? unloadingFloor}) => ShiftingDraft(
    loading: loading ?? this.loading,
    unloading: unloading ?? this.unloading,
    schedule: schedule ?? this.schedule,
    vehicleId: vehicleId ?? this.vehicleId,
    labourers: labourers ?? this.labourers,
    loadingFloor: loadingFloor ?? this.loadingFloor,
    unloadingFloor: unloadingFloor ?? this.unloadingFloor,
  );
}

class MedicineDraft {
  const MedicineDraft({this.place, this.mobile = '', this.deliveryOptionId, this.schedule = const Schedule(), this.prescription, this.rows = const [{}]});

  final Place? place;
  final String mobile;

  /// The delivery type chosen; null (or one no longer offered) is the default type.
  final String? deliveryOptionId;
  final Schedule schedule;
  final UploadInfo? prescription;
  final Rows rows;

  MedicineDraft copyWith({
    Place? place,
    String? mobile,
    String? deliveryOptionId,
    Schedule? schedule,
    UploadInfo? prescription,
    bool clearPrescription = false,
    Rows? rows,
  }) => MedicineDraft(
    place: place ?? this.place,
    mobile: mobile ?? this.mobile,
    deliveryOptionId: deliveryOptionId ?? this.deliveryOptionId,
    schedule: schedule ?? this.schedule,
    prescription: clearPrescription ? null : (prescription ?? this.prescription),
    rows: rows ?? this.rows,
  );
}

class ParcelDraft {
  const ParcelDraft({this.product = '', this.weight = '', this.pickup, this.dropoff, this.receiverMobile = '', this.schedule = const Schedule()});

  final String product;
  final String weight;
  final Place? pickup;
  final Place? dropoff;
  final String receiverMobile;
  final Schedule schedule;

  ParcelDraft copyWith({String? product, String? weight, Place? pickup, Place? dropoff, String? receiverMobile, Schedule? schedule}) => ParcelDraft(
    product: product ?? this.product,
    weight: weight ?? this.weight,
    pickup: pickup ?? this.pickup,
    dropoff: dropoff ?? this.dropoff,
    receiverMobile: receiverMobile ?? this.receiverMobile,
    schedule: schedule ?? this.schedule,
  );
}

/// A gas row of the LPG form, or the new-cylinder one: the choice's key (LpgChoice.key; '' before anything is chosen) and how many.
typedef GasRow = ({String choice, int count});

/// An accessory's row: the size chosen (null is the first one) and how many (0: not needed).
typedef AccessoryRow = ({String? choice, int count});

class LpgDraft {
  const LpgDraft({
    this.place,
    this.mobile = '',
    this.deliveryOptionId,
    this.schedule = const Schedule(),
    // The sketch's first two gas rows.
    this.gas = const [(choice: '', count: 1), (choice: '', count: 1)],
    this.cylinder = const (choice: '', count: 0),
    this.accessories = const {},
  });

  final Place? place;
  final String mobile;

  /// The delivery type chosen; null (or one no longer offered) is the default type.
  final String? deliveryOptionId;
  final Schedule schedule;
  final List<GasRow> gas;

  /// The sketch's fourth row, নতুন সিলিন্ডার: a company and size, at its own price.
  final GasRow cylinder;

  /// By product id.
  final Map<String, AccessoryRow> accessories;

  LpgDraft copyWith({Place? place, String? mobile, String? deliveryOptionId, Schedule? schedule, List<GasRow>? gas, GasRow? cylinder, Map<String, AccessoryRow>? accessories}) => LpgDraft(
    place: place ?? this.place,
    mobile: mobile ?? this.mobile,
    deliveryOptionId: deliveryOptionId ?? this.deliveryOptionId,
    schedule: schedule ?? this.schedule,
    gas: gas ?? this.gas,
    cylinder: cylinder ?? this.cylinder,
    accessories: accessories ?? this.accessories,
  );
}

/// One thing LPG sells: a product in one size, at its exact price. A gas is a refill, or with
/// [newCylinder] a new cylinder full of it.
class LpgChoice {
  const LpgChoice({required this.productId, required this.name, this.variety, required this.unitPrice, this.newCylinder = false, this.keywords});

  final String productId;
  final Bilingual name;

  /// The size ("12 kg"); null for a product without sizes.
  final String? variety;
  final int unitPrice;
  final bool newCylinder;
  final String? keywords;

  /// What the search reads (core/lpg.dart).
  LpgSearchable get searchable => (names: [name.bn, name.en], keywords: keywords, size: variety);

  String get key => '$productId|${variety ?? ''}';

  /// Worded as on the owner's sketch: "আই গ্যাস = 12 kg".
  String label(L10n l) => variety == null ? l.text(name) : '${l.text(name)} = $variety';

  /// [label] for a narrow box: a size never breaks over two lines ("12" / "kg").
  String boxLabel(L10n l) => variety == null ? l.text(name) : '${l.text(name)} = ${variety!.replaceAll(' ', '\u00A0')}';
}

/// A line of the LPG order: what is chosen and how many.
typedef LpgPick = ({LpgChoice choice, int count});

/// What the LPG form sells now, and the lines the customer chose from it, at today's prices (the
/// website's useLpgChoices). A choice staff took away counts as nothing.
class LpgForm {
  LpgForm._({required this.gas, required this.cylinders, required this.cylinder, required this.cylinderCount, required this.accessories, required this.rows, required this.picks});

  factory LpgForm.of(LpgProducts products, LpgDraft draft) {
    List<LpgChoice> choicesOf(Product product) => [
      for (final size in product.variants)
        if ((size.price ?? 0) > 0) LpgChoice(productId: product.id, name: product.name, variety: size.variety, unitPrice: size.price!, keywords: product.keywords),
    ];
    final gas = [for (final product in products.gas) ...choicesOf(product)];
    final cylinders = [
      for (final product in products.gas)
        for (final size in product.variants)
          if ((size.cylinderPrice ?? 0) > 0)
            LpgChoice(productId: product.id, name: product.name, variety: size.variety, unitPrice: size.cylinderPrice!, newCylinder: true, keywords: product.keywords),
    ];
    final cylinder = cylinders.where((choice) => choice.key == draft.cylinder.choice).firstOrNull;
    final accessories = [
      for (final product in products.accessories)
        if (choicesOf(product) case final choices when choices.isNotEmpty)
          (
            choices: choices,
            chosen: choices.where((choice) => choice.key == draft.accessories[product.id]?.choice).firstOrNull ?? choices.first,
            count: draft.accessories[product.id]?.count ?? 0,
          ),
    ];
    // Never more gas rows than there are gases to choose. When staff took some away, the rows without
    // a gas go first, so a line of the bill is always on the screen.
    bool known(GasRow row) => gas.any((choice) => choice.key == row.choice);
    final rows = draft.gas.length > gas.length ? [...draft.gas.where(known), ...draft.gas.where((row) => !known(row))].take(gas.length).toList() : draft.gas;
    return LpgForm._(
      gas: gas,
      cylinders: cylinders,
      cylinder: cylinder,
      cylinderCount: draft.cylinder.count,
      accessories: accessories,
      rows: rows,
      picks: [
        for (final row in rows)
          for (final choice in gas.where((choice) => choice.key == row.choice).take(1)) (choice: choice, count: row.count),
        if (cylinder != null && draft.cylinder.count > 0) (choice: cylinder, count: draft.cylinder.count),
        for (final accessory in accessories)
          if (accessory.count > 0) (choice: accessory.chosen, count: accessory.count),
      ],
    );
  }

  /// The gas rows' choices: every company in every size.
  final List<LpgChoice> gas;

  /// The new-cylinder row's: every size that is sold as one, the one chosen (null before that) and how many.
  final List<LpgChoice> cylinders;
  final LpgChoice? cylinder;
  final int cylinderCount;

  /// One fixed row each: its sizes, the one chosen, and how many.
  final List<({List<LpgChoice> choices, LpgChoice chosen, int count})> accessories;

  /// The draft's gas rows to show.
  final List<GasRow> rows;
  final List<LpgPick> picks;

  bool get isEmpty => gas.isEmpty && accessories.isEmpty;

  /// The gas a row has chosen; null before that, or once staff took it away.
  LpgChoice? chosenIn(GasRow row) => gas.where((choice) => choice.key == row.choice).firstOrNull;
}

final bazarDraftProvider = NotifierProvider<DraftController<BazarDraft>, BazarDraft>(
  () => DraftController((c) => BazarDraft(place: c?.location, mobile: c?.mobile ?? '')),
);

/// Puts an item (a Home category or search) on the bazar list as a new row, after the filled ones
/// (the website's useAddToBazar).
void addBazarItem(WidgetRef ref, String name) => addBazarRow(ref, {'name': name});

/// Puts a row on the bazar list in use, after the filled ones: a product with its usual quantity and variety.
void addBazarRow(WidgetRef ref, Map<String, String> row) {
  final draft = ref.read(bazarDraftProvider);
  ref.read(bazarDraftProvider.notifier).set(draft.copyWith(rows: [...draft.rows.where(isRowStarted), row]));
}

/// The row a product becomes on the bazar list, named in the app's language, with its usual quantity,
/// the [variety] the customer chose (a category card, a suggestion line; '' for the plain row) or else
/// the first, and what its price needs (core/product_rows.dart: the দর box shows it, and the order
/// line starts from it).
Map<String, String> productRow(Product product, String name, {String? variety}) {
  final chosen = variety ?? product.variety ?? '';
  return {
    'name': name,
    ...productRowKeys(product),
    'quantity': ?product.quantity,
    if (chosen.isNotEmpty) 'variety': chosen,
  };
}

/// The variety of the bazar list's row with this name ('' for none); null when it isn't on the list.
String? bazarVariety(BazarDraft draft, String name) {
  for (final row in draft.rows) {
    if ((row['name'] ?? '').trim() == name.trim()) return row['variety'] ?? '';
  }
  return null;
}

/// The rows with this name given [variety] (a category card's choice); the others as they were.
Rows withVariety(Rows rows, String name, String variety) => [
  for (final row in rows) (row['name'] ?? '').trim() == name.trim() ? {...row, 'variety': variety} : row,
];

/// Changes the variety of the bazar list's rows with this name, never adding one.
void setBazarVariety(WidgetRef ref, String name, String variety) {
  final draft = ref.read(bazarDraftProvider);
  ref.read(bazarDraftProvider.notifier).set(draft.copyWith(rows: withVariety(draft.rows, name, variety)));
}

/// Takes every row with this name off the bazar list (a category page's second tap).
void removeBazarItem(WidgetRef ref, String name) {
  final draft = ref.read(bazarDraftProvider);
  final rows = draft.rows.where((row) => (row['name'] ?? '').trim() != name.trim()).toList();
  ref.read(bazarDraftProvider.notifier).set(draft.copyWith(rows: rows.isEmpty ? [{}] : rows));
}

/// The names on the bazar list, for a category page's "on the list" marks and count.
Set<String> bazarNames(BazarDraft draft) => {
  for (final row in draft.rows)
    if ((row['name'] ?? '').trim().isNotEmpty) row['name']!.trim(),
};

final shiftingDraftProvider = NotifierProvider<DraftController<ShiftingDraft>, ShiftingDraft>(
  () => DraftController((c) => ShiftingDraft(loading: c?.location)),
);

final medicineDraftProvider = NotifierProvider<DraftController<MedicineDraft>, MedicineDraft>(
  () => DraftController((c) => MedicineDraft(place: c?.location, mobile: c?.mobile ?? '')),
);

final lpgDraftProvider = NotifierProvider<DraftController<LpgDraft>, LpgDraft>(
  () => DraftController((c) => LpgDraft(place: c?.location, mobile: c?.mobile ?? '')),
);

final parcelDraftProvider = NotifierProvider<DraftController<ParcelDraft>, ParcelDraft>(
  () => DraftController((c) => ParcelDraft(pickup: c?.location)),
);
