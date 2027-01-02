// The logic ported from src/shared, checked against the same expectations as its TypeScript tests.
import 'package:flutter_test/flutter_test.dart';
import 'package:kingfisher/core/api.dart';
import 'package:kingfisher/core/delivery_hours.dart';
import 'package:kingfisher/core/domain.dart';
import 'package:kingfisher/core/format.dart';
import 'package:kingfisher/core/i18n.dart';
import 'package:kingfisher/core/messages.dart';
import 'package:kingfisher/core/models.dart';
import 'package:kingfisher/core/pricing.dart';
import 'package:kingfisher/core/product_rows.dart';
import 'package:kingfisher/core/validation.dart';
import 'package:kingfisher/features/services/drafts.dart';

/// src/shared/pricing.ts DEFAULT_PRICING.
const pricing = Pricing(
  bazarShoppingFee: 150,
  bazarDeliveryFee: 80,
  medicineDeliveryFee: 60,
  parcelDeliveryFee: 60,
  lpgDeliveryFee: 80,
  wagePerLabourer: 150,
  loadingRatePerFloor: 50,
  unloadingRatePerFloor: 20,
);

const place = Place(address: 'উত্তরা, ঢাকা');

String inDays(int days) => isoDate(nowInDhaka().add(Duration(days: days)));

void main() {
  group('pricing', () {
    test('bills only the fees until staff price the order', () {
      expect(calcBazar(pricing, const []).total, 230);
      expect(calcMedicine(pricing, const []).total, 60);
      expect(calcParcel(pricing).total, 60);
      final shifting = calcShifting(pricing, labourers: 1, loadingFloor: 1, unloadingFloor: 1);
      expect([shifting.itemsTotal, shifting.serviceFee, shifting.total], [0, 220, 220]);
    });

    test('turns blank, negative and invalid amounts into 0, rounded', () {
      expect([toAmount(''), toAmount('-5'), toAmount('abc'), toAmount(null), toAmount('12.6'), toAmount(7)], [0, 0, 0, 0, 13, 7]);
      expect(calcBazar(pricing, ['100', 50, null]).itemsTotal, 150);
    });
  });

  group('delivery hours notice', () {
    const bazar = [DeliveryWindow('08:00', '10:00'), DeliveryWindow('18:00', '21:00')];

    test('reproduces the sketch notice for the default bazar hours', () {
      final notice = deliveryHoursNotice(ServiceId.bazar, bazar)!;
      expect(notice.bn, 'কাঁচা বাজার ডেলিভারির সময় সূচী: সকাল ৮ থেকে ১০ এবং সন্ধ্যা ৬ থেকে ৯ পর্যন্ত।');
      expect(notice.en, 'Fresh market delivery hours: 8–10 am and 6–9 pm.');
    });

    test('never says delivery on the shifting notice, and shows none without hours', () {
      expect(deliveryHoursNotice(ServiceId.shifting, bazar)!.bn, 'বাসা বদলের সময় সূচী: সকাল ৮ থেকে ১০ এবং সন্ধ্যা ৬ থেকে ৯ পর্যন্ত।');
      expect(deliveryHoursNotice(ServiceId.parcel, const []), isNull);
    });

    test('shows minutes and names both ends when a window crosses noon; lists windows in start order', () {
      final noon = describeDeliveryHours(const [DeliveryWindow('11:30', '14:00')]);
      expect([noon.bn, noon.en], ['সকাল ১১:৩০ থেকে দুপুর ২', '11:30 am–2 pm']);
      final three = describeDeliveryHours(const [DeliveryWindow('20:00', '22:00'), DeliveryWindow('07:00', '09:00'), DeliveryWindow('15:00', '17:00')]);
      expect(three.bn, 'সকাল ৭ থেকে ৯, বিকাল ৩ থেকে ৫ এবং রাত ৮ থেকে ১০');
      expect(three.en, '7–9 am, 3–5 pm and 8–10 pm');
    });
  });

  group('mobile numbers', () {
    test('normalises +880, spaces, dashes and Bengali digits', () {
      expect(normalizeMobile('+880 1712-345678'), '01712345678');
      expect(normalizeMobile('০১৭১২৩৪৫৬৭৮'), '01712345678');
      expect(normalizeMobile('1712345678'), '01712345678');
      expect(mobilePattern.hasMatch(normalizeMobile('01212345678')), isFalse);
      expect(normalizeMobile('8801712345678'), '01712345678');
      // As the server reads it (src/shared/format.ts): 880 and then the 0 too is one digit too many.
      expect(normalizeMobile('+880 01712-345678'), '001712345678');
      expect(mobilePattern.hasMatch(normalizeMobile('+880 01712-345678')), isFalse);
    });
  });

  group('short area', () {
    test('keeps the last two parts of the address, like the website', () {
      expect(shortArea('বাসা ১২, রোড ৫, মিরপুর ১০, ঢাকা-১২১৬'), 'মিরপুর ১০, ঢাকা-১২১৬');
      expect(shortArea('Dhaka'), 'Dhaka');
      expect(shortArea(' Gulshan , , Dhaka '), 'Gulshan, Dhaka');
    });
  });

  group('forms show one message, in the website order', () {
    final schedule = Schedule(date: isoDateInBd(), time: '09:30');

    test('login and signup', () {
      expect(validateLogin(mobile: '', passwordOn: false), 'auth.login');
      expect(validateLogin(mobile: '0171', passwordOn: false), 'mobile.invalid');
      expect(validateLogin(mobile: '01712345678', passwordOn: true), 'password.required');
      expect(validateLogin(mobile: '01712345678', passwordOn: false), isNull);
      expect(validateSignup(name: '', mobile: '', location: '', passwordOn: false), 'auth.signup');
      expect(validateSignup(name: 'রহিম', mobile: '01712345678', location: '  ', passwordOn: false), 'location.address');
      expect(validateSignup(name: 'রহিম', mobile: '01712345678', location: 'মিরপুর ১০, ঢাকা', password: '123', passwordOn: true), 'password.short');
      expect(validateSignup(name: 'রহিম', mobile: '01712345678', location: 'মিরপুর ১০, ঢাকা', passwordOn: false), isNull);
      // A friend's code may be left empty, but a wrong one is said, last.
      String? withCode(String code, {String name = 'রহিম'}) => validateSignup(name: name, mobile: '01712345678', location: 'মিরপুর ১০, ঢাকা', passwordOn: false, referralCode: code);
      expect([withCode(' '), withCode('k7m-2qp'), withCode('K7M2'), withCode('K7M2', name: '')], [null, null, 'referral.invalid', 'auth.signup']);
      // Only dashes and dots is no code either, as the server reads it.
      expect(withCode(' -. _'), isNull);
    });

    test('a typed address is enough, but an empty one is refused', () {
      const typed = Place(address: 'মিরপুর ১০, ঢাকা');
      const empty = Place(address: '  ');
      const rows = [{'name': 'চাল', 'quantity': '1'}];
      expect(validateBazar(place: typed, contactMobile: '01712345678', schedule: schedule, rows: rows), isNull);
      expect(validateBazar(place: empty, contactMobile: '01712345678', schedule: schedule, rows: rows), 'bazar.details');
      expect(validateMedicine(place: empty, contactMobile: '01712345678', schedule: schedule, hasPrescription: true, rows: const [{}]), 'medicine.details');
      expect(validateShifting(loading: typed, unloading: empty, schedule: schedule, vehicleId: 'v1', labourers: 1, loadingFloor: 1, unloadingFloor: 1), 'shifting.areas');
      expect(validateShifting(loading: typed, unloading: typed, schedule: schedule, vehicleId: 'v1', labourers: 1, loadingFloor: 1, unloadingFloor: 1), isNull);
      expect(validateParcel(product: 'বই', pickup: typed, dropoff: empty, receiverMobile: '01712345678', schedule: schedule), 'parcel.details');
    });

    test('bazar: rows first, then the details, mobile and schedule', () {
      expect(validateBazar(place: null, contactMobile: '', schedule: const Schedule(), rows: const [{}]), 'bazar.details');
      expect(validateBazar(place: place, contactMobile: '01712345678', schedule: schedule, rows: const [{'name': 'চাল'}]), 'bazar.rows');
      expect(validateBazar(place: place, contactMobile: '017', schedule: schedule, rows: const [{'name': 'চাল', 'quantity': '1 কেজি'}]), 'mobile.invalid');
      expect(validateBazar(place: place, contactMobile: '01712345678', schedule: Schedule(date: inDays(-1), time: '09:30'), rows: const [{'name': 'চাল', 'quantity': '1'}]), 'schedule.past');
      expect(validateBazar(place: place, contactMobile: '01712345678', schedule: schedule, rows: const [{'name': 'চাল', 'quantity': '1'}, {}]), isNull);
    });

    test('a পাইকারি list needs 10 kg in all and the name of the shop or house', () {
      String? check(List<Map<String, String>> rows, {bool wholesale = true, String placeName = 'মায়ের দোয়া স্টোর', Place? at = place, String mobile = '01712345678'}) =>
          validateBazar(place: at, contactMobile: mobile, schedule: schedule, wholesale: wholesale, placeName: placeName, rows: rows);
      const nine = [{'name': 'আলু', 'quantity': '6 কেজি'}, {'name': 'পেঁয়াজ', 'quantity': '3 কেজি'}, <String, String>{}];
      expect(check(nine), 'bazar.wholesale_min');
      expect(check(nine, wholesale: false), isNull);
      expect(check(const [{'name': 'আলু', 'quantity': '6 কেজি'}, {'name': 'পেঁয়াজ', 'quantity': '4 কেজি'}]), isNull);
      expect(check(const [{'name': 'আলু', 'quantity': '১ মণ'}, {'name': 'ডিম', 'quantity': '2 হালি'}]), isNull);
      // Nobody can tell what these weigh.
      expect(check(const [{'name': 'আলু', 'quantity': '10'}]), 'bazar.wholesale_min');
      expect(check(const [{'name': 'ডিম', 'quantity': '10 হালি'}]), 'bazar.wholesale_min');
      // An unfinished list says so first; the mobile number and the date come after the weight.
      expect(check(const [{'name': 'আলু'}]), 'bazar.rows');
      expect(check(nine, at: null), 'bazar.details');
      expect(check(nine, mobile: '017'), 'bazar.wholesale_min');
      // The name comes before the weight; a খুচরা list has none.
      expect([check(nine, placeName: ' '), check(nine, placeName: '', wholesale: false)], ['bazar.place_name', null]);
      expect(check(const [{'name': 'আলু', 'quantity': '১ মণ'}], placeName: 'ক' * 121), 'field.invalid');
      // A line that is itself wrong is said, not the weight (the list is weighed once its lines are right).
      expect(check([{'name': 'ক' * 121, 'quantity': '6 কেজি'}]), 'field.invalid');
    });

    test('পাইকারি and খুচরা are two lists: the switch brings out the other one and erases neither', () {
      // What was added before the first choice goes on the list chosen.
      final first = const BazarDraft(rows: [{'name': 'চাল'}]).copyWith(wholesale: true);
      expect([bazarNames(first), first.otherRows], [{'চাল'}, [<String, String>{}]]);
      final retail = first.copyWith(wholesale: false);
      expect([bazarNames(retail), retail.copyWith(wholesale: false).rows], [<String>{}, [<String, String>{}]]);
      // Everything that changes the list changes the one in use.
      final both = retail.copyWith(rows: const [{'name': 'ডিম'}], placeName: 'দোকান');
      expect([bazarNames(both), bazarNames(both.copyWith(wholesale: true)), bazarNames(both.copyWith(wholesale: true).copyWith(wholesale: false))], [{'ডিম'}, {'চাল'}, {'ডিম'}]);
      expect(both.copyWith(wholesale: true).placeName, 'দোকান');
    });

    test('medicine needs a prescription or a full row', () {
      expect(validateMedicine(place: place, contactMobile: '01712345678', schedule: schedule, hasPrescription: false, rows: const [{}]), 'medicine.details');
      expect(validateMedicine(place: place, contactMobile: '01712345678', schedule: schedule, hasPrescription: true, rows: const [{}]), isNull);
      expect(validateMedicine(place: place, contactMobile: '01712345678', schedule: schedule, hasPrescription: true, rows: const [{'name': 'Napa'}]), 'medicine.rows');
    });

    test('shifting words a missing schedule its own way', () {
      String? check({Schedule? when, String? vehicle = 'v1', int labourers = 1}) =>
          validateShifting(loading: place, unloading: place, schedule: when ?? schedule, vehicleId: vehicle, labourers: labourers, loadingFloor: 1, unloadingFloor: 1);
      expect(check(when: const Schedule()), 'shifting.schedule_required');
      expect(check(vehicle: null), 'shifting.vehicle');
      expect(check(labourers: 51), 'shifting.numbers');
      expect(check(), isNull);
      expect(validateShifting(loading: null, unloading: place, schedule: schedule, vehicleId: 'v1', labourers: 1, loadingFloor: 1, unloadingFloor: 1), 'shifting.areas');
    });

    test('parcel', () {
      expect(validateParcel(product: '', pickup: place, dropoff: place, receiverMobile: '01712345678', schedule: schedule), 'parcel.details');
      expect(validateParcel(product: 'বই', pickup: place, dropoff: null, receiverMobile: '01712345678', schedule: schedule), 'parcel.details');
      expect(validateParcel(product: 'বই', weight: '২ কেজি', pickup: place, dropoff: place, receiverMobile: '01712345678', schedule: schedule), isNull);
    });
  });

  group('LPG', () {
    final schedule = Schedule(date: isoDateInBd(), time: '09:30');
    final products = LpgProducts.fromJson({
      'gas': [
        {'id': 'igas', 'service': 'lpg', 'lpgKind': 'GAS', 'name': {'bn': 'আই গ্যাস', 'en': 'iGas'}, 'keywords': 'i gas', 'variants': [{'variety': '12 kg', 'price': 1450, 'cylinderPrice': 2850}, {'variety': '35 kg', 'price': 4100, 'cylinderPrice': null}]},
        {'id': 'jamuna', 'service': 'lpg', 'lpgKind': 'GAS', 'name': {'bn': 'যমুনা গ্যাস', 'en': 'Jamuna Gas'}, 'variants': [{'variety': '15 kg', 'price': 1780}]},
      ],
      'accessories': [
        {'id': 'regulator', 'service': 'lpg', 'lpgKind': 'ACCESSORY', 'name': {'bn': 'রেগুলেটর', 'en': 'Regulator'}, 'variants': [{'variety': null, 'price': 350}]},
        {'id': 'pipe', 'service': 'lpg', 'lpgKind': 'ACCESSORY', 'name': {'bn': 'পাইপ', 'en': 'Pipe'}, 'variants': [{'variety': '1.5 m', 'price': 180}, {'variety': '3 m', 'price': 300}]},
      ],
    });
    List<(String, String?, int)> lines(LpgForm form) => [for (final pick in form.picks) (pick.choice.productId, pick.choice.variety, pick.count)];

    test('sells like the other lists, but is booked without a quote', () {
      expect([ServiceId.tryParse('lpg'), ServiceId.lpg.isList, ServiceId.lpg.isQuoted], [ServiceId.lpg, true, false]);
      expect(isAwaitingPrice(ServiceId.lpg, OrderStatus.pending), isFalse);
      expect(ServiceId.values.last, ServiceId.lpg, reason: 'the shell opens the services by their order');
    });

    test('bills the exact prices times the counts, and the delivery type', () {
      const picked = [(unitPrice: 1450, count: 2), (unitPrice: 350, count: 1)];
      final bill = calcLpg(pricing, picked);
      expect([bill.itemsTotal, bill.serviceFee, bill.deliveryFee, bill.total], [3250, 0, 80, 3330]);
      expect(calcLpg(pricing, picked, deliveryFee: 200).total, 3450);
      expect(calcLpg(pricing, const []).itemsTotal, 0);
    });

    test('a form line is a brand in a size, worded as in the sketch', () {
      final form = LpgForm.of(
        products,
        const LpgDraft(gas: [(choice: 'igas|12 kg', count: 2), (choice: '', count: 1)], accessories: {'regulator': (choice: null, count: 1), 'pipe': (choice: 'pipe|3 m', count: 2)}),
      );
      expect([for (final choice in form.gas) choice.label(const L10n(Lang.bn))], ['আই গ্যাস = 12 kg', 'আই গ্যাস = 35 kg', 'যমুনা গ্যাস = 15 kg']);
      expect([for (final accessory in form.accessories) accessory.chosen.label(const L10n(Lang.en))], ['Regulator', 'Pipe = 3 m']);
      expect(lines(form), [('igas', '12 kg', 2), ('regulator', null, 1), ('pipe', '3 m', 2)]);
      expect(LpgForm.of(products, const LpgDraft()).picks, isEmpty);
    });

    test('a new cylinder is a company in a size at its own price, beside the same gas as a refill', () {
      final form = LpgForm.of(products, const LpgDraft(gas: [(choice: 'igas|12 kg', count: 1)], cylinder: (choice: 'igas|12 kg', count: 2), accessories: {'regulator': (choice: null, count: 1)}));
      // Only the sizes that have a new cylinder's price.
      expect([for (final choice in form.cylinders) (choice.label(const L10n(Lang.bn)), choice.unitPrice)], [('আই গ্যাস = 12 kg', 2850)]);
      expect([for (final pick in form.picks) (pick.choice.productId, pick.choice.unitPrice, pick.choice.newCylinder, pick.count)], [('igas', 1450, false, 1), ('igas', 2850, true, 2), ('regulator', 350, false, 1)]);
      final (:names, :keywords, :size) = form.cylinders.single.searchable;
      expect([...names, keywords, size], ['আই গ্যাস', 'iGas', 'i gas', '12 kg']);
      // Not chosen, none wanted, or no longer sold: no line.
      for (final row in const [(choice: '', count: 0), (choice: 'igas|12 kg', count: 0), (choice: 'igas|35 kg', count: 1)]) {
        expect(LpgForm.of(products, LpgDraft(cylinder: row)).picks, isEmpty);
      }
    });

    test('a gas staff took away leaves the bill, and what is billed stays on the screen', () {
      const draft = LpgDraft(gas: [(choice: 'igas|12 kg', count: 2), (choice: 'jamuna|15 kg', count: 1)]);
      final form = LpgForm.of(LpgProducts(gas: [products.gas.last], accessories: const []), draft);
      expect(lines(form), [('jamuna', '15 kg', 1)]);
      expect(form.rows, [(choice: 'jamuna|15 kg', count: 1)]);
      // Without a price a size is not for sale.
      final unpriced = LpgForm.of(LpgProducts(gas: [Product.fromJson({'id': 'x', 'name': {'bn': 'x'}, 'variants': [{'variety': '12 kg', 'price': null}]})], accessories: const []), draft);
      expect([unpriced.isEmpty, unpriced.picks.isEmpty], [true, true]);
    });

    test('shows one message, in the website order', () {
      String? check({Place? at = place, String mobile = '01712345678', Schedule? when, bool asap = false, List<int> counts = const [1]}) =>
          validateLpg(place: at, contactMobile: mobile, schedule: when ?? schedule, asap: asap, counts: counts);
      expect(check(), isNull);
      expect(check(counts: const []), 'lpg.details');
      expect(check(at: null, counts: const [21]), 'lpg.items');
      expect(check(at: null), 'lpg.details');
      expect(check(mobile: '017'), 'mobile.invalid');
      expect(check(when: const Schedule()), 'schedule.required');
      expect(check(when: const Schedule(), asap: true), isNull);
      // The bill that goes with the order has the server's limit.
      expect(validateLpg(place: place, contactMobile: '01712345678', schedule: schedule, counts: const [1], total: maxAmount + 1), 'field.invalid');
      expect(validateLpg(place: place, contactMobile: '01712345678', schedule: schedule, counts: const [1], total: maxAmount), isNull);
    });

    test('an order line keeps its count and the price of one', () {
      final line = OrderLine.fromJson({'id': 'l', 'name': 'আই গ্যাস', 'quantity': '2 pcs', 'variety': '12 kg', 'price': 2900, 'count': 2, 'unitPrice': 1450});
      expect([line.variety, line.count, line.unitPrice, line.price], ['12 kg', 2, 1450, 2900]);
      expect(OrderLine.fromJson({'id': 'l', 'name': 'চাল', 'quantity': '1'}).count, isNull);
    });
  });

  group('language helpers', () {
    const bn = L10n(Lang.bn);
    const en = L10n(Lang.en);

    test('dates read exactly as on the website, in Bangladesh time', () {
      expect(bn.formatDate('2026-10-27T08:05:00.000Z'), '২৭ অক্টো, ২০২৬');
      expect(bn.formatDate('2026-10-27T08:05:00.000Z', withTime: true), '২৭ অক্টো, ২০২৬, ২:০৫ PM');
      expect(en.formatDate('2026-10-27T08:05:00.000Z', withTime: true), '27 Oct 2026, 14:05');
      expect(en.formatDate('2026-10-27T18:30:00.000Z', withTime: true), '28 Oct 2026, 0:30');
      expect(bn.formatDate('2026-10-27T18:30:00.000Z', withTime: true), '২৮ অক্টো, ২০২৬, ১২:৩০ AM');
      expect(en.formatDate('2026-09-05'), '5 Sept 2026');
    });

    test('amounts keep Latin digits; counts and row numbers use Bengali ones', () {
      expect([bn.taka(230), en.taka(230)], ['230 টাকা', 'Tk 230']);
      expect([bn.digits(12), en.digits(12)], ['১২', '12']);
      expect([bn.rowNumber(0), en.rowNumber(0)], ['১।', '1.']);
    });
  });

  group('API errors', () {
    test('a form shows its own first issue, else the code, in the app wording', () {
      final error = ApiError(400, 'mobile.invalid', issueCodes: const ['mobile.invalid', 'bazar.rows']);
      expect(error.codeFor(formErrorPriority['bazar']!), 'bazar.rows');
      expect(ApiError(409, 'order.quote_changed').codeFor(), 'order.quote_changed');
      expect(errorCode(Exception('boom')), 'server');
      expect(ApiError(400, 'mystery', message: const Bilingual('অজানা', 'Unknown')).textFor(const L10n(Lang.en)), 'Unknown');
      expect(messageText('no.such.code').en, messageText('server').en);
    });
  });

  group('models', () {
    test('parse an order the way the API sends it', () {
      final order = OrderDetail.fromJson({
        'id': 'ord_1',
        'number': 1042,
        'code': 'PA-1042',
        'service': 'bazar',
        'status': 'QUOTED',
        'summary': 'চাল',
        'total': 300,
        'scheduledDate': '2026-10-28',
        'scheduledTime': '10:00',
        'createdAt': '2026-10-27T08:05:00.000Z',
        'contactMobile': '01712345678',
        'address': 'উত্তরা',
        'note': null,
        'itemsTotal': 70,
        'serviceFee': 150,
        'deliveryFee': 80,
        'items': [
          {'id': 'it_1', 'position': 0, 'name': 'চাল', 'quantity': '1', 'variety': null, 'company': null, 'category': null, 'price': 70},
        ],
        'shifting': null,
        'parcel': null,
        'prescription': null,
        'events': [
          {'id': 'e1', 'from': null, 'to': 'PENDING', 'note': null, 'actor': 'CUSTOMER', 'adminName': null, 'createdAt': '2026-10-27T08:05:00.000Z'},
          {'id': 'e2', 'from': 'PENDING', 'to': 'QUOTED', 'note': 'দাম বেড়েছে', 'actor': 'ADMIN', 'adminName': 'Mou', 'createdAt': '2026-10-27T09:00:00.000Z'},
        ],
        'canCancel': true,
        'canConfirm': true,
        'quoteVersion': 1,
      });
      expect([order.status, order.service, order.total, order.quoteVersion, order.items.single.price], [OrderStatus.quoted, ServiceId.bazar, 300, 1, 70]);
      expect(order.quoteNote, 'দাম বেড়েছে');
      expect(order.address, 'উত্তরা');
      // A server from before free deliveries sends no discount.
      expect([order.deliveryDiscount, order.deliveryCharge], [0, 80]);
    });

    test('a notification about refer & share opens that screen, from the socket or a push', () {
      AppNotification notification(Map<String, Object?> data) => AppNotification.fromJson({
        'id': 'n1',
        'type': 'REFERRAL',
        'title': {'bn': 'অভিনন্দন!', 'en': 'Congratulations!'},
        'body': {'bn': '', 'en': ''},
        'data': data,
        'readAt': null,
        'createdAt': '2027-01-02T08:05:00.000Z',
      });
      expect([notification({'referral': true}).referral, notification({}).referral, notification({'referral': true}).markedRead().referral], [true, false, true]);
    });

    test('a place joins its details before the address and sends no empty details', () {
      const withDetails = Place(address: 'উত্তরা, ঢাকা', details: 'বাসা ১২');
      expect(withDetails.text, 'বাসা ১২, উত্তরা, ঢাকা');
      expect(place.toJson().containsKey('details'), isFalse);
    });

    test('a location keeps its address, and never sends a pin saved by an older version', () {
      final typed = Place.tryParse({'address': 'মিরপুর ১০, ঢাকা', 'details': '', 'lat': null, 'lng': null});
      expect(typed?.address, 'মিরপুর ১০, ঢাকা');
      expect(typed!.toJson(), {'address': 'মিরপুর ১০, ঢাকা'});
      expect(Place.tryParse({'address': '', 'details': '', 'lat': null, 'lng': null}), isNull);
      expect(Place.tryParse(null), isNull);
      final pinned = Place.tryParse({'address': 'উত্তরা', 'details': 'বাসা ১২', 'lat': 23.8, 'lng': 90.4});
      expect(pinned!.toJson(), {'address': 'উত্তরা', 'details': 'বাসা ১২'});
    });
  });

  group('delivery types and products', () {
    const normal = DeliveryOption(id: 'normal', name: Bilingual('নরমাল', 'Normal'), fee: 90);
    const emergency = DeliveryOption(id: 'emergency', name: Bilingual('ইমার্জেন্সি', 'Emergency'), fee: 200, asap: true);

    test('a form starts on the first type that is not এখনই, and keeps a chosen one while it is offered', () {
      expect(defaultDeliveryOption(const [emergency, normal]), normal);
      expect(defaultDeliveryOption(const [emergency]), emergency);
      expect(defaultDeliveryOption(const []), isNull);
      expect(pickDeliveryOption(const [normal, emergency], 'emergency'), emergency);
      expect(pickDeliveryOption(const [normal, emergency], 'gone'), normal);
    });

    test('the chosen type sets the delivery charge', () {
      expect(calcBazar(pricing, const [], deliveryFee: emergency.fee).total, 350);
      expect(calcMedicine(pricing, const [], deliveryFee: 120).total, 120);
      expect(calcBazar(pricing, const []).deliveryFee, pricing.bazarDeliveryFee);
    });

    test('an এখনই type needs no date or time', () {
      const rows = [{'name': 'চাল', 'quantity': '1'}];
      expect(validateBazar(place: place, contactMobile: '01712345678', schedule: const Schedule(), rows: rows), 'schedule.required');
      expect(validateBazar(place: place, contactMobile: '01712345678', schedule: const Schedule(), asap: true, rows: rows), isNull);
      expect(validateMedicine(place: place, contactMobile: '01712345678', schedule: const Schedule(), asap: true, hasPrescription: true, rows: const [{}]), isNull);
    });

    test('parse from the catalog and the order, and a product fills its boxes', () {
      final catalog = Catalog.fromJson({
        'pricing': {'bazarShoppingFee': 150, 'bazarDeliveryFee': 90, 'medicineDeliveryFee': 60, 'parcelDeliveryFee': 60, 'wagePerLabourer': 150, 'loadingRatePerFloor': 50, 'unloadingRatePerFloor': 20},
        'vehicles': [],
        'deliveryOptions': {
          'bazar': [
            {'id': 'normal', 'service': 'bazar', 'name': {'bn': 'নরমাল', 'en': 'Normal'}, 'fee': 90, 'asap': false, 'isActive': true, 'sortOrder': 0},
            {'id': 'emergency', 'service': 'bazar', 'name': {'bn': 'ইমার্জেন্সি', 'en': 'Emergency'}, 'fee': 200, 'asap': true, 'isActive': true, 'sortOrder': 1},
          ],
          'medicine': [],
        },
      });
      expect([for (final option in catalog.deliveryOptionsOf(ServiceId.bazar)) (option.id, option.fee, option.asap)], [('normal', 90, false), ('emergency', 200, true)]);
      expect(catalog.deliveryOptionsOf(ServiceId.medicine), isEmpty);
      expect(catalog.deliveryOptionsOf(ServiceId.parcel), isEmpty);
      // A server from before delivery types sends none.
      expect(Catalog.fromJson({'pricing': const <String, dynamic>{}}).deliveryOptionsOf(ServiceId.bazar), isEmpty);

      final summary = OrderSummary.fromJson({'id': 'o', 'service': 'bazar', 'status': 'PENDING', 'delivery': {'name': {'bn': 'ইমার্জেন্সি', 'en': 'Emergency'}, 'asap': true}});
      expect([summary.delivery?.name.en, summary.delivery?.asap], ['Emergency', true]);
      expect(OrderSummary.fromJson({'id': 'o', 'service': 'parcel', 'status': 'PENDING', 'delivery': null}).delivery, isNull);

      // An order says পাইকারি or খুচরা; one from a server before the two is খুচরা.
      expect(summary.serviceLabel.bn, 'কাঁচা বাজার - খুচরা');
      final bulk = OrderDetail.fromJson({'id': 'o', 'service': 'bazar', 'status': 'PENDING', 'wholesale': true, 'placeName': 'মায়ের দোয়া স্টোর'});
      expect([bulk.serviceLabel.bn, bulk.placeName], ['কাঁচা বাজার - পাইকারি', 'মায়ের দোয়া স্টোর']);
      expect(OrderSummary.fromJson({'id': 'o', 'service': 'lpg', 'status': 'PENDING', 'wholesale': false}).serviceLabel.en, 'LPG');

      final napa = Product.fromJson({'id': 'p', 'service': 'medicine', 'name': {'bn': 'নাপা', 'en': 'Napa'}, 'quantity': '1 পাতা', 'variety': null, 'company': 'Beximco', 'category': 'জ্বর'});
      expect(napa.details, '1 পাতা · Beximco · জ্বর');
      expect(napa.fills, {'quantity': '1 পাতা', 'company': 'Beximco', 'category': 'জ্বর'});
      expect(napa.imageUrl, isNull);
    });

    test('a Home category with products opens its page, and a product goes on the list with its quantity', () {
      final page = CategoryProducts.fromJson({
        'category': {'id': 'home_cat_fish', 'name': {'bn': 'মাছ', 'en': 'Fish'}, 'tone': 'blue', 'addsItem': true, 'imageUrl': null, 'productCount': 2},
        'products': [
          {'id': 'p1', 'service': 'bazar', 'name': {'bn': 'রুই', 'en': 'Rohu'}, 'quantity': '1 কেজি', 'variety': 'দেশি', 'imageUrl': '/api/v1/products/p1/image?v=1'},
          {'id': 'p2', 'service': 'bazar', 'name': {'bn': 'ইলিশ', 'en': ''}, 'quantity': null, 'variety': null, 'imageUrl': null},
        ],
      });
      expect([page.category.id, page.category.productCount, page.products.length], ['home_cat_fish', 2, 2]);
      expect([page.products.first.imageUrl, page.products.last.imageUrl], ['/api/v1/products/p1/image?v=1', null]);
      // A server from before categories sends no count: the tile keeps its old tap.
      final old = HomeCategory.fromJson({'id': 'c', 'name': {'bn': 'আরও', 'en': 'More'}, 'tone': 'neutral', 'addsItem': false});
      expect([old.productCount, old.wholesaleCount], [0, 0]);
      expect(HomeCategory.fromJson({'id': 'c', 'name': {'bn': 'মাছ', 'en': 'Fish'}, 'tone': 'blue', 'productCount': 5, 'wholesaleCount': 2}).wholesaleCount, 2);

      // With what its price needs (a server from before varieties: its one variety, no price).
      expect(productRow(page.products.first, 'রুই'), {
        'name': 'রুই',
        'quantity': '1 কেজি',
        'variety': 'দেশি',
        'productId': 'p1',
        'unit': '1 কেজি',
        'variants': '[{"variety":"দেশি","price":null}]',
      });
      expect(productRow(page.products.last, 'ইলিশ'), {'name': 'ইলিশ', 'productId': 'p2', 'unit': '', 'variants': '[]'});
      const draft = BazarDraft(rows: [{'name': ' রুই '}, {'name': ''}, {'quantity': '1'}, {'name': 'আলু'}]);
      expect(bazarNames(draft), {'রুই', 'আলু'});

      // Several varieties are each a choice: the chosen one goes on the row, and a category card's
      // choice changes that row's variety (and so its price) without adding one.
      final rui = Product.fromJson({
        'id': 'p3',
        'service': 'bazar',
        'name': {'bn': 'রুই মাছ', 'en': 'Rohu'},
        'quantity': '1 কেজি',
        'variants': [
          {'variety': 'পুকুরের', 'price': 345},
          {'variety': 'সাগর', 'price': 400},
          {'variety': 'নদী', 'price': 420},
        ],
      });
      expect(page.products.first.choices, isEmpty);
      expect([for (final variant in rui.choices) variant.variety], ['পুকুরের', 'সাগর', 'নদী']);
      expect([productRow(rui, 'রুই মাছ')['variety'], productRow(rui, 'রুই মাছ', variety: 'নদী')['variety']], ['পুকুরের', 'নদী']);
      expect(productRow(rui, 'রুই মাছ', variety: '').containsKey('variety'), isFalse);
      final rows = withVariety([productRow(rui, 'রুই মাছ'), {'name': 'আলু', 'variety': 'দেশি'}], ' রুই মাছ ', 'সাগর');
      expect([for (final row in rows) row['variety']], ['সাগর', 'দেশি']);
      expect(rowPrice(rows.first, wholesale: false), 400);
      expect([bazarVariety(BazarDraft(rows: rows), 'রুই মাছ'), bazarVariety(BazarDraft(rows: rows), 'ইলিশ')], ['সাগর', null]);
    });
  });
}
