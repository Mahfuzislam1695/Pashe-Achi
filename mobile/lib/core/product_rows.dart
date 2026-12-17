import 'dart:convert';

import 'bazar_price.dart';
import 'models.dart';

// A list row picked from the products keeps what its price needs (the website's lib/product-rows.ts),
// as text like every other box: 'productId', 'unit' (the product's quantity, which its prices are
// for) and 'variants' (its varieties and prices, as JSON). The দর box and the bill price the row from
// them ([rowPrice], the same bazarLinePrice the API uses), so a new quantity or variety reprices it at
// once. Typing in the item box drops all three: the customer's own item.

/// The hidden keys a picked product puts on its row.
const productRowKeyNames = ['productId', 'unit', 'variants'];

/// The hidden keys for a product.
Map<String, String> productRowKeys(Product product) => {
  'productId': product.id,
  'unit': product.quantity ?? '',
  'variants': jsonEncode([for (final variant in product.variants) variant.toJson()]),
};

/// A row without its product: the keys above, and 'price' (from a draft made before varieties).
Map<String, String> dropProduct(Map<String, String> row) => {...row}..removeWhere((key, _) => key == 'price' || productRowKeyNames.contains(key));

/// The picked product's quantity and varieties, or null for the customer's own item.
PricedProduct? rowProduct(Map<String, String> row) {
  final id = row['productId'] ?? '';
  final variants = row['variants'] ?? '';
  if (id.isEmpty || variants.isEmpty) return null;
  try {
    final list = jsonDecode(variants);
    if (list is! List) return null;
    final unit = row['unit'] ?? '';
    return (
      quantity: unit.isEmpty ? null : unit,
      variants: [for (final variant in list) ProductVariant.fromJson(variant is Map<String, dynamic> ? variant : const <String, dynamic>{})],
    );
  } on FormatException {
    return null;
  }
}

/// The row's price (৳): its variety's price times its amount; null when that can't be known (staff price it).
int? rowPrice(Map<String, String> row) {
  final product = rowProduct(row);
  return product == null ? null : bazarLinePrice(product, quantity: row['quantity'], variety: row['variety']);
}
