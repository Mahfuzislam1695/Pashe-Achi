// Services, order statuses and their labels (ports of src/shared/enums.ts and labels.ts).
import 'i18n.dart';

enum ServiceId {
  bazar,
  shifting,
  medicine,
  parcel,
  lpg;

  static ServiceId? tryParse(Object? value) => ServiceId.values.where((s) => s.name == value).firstOrNull;

  Bilingual get label => switch (this) {
    ServiceId.bazar => const Bilingual('কাঁচা বাজার', 'Fresh market'),
    ServiceId.shifting => const Bilingual('বাসা বদল', 'House shifting'),
    ServiceId.medicine => const Bilingual('জরুরী ঔষুধ', 'Emergency medicine'),
    ServiceId.parcel => const Bilingual('পণ্য আদান প্রদান', 'Parcel delivery'),
    ServiceId.lpg => const Bilingual('LPG', 'LPG'),
  };

  /// The bottom nav's short name (src/shared/labels.ts SERVICE_NAV_LABELS).
  Bilingual get navLabel => switch (this) {
    ServiceId.bazar => const Bilingual('কাঁচা বাজার', 'Bazar'),
    ServiceId.shifting => const Bilingual('বাসা-বদল', 'Shifting'),
    ServiceId.medicine => const Bilingual('মেডিসিন', 'Medicine'),
    ServiceId.parcel => const Bilingual('পার্সেল', 'Parcel'),
    ServiceId.lpg => const Bilingual('LPG', 'LPG'),
  };

  /// Other words Home's search finds the service by (SERVICE_KEYWORDS).
  List<Bilingual> get keywords => switch (this) {
    ServiceId.lpg => const [Bilingual('এলপিজি', 'gas'), Bilingual('গ্যাস', 'cylinder'), Bilingual('সিলিন্ডার', 'regulator'), Bilingual('রেগুলেটর', 'refill')],
    _ => const [],
  };

  /// Bazar, medicine and LPG: the lists with delivery types and products staff set up (LIST_SERVICES).
  bool get isList => this == ServiceId.bazar || this == ServiceId.medicine || this == ServiceId.lpg;

  /// Bazar, medicine and shifting are priced by staff on each order (a quote the customer confirms).
  /// Parcel and LPG have their exact price when the order is placed (QUOTED_SERVICES).
  bool get isQuoted => this != ServiceId.parcel && this != ServiceId.lpg;
}

/// An LPG line that is a new cylinder, not a refill of the customer's own; its price includes the gas (NEW_CYLINDER_LABEL).
const newCylinderLabel = Bilingual('নতুন সিলিন্ডার + গ্যাস', 'New cylinder + gas');

/// কাঁচা বাজার's two ways to buy (src/shared/labels.ts BAZAR_TYPE_LABELS).
Bilingual bazarTypeLabel({required bool wholesale}) => wholesale ? const Bilingual('পাইকারি', 'Wholesale') : const Bilingual('খুচরা', 'Retail');

/// A bazar name with its kind, "কাঁচা বাজার - পাইকারি": an order's service, and Home's two bazar sections (withBazarType).
Bilingual withBazarType(Bilingual label, {required bool wholesale}) {
  final type = bazarTypeLabel(wholesale: wholesale);
  return Bilingual('${label.bn} - ${type.bn}', '${label.en} - ${type.en}');
}

/// An order's service, with পাইকারি or খুচরা for a bazar one: "কাঁচা বাজার - পাইকারি" (orderServiceLabel).
Bilingual orderServiceLabel(ServiceId service, {bool wholesale = false}) =>
    service == ServiceId.bazar ? withBazarType(service.label, wholesale: wholesale) : service.label;

enum OrderStatus {
  pending('PENDING', Bilingual('অপেক্ষমাণ', 'Pending')),
  quoted('QUOTED', Bilingual('দাম জানানো হয়েছে', 'Price sent')),
  booked('BOOKED', Bilingual('বুক করা হয়েছে', 'Booked')),
  inProgress('IN_PROGRESS', Bilingual('চলমান', 'In progress')),
  completed('COMPLETED', Bilingual('সম্পন্ন', 'Completed')),
  cancelled('CANCELLED', Bilingual('বাতিল', 'Cancelled'));

  const OrderStatus(this.api, this.label);

  final String api;
  final Bilingual label;

  static OrderStatus parse(Object? value) => OrderStatus.values.firstWhere((s) => s.api == value, orElse: () => OrderStatus.pending);
}

/// A bazar, medicine or shifting order still waiting for staff to price it.
bool isAwaitingPrice(ServiceId service, OrderStatus status) => service.isQuoted && status == OrderStatus.pending;
