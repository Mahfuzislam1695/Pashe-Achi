import 'dart:math' as math;

import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../core/bazar_price.dart';
import '../core/delivery_hours.dart';
import '../core/domain.dart';
import '../core/format.dart';
import '../core/i18n.dart';
import '../core/models.dart';
import '../core/product_rows.dart';
import '../core/session.dart';
import '../core/validation.dart';
import 'lucide.dart';
import 'product_thumb.dart';
import 'theme.dart';
import 'widgets.dart';

/// One column of a line table.
class LineColumn {
  const LineColumn(this.key, this.label, {this.hint = '', this.flex = 10, this.optional = false});

  final String key;
  final String label;
  final String hint;
  final int flex;

  /// May stay blank (bazar's variety).
  final bool optional;
}

/// The bazar and medicine lists (the website's components/line-table.tsx): at least three rows, a
/// greyed price box that staff fill in, and "add more" always shown, enabled once the last row's
/// required boxes are filled. With [suggest], the name box suggests the products staff set up. On a
/// bazar row picked from them, a tap on the quantity or variety box offers quick picks with their
/// prices ([_ChoiceField]), and the price box shows the row's price (the variety's price times the
/// amount), or the variety's rate while the amount can't be read. A [wholesale] (পাইকারি) bazar list
/// suggests only what is also sold so, at its পাইকারি prices, and offers larger amounts.
class LineTable extends StatefulWidget {
  const LineTable({
    super.key,
    required this.columns,
    required this.rows,
    required this.onChanged,
    required this.addLabel,
    required this.tone,
    required this.priceLabel,
    this.suggest,
    this.wholesale = false,
  });

  final List<LineColumn> columns;
  final List<Map<String, String>> rows;
  final ValueChanged<List<Map<String, String>>> onChanged;
  final String addLabel;
  final String priceLabel;
  final ServiceTone tone;

  /// The service whose products the 'name' column suggests (bazar, medicine); null for none.
  final ServiceId? suggest;
  final bool wholesale;

  @override
  State<LineTable> createState() => _LineTableState();
}

class _LineTableState extends State<LineTable> {
  /// Always at least this many rows on screen; empty ones are ignored when the order is sent.
  static const _minRows = 3;

  /// The row number's column.
  static const _numberWidth = 22.0;

  final _controllers = <List<TextEditingController>>[];

  /// The draft's rows, plus empty ones up to [_minRows] (a new form, one reset after an order, an
  /// item added from Home). An empty row becomes part of the draft once typed into.
  List<Map<String, String>> get _rows => [
    ...widget.rows,
    for (var i = widget.rows.length; i < _minRows; i++) <String, String>{},
  ];

  @override
  void initState() {
    super.initState();
    _sync();
  }

  @override
  void didUpdateWidget(LineTable old) {
    super.didUpdateWidget(old);
    _sync();
  }

  /// Keeps one controller per box, following the draft (it resets after an order is sent).
  void _sync() {
    final rows = _rows;
    while (_controllers.length > rows.length) {
      for (final c in _controllers.removeLast()) {
        c.dispose();
      }
    }
    for (var i = 0; i < rows.length; i++) {
      if (i >= _controllers.length) {
        _controllers.add([for (final column in widget.columns) TextEditingController(text: rows[i][column.key] ?? '')]);
      } else {
        for (var j = 0; j < widget.columns.length; j++) {
          final value = rows[i][widget.columns[j].key] ?? '';
          if (_controllers[i][j].text != value) _controllers[i][j].text = value;
        }
      }
    }
  }

  @override
  void dispose() {
    for (final row in _controllers) {
      for (final c in row) {
        c.dispose();
      }
    }
    super.dispose();
  }

  void _edit(int row, String key, String value) {
    final rows = [for (final r in _rows) {...r}];
    // The customer's own text in the item box is no longer the picked product, nor its price.
    rows[row] = key == 'name' ? {...dropProduct(rows[row]), 'name': value} : {...rows[row], key: value};
    widget.onChanged(rows);
  }

  /// A suggested product: its name in the app's language, what its price needs (core/product_rows.dart),
  /// and its quantity, first variety, company and category in this table's boxes that are still empty
  /// (the customer's own text stays). A [variety] picked from the suggestions is the customer's choice
  /// ('' its plain row) and replaces the variety box.
  void _pick(int row, Product product, String name, {String? variety}) {
    final rows = [for (final r in _rows) {...r}];
    rows[row] = {...dropProduct(rows[row]), 'name': name, ...productRowKeys(product)};
    for (final MapEntry(:key, :value) in product.fills.entries) {
      if (widget.columns.any((column) => column.key == key) && (rows[row][key] ?? '').trim().isEmpty) rows[row][key] = value;
    }
    if (variety != null && widget.columns.any((column) => column.key == 'variety')) rows[row]['variety'] = variety;
    widget.onChanged(rows);
  }

  /// One numbered row. A bazar row picked from the products gets quick picks and its price.
  Widget _row(L10n l, int i, Map<String, String> row, Widget Function(int flex, Widget child) cell, int priceFlex) {
    final wholesale = widget.wholesale;
    final product = widget.suggest == ServiceId.bazar ? rowProduct(row, wholesale: wholesale) : null;
    final price = product == null ? null : bazarLinePrice(product, quantity: row['quantity'], variety: row['variety']);
    final variantPrice = product == null ? null : pickVariant(product.variants, row['variety'])?.price;
    // A price known for the variety but not the amount ("বড় দেখে"): the rate, for staff to price the line.
    final shown = price != null ? '৳$price' : (product != null && variantPrice != null ? rateLabel(variantPrice, product.quantity) : null);
    final varieties = product == null ? const <_Choice>[] : _varietyPicks(product, row, l.t('দর পরে', 'priced later'));
    // None for a product whose amount can't be counted (no quantity, or a word of its own): a plain box then.
    final quantities = product == null ? const <_Choice>[] : _quantityPicks(product, row, wholesale: wholesale);
    final item = (row['name'] ?? '').trim();
    Widget box(int j) {
      final column = widget.columns[j];
      if (widget.suggest != null && column.key == 'name') {
        return _ProductField(
          service: widget.suggest!,
          wholesale: wholesale,
          controller: _controllers[i][j],
          decoration: _boxDecoration(column.hint),
          onChanged: (value) => _edit(i, 'name', value),
          onPicked: (picked, name, variety) => _pick(i, picked, name, variety: variety),
        );
      }
      final choices = switch (column.key) {
        'quantity' => quantities,
        'variety' => varieties,
        _ => const <_Choice>[],
      };
      if (choices.isNotEmpty) {
        return _ChoiceField(
          controller: _controllers[i][j],
          decoration: _boxDecoration(column.hint),
          title: item.isEmpty ? column.label : '${column.label} · $item',
          choices: choices,
          onChanged: (value) => _edit(i, column.key, value),
        );
      }
      return TextField(
        controller: _controllers[i][j],
        onChanged: (value) => _edit(i, column.key, value),
        style: const TextStyle(fontSize: 13),
        textInputAction: TextInputAction.next,
        decoration: _boxDecoration(column.hint),
      );
    }

    return Padding(
      padding: const EdgeInsets.only(top: 8),
      child: Row(
        children: [
          SizedBox(width: _numberWidth, child: Text(l.rowNumber(i), style: const TextStyle(fontSize: 12, color: Kf.muted, fontWeight: FontWeight.w600))),
          for (var j = 0; j < widget.columns.length; j++) cell(widget.columns[j].flex, box(j)),
          // Staff price every line; the customer never sends prices. A picked bazar product shows its
          // price here, which the order line starts from.
          cell(priceFlex, _priceBox(widget.priceLabel, shown, rate: price == null)),
        ],
      ),
    );
  }

  bool get _lastComplete {
    final last = _rows.last;
    return widget.columns.where((c) => !c.optional).every((c) => (last[c.key] ?? '').trim().isNotEmpty);
  }

  @override
  Widget build(BuildContext context) {
    return Consumer(
      builder: (context, ref, _) {
        final l = ref.watch(l10nProvider);
        final tone = widget.tone;
        final rows = _rows;
        // A পাইকারি list's prices are longer (৳13000).
        final priceFlex = widget.wholesale ? 9 : 8;
        Widget cell(int flex, Widget child) => Expanded(flex: flex, child: Padding(padding: const EdgeInsets.symmetric(horizontal: 2), child: child));
        // Headings wrap between words; a one-word heading too wide for its column ("Quantity")
        // shrinks instead of breaking in the middle of the word.
        Widget heading(String text) {
          final label = Text(text, style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700, color: tone.ink, height: 1.25));
          return text.trim().contains(' ') ? label : FittedBox(fit: BoxFit.scaleDown, alignment: AlignmentDirectional.centerStart, child: label);
        }
        return Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Container(
              padding: const EdgeInsets.symmetric(vertical: 8, horizontal: 4),
              decoration: BoxDecoration(color: tone.soft, borderRadius: BorderRadius.circular(10), border: Border.all(color: tone.line)),
              child: Row(
                children: [
                  const SizedBox(width: _numberWidth),
                  for (final column in widget.columns) cell(column.flex, heading(column.label)),
                  cell(priceFlex, heading(widget.priceLabel)),
                ],
              ),
            ),
            for (var i = 0; i < rows.length && i < _controllers.length; i++) _row(l, i, rows[i], cell, priceFlex),
            // Always shown; enabled once the last row's required boxes are filled.
            Align(
              alignment: Alignment.centerLeft,
              child: TextButton.icon(
                onPressed: _lastComplete ? () => widget.onChanged([...rows, <String, String>{}]) : null,
                icon: const Icon(LucideIcons.plus, size: 15),
                label: Text(widget.addLabel),
              ),
            ),
          ],
        );
      },
    );
  }
}

/// A quick pick: the text it puts in the box, what it costs or is ([hint]), and whether the box already says it.
typedef _Choice = ({String value, String? hint, bool current});

/// The quantity box's quick picks for a picked product (500 গ্রাম, 1 কেজি, 2 কেজি …), each with its
/// price for the row's variety; larger ones on a [wholesale] list.
List<_Choice> _quantityPicks(PricedProduct product, Map<String, String> row, {required bool wholesale}) {
  final asked = quantityFactor(row['quantity'], product.quantity);
  return [
    for (final value in quantityChoices(product.quantity, wholesale: wholesale))
      (
        value: value,
        hint: switch (bazarLinePrice(product, quantity: value, variety: row['variety'])) {
          final int price => '৳$price',
          null => null,
        },
        current: asked != null && quantityFactor(value, product.quantity) == asked,
      ),
  ];
}

/// The variety box's quick picks: the product's named varieties, each with its price for the product's
/// quantity, or [later] without one.
List<_Choice> _varietyPicks(PricedProduct product, Map<String, String> row, String later) => [
  for (final variant in product.variants)
    if ((variant.variety ?? '').isNotEmpty)
      (
        value: variant.variety!,
        hint: variant.price == null ? later : rateLabel(variant.price!, product.quantity),
        current: varietyKey(variant.variety) == varietyKey(row['variety']),
      ),
];

/// A line table's price box: never typed into. Empty it shows a muted ৳; with a picked product, its
/// price (shrunk to fit the narrow column), or muted, the variety's rate ([rate]) while the amount
/// can't be read.
Widget _priceBox(String label, String? text, {bool rate = false}) {
  final priced = (text ?? '').isNotEmpty;
  final box = Container(
    height: 44,
    alignment: Alignment.center,
    padding: const EdgeInsets.symmetric(horizontal: 4),
    decoration: BoxDecoration(
      color: priced ? Kf.surface : Kf.surface3,
      borderRadius: BorderRadius.circular(10),
      border: Border.all(color: priced ? Kf.lineStrong : Kf.line),
    ),
    child: priced
        ? FittedBox(
            fit: BoxFit.scaleDown,
            child: Text(
              text!,
              style: rate ? const TextStyle(color: Kf.muted, fontWeight: FontWeight.w500, fontSize: 12) : const TextStyle(color: Kf.ink, fontWeight: FontWeight.w600, fontSize: 13),
            ),
          )
        : const Text('৳', style: TextStyle(color: Kf.muted3)),
  );
  return priced ? Semantics(label: '$label $text', excludeSemantics: true, child: box) : ExcludeSemantics(child: box);
}

/// A picked bazar product's quantity or variety box (the website's ChoiceInput; owner's request:
/// quick picks). A tap opens a sheet of choices with their prices, big enough to tap in a narrow
/// column; "নিজে লিখুন" closes it and lets the customer type in the box instead.
class _ChoiceField extends ConsumerStatefulWidget {
  const _ChoiceField({required this.controller, required this.decoration, required this.title, required this.choices, required this.onChanged});

  final TextEditingController controller;
  final InputDecoration decoration;

  /// The sheet's heading: the column and the item ("পরিমাণ · রুই মাছ").
  final String title;
  final List<_Choice> choices;
  final ValueChanged<String> onChanged;

  @override
  ConsumerState<_ChoiceField> createState() => _ChoiceFieldState();
}

class _ChoiceFieldState extends ConsumerState<_ChoiceField> {
  final _focus = FocusNode();

  /// After "নিজে লিখুন": the box takes typing until it loses focus.
  bool _typing = false;

  @override
  void initState() {
    super.initState();
    _focus.addListener(() {
      if (!_focus.hasFocus && _typing) setState(() => _typing = false);
    });
  }

  @override
  void dispose() {
    _focus.dispose();
    super.dispose();
  }

  Future<void> _open() async {
    final l = ref.read(l10nProvider);
    // null: the sheet was closed; '': type it instead.
    final picked = await showModalBottomSheet<String>(
      context: context,
      isScrollControlled: true,
      builder: (context) => SafeArea(
        child: ConstrainedBox(
          constraints: BoxConstraints(maxHeight: MediaQuery.sizeOf(context).height * 0.7),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Padding(
                padding: const EdgeInsets.fromLTRB(20, 18, 20, 6),
                child: Text(widget.title, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700, color: Kf.navy)),
              ),
              Flexible(
                child: ListView(
                  shrinkWrap: true,
                  children: [
                    for (final choice in widget.choices)
                      ListTile(
                        contentPadding: const EdgeInsets.symmetric(horizontal: 20),
                        selected: choice.current,
                        title: Text(choice.value, style: TextStyle(fontWeight: choice.current ? FontWeight.w700 : FontWeight.w500, color: choice.current ? Kf.navy : Kf.ink)),
                        trailing: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            if (choice.hint != null) Text(choice.hint!, style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w600, color: Kf.muted)),
                            if (choice.current) ...[const SizedBox(width: 10), const Icon(LucideIcons.check, size: 18, color: Kf.navy)],
                          ],
                        ),
                        onTap: () => Navigator.of(context).pop(choice.value),
                      ),
                  ],
                ),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(12, 4, 12, 8),
                child: TextButton(onPressed: () => Navigator.of(context).pop(''), child: Text(l.t('নিজে লিখুন', 'Type it yourself'))),
              ),
            ],
          ),
        ),
      ),
    );
    if (!mounted || picked == null) return;
    if (picked.isNotEmpty) {
      widget.onChanged(picked);
      return;
    }
    // Typing: the box becomes editable, then takes focus again so the keyboard opens.
    _focus.unfocus();
    setState(() => _typing = true);
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) _focus.requestFocus();
    });
  }

  @override
  Widget build(BuildContext context) => TextField(
    controller: widget.controller,
    focusNode: _focus,
    readOnly: !_typing,
    showCursor: _typing,
    onTap: _typing ? null : _open,
    onChanged: widget.onChanged,
    style: const TextStyle(fontSize: 13),
    textInputAction: TextInputAction.next,
    decoration: widget.decoration,
  );
}

/// A line table box.
InputDecoration _boxDecoration(String hint) => InputDecoration(
  hintText: hint,
  // The theme's hint is a size larger; in these narrow cells "1 কেজি" would be cut.
  hintStyle: const TextStyle(color: Kf.muted2, fontSize: 13, letterSpacing: 0),
  contentPadding: const EdgeInsets.symmetric(horizontal: 7, vertical: 12),
  border: OutlineInputBorder(borderRadius: BorderRadius.circular(10), borderSide: const BorderSide(color: Kf.fieldLine)),
  enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(10), borderSide: const BorderSide(color: Kf.fieldLine)),
);

/// What a suggestion picks: a product, or one of its varieties ('' for its plain row).
typedef _Suggestion = ({Product product, String? variety});

/// The item box of the bazar and medicine lists: as the customer types, the products staff set up
/// (GET /products) show under it; picking one fills the row. A product with varieties shows once,
/// with each variety its own line and price (owner's request: show the varieties), so picking one
/// fills the variety too. Typing anything else still works. On a [wholesale] (পাইকারি) list only what is
/// also sold so is suggested, at its পাইকারি prices.
class _ProductField extends ConsumerStatefulWidget {
  const _ProductField({
    required this.service,
    this.wholesale = false,
    required this.controller,
    required this.decoration,
    required this.onChanged,
    required this.onPicked,
  });

  final ServiceId service;
  final bool wholesale;
  final TextEditingController controller;
  final InputDecoration decoration;
  final ValueChanged<String> onChanged;
  final void Function(Product product, String name, String? variety) onPicked;

  @override
  ConsumerState<_ProductField> createState() => _ProductFieldState();
}

class _ProductFieldState extends ConsumerState<_ProductField> {
  final _focus = FocusNode();

  /// The newest question asked; an older answer is dropped.
  int _asked = 0;

  @override
  void dispose() {
    _focus.dispose();
    super.dispose();
  }

  /// Waits for a pause in typing, then asks the server. Any failure suggests nothing. A product with
  /// varieties becomes one suggestion per variety.
  Future<Iterable<_Suggestion>> _suggestions(TextEditingValue value) async {
    final query = value.text.trim();
    final asked = ++_asked;
    if (query.isEmpty) return const [];
    await Future<void>.delayed(const Duration(milliseconds: 250));
    if (!mounted || asked != _asked) return const [];
    try {
      final products = await ref.read(apiProvider).products(widget.service, query, wholesale: widget.wholesale);
      if (!mounted || asked != _asked) return const [];
      final l = ref.read(l10nProvider);
      // What the customer already typed, with nothing to add, isn't worth suggesting.
      final shown = products.where((product) => product.details.isNotEmpty || l.text(product.name) != query);
      return <_Suggestion>[
        for (final product in shown) ...[
          if (product.choices.isEmpty) (product: product, variety: null),
          for (final variant in product.choices) (product: product, variety: variant.variety ?? ''),
        ],
      ];
    } catch (_) {
      return const [];
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = ref.watch(l10nProvider);
    // Shown at this list's prices; a pick hands over the product with both.
    String detailsOf(Product product) => (widget.wholesale ? product.wholesalePriced : product).details;
    return RawAutocomplete<_Suggestion>(
      textEditingController: widget.controller,
      focusNode: _focus,
      optionsBuilder: _suggestions,
      displayStringForOption: (option) => l.text(option.product.name),
      onSelected: (option) => widget.onPicked(option.product, l.text(option.product.name), option.variety),
      fieldViewBuilder: (context, controller, focusNode, onFieldSubmitted) => TextField(
        controller: controller,
        focusNode: focusNode,
        onChanged: widget.onChanged,
        style: const TextStyle(fontSize: 13),
        textInputAction: TextInputAction.next,
        decoration: widget.decoration,
      ),
      optionsViewBuilder: (context, onSelected, options) => Align(
        alignment: AlignmentDirectional.topStart,
        child: Padding(
          padding: const EdgeInsets.only(top: 4),
          child: Material(
            color: Kf.surface,
            elevation: 6,
            shadowColor: const Color(0x3318383C),
            borderRadius: BorderRadius.circular(12),
            clipBehavior: Clip.antiAlias,
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxHeight: 300, minWidth: 200),
              child: ListView(
                padding: const EdgeInsets.symmetric(vertical: 4),
                shrinkWrap: true,
                children: [
                  for (final (i, option) in options.indexed)
                    if (option.variety != null) ...[
                      // A product with varieties: its name once, above its first variety.
                      if (i == 0 || options.elementAt(i - 1).product.id != option.product.id) _SuggestionHead(product: option.product),
                      _variantLine(l, option, () => onSelected(option)),
                    ] else
                    InkWell(
                      onTap: () => onSelected(option),
                      child: Padding(
                        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 9),
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            if (option.product.imageUrl != null) ...[
                              ProductThumb(product: option.product, size: 32),
                              const SizedBox(width: 10),
                            ],
                            Flexible(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  Text(l.text(option.product.name), maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w600, color: Kf.ink)),
                                  if (detailsOf(option.product).isNotEmpty)
                                    Text(detailsOf(option.product), maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 11.5, color: Kf.muted)),
                                ],
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }

  /// One of a product's varieties in the suggestions: its name and price, under the product's head.
  Widget _variantLine(L10n l, _Suggestion option, VoidCallback onTap) {
    final product = widget.wholesale ? option.product.wholesalePriced : option.product;
    final variant = product.choices.firstWhere((v) => (v.variety ?? '') == option.variety, orElse: () => const ProductVariant());
    final label = varietyLabel(l, option.variety);
    final price = varietyPrice(l, variant);
    return Semantics(
      button: true,
      label: [l.text(option.product.name), label, price].join(', '),
      excludeSemantics: true,
      child: InkWell(
        onTap: onTap,
        child: ConstrainedBox(
          constraints: const BoxConstraints(minHeight: 44),
          child: Padding(
            padding: EdgeInsetsDirectional.only(start: option.product.imageUrl != null ? 54 : 24, end: 12),
            child: Row(
              children: [
                Expanded(child: Text(label, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w500, color: Kf.ink))),
                const SizedBox(width: 12),
                Text(price, style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600, color: Kf.muted)),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// A product with varieties in the suggestions: its picture, name and what the prices are for. Not
/// pickable itself; its varieties under it are.
class _SuggestionHead extends ConsumerWidget {
  const _SuggestionHead({required this.product});

  final Product product;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = ref.watch(l10nProvider);
    final per = pricesPer(l, product);
    return Padding(
      padding: const EdgeInsets.fromLTRB(12, 9, 12, 2),
      child: Row(
        children: [
          if (product.imageUrl != null) ...[
            ProductThumb(product: product, size: 32),
            const SizedBox(width: 10),
          ],
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(l.text(product.name), maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w600, color: Kf.ink)),
                if (per != null) Text(per, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 11.5, color: Kf.muted)),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// ডেলিভারির ধরন (the website's DeliveryOptionPicker): the types staff made in Catalog for the
/// service (নরমাল, ইমার্জেন্সি, …), as cards with their charge; an এখনই type is marked in red.
/// Nothing when there is no choice to make.
class DeliveryOptionPicker extends ConsumerWidget {
  const DeliveryOptionPicker({super.key, required this.options, required this.value, required this.onChanged, required this.tone});

  final List<DeliveryOption> options;
  final DeliveryOption? value;
  final ValueChanged<String> onChanged;
  final ServiceTone tone;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    if (options.length < 2) return const SizedBox.shrink();
    final l = ref.watch(l10nProvider);

    Widget card(DeliveryOption option) {
      final selected = option.id == value?.id;
      final (color, soft, ink) = option.asap ? (Kf.danger, Kf.dangerSoft, Kf.dangerInk) : (tone.color, tone.soft, tone.ink);
      final hint = option.asap ? l.t('এখনই, যত দ্রুত সম্ভব', 'Now, as soon as possible') : l.t('তারিখ ও সময় বেছে নিন', 'Pick a date and time');
      return Semantics(
        button: true,
        selected: selected,
        inMutuallyExclusiveGroup: true,
        label: '${l.text(option.name)}, ${l.taka(option.fee)}, $hint',
        excludeSemantics: true,
        child: Material(
          color: selected ? soft : Kf.surface,
          borderRadius: BorderRadius.circular(Kf.radiusControl),
          child: InkWell(
            borderRadius: BorderRadius.circular(Kf.radiusControl),
            onTap: () => onChanged(option.id),
            child: Container(
              constraints: const BoxConstraints(minHeight: 56),
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(Kf.radiusControl),
                border: Border.all(color: selected ? color : Kf.lineStrong, width: selected ? 1.6 : 1),
              ),
              child: Row(
                children: [
                  Icon(option.asap ? LucideIcons.zap : LucideIcons.clock, size: 18, color: selected || option.asap ? color : Kf.muted2),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Text(l.text(option.name), style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w700, color: Kf.navy)),
                        const SizedBox(height: 1),
                        Text(hint, style: const TextStyle(fontSize: 11.5, color: Kf.muted, height: 1.3)),
                      ],
                    ),
                  ),
                  const SizedBox(width: 8),
                  Text(l.taka(option.fee), style: TextStyle(fontSize: 14, fontWeight: FontWeight.w700, color: selected ? ink : Kf.navy)),
                ],
              ),
            ),
          ),
        ),
      );
    }

    return LabeledField(
      label: l.t('ডেলিভারির ধরন', 'Delivery type'),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          for (final (index, option) in options.indexed) ...[if (index > 0) const SizedBox(height: 8), card(option)],
        ],
      ),
    );
  }
}

/// The bazar, medicine and LPG forms' delivery (the website's ListDelivery): the type, then the date and
/// time, or for an এখনই type a note that it comes as soon as possible (the server gives the order
/// today and the time it is sent).
class ListDeliveryField extends ConsumerWidget {
  const ListDeliveryField({
    super.key,
    required this.options,
    required this.option,
    required this.onOption,
    required this.schedule,
    required this.onSchedule,
    required this.tone,
  });

  final List<DeliveryOption> options;
  final DeliveryOption? option;
  final ValueChanged<String> onOption;
  final Schedule schedule;
  final ValueChanged<Schedule> onSchedule;
  final ServiceTone tone;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = ref.watch(l10nProvider);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (options.length > 1) ...[DeliveryOptionPicker(options: options, value: option, onChanged: onOption, tone: tone), const SizedBox(height: 14)],
        if (option?.asap ?? false)
          Semantics(
            liveRegion: true,
            child: NoteBox(
              text: l.t('যত দ্রুত সম্ভব ডেলিভারি করা হবে। তারিখ ও সময় দিতে হবে না।', 'We will deliver as soon as possible. No date or time needed.'),
              icon: LucideIcons.zap,
              tone: NoteTone.coral,
            ),
          )
        else
          ScheduleField(value: schedule, onChanged: onSchedule),
      ],
    );
  }
}

/// Delivery date and time: the date from today (Bangladesh), any time of day (owner's rule).
class ScheduleField extends ConsumerWidget {
  const ScheduleField({super.key, required this.value, required this.onChanged, this.dateLabel, this.timeLabel});

  final Schedule value;
  final ValueChanged<Schedule> onChanged;
  final String? dateLabel;
  final String? timeLabel;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = ref.watch(l10nProvider);
    final localizations = MaterialLocalizations.of(context);
    final time = _parseTime(value.time);

    Widget box({required IconData icon, required String text, required bool empty, required VoidCallback onTap, required String label}) {
      return LabeledField(
        label: label,
        child: Semantics(
          button: true,
          label: '$label, $text',
          excludeSemantics: true,
          child: Material(
            color: Kf.surface,
            borderRadius: BorderRadius.circular(Kf.radiusControl),
            child: InkWell(
              borderRadius: BorderRadius.circular(Kf.radiusControl),
              onTap: onTap,
              child: Container(
                height: 48,
                padding: const EdgeInsets.symmetric(horizontal: 12),
                decoration: BoxDecoration(borderRadius: BorderRadius.circular(Kf.radiusControl), border: Border.all(color: Kf.fieldLine)),
                child: Row(
                  children: [
                    Icon(icon, size: 16, color: empty ? Kf.muted2 : Kf.blue),
                    const SizedBox(width: 8),
                    Expanded(child: Text(text, maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 13.5, color: empty ? Kf.muted2 : Kf.ink))),
                  ],
                ),
              ),
            ),
          ),
        ),
      );
    }

    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Expanded(
          child: box(
            label: dateLabel ?? l.t('ডেলিভারি তারিখ', 'Delivery date'),
            icon: LucideIcons.calendarDays,
            empty: value.date.isEmpty,
            text: value.date.isEmpty ? l.t('তারিখ বাছুন', 'Pick a date') : l.formatDate(value.date),
            onTap: () async {
              final now = nowInDhaka();
              final today = DateTime(now.year, now.month, now.day);
              final current = DateTime.tryParse(value.date);
              final picked = await showDatePicker(
                context: context,
                firstDate: today,
                lastDate: today.add(const Duration(days: 365)),
                initialDate: current != null && !current.isBefore(today) ? current : today,
              );
              if (picked != null) onChanged(value.copyWith(date: isoDate(picked)));
            },
          ),
        ),
        const SizedBox(width: 10),
        Expanded(
          child: box(
            label: timeLabel ?? l.t('ডেলিভারি টাইম', 'Delivery time'),
            icon: LucideIcons.clock,
            empty: time == null,
            text: time == null ? l.t('সময় বাছুন', 'Pick a time') : localizations.formatTimeOfDay(time),
            onTap: () async {
              final picked = await showTimePicker(context: context, initialTime: time ?? const TimeOfDay(hour: 10, minute: 0));
              if (picked != null) onChanged(value.copyWith(time: hhmm(picked.hour, picked.minute)));
            },
          ),
        ),
      ],
    );
  }

  static TimeOfDay? _parseTime(String value) {
    final match = RegExp(r'^(\d{2}):(\d{2})$').firstMatch(value);
    return match == null ? null : TimeOfDay(hour: int.parse(match[1]!), minute: int.parse(match[2]!));
  }
}

/// The "… ডেলিভারির সময় সূচী" notice as running text (the website's DeliveryHoursNotice); with the
/// phone's animations switched off, the whole sentence standing still. Nothing when the service takes
/// any time.
class DeliveryHoursNote extends ConsumerWidget {
  const DeliveryHoursNote({super.key, required this.service, required this.windows});

  final ServiceId service;
  final List<DeliveryWindow> windows;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final notice = deliveryHoursNotice(service, windows);
    if (notice == null) return const SizedBox.shrink();
    final text = ref.watch(l10nProvider).text(notice);
    if (MediaQuery.disableAnimationsOf(context)) return NoteBox(text: text, icon: LucideIcons.clock, tone: NoteTone.orange);
    return RunningNote(text: text);
  }
}

/// One line of text that scrolls left in a loop, two copies after each other, in the delivery hours'
/// orange. A tap pauses it and the next one lets it run again.
class RunningNote extends StatefulWidget {
  const RunningNote({super.key, required this.text});

  final String text;

  @override
  State<RunningNote> createState() => _RunningNoteState();
}

class _RunningNoteState extends State<RunningNote> with SingleTickerProviderStateMixin {
  static const _style = TextStyle(color: Kf.orangeInk, fontSize: 12.5, height: 1.55);

  /// The space after each copy (the website's 56px).
  static const _gap = 56.0;

  late final AnimationController _controller = AnimationController(vsync: this, duration: _duration)..repeat();
  bool _paused = false;

  /// The same speed for any length: about 6 characters a second, and 8 seconds at least.
  Duration get _duration => Duration(seconds: math.max(8, (widget.text.length / 6).round()));

  @override
  void didUpdateWidget(RunningNote old) {
    super.didUpdateWidget(old);
    if (old.text == widget.text) return;
    _controller.duration = _duration;
    if (!_paused) _controller.repeat();
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  void _toggle() {
    setState(() => _paused = !_paused);
    if (_paused) {
      _controller.stop();
    } else {
      _controller.repeat();
    }
  }

  @override
  Widget build(BuildContext context) {
    // One copy's width, so a loop moves the text by exactly one copy and its gap.
    final painter = TextPainter(
      text: TextSpan(text: widget.text, style: DefaultTextStyle.of(context).style.merge(_style)),
      textDirection: Directionality.of(context),
      textScaler: MediaQuery.textScalerOf(context),
      maxLines: 1,
    )..layout();
    final step = painter.width + _gap;
    final height = painter.height;
    painter.dispose();

    return Semantics(
      label: widget.text,
      excludeSemantics: true,
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTap: _toggle,
        child: Container(
          width: double.infinity,
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
          decoration: BoxDecoration(color: Kf.orangeSoft, border: Border.all(color: Kf.orangeLine), borderRadius: BorderRadius.circular(12)),
          child: Row(
            children: [
              const Icon(LucideIcons.clock, size: 16, color: Kf.orangeInk),
              const SizedBox(width: 8),
              Expanded(
                child: ClipRect(
                  child: SizedBox(
                    height: height,
                    child: AnimatedBuilder(
                      animation: _controller,
                      builder: (context, child) => Transform.translate(offset: Offset(-_controller.value * step, 0), child: child),
                      child: OverflowBox(
                        alignment: Alignment.centerLeft,
                        minWidth: 0,
                        maxWidth: double.infinity,
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            for (var copy = 0; copy < 2; copy++)
                              Padding(
                                padding: const EdgeInsets.only(right: _gap),
                                child: Text(widget.text, maxLines: 1, softWrap: false, style: _style),
                              ),
                          ],
                        ),
                      ),
                    ),
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// A bill line: a number as it is (the sketches print no currency on lines), or text still to come (orange).
class BillLine {
  const BillLine(this.label, {this.amount, this.pending, this.discount = 0});

  final String label;
  final int? amount;
  final String? pending;

  /// What a free delivery takes off [amount]: the line shows both.
  final int discount;
}

/// An amount, or with a free delivery the charge struck through and then ফ্রি (or what is left to pay).
class ChargeText extends ConsumerWidget {
  const ChargeText(this.amount, {super.key, this.discount = 0, required this.format, required this.style});

  final int amount;
  final int discount;
  final String Function(int amount) format;
  final TextStyle style;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    if (discount <= 0) return Text(format(amount), style: style);
    final l = ref.watch(l10nProvider);
    final now = discount >= amount ? l.t('ফ্রি', 'Free') : format(amount - discount);
    return Text.rich(
      TextSpan(
        children: [
          TextSpan(
            text: format(amount),
            style: const TextStyle(color: Kf.muted, fontWeight: FontWeight.w500, decoration: TextDecoration.lineThrough, decorationColor: Kf.muted),
          ),
          TextSpan(text: ' $now', style: const TextStyle(color: Kf.greenInk, fontWeight: FontWeight.w700)),
        ],
      ),
      style: style,
      semanticsLabel: l.t('${format(amount)}-এর বদলে $now', '$now instead of ${format(amount)}'),
    );
  }
}

/// Under a bill with a free delivery: what it saves.
class FreeDeliveryNote extends ConsumerWidget {
  const FreeDeliveryNote(this.discount, {super.key});

  final int discount;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = ref.watch(l10nProvider);
    return NoteBox(icon: LucideIcons.gift, tone: NoteTone.green, text: l.t('ফ্রি ডেলিভারিতে ${l.taka(discount)} বাঁচল', 'Your free delivery saves ${l.taka(discount)}'));
  }
}

/// The bill, right-aligned: its lines, a navy rule and the total (the website's BillSummary).
class BillSummary extends StatelessWidget {
  const BillSummary({super.key, required this.lines, required this.totalLabel, required this.total, this.withCurrency});

  final List<BillLine> lines;
  final String totalLabel;

  /// The bill, already less any free delivery.
  final String total;

  /// Lines formatted as money (the price card does this).
  final String Function(int amount)? withCurrency;

  @override
  Widget build(BuildContext context) {
    return Align(
      alignment: Alignment.centerRight,
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 300),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            for (final line in lines)
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 4),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Expanded(child: Text(line.label, style: const TextStyle(fontSize: 13, color: Kf.ink2))),
                    const SizedBox(width: 12),
                    if (line.pending case final pending?)
                      Text(pending, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: Kf.orangeInk))
                    else
                      ChargeText(
                        line.amount ?? 0,
                        discount: line.discount,
                        format: withCurrency ?? (amount) => '$amount',
                        style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: Kf.ink),
                      ),
                  ],
                ),
              ),
            const Padding(padding: EdgeInsets.symmetric(vertical: 6), child: Divider(color: Kf.navy, thickness: 2, height: 2)),
            // The label keeps its own width and the total takes the rest, so "230 টাকা + বাজারের দাম"
            // stays on one line.
            Row(
              children: [
                Text(totalLabel, style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w700, color: Kf.navy)),
                const SizedBox(width: 12),
                Expanded(child: Text(total, textAlign: TextAlign.right, style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w700, color: Kf.blue))),
              ],
            ),
            for (final line in lines)
              if (line.discount > 0) Padding(padding: const EdgeInsets.only(top: 10), child: FreeDeliveryNote(line.discount)),
          ],
        ),
      ),
    );
  }
}

/// "We will check the prices and send you the full bill" (medicine, shifting). The bazar form has none
/// (owner's request): its bill adds up the prices of the products picked.
class QuoteNotice extends ConsumerWidget {
  const QuoteNotice(this.service, {super.key});

  final ServiceId service;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = ref.watch(l10nProvider);
    final shared = l.t(
      'অর্ডার পাঠালে আমরা দাম যাচাই করে পুরো বিল জানাব। দাম দেখে আপনি কনফার্ম করলে তবেই অর্ডার বুক হবে।',
      'Send the order and we will check the prices and send you the full bill. It is booked only after you confirm it.',
    );
    final own = switch (service) {
      ServiceId.shifting => l.t(
        'গাড়ী ভাড়া Loading ও Unloading Area-র দূরত্ব দেখে ঠিক হবে; লেবার ও ফ্লোরের খরচ উপরের রেটেই।',
        'The vehicle rent depends on the distance between the loading and unloading areas; labour and floors are charged at the rates shown.',
      ),
      ServiceId.medicine => l.t('দূরত্ব অনুযায়ী ডেলিভারী চার্জ বদলাতে পারে; বিলে তা দেখতে পাবেন।', 'The delivery charge may change with the distance; the bill shows it.'),
      // Parcel and LPG have their exact price at once.
      ServiceId.bazar || ServiceId.parcel || ServiceId.lpg => '',
    };
    return NoteBox(text: own.isEmpty ? shared : '$shared $own', icon: LucideIcons.info);
  }
}

/// A count with − and + (labourers, floors).
class CountStepper extends ConsumerWidget {
  const CountStepper({super.key, required this.value, required this.onChanged, required this.max, required this.label});

  final int value;
  final ValueChanged<int> onChanged;
  final int max;
  final String label;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = ref.watch(l10nProvider);
    Widget button(IconData icon, String tip, int? next) => IconButton(
      tooltip: tip,
      visualDensity: VisualDensity.compact,
      style: IconButton.styleFrom(minimumSize: const Size(40, 44), foregroundColor: Kf.blue),
      onPressed: next == null
          ? null
          : () {
              HapticFeedback.selectionClick();
              onChanged(next);
            },
      icon: Icon(icon, size: 16),
    );
    return Semantics(
      label: label,
      value: '$value',
      child: Container(
        height: 46,
        decoration: BoxDecoration(color: Kf.surface, borderRadius: BorderRadius.circular(Kf.radiusControl), border: Border.all(color: Kf.fieldLine)),
        child: Row(
          children: [
            button(LucideIcons.minus, l.t('$label কমান', 'Fewer: $label'), value > 0 ? value - 1 : null),
            Expanded(child: Text('$value', textAlign: TextAlign.center, style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w700, color: Kf.navy))),
            button(LucideIcons.plus, l.t('$label বাড়ান', 'More: $label'), value < max ? value + 1 : null),
          ],
        ),
      ),
    );
  }
}
