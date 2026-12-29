// The LPG search (lib/core/lpg.dart), checked against the cases the website's TypeScript runs
// (src/shared/lpg.cases.json), so the same words find the same gas in both.
import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:kingfisher/core/lpg.dart';

void main() {
  final cases = jsonDecode(File('../src/shared/lpg.cases.json').readAsStringSync()) as Map<String, dynamic>;

  test('finds a company and size by any of its names, in either language and either digits', () {
    final options = (cases['options'] as List<dynamic>).cast<Map<String, dynamic>>();
    for (final entry in (cases['search'] as List<dynamic>).cast<Map<String, dynamic>>()) {
      final found = searchLpg(
        options,
        entry['query'] as String,
        (option) => (names: (option['names'] as List<dynamic>).cast<String>(), keywords: option['keywords'] as String?, size: option['size'] as String?),
      );
      expect([for (final option in found) option['id']], entry['ids'], reason: '"${entry['query']}"');
    }
  });
}
