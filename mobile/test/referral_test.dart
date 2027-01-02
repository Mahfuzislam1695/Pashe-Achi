// The refer & share rules (lib/core/referral.dart), checked against the cases the website's TypeScript runs
// (src/shared/referral.cases.json), so a code, a bill and a reward mean the same in both. The app has no
// referralFriendName: the server sends first names only.
import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:kingfisher/core/domain.dart';
import 'package:kingfisher/core/i18n.dart';
import 'package:kingfisher/core/models.dart';
import 'package:kingfisher/core/referral.dart';

void main() {
  final cases = jsonDecode(File('../src/shared/referral.cases.json').readAsStringSync()) as Map<String, dynamic>;
  Iterable<Map<String, dynamic>> group(String name) => (cases[name] as List<dynamic>).cast<Map<String, dynamic>>();

  test('reads a code however it was typed or pasted', () {
    for (final entry in group('normalize')) {
      final code = normalizeReferralCode(entry['input'] as String);
      expect([code, isReferralCode(code)], [entry['code'], entry['valid']], reason: '"${entry['input']}"');
    }
  });

  test('a free delivery waives the charge, up to the most staff set, on the services they chose', () {
    for (final entry in group('discount')) {
      final program = ReferralProgram.fromJson({'enabled': true, 'maxDiscount': entry['maxDiscount'], 'services': entry['services']});
      expect(freeDeliveryDiscount(entry['fee'] as int, ServiceId.tryParse(entry['service'])!, program), entry['discount'], reason: '$entry');
    }
  });

  test('counts the way to the next reward', () {
    for (final entry in group('progress')) {
      final progress = referralProgress(entry['unrewarded'] as int, entry['rewards'] as int, referralsNeeded: entry['needed'] as int, repeat: entry['repeat'] as bool);
      expect([progress.count, progress.left, progress.open], [entry['count'], entry['left'], entry['open']], reason: '$entry');
    }
  });

  test('a later event counts a friend the rule asked less of', () {
    for (final entry in group('qualifies')) {
      expect(qualifiesOn(QualifyEvent.parse(entry['event']), QualifyEvent.parse(entry['rule'])), entry['counts'], reason: '$entry');
    }
  });

  test('a server from before refer & share has it off', () {
    final program = ReferralProgram.fromJson(null);
    expect([program.enabled, program.referralsNeeded, program.rewardDeliveries], [false, 10, 2]);
  });

  test('the shared message carries the code and the link, and the gift when there is one', () {
    const name = Bilingual('কিংফিশার BD24', 'Kingfisher BD24');
    final link = referralLink('https://kingfisherbd24.com/', 'K7M2QP');
    expect(link, 'https://kingfisherbd24.com/r/K7M2QP');
    final plain = referralShareText(name, 'K7M2QP', link, const ReferralProgram(enabled: true), Lang.en);
    expect(plain, allOf(contains('Kingfisher BD24'), contains('code K7M2QP'), endsWith(link), isNot(contains('free'))));
    final gift = referralShareText(name, 'K7M2QP', link, const ReferralProgram(enabled: true, friendDeliveries: 1), Lang.en);
    expect(gift, contains('get 1 free delivery'));
  });

  test('a summary parses, and takes a free delivery off a bill only while there is one', () {
    ReferralSummary summary(int available) => ReferralSummary.fromJson({
      'code': 'K7M2QP',
      'program': {'enabled': true, 'referralsNeeded': 10, 'rewardDeliveries': 2, 'repeat': true, 'qualifyOn': 'booked', 'friendDeliveries': 1, 'maxDiscount': 90, 'expiryDays': 30, 'services': ['bazar', 'parcel']},
      'pending': 2,
      'qualified': 17,
      'rewards': 1,
      'progress': {'count': 7, 'needed': 10, 'left': 3, 'open': true},
      'freeDeliveries': {'available': available, 'used': 1, 'nextExpiresAt': '2027-02-01T00:00:00.000Z'},
      'referredBy': 'Karim',
      'canClaim': false,
    });
    final some = summary(1), none = summary(0);
    expect([some.code, some.program.qualifyOn, some.program.expiryDays, some.progress.left, some.referredBy], ['K7M2QP', QualifyEvent.booked, 30, 3, 'Karim']);
    expect([some.discountOn(ServiceId.bazar, 200), some.discountOn(ServiceId.parcel, 60), some.discountOn(ServiceId.lpg, 80)], [90, 60, 0]);
    expect(none.discountOn(ServiceId.bazar, 200), 0);
  });
}
