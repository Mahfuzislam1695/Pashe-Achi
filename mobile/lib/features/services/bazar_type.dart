import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/bazar_price.dart';
import '../../core/domain.dart';
import '../../core/i18n.dart';
import '../../ui/lucide.dart';
import '../../ui/theme.dart';
import '../../ui/widgets.dart';
import 'drafts.dart';

// কাঁচা বাজার's two ways to buy (owner's request; the website's components/bazar-type.tsx). পাইকারি
// (wholesale) needs 10 kg in all and shows no prices, since the products' prices are retail ones; খুচরা
// (retail) is the form as it always was. They are apart: every product is sold খুচরা and only the ones
// staff choose পাইকারি, and each has its own list. The menu asks which one, Home has a section for each,
// and the form has the switch. The choice is BazarDraft.wholesale.

/// Each kind's icon, in the sheet and on Home's sections.
IconData bazarTypeIcon({required bool wholesale}) => wholesale ? LucideIcons.warehouse : LucideIcons.shoppingBasket;

/// What each kind means, in the sheet and under Home's section headings.
String bazarTypeHint(L10n l, {required bool wholesale}) => wholesale
    ? l.t('সর্বনিম্ন ${l.digits(minWholesaleKg)} কেজি, দাম আমরা জানাব', 'At least $minWholesaleKg kg, we send you the price')
    : l.t('যতটুকু দরকার, ততটুকুই', 'As little as you need');

/// Brings out the পাইকারি or the খুচরা list; the other one waits as it is.
void setBazarType(WidgetRef ref, {required bool wholesale}) =>
    ref.read(bazarDraftProvider.notifier).set(ref.read(bazarDraftProvider).copyWith(wholesale: wholesale));

/// Asks পাইকারি or খুচরা in a sheet over the whole app and keeps the answer in the draft. False when
/// it is closed without one.
Future<bool> askBazarType(BuildContext context, WidgetRef ref) async {
  final l = ref.read(l10nProvider);
  final current = ref.read(bazarDraftProvider).wholesale;
  final picked = await showModalBottomSheet<bool>(
    context: context,
    // Over the bottom nav, also when the form itself asks.
    useRootNavigator: true,
    isScrollControlled: true,
    builder: (context) => SafeArea(
      child: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(4, 0, 4, 14),
              child: Semantics(
                header: true,
                child: Text(l.t('কীভাবে কিনতে চান?', 'How do you want to buy?'), style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700, color: Kf.navy)),
              ),
            ),
            _TypeCard(
              icon: bazarTypeIcon(wholesale: true),
              label: l.text(orderServiceLabel(ServiceId.bazar, wholesale: true)),
              hint: bazarTypeHint(l, wholesale: true),
              selected: current == true,
              onTap: () => Navigator.of(context).pop(true),
            ),
            const SizedBox(height: 10),
            _TypeCard(
              icon: bazarTypeIcon(wholesale: false),
              label: l.text(orderServiceLabel(ServiceId.bazar)),
              hint: bazarTypeHint(l, wholesale: false),
              selected: current == false,
              onTap: () => Navigator.of(context).pop(false),
            ),
          ],
        ),
      ),
    ),
  );
  if (picked == null || !context.mounted) return false;
  setBazarType(ref, wholesale: picked);
  return true;
}

/// One of the two in the sheet: an icon, the name and what it means.
class _TypeCard extends StatelessWidget {
  const _TypeCard({required this.icon, required this.label, required this.hint, required this.selected, required this.onTap});

  final IconData icon;
  final String label;
  final String hint;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final tone = ServiceTone.of(ServiceId.bazar);
    return Semantics(
      button: true,
      selected: selected,
      child: Material(
        color: selected ? tone.soft : Kf.surface,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(16),
          side: BorderSide(color: selected ? tone.color : Kf.lineStrong, width: selected ? 1.5 : 1),
        ),
        child: InkWell(
          borderRadius: BorderRadius.circular(16),
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
            child: Row(
              children: [
                Container(
                  width: 46,
                  height: 46,
                  alignment: Alignment.center,
                  decoration: BoxDecoration(color: tone.soft, borderRadius: BorderRadius.circular(14)),
                  child: Icon(icon, size: 22, color: tone.ink),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(label, style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w700, color: Kf.navy, height: 1.35)),
                      const SizedBox(height: 2),
                      Text(hint, style: const TextStyle(fontSize: 12.5, color: Kf.muted, height: 1.4)),
                    ],
                  ),
                ),
                const SizedBox(width: 8),
                Icon(selected ? LucideIcons.check : LucideIcons.chevronRight, size: 18, color: selected ? tone.ink : Kf.muted2),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// পাইকারি / খুচরা in large letters in the middle of the form, under the banner (owner's markup).
/// [value] is null until the customer chooses.
class BazarTypeSwitch extends ConsumerWidget {
  const BazarTypeSwitch({super.key, required this.value, required this.onChanged});

  final bool? value;
  final ValueChanged<bool> onChanged;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = ref.watch(l10nProvider);
    final tone = ServiceTone.of(ServiceId.bazar);
    return Column(
      children: [
        ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 340),
          child: Container(
            padding: const EdgeInsets.all(4),
            decoration: BoxDecoration(color: tone.soft, borderRadius: BorderRadius.circular(16), border: Border.all(color: tone.line)),
            child: Row(
              children: [
                for (final wholesale in const [true, false])
                  Expanded(
                    child: Semantics(
                      inMutuallyExclusiveGroup: true,
                      checked: value == wholesale,
                      child: Material(
                        color: value == wholesale ? tone.ink : Colors.transparent,
                        borderRadius: BorderRadius.circular(12),
                        child: InkWell(
                          borderRadius: BorderRadius.circular(12),
                          onTap: () => onChanged(wholesale),
                          child: Container(
                            constraints: const BoxConstraints(minHeight: 48),
                            alignment: Alignment.center,
                            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                            child: FittedBox(
                              fit: BoxFit.scaleDown,
                              child: Text(
                                l.text(bazarTypeLabel(wholesale: wholesale)),
                                style: TextStyle(fontSize: 21, fontWeight: FontWeight.w700, height: 1.35, color: value == wholesale ? Colors.white : tone.ink),
                              ),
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
        if (value == true)
          Padding(
            padding: const EdgeInsets.only(top: 7),
            child: Text(
              l.t('সর্বনিম্ন ${l.digits(minWholesaleKg)} কেজি, পুরো লিস্ট মিলে', 'At least $minWholesaleKg kg, the whole list together'),
              textAlign: TextAlign.center,
              style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: tone.ink),
            ),
          ),
      ],
    );
  }
}

/// Under a পাইকারি list: what it weighs so far and how much is still missing.
class WholesaleWeight extends ConsumerWidget {
  const WholesaleWeight({super.key, required this.rows});

  /// The list's started rows.
  final Rows rows;

  /// 9.5, 10, 0.25: no trailing zeros.
  static String _number(double kg) => kg == kg.roundToDouble() ? '${kg.toInt()}' : '$kg';

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = ref.watch(l10nProvider);
    final kg = listKg([for (final row in rows) row['quantity']]);
    final missing = ((minWholesaleKg - kg) * 1000).round() / 1000;
    // An amount that has no weight ("10", "2 হালি"): say why the total didn't move.
    final uncounted = rows.any((row) => (row['quantity'] ?? '').trim().isNotEmpty && parseQuantity(row['quantity'])?.unit?.kind != 'mass');
    final total = _number(kg);
    final more = _number(missing);
    return Semantics(
      liveRegion: true,
      child: missing > 0
          ? NoteBox(
              text: l.t('মোট ${l.digits(total)} কেজি · আরো ${l.digits(more)} কেজি লাগবে', '$total kg in all · $more kg more needed'),
              tone: NoteTone.orange,
              child: uncounted
                  ? Text(
                      l.t('শুধু কেজিতে লেখা পরিমাণ গোনা হয়, যেমন 10 কেজি।', 'Only amounts written in kg are counted, like 10 kg.'),
                      style: const TextStyle(color: Kf.orangeInk, fontSize: 12, height: 1.5),
                    )
                  : null,
            )
          : NoteBox(text: l.t('মোট ${l.digits(total)} কেজি', '$total kg in all'), icon: LucideIcons.check, tone: NoteTone.green),
    );
  }
}
