// Refer & share: a port of src/shared/referral.ts with the same names. Both run
// src/shared/referral.cases.json (test/referral_test.dart here). Staff set every number on
// /admin/referrals, and GET /catalog carries them.
import 'domain.dart';
import 'format.dart';
import 'i18n.dart';

final _codeInLink = RegExp(r'(?:/r/|[?&]ref=)([^/?#&\s]+)', caseSensitive: false);
final _codeNoise = RegExp(r'[\s\-_.]');
final _codePattern = RegExp(r'^[A-HJ-NP-Z2-9]{6}$');

/// What someone typed or pasted as a code, tidied: the code out of a pasted link (…/r/K7M2QP or
/// ?ref=K7M2QP), upper case, Bengali digits as Latin, without spaces or dashes.
String normalizeReferralCode(String value) => toLatinDigits(_codeInLink.firstMatch(value)?[1] ?? value).replaceAll(_codeNoise, '').toUpperCase();

/// Six letters and digits, without the ones that read two ways (0/O, 1/I).
bool isReferralCode(String value) => _codePattern.hasMatch(value);

/// The link a customer shares; it opens the website's sign-up page with the code filled in.
String referralLink(String origin, String code) => '${origin.replaceFirst(RegExp(r'/+$'), '')}/r/$code';

/// When a friend counts: on joining, when their first order is booked, or when it is delivered. A later
/// event also counts a friend the rule asked less of.
enum QualifyEvent {
  signup(Bilingual('সাইন আপ করলেই', 'When they sign up')),
  booked(Bilingual('প্রথম অর্ডার বুক হলে', 'When their first order is booked')),
  completed(Bilingual('প্রথম অর্ডার ডেলিভারি হলে', 'When their first order is delivered'));

  const QualifyEvent(this.label);

  final Bilingual label;

  static QualifyEvent parse(Object? value) => QualifyEvent.values.where((event) => event.name == value).firstOrNull ?? QualifyEvent.completed;
}

bool qualifiesOn(QualifyEvent event, QualifyEvent qualifyOn) => event.index >= qualifyOn.index;

/// The services with a delivery charge a free delivery can waive (house shifting has none).
const freeDeliveryServices = [ServiceId.bazar, ServiceId.medicine, ServiceId.lpg, ServiceId.parcel];

/// The rules of refer & share as staff set them (ReferralProgram).
class ReferralProgram {
  const ReferralProgram({
    required this.enabled,
    this.referralsNeeded = 10,
    this.rewardDeliveries = 2,
    this.repeat = true,
    this.qualifyOn = QualifyEvent.completed,
    this.friendDeliveries = 0,
    this.maxDiscount,
    this.expiryDays,
    this.services = freeDeliveryServices,
  });

  /// A server from before refer & share sends none: the program is off.
  factory ReferralProgram.fromJson(Object? json) {
    if (json is! Map) return const ReferralProgram(enabled: false);
    int number(String key, int fallback) => json[key] is num ? (json[key] as num).round() : fallback;
    int? limit(String key) => json[key] is num ? (json[key] as num).round() : null;
    return ReferralProgram(
      enabled: json['enabled'] == true,
      referralsNeeded: number('referralsNeeded', 10),
      rewardDeliveries: number('rewardDeliveries', 2),
      repeat: json['repeat'] != false,
      qualifyOn: QualifyEvent.parse(json['qualifyOn']),
      friendDeliveries: number('friendDeliveries', 0),
      maxDiscount: limit('maxDiscount'),
      expiryDays: limit('expiryDays'),
      services: [for (final service in (json['services'] as List?) ?? const []) ?ServiceId.tryParse(service)],
    );
  }

  /// Off: no new referrals and no invitations. Free deliveries already earned still work.
  final bool enabled;

  /// Friends who must count for one reward, and the free deliveries it gives.
  final int referralsNeeded;
  final int rewardDeliveries;

  /// Every [referralsNeeded] friends earn again; off, only the first reward.
  final bool repeat;
  final QualifyEvent qualifyOn;

  /// Free deliveries the friend gets on joining with a code (0: none).
  final int friendDeliveries;

  /// The most taka one free delivery waives; null waives the whole delivery charge.
  final int? maxDiscount;

  /// Days until an earned free delivery expires; null never.
  final int? expiryDays;

  /// The services a free delivery may be used on.
  final List<ServiceId> services;
}

/// What a free delivery takes off an order's delivery charge: all of it, or up to [ReferralProgram.maxDiscount].
/// Nothing on a service that isn't in the program's list, or when there is no charge.
int freeDeliveryDiscount(int fee, ServiceId service, ReferralProgram program) {
  if (fee <= 0 || !program.services.contains(service)) return 0;
  final most = program.maxDiscount;
  return most == null ? fee : most.clamp(0, fee);
}

/// How far a customer is from the next reward.
class ReferralProgress {
  const ReferralProgress({required this.count, required this.needed, required this.open});

  /// Counted friends not yet rewarded, at most [needed].
  final int count;
  final int needed;

  /// False once the only reward is earned (repeat off).
  final bool open;

  int get left => needed - count;
}

/// [unrewarded] counted friends, and [rewards] earned so far.
ReferralProgress referralProgress(int unrewarded, int rewards, {required int referralsNeeded, required bool repeat}) {
  final needed = referralsNeeded < 1 ? 1 : referralsNeeded;
  final open = repeat || rewards == 0;
  return ReferralProgress(count: open ? unrewarded.clamp(0, needed) : needed, needed: needed, open: open);
}

/// The message a customer shares. The code is in the words too, for a friend who installs the app and
/// types it. [app] is the app's name.
String referralShareText(Bilingual app, String code, String link, ReferralProgram program, Lang lang) {
  final gift = program.friendDeliveries;
  return lang == Lang.bn
      ? '${app.bn}-এ বাজার, ঔষুধ, গ্যাস, পার্সেল সব ঘরে বসে অর্ডার করুন। আমার রেফার কোড $code দিয়ে সাইন আপ করুন${gift > 0 ? ', পাবেন $giftটি ফ্রি ডেলিভারি' : ''}: $link'
      : 'Order groceries, medicine, gas and parcels from home with ${app.en}. Sign up with my referral code $code${gift > 0 ? ' and get $gift free ${gift == 1 ? 'delivery' : 'deliveries'}' : ''}: $link';
}
