import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/data.dart';
import '../../core/domain.dart';
import '../../core/format.dart';
import '../../core/i18n.dart';
import '../../core/messages.dart';
import '../../core/models.dart';
import '../../core/pricing.dart';
import '../../core/product_rows.dart';
import '../../core/session.dart';
import '../../core/validation.dart';
import '../../ui/address_field.dart';
import '../../ui/banners.dart';
import '../../ui/forms.dart';
import '../../ui/theme.dart';
import '../../ui/widgets.dart';
import '../home/category_screen.dart';
import '../shell/main_shell.dart';
import 'bazar_type.dart';
import 'drafts.dart';
import 'service_frame.dart';

/// কাঁচা বাজার (the website's features/bazar.tsx): the customer writes the list (Home's search and the
/// category pages, also opened from the chips above the list, add rows to it, and the item box suggests
/// the products staff set up), picks a delivery type; staff price it and the customer confirms the bill.
/// A row picked from the products shows its price in the দর box (the variety's price times the amount,
/// with quick picks for both), and the bill adds those up as an estimate. পাইকারি (wholesale) has its own
/// list, products and prices: it must weigh 10 kg in all and asks the shop's, organisation's or house's
/// name. The switch in large letters goes from one list to the other (bazar_type.dart).
class BazarScreen extends ConsumerStatefulWidget {
  const BazarScreen({super.key});

  @override
  ConsumerState<BazarScreen> createState() => _BazarScreenState();
}

class _BazarScreenState extends ConsumerState<BazarScreen> {
  bool _showError = false;
  String? _serverError;
  bool _busy = false;

  /// The list (পাইকারি or not) the message is about; the other one doesn't show it.
  bool _errorWholesale = false;

  /// Opened some other way than the menu (a banner, Home, a category) before choosing পাইকারি or খুচরা:
  /// the form asks, and closing the question without a choice means খুচরা.
  @override
  void initState() {
    super.initState();
    if (ref.read(bazarDraftProvider).wholesale != null) return;
    WidgetsBinding.instance.addPostFrameCallback((_) async {
      if (!mounted || await askBazarType(context, ref) || !mounted) return;
      _update(ref.read(bazarDraftProvider).copyWith(wholesale: false));
    });
  }

  void _update(BazarDraft draft) {
    ref.read(bazarDraftProvider.notifier).set(draft);
    if (_serverError != null) setState(() => _serverError = null);
  }

  /// The draft's delivery type, or the default when it is gone from the Catalog.
  DeliveryOption? _delivery(BazarDraft d, Catalog catalog) => pickDeliveryOption(catalog.deliveryOptionsOf(ServiceId.bazar), d.deliveryOptionId);

  /// What the customer's next free delivery takes off this order's delivery charge.
  int _freeDelivery(ReferralSummary? referral, Catalog catalog, DeliveryOption? delivery) =>
      referral?.discountOn(ServiceId.bazar, delivery?.fee ?? catalog.pricing.bazarDeliveryFee) ?? 0;

  String? _check(BazarDraft d, Catalog catalog) =>
      validateBazar(place: d.place, contactMobile: d.mobile, schedule: d.schedule, asap: _delivery(d, catalog)?.asap ?? false, wholesale: d.isWholesale, placeName: d.placeName, rows: d.rows);

  Future<void> _send() async {
    final draft = ref.read(bazarDraftProvider);
    final catalog = ref.read(catalogProvider).value;
    if (catalog == null) return;
    _errorWholesale = draft.isWholesale;
    if (_check(draft, catalog) != null) {
      return setState(() {
        _showError = true;
        _serverError = null;
      });
    }
    final delivery = _delivery(draft, catalog);
    final free = _freeDelivery(ref.read(referralProvider).value, catalog, delivery);
    setState(() {
      _busy = true;
      _serverError = null;
    });
    try {
      await ref
          .read(apiProvider)
          .createBazar(
            wholesale: draft.isWholesale,
            placeName: draft.isWholesale ? draft.placeName.trim() : null,
            place: draft.place!,
            contactMobile: normalizeMobile(draft.mobile),
            deliveryOptionId: delivery?.id,
            // An এখনই type takes no date or time: the order is for today, now.
            schedule: (delivery?.asap ?? false) ? null : draft.schedule,
            freeDelivery: free > 0,
            items: [
              for (final row in draft.rows.where(isRowStarted))
                {
                  'name': row['name']!.trim(),
                  'quantity': row['quantity']!.trim(),
                  if ((row['variety'] ?? '').trim().isNotEmpty) 'variety': row['variety']!.trim(),
                  // The API prices the line from this product (variety × amount) while the name is still its own.
                  if ((row['productId'] ?? '').isNotEmpty) 'productId': row['productId']!,
                },
            ],
          );
      // The list that was sent is empty again; the other list, the shop's name, the mobile number and
      // পাইকারি or খুচরা stay.
      final notifier = ref.read(bazarDraftProvider.notifier);
      final sent = ref.read(bazarDraftProvider).copyWith(wholesale: draft.wholesale);
      notifier.set(notifier.fresh().copyWith(wholesale: sent.wholesale, placeName: sent.placeName, mobile: sent.mobile, otherRows: sent.otherRows));
      _showError = false;
      if (mounted) await afterOrderPlaced(context, ref);
    } catch (error) {
      if (!mounted) return;
      final code = sendErrorCode(error, formErrorPriority['bazar']!);
      // A type staff just switched off: the picker shows what is offered now.
      if (code == 'delivery.unavailable') ref.invalidate(catalogProvider);
      if (code == 'free_delivery.unavailable') await reloadFreeDeliveries(ref);
      if (mounted) setState(() => _serverError = code);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = ref.watch(l10nProvider);
    final customer = ref.watch(customerProvider);
    final catalog = ref.watch(catalogProvider).value;
    if (customer == null || catalog == null) return const SizedBox.shrink();
    final offers = ref.watch(offersProvider).value ?? const [];
    final draft = ref.watch(bazarDraftProvider);
    final options = catalog.deliveryOptionsOf(ServiceId.bazar);
    final delivery = _delivery(draft, catalog);
    // A row picked from the products has its price (the variety's price times the amount): the bill
    // adds those up as an estimate, and the rest comes with the staff's price. A পাইকারি bill uses the
    // পাইকারি prices.
    final wholesale = draft.isWholesale;
    final started = draft.rows.where(isRowStarted).toList();
    final known = [for (final row in started) ?rowPrice(row, wholesale: wholesale)];
    final allPriced = known.isNotEmpty && known.length == started.length;
    final bill = calcBazar(catalog.pricing, known, deliveryFee: delivery?.fee);
    final free = _freeDelivery(ref.watch(referralProvider).value, catalog, delivery);
    final total = l.taka(bill.total - free);
    final code = _errorWholesale == wholesale ? _serverError ?? (_showError ? _check(draft, catalog) : null) : null;
    // The other list starts without this one's message, and coming back doesn't bring it back (as on
    // the website), whether the switch or the menu's question changed the list.
    ref.listen(bazarDraftProvider.select((draft) => draft.isWholesale), (previous, next) {
      if (previous == next || (!_showError && _serverError == null)) return;
      setState(() {
        _showError = false;
        _serverError = null;
      });
    });

    return ServiceFrame(
      children: [
        PromoSlider(
          offers: offers,
          pricing: catalog.pricing,
          current: ServiceId.bazar,
          onOpenOffers: () => context.push('/offers'),
          onOpenService: (service) => StatefulNavigationShell.of(context).goBranch(branchOf(service)),
        ),
        const SizedBox(height: 16),
        BazarTypeSwitch(value: draft.wholesale, onChanged: (value) => _update(draft.copyWith(wholesale: value))),
        const SizedBox(height: 14),
        DeliveryHoursNote(service: ServiceId.bazar, windows: catalog.deliveryHours[ServiceId.bazar]!),
        const SizedBox(height: 16),
        // Groceries and restaurants buy most of the পাইকারি goods, so the rider needs the name (owner's request).
        if (wholesale) ...[
          LabeledField(
            label: l.t('দোকান / প্রতিষ্ঠান / বাসার নাম', 'Name of the shop, organisation or house'),
            child: DraftTextField(
              value: draft.placeName,
              onChanged: (value) => _update(draft.copyWith(placeName: value)),
              hint: l.t('যেমন: মায়ের দোয়া স্টোর', 'e.g. Mayer Doa Store'),
              maxLength: 120,
              autofillHints: const [AutofillHints.organizationName],
            ),
          ),
          const SizedBox(height: 14),
        ],
        AddressField(label: l.t('পার্সেল ডেলিভারি ঠিকানা', 'Parcel delivery address'), value: draft.place, onChanged: (place) => _update(draft.copyWith(place: place))),
        const SizedBox(height: 14),
        LabeledField(
          label: l.t('পার্সেল গ্রহীতার মোবাইল', "Parcel receiver's mobile"),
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
          tone: ServiceTone.of(ServiceId.bazar),
        ),
        const SizedBox(height: 18),
        const BazarCategories(),
        LineTable(
          key: ValueKey(wholesale),
          tone: ServiceTone.of(ServiceId.bazar),
          columns: [
            LineColumn('name', l.t('কাঁচা বাজারের লিস্ট লিখুন', 'Bazar list item'), hint: l.t('আলু', 'Potatoes'), flex: wholesale ? 15 : 17),
            LineColumn('quantity', l.t('পরিমাণ', 'Quantity'), hint: wholesale ? l.t('10 কেজি', '10 kg') : l.t('1 কেজি', '1 kg'), flex: wholesale ? 10 : 9),
            LineColumn('variety', l.t('জাত বা ধরণ', 'Variety / type'), hint: l.t('দেশি', 'Local'), flex: 9, optional: true),
          ],
          priceLabel: l.t('দর', 'Price'),
          rows: draft.rows,
          onChanged: (rows) => _update(draft.copyWith(rows: rows)),
          addLabel: l.t('আরো যোগ করতে ক্লিক করুন', 'Click to add more'),
          suggest: ServiceId.bazar,
          wholesale: wholesale,
        ),
        if (wholesale) ...[const SizedBox(height: 10), WholesaleWeight(rows: started)],
        const SizedBox(height: 20),
        BillSummary(
          lines: [
            if (known.isEmpty)
              BillLine(l.t('সর্বমোট বাজারের দাম', 'Total bazar cost'), pending: l.t('পরে জানানো হবে', 'We will send it'))
            else if (allPriced)
              BillLine(l.t('সর্বমোট বাজারের দাম (আনুমানিক)', 'Total bazar cost (approx.)'), amount: bill.itemsTotal)
            else
              BillLine(
                l.t('সর্বমোট বাজারের দাম (আনুমানিক)', 'Total bazar cost (approx.)'),
                pending: l.t('${l.taka(bill.itemsTotal)} + বাকিগুলো পরে', '${l.taka(bill.itemsTotal)} + the rest later'),
              ),
            BillLine(l.t('বাজার ক্রয় বাবদ মজুরী', 'Shopping fee'), amount: bill.serviceFee),
            BillLine(
              options.length > 1 && delivery != null
                  ? l.t('ডেলিভারী খরচ (${delivery.name.bn})', 'Delivery charge (${delivery.name.en})')
                  : l.t('ডেলিভারী খরচ', 'Delivery charge'),
              amount: bill.deliveryFee,
              discount: free,
            ),
          ],
          totalLabel: l.t('Total Bill', 'Total bill'),
          total: allPriced
              ? total
              : known.isNotEmpty
              ? l.t('$total + বাকি বাজারের দাম', '$total + the rest of the goods')
              : l.t('$total + বাজারের দাম', '$total + goods'),
        ),
        const SizedBox(height: 16),
        SendOrderButton(code: code, busy: _busy, onPressed: _send),
      ],
    );
  }
}
