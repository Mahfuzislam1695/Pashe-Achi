import 'models.dart';

// A bazar line's price from the product picked (owner's request: "2 কেজি" costs twice "1 কেজি"): a
// port of src/shared/bazar-price.ts with the same names, so the দর box, the bill and the order line
// the API prices agree. src/shared/bazar-price.cases.json holds the cases both test suites run
// (test/bazar_price_test.dart here).

/// A unit's kind: 'mass' (base grams), 'volume' (millilitres), 'count' (pieces) or 'other' (any
/// other word, which matches only itself). [text] is the word as shown.
class QuantityUnit {
  const QuantityUnit(this.kind, this.base, this.key, this.text);

  final String kind;
  final double base;
  final String key;
  final String text;
}

/// "2 কেজি" is amount 2 of কেজি; a bare number has no unit.
class Quantity {
  const Quantity(this.amount, this.unit);

  final double amount;
  final QuantityUnit? unit;
}

/// What a picked bazar product brings to its line: its usual quantity and its varieties.
typedef PricedProduct = ({String? quantity, List<ProductVariant> variants});

/// A line can ask for at most this many of the product's quantity; more is a typo, priced by staff.
const _maxFactor = 1000;

/// The API's largest amount (schemas/common.ts amount()).
const _maxPrice = 10000000;

const _banglaDigits = '০১২৩৪৫৬৭৮৯';

/// ড়, ঢ়, য় have a one-letter and a letter + nukta spelling; folding to the second makes both match.
const _nuktaLetters = {'ড়': 'ড়', 'ঢ়': 'ঢ়', 'য়': 'য়'};

/// Latin digits, single spaces, trimmed.
String _clean(String text) {
  final digits = text.replaceAllMapped(RegExp('[০-৯]'), (match) => '${_banglaDigits.indexOf(match[0]!)}');
  return digits.replaceAll(RegExp(r'\s+'), ' ').trim();
}

/// [_clean], then one spelling of ড়/ঢ়/য় and lower case: the form words are compared in.
String _fold(String text) => _clean(text).replaceAllMapped(RegExp('[ড়ঢ়য়]'), (match) => _nuktaLetters[match[0]!] ?? match[0]!).toLowerCase();

/// A unit's lookup key: folded, without spaces and dots ("কে.জি" is কেজি).
String _unitKey(String text) => _fold(text).replaceAll(RegExp(r'[\s.]'), '');

const _units = <(String, double, List<String>)>[
  ('mass', 1000.0, ['কেজি', 'কেজী', 'কিলো', 'কিলোগ্রাম', 'kg', 'kgs', 'kilo', 'kilogram', 'kilograms']),
  ('mass', 1.0, ['গ্রাম', 'গ্রা', 'g', 'gm', 'gms', 'gr', 'gram', 'grams']),
  ('mass', 250.0, ['পোয়া']),
  // The market's maund is 40 kg; wholesale lists are often written in it.
  ('mass', 40000.0, ['মণ', 'মন', 'maund', 'mon']),
  ('mass', 1000000.0, ['টন', 'ton', 'tons', 'tonne']),
  ('volume', 1000.0, ['লিটার', 'লি', 'l', 'lt', 'ltr', 'litre', 'liter', 'litres', 'liters']),
  ('volume', 1.0, ['মিলি', 'মিলিলিটার', 'ml']),
  ('count', 1.0, ['পিস', 'পিছ', 'পিচ', 'টি', 'টা', 'খানা', 'pc', 'pcs', 'piece', 'pieces']),
  ('count', 4.0, ['হালি', 'hali']),
  ('count', 12.0, ['ডজন', 'dozen', 'dz']),
  ('count', 2.0, ['জোড়া', 'pair', 'pairs']),
];

final _unitByKey = {
  for (final (kind, base, words) in _units)
    for (final word in words) _unitKey(word): (kind, base),
};

/// Amounts written as words; longer words first, so আধা wins over আধ.
final _amountWords = [
  for (final (word, amount) in const [
    ('আধা', 0.5),
    ('আধ', 0.5),
    ('হাফ', 0.5),
    ('half', 0.5),
    ('দেড়', 1.5),
    ('আড়াই', 2.5),
    ('এক', 1.0),
    ('দুই', 2.0),
    ('দু', 2.0),
    ('তিন', 3.0),
    ('চার', 4.0),
    ('পাঁচ', 5.0),
    ('ছয়', 6.0),
    ('সাত', 7.0),
    ('আট', 8.0),
    ('নয়', 9.0),
    ('দশ', 10.0),
  ])
    (_fold(word), amount),
]..sort((a, b) => b.$1.length - a.$1.length);

const _fractions = {'½': 0.5, '¼': 0.25, '¾': 0.75};

/// The unit a word names: a known one, or any other word, which matches only itself.
QuantityUnit? _toUnit(String rest) {
  final key = _unitKey(rest);
  if (key.isEmpty) return null;
  final known = _unitByKey[key];
  return known == null ? QuantityUnit('other', 1.0, key, rest) : QuantityUnit(known.$1, known.$2, key, rest);
}

/// Reads a quantity: "2 কেজি", "২ কেজি", "1.5 kg", "1/2 কেজি", "½ kg", "৫০০ গ্রাম", "আধা কেজি",
/// "দেড় কেজি", "2 হালি", "দুইটা", "3" or "কেজি" (one). Null when there is no amount to read.
Quantity? parseQuantity(String? text) {
  final folded = _fold(text ?? '');
  if (folded.isEmpty) return null;
  double? amount;
  var rest = folded;
  final number = RegExp(r'^(\d+(?:\.\d+)?)?\s*([½¼¾])?(?:\s*/\s*(\d+))?').firstMatch(folded);
  if (number != null && number[0]!.trim().isNotEmpty) {
    final whole = number[1];
    final fraction = number[2];
    final divisor = number[3];
    if (divisor != null && (whole == null || fraction != null)) return null;
    var value = (whole == null ? 0.0 : double.parse(whole)) + (fraction == null ? 0.0 : (_fractions[fraction] ?? 0.0));
    if (divisor != null) value /= double.parse(divisor);
    amount = value;
    rest = folded.substring(number[0]!.length).trim();
  } else {
    for (final (word, value) in _amountWords) {
      if (!folded.startsWith(word)) continue;
      final after = folded.substring(word.length);
      // A word must end there ("আট", not "আটা"), unless a unit follows at once ("দুইটা").
      if (after.isNotEmpty && !after.startsWith(' ') && !_unitByKey.containsKey(_unitKey(after))) continue;
      amount = value;
      rest = after.trim();
      break;
    }
  }
  final unit = _toUnit(rest);
  if (amount == null) {
    // A unit alone is one of it ("কেজি"); any other text has no amount.
    if (unit == null || unit.kind == 'other') return null;
    amount = 1.0;
  }
  return amount.isFinite && amount > 0 ? Quantity(amount, unit) : null;
}

/// How many of the product's quantity the line asks for: "2 কেজি" of "1 কেজি" is 2, "500 গ্রাম" is
/// 0.5. A bare number counts the product's quantity ("2" is twice it). Null when the two can't be
/// compared (কেজি against পিস, an amount that can't be read) or the answer is out of range.
double? quantityFactor(String? line, String? productQuantity) {
  if (_clean(line ?? '').isEmpty) return null;
  // The very words the product has (an empty quantity box filled on pick) are one of it, readable or not.
  if (_fold(line ?? '') == _fold(productQuantity ?? '')) return 1;
  final asked = parseQuantity(line);
  if (asked == null) return null;
  final usual = _clean(productQuantity ?? '').isNotEmpty ? parseQuantity(productQuantity) : const Quantity(1.0, null);
  if (usual == null) return null;
  final askedUnit = asked.unit;
  final usualUnit = usual.unit;
  double? factor;
  if (askedUnit == null) {
    factor = asked.amount;
  } else if (usualUnit == null || askedUnit.kind != usualUnit.kind) {
    factor = null;
  } else if (askedUnit.kind == 'other') {
    factor = askedUnit.key == usualUnit.key ? asked.amount / usual.amount : null;
  } else {
    factor = (asked.amount * askedUnit.base) / (usual.amount * usualUnit.base);
  }
  return factor != null && factor.isFinite && factor > 0 && factor <= _maxFactor ? factor : null;
}

/// How varieties are compared: trimmed, single-spaced, ignoring case and the spelling of ড়/ঢ়/য়.
String varietyKey(String? variety) => _fold(variety ?? '');

/// The variety a line names. A blank variety is the product's plain row, else its first. A product with
/// one row and no variety on it ignores the line's variety (that box is the customer's own note).
/// Anything else is the customer's own variety: null, for staff to price.
ProductVariant? pickVariant(List<ProductVariant> variants, String? variety) {
  if (variants.isEmpty) return null;
  final first = variants.first;
  if (variants.length == 1 && varietyKey(first.variety).isEmpty) return first;
  final key = varietyKey(variety);
  if (key.isEmpty) return variants.firstWhere((variant) => varietyKey(variant.variety).isEmpty, orElse: () => first);
  for (final variant in variants) {
    if (varietyKey(variant.variety) == key) return variant;
  }
  return null;
}

/// The line's price (৳): the variety's price times the amount, rounded to whole taka; null when any part is missing.
int? bazarLinePrice(PricedProduct product, {String? quantity, String? variety}) {
  final price = pickVariant(product.variants, variety)?.price;
  if (price == null) return null;
  final factor = quantityFactor(quantity, product.quantity);
  if (factor == null) return null;
  final total = (price * factor).round();
  return total <= _maxPrice ? total : null;
}

/// 1.5, 2, 0.25: at most two decimals, no trailing zeros (JavaScript's String of a number).
String _formatAmount(double value) {
  final rounded = (value * 100).round() / 100;
  return rounded == rounded.roundToDouble() ? '${rounded.toInt()}' : '$rounded';
}

/// The least a পাইকারি (wholesale) bazar list may weigh in all, in kg (owner's rule).
const minWholesaleKg = 10;

/// What a list weighs in kg, to the gram: the sum of the quantities written in a weight (কেজি, গ্রাম,
/// পোয়া, মণ, টন). Anything else (হালি, লিটার, আঁটি) and bare numbers don't count, since nobody can
/// tell their weight.
double listKg(Iterable<String?> quantities) {
  var grams = 0.0;
  for (final quantity in quantities) {
    final asked = parseQuantity(quantity);
    final unit = asked?.unit;
    if (asked != null && unit != null && unit.kind == 'mass') grams += asked.amount * unit.base;
  }
  return grams.round() / 1000;
}

const _measuredSteps = [0.5, 1.0, 1.5, 2.0, 3.0, 5.0];
const _countedSteps = [1, 2, 3, 4, 5, 10];

/// A পাইকারি list's quick picks, in kg whatever the product's usual weight.
const _wholesaleKg = [5, 10, 20, 30, 40, 50];

/// The quick picks a picked product's quantity box offers: for "1 কেজি", 500 গ্রাম, 1 কেজি, 1.5 কেজি,
/// 2 কেজি, 3 কেজি and 5 কেজি (in kg once 1000 g or more, in the product's script); for "1 হালি", 1 to
/// 5 and 10 হালি. None when the product's quantity has no unit to step by. On a পাইকারি list a product
/// sold by weight offers 5 to 50 কেজি instead.
List<String> quantityChoices(String? productQuantity, {bool wholesale = false}) {
  final usual = parseQuantity(productQuantity);
  final unit = usual?.unit;
  if (usual == null || unit == null) return const [];
  if (unit.kind == 'mass' || unit.kind == 'volume') {
    final bangla = RegExp('[ঀ-৿]').hasMatch(productQuantity ?? '');
    final (large, small) = unit.kind == 'mass' ? (bangla ? ('কেজি', 'গ্রাম') : ('kg', 'g')) : (bangla ? ('লিটার', 'মিলি') : ('L', 'ml'));
    if (wholesale && unit.kind == 'mass') return [for (final kg in _wholesaleKg) '$kg $large'];
    final base = usual.amount * unit.base;
    return {
      for (final step in _measuredSteps)
        if (base * step >= 1000) '${_formatAmount(base * step / 1000)} $large' else '${_formatAmount(base * step)} $small',
    }.toList();
  }
  return {for (final step in _countedSteps) '${_formatAmount(usual.amount * step)} ${unit.text}'}.toList();
}

/// A price for the product's quantity, as the দর box shows it when the amount can't be read: "৳345/কেজি", "৳120/500 গ্রাম".
String rateLabel(int price, String? productQuantity) {
  final usual = _clean(productQuantity ?? '');
  if (usual.isEmpty) return '৳$price';
  // "1 কেজি" reads as per কেজি.
  final per = RegExp(r'^1(?![\d./])\s*(.+)$').firstMatch(usual)?[1] ?? usual;
  return '৳$price/$per';
}
