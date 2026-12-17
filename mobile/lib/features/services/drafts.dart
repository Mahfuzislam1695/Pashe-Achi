import 'package:flutter_riverpod/flutter_riverpod.dart';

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

class BazarDraft {
  const BazarDraft({this.place, this.mobile = '', this.deliveryOptionId, this.schedule = const Schedule(), this.rows = const [{}]});

  final Place? place;
  final String mobile;

  /// The delivery type chosen; null (or one no longer offered) is the default type.
  final String? deliveryOptionId;
  final Schedule schedule;
  final Rows rows;

  BazarDraft copyWith({Place? place, String? mobile, String? deliveryOptionId, Schedule? schedule, Rows? rows}) => BazarDraft(
    place: place ?? this.place,
    mobile: mobile ?? this.mobile,
    deliveryOptionId: deliveryOptionId ?? this.deliveryOptionId,
    schedule: schedule ?? this.schedule,
    rows: rows ?? this.rows,
  );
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

final bazarDraftProvider = NotifierProvider<DraftController<BazarDraft>, BazarDraft>(
  () => DraftController((c) => BazarDraft(place: c?.location, mobile: c?.mobile ?? '')),
);

/// Puts an item (a Home category or search) on the bazar list as a new row, after the filled ones
/// (the website's useAddToBazar).
void addBazarItem(WidgetRef ref, String name) => addBazarRow(ref, {'name': name});

/// Puts a row on the bazar list after the filled ones: a product with its usual quantity and variety.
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

final parcelDraftProvider = NotifierProvider<DraftController<ParcelDraft>, ParcelDraft>(
  () => DraftController((c) => ParcelDraft(pickup: c?.location)),
);
