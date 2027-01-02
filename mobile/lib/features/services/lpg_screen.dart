import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../ui/lucide.dart';
import '../../core/api.dart';
import '../../core/data.dart';
import '../../core/domain.dart';
import '../../core/format.dart';
import '../../core/i18n.dart';
import '../../core/lpg.dart';
import '../../core/messages.dart';
import '../../core/models.dart';
import '../../core/pricing.dart';
import '../../core/session.dart';
import '../../core/validation.dart';
import '../../ui/address_field.dart';
import '../../ui/banners.dart';
import '../../ui/forms.dart';
import '../../ui/theme.dart';
import '../../ui/widgets.dart';
import 'drafts.dart';
import 'service_frame.dart';

/// LPG (the website's features/lpg.tsx): gas refills, new cylinders and accessories at their exact prices, so the
/// bill on the screen is the bill of the order (no quote to wait for). The order carries that total;
/// if staff changed a price meanwhile the server refuses it, and the new prices load for the customer
/// to check.
class LpgScreen extends ConsumerStatefulWidget {
  const LpgScreen({super.key});

  @override
  ConsumerState<LpgScreen> createState() => _LpgScreenState();
}

class _LpgScreenState extends ConsumerState<LpgScreen> {
  bool _showError = false;
  String? _serverError;
  bool _busy = false;

  void _update(LpgDraft draft) {
    ref.read(lpgDraftProvider.notifier).set(draft);
    if (_serverError != null) setState(() => _serverError = null);
  }

  /// The draft's delivery type, or the default when it is gone from the Catalog.
  DeliveryOption? _delivery(LpgDraft d, Catalog catalog) => pickDeliveryOption(catalog.deliveryOptionsOf(ServiceId.lpg), d.deliveryOptionId);

  String? _check(LpgDraft d, Catalog catalog, LpgForm form) => validateLpg(
    place: d.place,
    contactMobile: d.mobile,
    schedule: d.schedule,
    asap: _delivery(d, catalog)?.asap ?? false,
    counts: [for (final pick in form.picks) pick.count],
    total: _bill(catalog, form, _delivery(d, catalog)).total,
  );

  Bill _bill(Catalog catalog, LpgForm form, DeliveryOption? delivery) =>
      calcLpg(catalog.pricing, [for (final pick in form.picks) (unitPrice: pick.choice.unitPrice, count: pick.count)], deliveryFee: delivery?.fee);

  /// What the customer's next free delivery takes off this bill.
  int _freeDelivery(ReferralSummary? referral, Bill bill) => referral?.discountOn(ServiceId.lpg, bill.deliveryFee) ?? 0;

  Future<void> _send() async {
    final draft = ref.read(lpgDraftProvider);
    final catalog = ref.read(catalogProvider).value;
    final products = ref.read(lpgProductsProvider).value;
    if (catalog == null || products == null) return;
    final form = LpgForm.of(products, draft);
    if (_check(draft, catalog, form) != null) return setState(() => _showError = true);
    final delivery = _delivery(draft, catalog);
    final bill = _bill(catalog, form, delivery);
    final free = _freeDelivery(ref.read(referralProvider).value, bill);
    setState(() {
      _busy = true;
      _serverError = null;
    });
    try {
      await ref
          .read(apiProvider)
          .createLpg(
            place: draft.place!,
            contactMobile: normalizeMobile(draft.mobile),
            deliveryOptionId: delivery?.id,
            // An এখনই type takes no date or time: the order is for today, now.
            schedule: (delivery?.asap ?? false) ? null : draft.schedule,
            items: [for (final pick in form.picks) (productId: pick.choice.productId, variety: pick.choice.variety, count: pick.count, newCylinder: pick.choice.newCylinder)],
            total: bill.total - free,
            freeDelivery: free > 0,
          );
      // A fresh list; the mobile number stays.
      final notifier = ref.read(lpgDraftProvider.notifier);
      notifier.set(notifier.fresh().copyWith(mobile: draft.mobile));
      _showError = false;
      if (mounted) await afterOrderPlaced(context, ref);
    } catch (error) {
      if (!mounted) return;
      final code = sendErrorCode(error, formErrorPriority['lpg']!);
      // The bill on the screen is out of date: the button stays busy until the new prices are there,
      // so nobody confirms the old bill twice.
      if (const {'lpg.price_changed', 'lpg.unavailable', 'delivery.unavailable', 'free_delivery.unavailable'}.contains(code)) await _reload();
      if (mounted) setState(() => _serverError = code);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _reload() async {
    ref.invalidate(catalogProvider);
    ref.invalidate(lpgProductsProvider);
    ref.invalidate(referralProvider);
    try {
      await Future.wait<Object?>([ref.read(catalogProvider.future), ref.read(lpgProductsProvider.future), ref.read(referralProvider.future)]);
    } catch (_) {
      // The message still says what happened; pulling down tries again.
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = ref.watch(l10nProvider);
    final customer = ref.watch(customerProvider);
    final catalog = ref.watch(catalogProvider).value;
    final loaded = ref.watch(lpgProductsProvider);
    if (customer == null || catalog == null) return const SizedBox.shrink();
    final banner = ServiceBanner(service: ServiceId.lpg, pricing: catalog.pricing);
    final products = loaded.value;
    if (products == null) {
      return ServiceFrame(
        children: [
          banner,
          if (loaded.hasError) ErrorRetry(code: errorCode(loaded.error!), onRetry: () => ref.invalidate(lpgProductsProvider)) else const LoadingNote(),
        ],
      );
    }

    final draft = ref.watch(lpgDraftProvider);
    final form = LpgForm.of(products, draft);
    if (form.isEmpty) {
      return ServiceFrame(
        children: [
          banner,
          EmptyNote(
            l.t('LPG-র দামের তালিকা শীঘ্রই আসছে। এখনই লাগলে নিচের Chat বা Call থেকে আমাদের জানান।', 'The LPG price list is coming soon. If you need gas now, tell us with Chat or Call below.'),
            icon: LucideIcons.flame,
          ),
        ],
      );
    }

    final options = catalog.deliveryOptionsOf(ServiceId.lpg);
    final delivery = _delivery(draft, catalog);
    final bill = _bill(catalog, form, delivery);
    final free = _freeDelivery(ref.watch(referralProvider).value, bill);
    final code = _serverError ?? (_showError ? _check(draft, catalog, form) : null);
    return ServiceFrame(
      children: [
        banner,
        const SizedBox(height: 16),
        DeliveryHoursNote(service: ServiceId.lpg, windows: catalog.deliveryHours[ServiceId.lpg]!),
        const SizedBox(height: 16),
        AddressField(label: l.t('ডেলিভারি ঠিকানা', 'Delivery address'), value: draft.place, onChanged: (place) => _update(draft.copyWith(place: place))),
        const SizedBox(height: 14),
        LabeledField(
          label: l.t('গ্রহীতার মোবাইল', "Receiver's mobile"),
          child: DraftTextField(
            value: draft.mobile,
            onChanged: (value) => _update(draft.copyWith(mobile: value)),
            hint: '01XXXXXXXXX',
            keyboardType: TextInputType.phone,
            maxLength: 16,
            autofillHints: const [AutofillHints.telephoneNumber],
          ),
        ),
        const SizedBox(height: 14),
        ListDeliveryField(
          options: options,
          option: delivery,
          onOption: (id) => _update(draft.copyWith(deliveryOptionId: id)),
          schedule: draft.schedule,
          onSchedule: (schedule) => _update(draft.copyWith(schedule: schedule)),
          tone: ServiceTone.of(ServiceId.lpg),
        ),
        const SizedBox(height: 18),
        if (form.gas.isNotEmpty) ...[
          NoteBox(
            icon: LucideIcons.info,
            service: ServiceTone.of(ServiceId.lpg),
            text: [
              l.t('গ্যাসের দাম রিফিলের: ডেলিভারির সময় খালি সিলিন্ডার ফেরত দিতে হবে।', 'Gas prices are for a refill: hand back an empty cylinder at delivery.'),
              if (form.cylinders.isNotEmpty) l.t('খালি সিলিন্ডার না থাকলে নতুন সিলিন্ডার নিন, দাম গ্যাসসহ।', 'No empty cylinder? Take a new one; its price includes the gas.'),
            ].join(' '),
          ),
          const SizedBox(height: 14),
        ],
        LpgTable(
          form: form,
          onGas: (rows) => _update(draft.copyWith(gas: rows)),
          onCylinder: (row) => _update(draft.copyWith(cylinder: row)),
          onAccessory: (id, row) => _update(draft.copyWith(accessories: {...draft.accessories, id: row})),
        ),
        const SizedBox(height: 20),
        BillSummary(
          lines: [
            BillLine(l.t('LPG মূল্য', 'LPG cost'), amount: bill.itemsTotal),
            BillLine(
              options.length > 1 && delivery != null
                  ? l.t('ডেলিভারী খরচ (${delivery.name.bn})', 'Delivery charge (${delivery.name.en})')
                  : l.t('ডেলিভারী খরচ', 'Delivery charge'),
              amount: bill.deliveryFee,
              discount: free,
            ),
          ],
          totalLabel: l.t('Total Bill', 'Total bill'),
          total: l.taka(bill.total - free),
        ),
        const SizedBox(height: 16),
        SendOrderButton(code: code, busy: _busy, onPressed: _send, label: l.t('অর্ডার নিশ্চিত করুন', 'Confirm order')),
      ],
    );
  }
}

/// "2 pcs" in Bangla too, as the owner's sketch has it.
String _pieces(int count) => '$count pcs';

/// The LPG order as the owner sketched it (the website's components/lpg-table.tsx): রিফিল LPG নির্বাচন ·
/// সংখ্যা · গ্যাসের মূল্য, numbered in one list. First the gas rows (a company and size from the search
/// sheet, each at most once; "add more" for the next), then the fixed rows, their names always printed:
/// the first accessory (রেগুলেটর), নতুন সিলিন্ডার + গ্যাস (a company and size too, at its own price) and the
/// other accessories (পাইপ). Prices are the products' own and are never typed: a row shows its price for
/// the count, or the price of one while the count is 0.
class LpgTable extends ConsumerWidget {
  const LpgTable({super.key, required this.form, required this.onGas, required this.onCylinder, required this.onAccessory});

  final LpgForm form;
  final ValueChanged<List<GasRow>> onGas;
  final ValueChanged<GasRow> onCylinder;
  final void Function(String productId, AccessoryRow row) onAccessory;

  static const _numberWidth = 22.0;
  static const _countWidth = 72.0;
  static const _priceWidth = 70.0;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = ref.watch(l10nProvider);
    final tone = ServiceTone.of(ServiceId.lpg);
    final rows = form.rows;
    final countLabel = l.t('সংখ্যা', 'Quantity');
    final chooseLabel = l.t('রিফিল LPG নির্বাচন', 'Choose refill LPG');
    final placeholder = l.t('কোম্পানি বা কেজি', 'Company or kg');

    Widget line({required Widget number, required Widget item, required Widget count, required Widget price}) => Row(
      children: [
        SizedBox(width: _numberWidth, child: number),
        Expanded(child: item),
        const SizedBox(width: 5),
        SizedBox(width: _countWidth, child: count),
        const SizedBox(width: 5),
        SizedBox(width: _priceWidth, child: price),
      ],
    );
    Widget heading(String text) => Text(text, style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700, color: tone.ink, height: 1.25));
    Widget numbered(int index, {required Widget item, required Widget count, required Widget price}) => Padding(
      padding: const EdgeInsets.only(top: 8),
      child: line(
        number: Text(l.rowNumber(index), style: const TextStyle(fontSize: 12, color: Kf.muted, fontWeight: FontWeight.w600)),
        item: item,
        count: count,
        price: price,
      ),
    );

    Future<void> chooseGas(int index) async {
      final taken = {for (final (i, row) in rows.indexed) if (i != index) row.choice};
      // One row per gas: the count is there for more of the same.
      final picked = await _pickGas(
        context,
        title: chooseLabel,
        current: form.chosenIn(rows[index]),
        options: [for (final choice in form.gas) if (!taken.contains(choice.key)) choice],
        taken: [for (final choice in form.gas) if (taken.contains(choice.key)) choice],
      );
      if (picked != null) onGas([for (final (i, row) in rows.indexed) i == index ? (choice: picked, count: picked.isEmpty ? 1 : row.count) : row]);
    }

    Future<void> chooseCylinder() async {
      final picked = await _pickGas(context, title: l.text(newCylinderLabel), current: form.cylinder, options: form.cylinders);
      if (picked == null) return;
      // Choosing one means one is wanted: its price shows at once.
      onCylinder((choice: picked, count: picked.isEmpty ? 0 : (form.cylinderCount > 0 ? form.cylinderCount : 1)));
    }

    Future<int?> chooseCount(LpgChoice choice, int current, {required int from}) => _pick<int>(
      context,
      title: '$countLabel · ${choice.label(l)}',
      current: current,
      options: [
        for (var count = from; count <= maxLpgCount; count++) (value: count, label: _pieces(count), hint: count == 0 ? null : '৳${lpgLinePrice(choice.unitPrice, count)}', enabled: true),
      ],
    );

    Widget gasRow(int index) {
      final row = rows[index];
      final choice = form.chosenIn(row);
      return numbered(
        index,
        item: _PickBox(
          label: '$chooseLabel ${l.rowNumber(index)}',
          text: choice?.boxLabel(l) ?? placeholder,
          muted: choice == null,
          onTap: () => chooseGas(index),
        ),
        count: _PickBox(
          label: '$countLabel ${l.rowNumber(index)}',
          text: choice == null ? 'pcs' : _pieces(row.count),
          muted: choice == null,
          onTap: choice == null
              ? null
              : () async {
                  final count = await chooseCount(choice, row.count, from: 1);
                  if (count != null) onGas([for (final (i, other) in rows.indexed) i == index ? (choice: other.choice, count: count) : other]);
                },
        ),
        price: _PriceBox(unitPrice: choice?.unitPrice, count: row.count),
      );
    }

    Widget cylinderRow(int number) {
      final choice = form.cylinder;
      final name = l.text(newCylinderLabel);
      final count = form.cylinderCount;
      return numbered(
        number,
        item: _FixedBox(
          name: name,
          child: _PickBox(label: name, text: choice?.boxLabel(l) ?? placeholder, muted: choice == null, onTap: chooseCylinder),
        ),
        count: _PickBox(
          label: '$name, $countLabel',
          text: choice == null ? 'pcs' : _pieces(count),
          muted: choice == null || count == 0,
          onTap: choice == null
              ? null
              : () async {
                  final picked = await chooseCount(choice, count, from: 0);
                  if (picked != null) onCylinder((choice: choice.key, count: picked));
                },
        ),
        price: _PriceBox(unitPrice: choice?.unitPrice, count: count),
      );
    }

    Widget accessoryRow(int index, int number) {
      final (:choices, :chosen, :count) = form.accessories[index];
      final name = l.text(chosen.name);
      return numbered(
        number,
        item: _FixedBox(
          name: name,
          detail: choices.length > 1 ? null : chosen.variety,
          child: choices.length > 1
              ? _PickBox(
                  label: '$name, ${l.t('সাইজ', 'size')}',
                  text: '${chosen.variety ?? name} · ৳${chosen.unitPrice}',
                  onTap: () async {
                    final picked = await _pick<String>(
                      context,
                      title: name,
                      current: chosen.key,
                      options: [for (final choice in choices) (value: choice.key, label: choice.variety ?? name, hint: '৳${choice.unitPrice}', enabled: true)],
                    );
                    if (picked != null) onAccessory(chosen.productId, (choice: picked, count: count));
                  },
                )
              : null,
        ),
        count: _PickBox(
          label: '$name, $countLabel',
          text: _pieces(count),
          muted: count == 0,
          onTap: () async {
            final picked = await chooseCount(chosen, count, from: 0);
            // The size shown goes with the count, so it stays the one the customer saw.
            if (picked != null) onAccessory(chosen.productId, (choice: chosen.key, count: picked));
          },
        ),
        price: _PriceBox(unitPrice: chosen.unitPrice, count: count),
      );
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Container(
          padding: const EdgeInsets.symmetric(vertical: 8),
          decoration: BoxDecoration(color: tone.soft, borderRadius: BorderRadius.circular(10), border: Border.all(color: tone.line)),
          child: line(number: const SizedBox.shrink(), item: heading(chooseLabel), count: heading(countLabel), price: heading(l.t('গ্যাসের মূল্য', 'Price'))),
        ),
        for (var i = 0; i < rows.length; i++) gasRow(i),
        if (form.gas.length > rows.length)
          Align(
            alignment: Alignment.centerLeft,
            // Enabled once the last row has its gas.
            child: TextButton.icon(
              onPressed: rows.isEmpty || form.chosenIn(rows.last) != null ? () => onGas([...rows, (choice: '', count: 1)]) : null,
              icon: const Icon(LucideIcons.plus, size: 15),
              label: Text(l.t('আরো এড করুন', 'Add more')),
            ),
          ),
        // The sketch's order: রেগুলেটর, নতুন সিলিন্ডার, পাইপ.
        if (form.accessories.isNotEmpty) accessoryRow(0, rows.length),
        if (form.cylinders.isNotEmpty) cylinderRow(rows.length + (form.accessories.isEmpty ? 0 : 1)),
        for (var i = 1; i < form.accessories.length; i++) accessoryRow(i, rows.length + i + (form.cylinders.isEmpty ? 0 : 1)),
      ],
    );
  }
}

/// A box of the table: it grows with its text (a long name, large type) and is never under 44 high.
class _Box extends StatelessWidget {
  const _Box({required this.color, required this.border, required this.child, this.padding = const EdgeInsets.symmetric(horizontal: 8, vertical: 6), this.alignment = Alignment.centerLeft});

  final Color color;
  final Color border;
  final Widget child;
  final EdgeInsetsGeometry padding;
  final AlignmentGeometry alignment;

  @override
  Widget build(BuildContext context) => Container(
    constraints: const BoxConstraints(minHeight: 44),
    padding: padding,
    alignment: alignment,
    decoration: BoxDecoration(color: color, borderRadius: BorderRadius.circular(10), border: Border.all(color: border)),
    child: child,
  );
}

/// A fixed row's box: its name is always printed (owner's request), with its one size beside it or a
/// choice under it.
class _FixedBox extends StatelessWidget {
  const _FixedBox({required this.name, this.detail, this.child});

  final String name;
  final String? detail;
  final Widget? child;

  @override
  Widget build(BuildContext context) {
    final title = Text.rich(
      TextSpan(
        text: name,
        children: [
          if (detail != null)
            TextSpan(
              text: '  ${detail!.replaceAll(' ', '\u00A0')}',
              style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w500, color: Kf.muted),
            ),
        ],
      ),
      style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: Kf.navy, height: 1.3),
    );
    return _Box(
      color: Kf.surface2,
      border: Kf.line,
      padding: child == null ? const EdgeInsets.symmetric(horizontal: 8, vertical: 6) : const EdgeInsets.all(5),
      child: child == null
          ? title
          : Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              mainAxisSize: MainAxisSize.min,
              children: [
                Padding(padding: const EdgeInsets.fromLTRB(4, 0, 4, 4), child: title),
                child!,
              ],
            ),
    );
  }
}

/// A box that opens a sheet of choices.
class _PickBox extends StatelessWidget {
  const _PickBox({required this.label, required this.text, required this.onTap, this.muted = false});

  /// What the box is, for screen readers.
  final String label;
  final String text;
  final VoidCallback? onTap;
  final bool muted;

  @override
  Widget build(BuildContext context) {
    final enabled = onTap != null;
    return Semantics(
      button: true,
      enabled: enabled,
      label: '$label, $text',
      excludeSemantics: true,
      child: InkWell(
        borderRadius: BorderRadius.circular(10),
        onTap: onTap,
        child: _Box(
          color: enabled ? Kf.surface : Kf.surface3,
          border: enabled ? Kf.fieldLine : Kf.line,
          padding: const EdgeInsets.fromLTRB(8, 6, 5, 6),
          child: Row(
            children: [
              Expanded(
                child: Text(
                  text,
                  maxLines: 3,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(fontSize: 13, fontWeight: FontWeight.w500, height: 1.3, color: muted ? Kf.muted : Kf.ink),
                ),
              ),
              Icon(LucideIcons.chevronDown, size: 14, color: enabled ? Kf.muted : Kf.muted3),
            ],
          ),
        ),
      ),
    );
  }
}

/// A row's price: for the count, or muted, the price of one while the count is 0. ৳ in both languages,
/// as in the bazar list: it keeps the narrow column on one line. Just a muted ৳ before a gas is chosen.
class _PriceBox extends ConsumerWidget {
  const _PriceBox({required this.unitPrice, required this.count});

  final int? unitPrice;
  final int count;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final price = unitPrice;
    if (price == null) {
      return const ExcludeSemantics(child: _Box(color: Kf.surface3, border: Kf.line, child: Text('৳', style: TextStyle(fontSize: 13, color: Kf.muted3))));
    }
    final l = ref.watch(l10nProvider);
    final tone = ServiceTone.of(ServiceId.lpg);
    final chosen = count > 0;
    final text = '৳${chosen ? lpgLinePrice(price, count) : price}';
    return Semantics(
      label: '${chosen ? l.t('মূল্য', 'Price') : l.t('একটির মূল্য', 'Price of one')} $text',
      excludeSemantics: true,
      child: _Box(
        color: chosen ? tone.soft : Kf.surface2,
        border: chosen ? tone.line : Kf.line,
        alignment: Alignment.centerRight,
        child: FittedBox(
          fit: BoxFit.scaleDown,
          child: Text(text, style: TextStyle(fontSize: 13, fontWeight: chosen ? FontWeight.w700 : FontWeight.w500, color: chosen ? tone.ink : Kf.muted)),
        ),
      ),
    );
  }
}

/// The search sheet of the gas and new-cylinder rows (owner's request: like রুই মাছ, writing it brings
/// the price): type a company or the kg in either language, and tap one of the list, each with its price.
/// The choice's key; '' to empty the row; null when it is closed without choosing.
/// [taken]: the gases already in another row, which can't be chosen again; searching for one says so.
Future<String?> _pickGas(BuildContext context, {required String title, required LpgChoice? current, required List<LpgChoice> options, List<LpgChoice> taken = const []}) =>
    showModalBottomSheet<String>(
      context: context,
      isScrollControlled: true,
      builder: (context) => _GasSheet(title: title, current: current, options: options, taken: taken),
    );

class _GasSheet extends ConsumerStatefulWidget {
  const _GasSheet({required this.title, required this.current, required this.options, this.taken = const []});

  final String title;
  final LpgChoice? current;
  final List<LpgChoice> options;
  final List<LpgChoice> taken;

  @override
  ConsumerState<_GasSheet> createState() => _GasSheetState();
}

class _GasSheetState extends ConsumerState<_GasSheet> {
  String _query = '';

  @override
  Widget build(BuildContext context) {
    final l = ref.watch(l10nProvider);
    List<LpgChoice> search(String query) => searchLpg(widget.options, query, (choice) => choice.searchable);
    final found = search(_query);
    // What was typed names a gas that another row already has (as on the website).
    final inAnotherRow = found.isEmpty && _query.trim().isNotEmpty && searchLpg(widget.taken, _query, (choice) => choice.searchable).isNotEmpty;
    final media = MediaQuery.of(context);
    return Padding(
      // Above the keyboard.
      padding: EdgeInsets.only(bottom: media.viewInsets.bottom),
      child: SafeArea(
        child: SizedBox(
          // The same height while the list gets shorter, so nothing jumps under the finger.
          height: (media.size.height - media.viewInsets.bottom) * 0.75,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Padding(
                padding: const EdgeInsets.fromLTRB(20, 14, 12, 6),
                child: Row(
                  children: [
                    Expanded(
                      child: Text(widget.title, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700, color: Kf.navy)),
                    ),
                    if (widget.current != null) TextButton(onPressed: () => Navigator.of(context).pop(''), child: Text(l.t('বাদ দিন', 'Remove'))),
                  ],
                ),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(20, 0, 20, 8),
                child: TextField(
                  autofocus: true,
                  textInputAction: TextInputAction.search,
                  decoration: InputDecoration(
                    hintText: l.t('কোম্পানি বা কেজি লিখুন', 'Type a company or kg'),
                    prefixIcon: const Icon(LucideIcons.search, size: 18),
                  ),
                  onChanged: (value) => setState(() => _query = value),
                  // "যমুনা ১২" and the keyboard's button: the one it names.
                  onSubmitted: (value) {
                    if (search(value) case [final only]) Navigator.of(context).pop(only.key);
                  },
                ),
              ),
              Expanded(
                child: found.isEmpty
                    ? Padding(
                        padding: const EdgeInsets.all(24),
                        child: Text(
                          inAnotherRow ? l.t('এটি আগের সারিতে আছে', 'Already in another row') : l.t('এই নামে বা কেজিতে কিছু নেই', 'Nothing with this name or kg'),
                          textAlign: TextAlign.center,
                          style: const TextStyle(fontSize: 14, color: Kf.muted),
                        ),
                      )
                    : ListView.builder(
                        itemCount: found.length,
                        itemBuilder: (context, index) {
                          final choice = found[index];
                          final selected = choice.key == widget.current?.key;
                          return ListTile(
                            contentPadding: const EdgeInsets.symmetric(horizontal: 20),
                            selected: selected,
                            title: Text(
                              choice.label(l),
                              style: TextStyle(fontWeight: selected ? FontWeight.w700 : FontWeight.w500, color: selected ? Kf.navy : Kf.ink),
                            ),
                            trailing: Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                Text(
                                  '৳${choice.unitPrice}',
                                  style: TextStyle(fontSize: 14, fontWeight: FontWeight.w700, color: ServiceTone.of(ServiceId.lpg).ink),
                                ),
                                if (selected) ...[const SizedBox(width: 10), const Icon(LucideIcons.check, size: 18, color: Kf.navy)],
                              ],
                            ),
                            onTap: () => Navigator.of(context).pop(choice.key),
                          );
                        },
                      ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// A sheet of choices, each with its price: big enough to tap, unlike a narrow column's own menu.
/// Null when it is closed without choosing.
Future<T?> _pick<T>(BuildContext context, {required String title, required T? current, required List<({T value, String label, String? hint, bool enabled})> options}) => showModalBottomSheet<T>(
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
            child: Text(title, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700, color: Kf.navy)),
          ),
          Flexible(
            child: ListView(
              shrinkWrap: true,
              children: [
                for (final option in options)
                  ListTile(
                    contentPadding: const EdgeInsets.symmetric(horizontal: 20),
                    enabled: option.enabled,
                    selected: option.value == current,
                    title: Text(
                      option.label,
                      style: TextStyle(
                        fontWeight: option.value == current ? FontWeight.w700 : FontWeight.w500,
                        color: !option.enabled ? Kf.muted3 : (option.value == current ? Kf.navy : Kf.ink),
                      ),
                    ),
                    trailing: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        if (option.hint != null) Text(option.hint!, style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w600, color: option.enabled ? Kf.muted : Kf.muted3)),
                        if (option.value == current) ...[const SizedBox(width: 10), const Icon(LucideIcons.check, size: 18, color: Kf.navy)],
                      ],
                    ),
                    onTap: () => Navigator.of(context).pop(option.value),
                  ),
              ],
            ),
          ),
          const SizedBox(height: 8),
        ],
      ),
    ),
  ),
);
