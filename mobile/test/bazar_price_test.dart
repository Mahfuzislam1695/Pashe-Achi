// The bazar line price (lib/core/bazar_price.dart), checked against the cases the website's and the
// API's TypeScript runs (src/shared/bazar-price.cases.json), so the app prices a line the same way.
import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:kingfisher/core/bazar_price.dart';
import 'package:kingfisher/core/models.dart';
import 'package:kingfisher/core/product_rows.dart';
import 'package:kingfisher/features/services/drafts.dart';

void main() {
  // `flutter test` runs in mobile/, inside the repository (CI checks out all of it).
  final cases = jsonDecode(File('../src/shared/bazar-price.cases.json').readAsStringSync()) as Map<String, dynamic>;

  group('bazar line prices', () {
    test('how many of the product\'s quantity a line asks for', () {
      for (final entry in cases['factors'] as List<dynamic>) {
        final [line as String, product as String, factor as num?] = entry as List<dynamic>;
        expect(quantityFactor(line, product), factor?.toDouble(), reason: '$line of $product');
      }
    });

    test('a line\'s price from its variety and amount', () {
      for (final entry in cases['prices'] as List<dynamic>) {
        final json = entry as Map<String, dynamic>;
        final product = json['product'] as Map<String, dynamic>;
        final line = json['line'] as Map<String, dynamic>;
        final priced = (
          quantity: product['quantity'] as String?,
          variants: [for (final variant in product['variants'] as List<dynamic>) ProductVariant.fromJson(variant as Map<String, dynamic>)],
        );
        expect(bazarLinePrice(priced, quantity: line['quantity'] as String?, variety: line['variety'] as String?), json['price'], reason: '$line');
      }
    });

    test('a line\'s price on a খুচরা list and on a পাইকারি one', () {
      for (final entry in cases['wholesalePrices'] as List<dynamic>) {
        final json = entry as Map<String, dynamic>;
        final product = json['product'] as Map<String, dynamic>;
        final line = json['line'] as Map<String, dynamic>;
        final row = {
          ...productRowKeys(Product.fromJson({'id': 'p', 'name': {'bn': 'আলু'}, ...product})),
          'quantity': line['quantity'] as String,
          'variety': (line['variety'] as String?) ?? '',
        };
        expect([rowPrice(row, wholesale: false), rowPrice(row, wholesale: true)], [json['price'], json['wholesalePrice']], reason: '$line');
      }
    });

    test('the quantity box\'s quick picks', () {
      for (final entry in cases['choices'] as List<dynamic>) {
        final [product as String, choices as List<dynamic>] = entry as List<dynamic>;
        expect(quantityChoices(product), choices, reason: product);
      }
      for (final entry in cases['wholesaleChoices'] as List<dynamic>) {
        final [product as String, choices as List<dynamic>] = entry as List<dynamic>;
        expect(quantityChoices(product, wholesale: true), choices, reason: '$product, পাইকারি');
      }
    });

    test('what a পাইকারি list weighs', () {
      for (final entry in cases['weights'] as List<dynamic>) {
        final [quantities as List<dynamic>, kg as num] = entry as List<dynamic>;
        expect(listKg(quantities.cast<String?>()), kg.toDouble(), reason: '$quantities');
      }
    });

    test('a rate as the price box shows it', () {
      for (final entry in cases['rates'] as List<dynamic>) {
        final [price as int, product as String?, label as String] = entry as List<dynamic>;
        expect(rateLabel(price, product), label);
      }
    });

    test('a product\'s varieties, from this server or one before them, and the row it becomes', () {
      final rui = Product.fromJson({'id': 'p', 'service': 'bazar', 'name': {'bn': 'রুই', 'en': 'Rohu'}, 'quantity': '1 কেজি', 'variety': 'দেশি', 'price': 350});
      expect([rui.variants.single.variety, rui.variants.single.price, rui.details], ['দেশি', 350, '1 কেজি · দেশি · ৳350']);
      final several = Product.fromJson({
        'id': 'q',
        'service': 'bazar',
        'name': {'bn': 'রুই', 'en': 'Rohu'},
        'quantity': '1 কেজি',
        'variants': [
          {'variety': 'পুকুরের', 'price': 345},
          {'variety': 'নদীর', 'price': 480, 'wholesalePrice': 400},
          {'variety': 'চাষের', 'price': null},
        ],
      });
      expect([several.variety, several.details], ['পুকুরের', '1 কেজি · ৳345–৳480']);
      // As a পাইকারি list shows it: at its পাইকারি prices, and none (never the খুচরা one) where staff set none.
      final bulk = several.wholesalePriced;
      expect([bulk.details, for (final variant in bulk.variants) (variant.variety, variant.price)], ['1 কেজি · ৳400', ('পুকুরের', null), ('নদীর', 400), ('চাষের', null)]);

      // A picked row keeps what its price needs, and loses it when the item box is typed over.
      final row = {...productRow(several, 'রুই'), 'quantity': '2 কেজি', 'variety': 'নদীর'};
      expect([rowPrice(productRow(several, 'রুই'), wholesale: false), rowPrice(row, wholesale: false), rowPrice({...row, 'variety': 'চাষের'}, wholesale: false)], [345, 960, null]);
      // It keeps both prices, whichever list it goes on.
      expect([rowPrice(productRow(several, 'রুই'), wholesale: true), rowPrice(row, wholesale: true)], [null, 800]);
      expect(rowPrice(dropProduct(row), wholesale: false), isNull);
      expect(dropProduct({...row, 'price': '350'}).keys, unorderedEquals(['name', 'quantity', 'variety']));
    });
  });
}
