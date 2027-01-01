// The API's response shapes (src/shared/types.ts), parsed by hand.
import 'domain.dart';
import 'i18n.dart';

typedef Json = Map<String, dynamic>;

int _int(Object? value) => value is num ? value.round() : int.tryParse('$value') ?? 0;
int? _intOrNull(Object? value) => value == null ? null : _int(value);
String _str(Object? value) => value == null ? '' : '$value';
String? _strOrNull(Object? value) => value == null || '$value'.isEmpty ? null : '$value';
List<Json> _list(Object? value) => [for (final item in (value as List?) ?? const []) item as Json];

class GeoPoint {
  const GeoPoint(this.lat, this.lng);

  static GeoPoint? tryParse(Object? json) {
    if (json is! Map) return null;
    final lat = json['lat'], lng = json['lng'];
    return lat is num && lng is num ? GeoPoint(lat.toDouble(), lng.toDouble()) : null;
  }

  final double lat;
  final double lng;

  Json toJson() => {'lat': lat, 'lng': lng};

  /// Google Maps for this pin (src/shared/geo.ts mapLink).
  Uri get mapLink => Uri.parse('https://www.google.com/maps/search/?api=1&query=$lat,$lng');

  @override
  bool operator ==(Object other) => other is GeoPoint && other.lat == lat && other.lng == lng;

  @override
  int get hashCode => Object.hash(lat, lng);
}

/// Dhaka, where a map opens when there is no pin yet (src/shared/geo.ts DHAKA_CENTER).
const dhakaCenter = GeoPoint(23.8103, 90.4125);

/// An address: the text the customer typed, the house/flat/road they added, and an optional map pin
/// (null without one, as on the website). The value of every address box, and the customer's one
/// location.
class Place {
  const Place({required this.address, this.details = '', this.pin});

  /// The customer's location as the API sends it (`lat`/`lng` are null without a pin); null when
  /// there is no address.
  static Place? tryParse(Object? json) {
    if (json is! Map) return null;
    final address = _str(json['address']);
    if (address.trim().isEmpty) return null;
    return Place(address: address, details: _str(json['details']), pin: GeoPoint.tryParse(json));
  }

  final String address;
  final String details;
  final GeoPoint? pin;

  /// "details, address" (src/shared/geo.ts joinAddress).
  String get text => details.trim().isEmpty ? address : '${details.trim()}, $address';

  Json toJson() => {'address': address, if (details.trim().isNotEmpty) 'details': details.trim(), ...?pin?.toJson()};
}

class Customer {
  const Customer({required this.id, required this.name, required this.mobile, this.location, required this.points, required this.lang, required this.createdAt});

  factory Customer.fromJson(Json json) => Customer(
    id: _str(json['id']),
    name: _str(json['name']),
    mobile: _str(json['mobile']),
    location: Place.tryParse(json['location']),
    points: _int(json['points']),
    lang: Lang.parse(json['lang']),
    createdAt: _str(json['createdAt']),
  );

  final String id;
  final String name;
  final String mobile;
  final Place? location;
  final int points;
  final Lang lang;
  final String createdAt;
}

class AuthTokens {
  const AuthTokens(this.accessToken, this.refreshToken);

  factory AuthTokens.fromJson(Json json) => AuthTokens(_str(json['accessToken']), _str(json['refreshToken']));

  final String accessToken;
  final String refreshToken;
}

class AuthResult {
  const AuthResult(this.user, this.tokens);

  factory AuthResult.fromJson(Json json) => AuthResult(Customer.fromJson(json['user'] as Json), AuthTokens.fromJson(json['tokens'] as Json));

  final Customer user;
  final AuthTokens tokens;
}

class Pricing {
  const Pricing({
    required this.bazarShoppingFee,
    required this.bazarDeliveryFee,
    required this.medicineDeliveryFee,
    required this.parcelDeliveryFee,
    required this.lpgDeliveryFee,
    required this.wagePerLabourer,
    required this.loadingRatePerFloor,
    required this.unloadingRatePerFloor,
  });

  factory Pricing.fromJson(Json json) => Pricing(
    bazarShoppingFee: _int(json['bazarShoppingFee']),
    bazarDeliveryFee: _int(json['bazarDeliveryFee']),
    medicineDeliveryFee: _int(json['medicineDeliveryFee']),
    parcelDeliveryFee: _int(json['parcelDeliveryFee']),
    lpgDeliveryFee: _int(json['lpgDeliveryFee']),
    wagePerLabourer: _int(json['wagePerLabourer']),
    loadingRatePerFloor: _int(json['loadingRatePerFloor']),
    unloadingRatePerFloor: _int(json['unloadingRatePerFloor']),
  );

  final int bazarShoppingFee;
  final int bazarDeliveryFee;
  final int medicineDeliveryFee;
  final int parcelDeliveryFee;
  final int lpgDeliveryFee;
  final int wagePerLabourer;
  final int loadingRatePerFloor;
  final int unloadingRatePerFloor;
}

class Vehicle {
  const Vehicle({required this.id, required this.name, required this.rate});

  factory Vehicle.fromJson(Json json) => Vehicle(id: _str(json['id']), name: Bilingual.fromJson(json['name']), rate: _int(json['rate']));

  final String id;
  final Bilingual name;

  /// A starting rate ("… টাকা থেকে"); staff price the rent by distance.
  final int rate;
}

/// A delivery type of the bazar, medicine or LPG form (নরমাল, ইমার্জেন্সি, …), made by staff in Catalog
/// (src/shared/types.ts DeliveryOptionDto). The order's delivery charge is the chosen type's.
class DeliveryOption {
  const DeliveryOption({required this.id, required this.name, required this.fee, this.asap = false});

  factory DeliveryOption.fromJson(Json json) => DeliveryOption(id: _str(json['id']), name: Bilingual.fromJson(json['name']), fee: _int(json['fee']), asap: json['asap'] == true);

  final String id;
  final Bilingual name;
  final int fee;

  /// এখনই: delivered as soon as possible, so the form asks for no date or time.
  final bool asap;
}

/// The type a form starts with, and the one an order sent without a type gets: the first that
/// isn't এখনই, else the first (src/shared/delivery-options.ts). Null only for an empty list.
DeliveryOption? defaultDeliveryOption(List<DeliveryOption> options) => options.where((option) => !option.asap).firstOrNull ?? options.firstOrNull;

/// The chosen type while it is still offered, otherwise the default.
DeliveryOption? pickDeliveryOption(List<DeliveryOption> options, String? id) => options.where((option) => option.id == id).firstOrNull ?? defaultDeliveryOption(options);

/// "যত দ্রুত সম্ভব": what an এখনই order shows in place of its time (src/shared ASAP_LABEL).
const asapLabel = Bilingual('যত দ্রুত সম্ভব', 'As soon as possible');

/// A delivery window, HH:mm to HH:mm.
class DeliveryWindow {
  const DeliveryWindow(this.from, this.to);

  final String from;
  final String to;
}

class Catalog {
  const Catalog({
    required this.pricing,
    required this.vehicles,
    required this.supportPhone,
    required this.supportWhatsapp,
    required this.deliveryHours,
    required this.passwordOn,
    this.deliveryOptions = const {},
  });

  factory Catalog.fromJson(Json json) {
    final support = (json['support'] as Json?) ?? const {};
    final hours = (json['deliveryHours'] as Json?) ?? const {};
    final options = (json['deliveryOptions'] as Json?) ?? const {};
    return Catalog(
      pricing: Pricing.fromJson(json['pricing'] as Json),
      vehicles: [for (final v in _list(json['vehicles'])) Vehicle.fromJson(v)],
      supportPhone: _str(support['phone']),
      supportWhatsapp: _str(support['whatsapp']),
      deliveryHours: {
        for (final service in ServiceId.values)
          service: [for (final w in _list(hours[service.name])) DeliveryWindow(_str(w['from']), _str(w['to']))],
      },
      passwordOn: (json['customerAuth'] as Json?)?['password'] == true,
      deliveryOptions: {
        for (final service in ServiceId.values.where((service) => service.isList))
          service: [for (final option in _list(options[service.name])) DeliveryOption.fromJson(option)],
      },
    );
  }

  final Pricing pricing;
  final List<Vehicle> vehicles;
  final String supportPhone;
  final String supportWhatsapp;
  final Map<ServiceId, List<DeliveryWindow>> deliveryHours;

  /// The super admin's switch: when off, the mobile number alone signs up and logs in.
  final bool passwordOn;

  /// The list services' active delivery types, in list order (none from a server before them).
  final Map<ServiceId, List<DeliveryOption>> deliveryOptions;

  List<DeliveryOption> deliveryOptionsOf(ServiceId service) => deliveryOptions[service] ?? const [];
}

/// The delivery type a bazar, medicine or LPG order was placed with (its name then).
class OrderDelivery {
  const OrderDelivery({required this.name, required this.asap});

  final Bilingual name;
  final bool asap;

  static OrderDelivery? tryParse(Object? json) => json is Map ? OrderDelivery(name: Bilingual.fromJson(json['name']), asap: json['asap'] == true) : null;
}

class OrderSummary {
  const OrderSummary({
    required this.id,
    required this.code,
    required this.service,
    required this.status,
    required this.summary,
    required this.total,
    required this.scheduledDate,
    required this.scheduledTime,
    required this.createdAt,
    this.delivery,
    this.wholesale = false,
  });

  factory OrderSummary.fromJson(Json json) => OrderSummary(
    id: _str(json['id']),
    code: _str(json['code']),
    service: ServiceId.tryParse(json['service']) ?? ServiceId.bazar,
    status: OrderStatus.parse(json['status']),
    summary: _str(json['summary']),
    total: _int(json['total']),
    scheduledDate: _str(json['scheduledDate']),
    scheduledTime: _str(json['scheduledTime']),
    createdAt: _str(json['createdAt']),
    delivery: OrderDelivery.tryParse(json['delivery']),
    wholesale: json['wholesale'] == true,
  );

  final String id;
  final String code;
  final ServiceId service;
  final OrderStatus status;
  final String summary;
  final int total;
  final String scheduledDate;
  /// HH:mm; for an এখনই order, the time it was placed (show [asapLabel] instead).
  final String scheduledTime;
  final String createdAt;

  /// Null for shifting, parcel and orders from before delivery types.
  final OrderDelivery? delivery;

  /// A পাইকারি bazar order; false for খুচরা, the other services and a server from before the two.
  final bool wholesale;

  /// The service's name as the order shows it: "কাঁচা বাজার - পাইকারি".
  Bilingual get serviceLabel => orderServiceLabel(service, wholesale: wholesale);
}

class OrderLine {
  const OrderLine({required this.id, required this.name, required this.quantity, this.variety, this.company, this.category, this.price, this.count, this.unitPrice});

  factory OrderLine.fromJson(Json json) => OrderLine(
    id: _str(json['id']),
    name: _str(json['name']),
    quantity: _str(json['quantity']),
    variety: _strOrNull(json['variety']),
    company: _strOrNull(json['company']),
    category: _strOrNull(json['category']),
    price: _intOrNull(json['price']),
    count: _intOrNull(json['count']),
    unitPrice: _intOrNull(json['unitPrice']),
  );

  final String id;
  final String name;
  final String quantity;

  /// Bazar: the variety. LPG: the size ("12 kg").
  final String? variety;
  final String? company;
  final String? category;

  /// Null until staff price it.
  final int? price;

  /// LPG: how many, and the price of one when the order was placed.
  final int? count;
  final int? unitPrice;
}

class ShiftingInfo {
  const ShiftingInfo({
    required this.loadingArea,
    required this.unloadingArea,
    this.loadingPin,
    this.unloadingPin,
    required this.vehicleName,
    this.vehicleRate,
    required this.labourers,
    required this.loadingFloor,
    required this.unloadingFloor,
  });

  factory ShiftingInfo.fromJson(Json json) => ShiftingInfo(
    loadingArea: _str(json['loadingArea']),
    unloadingArea: _str(json['unloadingArea']),
    loadingPin: GeoPoint.tryParse(json['loadingPin']),
    unloadingPin: GeoPoint.tryParse(json['unloadingPin']),
    vehicleName: Bilingual.fromJson(json['vehicleName']),
    vehicleRate: _intOrNull(json['vehicleRate']),
    labourers: _int(json['labourers']),
    loadingFloor: _int(json['loadingFloor']),
    unloadingFloor: _int(json['unloadingFloor']),
  );

  final String loadingArea;
  final String unloadingArea;
  final GeoPoint? loadingPin;
  final GeoPoint? unloadingPin;
  final Bilingual vehicleName;

  /// The rent staff set by distance; null until they send it.
  final int? vehicleRate;
  final int labourers;
  final int loadingFloor;
  final int unloadingFloor;
}

class ParcelInfo {
  const ParcelInfo({required this.product, this.weight, required this.pickupAddress, required this.dropoffAddress, this.pickupPin, this.dropoffPin, required this.receiverMobile});

  factory ParcelInfo.fromJson(Json json) => ParcelInfo(
    product: _str(json['product']),
    weight: _strOrNull(json['weight']),
    pickupAddress: _str(json['pickupAddress']),
    dropoffAddress: _str(json['dropoffAddress']),
    pickupPin: GeoPoint.tryParse(json['pickupPin']),
    dropoffPin: GeoPoint.tryParse(json['dropoffPin']),
    receiverMobile: _str(json['receiverMobile']),
  );

  final String product;
  final String? weight;
  final String pickupAddress;
  final String dropoffAddress;
  final GeoPoint? pickupPin;
  final GeoPoint? dropoffPin;
  final String receiverMobile;
}

class UploadInfo {
  const UploadInfo({required this.id, required this.originalName, required this.mime, required this.size});

  factory UploadInfo.fromJson(Json json) => UploadInfo(id: _str(json['id']), originalName: _str(json['originalName']), mime: _str(json['mime']), size: _int(json['size']));

  final String id;
  final String originalName;
  final String mime;
  final int size;

  bool get isImage => mime.startsWith('image/');
}

class OrderEvent {
  const OrderEvent({required this.id, required this.to, this.note, required this.createdAt});

  factory OrderEvent.fromJson(Json json) =>
      OrderEvent(id: _str(json['id']), to: OrderStatus.parse(json['to']), note: _strOrNull(json['note']), createdAt: _str(json['createdAt']));

  final String id;
  final OrderStatus to;
  final String? note;
  final String createdAt;
}

class OrderDetail extends OrderSummary {
  const OrderDetail({
    required super.id,
    required super.code,
    required super.service,
    required super.status,
    required super.summary,
    required super.total,
    required super.scheduledDate,
    required super.scheduledTime,
    required super.createdAt,
    super.delivery,
    super.wholesale,
    required this.contactMobile,
    this.placeName,
    this.address,
    this.addressPin,
    this.note,
    required this.itemsTotal,
    required this.serviceFee,
    required this.deliveryFee,
    required this.items,
    this.shifting,
    this.parcel,
    this.prescription,
    required this.events,
    required this.canCancel,
    required this.canConfirm,
    required this.quoteVersion,
  });

  factory OrderDetail.fromJson(Json json) {
    final summary = OrderSummary.fromJson(json);
    return OrderDetail(
      id: summary.id,
      code: summary.code,
      service: summary.service,
      status: summary.status,
      summary: summary.summary,
      total: summary.total,
      scheduledDate: summary.scheduledDate,
      scheduledTime: summary.scheduledTime,
      createdAt: summary.createdAt,
      delivery: summary.delivery,
      wholesale: summary.wholesale,
      contactMobile: _str(json['contactMobile']),
      placeName: _strOrNull(json['placeName']),
      address: _strOrNull(json['address']),
      addressPin: GeoPoint.tryParse(json['addressPin']),
      note: _strOrNull(json['note']),
      itemsTotal: _int(json['itemsTotal']),
      serviceFee: _int(json['serviceFee']),
      deliveryFee: _int(json['deliveryFee']),
      items: [for (final item in _list(json['items'])) OrderLine.fromJson(item)],
      shifting: json['shifting'] is Map ? ShiftingInfo.fromJson(json['shifting'] as Json) : null,
      parcel: json['parcel'] is Map ? ParcelInfo.fromJson(json['parcel'] as Json) : null,
      prescription: json['prescription'] is Map ? UploadInfo.fromJson(json['prescription'] as Json) : null,
      events: [for (final event in _list(json['events'])) OrderEvent.fromJson(event)],
      canCancel: json['canCancel'] == true,
      canConfirm: json['canConfirm'] == true,
      quoteVersion: _int(json['quoteVersion']),
    );
  }

  final String contactMobile;

  /// A পাইকারি order's shop, organisation or house; null otherwise, and on orders from before it was asked.
  final String? placeName;
  final String? address;
  final GeoPoint? addressPin;
  final String? note;
  final int itemsTotal;
  final int serviceFee;
  final int deliveryFee;
  final List<OrderLine> items;
  final ShiftingInfo? shifting;
  final ParcelInfo? parcel;
  final UploadInfo? prescription;

  /// Oldest first.
  final List<OrderEvent> events;
  final bool canCancel;
  final bool canConfirm;
  final int quoteVersion;

  /// The note staff sent with the latest price.
  String? get quoteNote => events.lastWhere((e) => e.to == OrderStatus.quoted, orElse: () => const OrderEvent(id: '', to: OrderStatus.pending, createdAt: '')).note;
}

class AppNotification {
  const AppNotification({required this.id, required this.type, required this.title, required this.body, this.orderId, this.offerId, this.readAt, required this.createdAt});

  factory AppNotification.fromJson(Json json) {
    final data = (json['data'] as Json?) ?? const {};
    return AppNotification(
      id: _str(json['id']),
      type: _str(json['type']),
      title: Bilingual.fromJson(json['title']),
      body: Bilingual.fromJson(json['body']),
      orderId: _strOrNull(data['orderId']),
      offerId: _strOrNull(data['offerId']),
      readAt: _strOrNull(json['readAt']),
      createdAt: _str(json['createdAt']),
    );
  }

  final String id;

  /// ORDER_STATUS, ORDER_BILL, ANNOUNCEMENT, OFFER (ORDER_CREATED goes to staff only).
  final String type;
  final Bilingual title;
  final Bilingual body;
  final String? orderId;
  final String? offerId;
  final String? readAt;
  final String createdAt;

  bool get isUnread => readAt == null;

  AppNotification markedRead() =>
      AppNotification(id: id, type: type, title: title, body: body, orderId: orderId, offerId: offerId, readAt: DateTime.now().toUtc().toIso8601String(), createdAt: createdAt);
}

class Offer {
  const Offer({required this.id, required this.title, this.body, this.service, this.imageUrl, required this.startsOn, required this.endsOn});

  factory Offer.fromJson(Json json) => Offer(
    id: _str(json['id']),
    title: Bilingual.fromJson(json['title']),
    body: json['body'] is Map ? Bilingual.fromJson(json['body']) : null,
    service: ServiceId.tryParse(json['service']),
    imageUrl: _strOrNull(json['imageUrl']),
    startsOn: _str(json['startsOn']),
    endsOn: _str(json['endsOn']),
  );

  final String id;
  final Bilingual title;
  final Bilingual? body;
  final ServiceId? service;

  /// A path on the site (/api/v1/offers/:id/image?v=…).
  final String? imageUrl;
  final String startsOn;
  final String endsOn;
}

/// A banner on the home page, as staff set it on /admin/home.
class HomeBanner {
  const HomeBanner({required this.id, required this.title, this.body, this.cta, this.target, this.imageUrl});

  factory HomeBanner.fromJson(Json json) => HomeBanner(
    id: _str(json['id']),
    title: Bilingual.fromJson(json['title']),
    body: json['body'] is Map ? Bilingual.fromJson(json['body']) : null,
    cta: json['cta'] is Map ? Bilingual.fromJson(json['cta']) : null,
    target: _strOrNull(json['target']),
    imageUrl: _strOrNull(json['imageUrl']),
  );

  final String id;
  final Bilingual title;
  final Bilingual? body;

  /// The button's words; null uses the default "Order now".
  final Bilingual? cta;

  /// What the button opens: a service's name or "offers"; null shows no button.
  final String? target;

  /// A path on the site; null shows the tint alone.
  final String? imageUrl;
}

/// A category tile on the home page.
class HomeCategory {
  const HomeCategory({required this.id, required this.name, required this.tone, required this.addsItem, this.imageUrl, this.productCount = 0, this.wholesaleCount = 0});

  factory HomeCategory.fromJson(Json json) => HomeCategory(
    id: _str(json['id']),
    name: Bilingual.fromJson(json['name']),
    tone: _str(json['tone']),
    addsItem: json['addsItem'] != false,
    imageUrl: _strOrNull(json['imageUrl']),
    productCount: _int(json['productCount']),
    wholesaleCount: _int(json['wholesaleCount']),
  );

  final String id;
  final Bilingual name;

  /// blue, coral, green, orange, violet or neutral.
  final String tone;

  /// Without products, a tap adds a bazar list row with this name; otherwise it only opens the form.
  final bool addsItem;
  final String? imageUrl;

  /// Its active bazar products. With any, a tap opens the category's page (CategoryScreen).
  final int productCount;

  /// Those of them also sold পাইকারি. With none, the tile isn't under Home's পাইকারি heading.
  final int wholesaleCount;
}

/// A Home category's page: the tile and its active bazar products in staff's order
/// (GET /products/categories/:id).
class CategoryProducts {
  const CategoryProducts({required this.category, required this.products});

  factory CategoryProducts.fromJson(Json json) => CategoryProducts(
    category: HomeCategory.fromJson(json['category'] as Json),
    products: [for (final product in _list(json['products'])) Product.fromJson(product)],
  );

  final HomeCategory category;
  final List<Product> products;
}

/// What the LPG form sells (GET /products/lpg): the gas companies with their sizes, each as a refill and,
/// with a [ProductVariant.cylinderPrice], as a new cylinder; and the accessories. Only products that are
/// on, and only their sizes with a price.
class LpgProducts {
  const LpgProducts({required this.gas, required this.accessories});

  factory LpgProducts.fromJson(Json json) => LpgProducts(
    gas: [for (final product in _list(json['gas'])) Product.fromJson(product)],
    accessories: [for (final product in _list(json['accessories'])) Product.fromJson(product)],
  );

  final List<Product> gas;
  final List<Product> accessories;
}

class HomeSection {
  const HomeSection({required this.heading, required this.visible});

  factory HomeSection.fromJson(Json json) => HomeSection(heading: Bilingual.fromJson(json['heading']), visible: json['visible'] != false);

  final Bilingual heading;
  final bool visible;
}

/// What the home page shows: GET /home.
class HomeContent {
  const HomeContent({required this.banners, required this.categories, required this.serviceImages, required this.sections});

  factory HomeContent.fromJson(Json json) => HomeContent(
    banners: [for (final banner in _list(json['banners'])) HomeBanner.fromJson(banner)],
    categories: [for (final category in _list(json['categories'])) HomeCategory.fromJson(category)],
    serviceImages: {for (final entry in ((json['serviceImages'] as Map?) ?? const {}).entries) '${entry.key}': '${entry.value}'},
    sections: {for (final entry in ((json['sections'] as Map?) ?? const {}).entries) '${entry.key}': HomeSection.fromJson(entry.value as Json)},
  );

  final List<HomeBanner> banners;
  final List<HomeCategory> categories;

  /// Each service tile's picture, by the service's name: a path on the site.
  final Map<String, String> serviceImages;

  /// categories, services and offers.
  final Map<String, HomeSection> sections;
}

/// One page of a list the API pages with a cursor.
class CursorPage<T> {
  const CursorPage(this.items, this.nextCursor);

  final List<T> items;
  final String? nextCursor;
}

/// One of a bazar product's varieties and its price (৳) for the product's quantity; null leaves it
/// to staff. For LPG, one of its sizes and the exact price of one (src/shared/types.ts ProductVariantDto).
class ProductVariant {
  const ProductVariant({this.variety, this.price, this.cylinderPrice});

  factory ProductVariant.fromJson(Json json) =>
      ProductVariant(variety: _strOrNull(json['variety']), price: _intOrNull(json['price']), cylinderPrice: _intOrNull(json['cylinderPrice']));

  final String? variety;
  final int? price;

  /// An LPG gas: [price] is the refill's, and this a new cylinder's, full of gas; null when it isn't sold.
  final int? cylinderPrice;

  /// Without its price, as a পাইকারি list shows it.
  ProductVariant get unpriced => ProductVariant(variety: variety);

  Json toJson() => {'variety': variety, 'price': price};
}

/// A product staff set up: what the bazar or medicine list suggests as the customer types an item
/// (src/shared/types.ts ProductDto). A bazar product has varieties, each with an optional price for
/// its usual quantity; the দর box shows the picked one's price times the amount (bazar_price.dart).
class Product {
  const Product({required this.id, required this.name, this.quantity, this.company, this.category, this.variants = const [], this.imageUrl, this.keywords});

  factory Product.fromJson(Json json) {
    final variety = _strOrNull(json['variety']);
    final price = _intOrNull(json['price']);
    return Product(
      id: _str(json['id']),
      name: Bilingual.fromJson(json['name']),
      quantity: _strOrNull(json['quantity']),
      company: _strOrNull(json['company']),
      category: _strOrNull(json['category']),
      variants: json['variants'] is List
          ? [for (final variant in _list(json['variants'])) ProductVariant.fromJson(variant)]
          // A server from before varieties sends one variety and one price.
          : [if (variety != null || price != null) ProductVariant(variety: variety, price: price)],
      imageUrl: _strOrNull(json['imageUrl']),
      keywords: _strOrNull(json['keywords']),
    );
  }

  final String id;
  final Bilingual name;

  /// The usual quantity, e.g. "1 কেজি" or "1 পাতা"; a bazar product's prices are for this much.
  final String? quantity;

  /// Medicine.
  final String? company;
  final String? category;

  /// Bazar: its varieties with their prices, the first being the one a pick starts with. Empty for medicine.
  final List<ProductVariant> variants;

  /// The picture staff uploaded: a path on the site, or null.
  final String? imageUrl;

  /// LPG: other spellings its search also matches (never shown).
  final String? keywords;

  /// The product as a পাইকারি list shows it: its prices are retail ones, so they are left out (staff
  /// send the price). Only for showing: the row a pick adds keeps the prices, for a খুচরা list.
  Product get unpriced =>
      Product(id: id, name: name, quantity: quantity, company: company, category: category, variants: [for (final variant in variants) variant.unpriced], imageUrl: imageUrl);

  /// The first variety, which a pick fills in.
  String? get variety => variants.isEmpty ? null : variants.first.variety;

  /// Its varieties when the customer has a choice to make (two or more), which the suggestions, Home
  /// search and category cards list one by one; none for a product with one or no variety.
  List<ProductVariant> get choices => variants.length > 1 ? variants : const [];

  /// "৳345", or "৳300–৳480" for varieties at different prices (the cheapest to the dearest); null for none.
  String? get priceRange {
    final prices = [for (final variant in variants) ?variant.price];
    if (prices.isEmpty) return null;
    final low = prices.reduce((a, b) => a < b ? a : b);
    final high = prices.reduce((a, b) => a > b ? a : b);
    return low == high ? '৳$low' : '৳$low–৳$high';
  }

  /// The line under the name in the suggestions (the website's productDetails): "1 কেজি · দেশি ·
  /// ৳350", "1 কেজি · ৳300–৳480" (several varieties), "1 পাতা · Beximco · জ্বর".
  String get details => [quantity, if (variants.length == 1) variety, company, category, priceRange].whereType<String>().join(' · ');

  /// The boxes it fills when picked, by the line table's column key.
  Map<String, String> get fills => {'quantity': ?quantity, 'variety': ?variety, 'company': ?company, 'category': ?category};
}
