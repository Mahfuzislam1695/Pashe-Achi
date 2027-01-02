import 'dart:async';

import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:share_plus/share_plus.dart';

import '../../config.dart';
import '../../core/api.dart';
import '../../core/data.dart';
import '../../core/i18n.dart';
import '../../core/models.dart';
import '../../core/referral.dart';
import '../../core/session.dart' show apiProvider;
import '../../ui/lucide.dart';
import '../../ui/page.dart';
import '../../ui/theme.dart';
import '../../ui/widgets.dart';

/// Up to this many friends the progress is a stop each, ten in a row; beyond, a bar.
const _maxStops = 20;
const _stopsPerRow = 10;

/// "২টি ফ্রি ডেলিভারি" / "2 free deliveries".
String freeDeliveriesText(L10n l, int count) => l.t('${l.digits(count)}টি ফ্রি ডেলিভারি', '$count free ${count == 1 ? 'delivery' : 'deliveries'}');

/// The offer in one line, from the numbers staff set: "১০ জন বন্ধু আনুন, ২টি ডেলিভারি ফ্রি পান".
String inviteHeadline(L10n l, ReferralProgram program) {
  final friends = program.referralsNeeded, free = program.rewardDeliveries;
  return l.t('${l.digits(friends)} জন বন্ধু আনুন, ${l.digits(free)}টি ডেলিভারি ফ্রি পান', 'Bring $friends ${friends == 1 ? 'friend' : 'friends'}, get ${freeDeliveriesText(l, free)}');
}

/// Refer & share (the website's features/refer.tsx; owner's request): the customer's code to share, how far
/// they are from the next free deliveries, the ones they have, and the friends who joined. Every number
/// is the program staff set on /admin/referrals. With the program off it shows only what was already earned.
class ReferScreen extends ConsumerStatefulWidget {
  const ReferScreen({super.key});

  @override
  ConsumerState<ReferScreen> createState() => _ReferScreenState();
}

class _ReferScreenState extends ConsumerState<ReferScreen> {
  /// A friend may have joined or ordered since these were read, so opening the screen reads them again
  /// (the first time, the screen itself does).
  @override
  void initState() {
    super.initState();
    final summary = ref.exists(referralProvider), friends = ref.exists(referralFriendsProvider);
    if (!summary && !friends) return;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      if (summary) ref.invalidate(referralProvider);
      if (friends) ref.invalidate(referralFriendsProvider);
    });
  }

  Future<void> _refresh() async {
    ref.invalidate(referralFriendsProvider);
    await ref.refresh(referralProvider.future).then((_) {}, onError: (_) {});
  }

  @override
  Widget build(BuildContext context) {
    final l = ref.watch(l10nProvider);
    final referral = ref.watch(referralProvider);
    final summary = referral.value;
    const gap = SizedBox(height: 14);
    return PageScaffold(
      title: l.t('রেফার করুন', 'Refer & share'),
      body: RefreshIndicator(
        onRefresh: _refresh,
        child: ListView(
          padding: pagePadding(context),
          physics: const AlwaysScrollableScrollPhysics(),
          children: [
            if (summary != null) ...[
              if (summary.program.enabled) ...[
                _Invite(summary),
                gap,
                _Progress(summary),
              ] else
                SectionCard(
                  child: EmptyNote(
                    l.t('রেফার অফারটি এখন বন্ধ আছে। আগে পাওয়া ফ্রি ডেলিভারি আগের মতোই ব্যবহার করতে পারবেন।', 'The referral offer is off right now. Free deliveries you already have still work.'),
                    icon: LucideIcons.gift,
                  ),
                ),
              gap,
              _Balance(summary),
              if (summary.canClaim) ...[gap, const _ClaimCode()],
              if (summary.program.enabled) ...[gap, _Steps(summary.program)],
              gap,
              _Friends(referredBy: summary.referredBy),
            ] else if (referral.hasError)
              ErrorRetry(code: errorCode(referral.error!), onRetry: () => ref.invalidate(referralProvider))
            else
              const LoadingNote(),
          ],
        ),
      ),
    );
  }
}

/// A heading inside this screen's cards.
class _CardTitle extends StatelessWidget {
  const _CardTitle(this.text);

  final String text;

  @override
  Widget build(BuildContext context) => Semantics(header: true, child: Text(text, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700, color: Kf.navy, height: 1.35)));
}

enum _Copied { code, link }

/// The offer, the code on a coupon, and the ways to share it.
class _Invite extends ConsumerStatefulWidget {
  const _Invite(this.summary);

  final ReferralSummary summary;

  @override
  ConsumerState<_Invite> createState() => _InviteState();
}

class _InviteState extends ConsumerState<_Invite> {
  _Copied? _copied;
  Timer? _reset;

  /// A way to send it didn't open (no such app on the phone): the code is shown to send by hand.
  bool _failed = false;

  String get _code => widget.summary.code;
  String get _link => referralLink(AppConfig.origin, _code);

  @override
  void dispose() {
    _reset?.cancel();
    super.dispose();
  }

  Future<void> _copy(_Copied what) async {
    await Clipboard.setData(ClipboardData(text: what == _Copied.code ? _code : _link));
    unawaited(HapticFeedback.selectionClick());
    if (!mounted) return;
    setState(() {
      _copied = what;
      _failed = false;
    });
    _reset?.cancel();
    _reset = Timer(const Duration(milliseconds: 2500), () {
      if (mounted) setState(() => _copied = null);
    });
  }

  /// The phone's share sheet. An iPad opens it from [button], so it needs to know where that is.
  Future<void> _share(BuildContext button, String message) async {
    final box = button.findRenderObject();
    try {
      await SharePlus.instance.share(ShareParams(text: message, sharePositionOrigin: box is RenderBox ? box.localToGlobal(Offset.zero) & box.size : null));
      if (mounted) setState(() => _failed = false);
    } catch (_) {
      if (mounted) setState(() => _failed = true);
    }
  }

  /// WhatsApp, Facebook or the messages app.
  Future<void> _send(Uri uri) async {
    final opened = await openLink(uri);
    if (mounted) setState(() => _failed = !opened);
  }

  @override
  Widget build(BuildContext context) {
    final l = ref.watch(l10nProvider);
    final program = widget.summary.program;
    final message = referralShareText(appName, _code, _link, program, l.lang);
    final copiedCode = _copied == _Copied.code, copiedLink = _copied == _Copied.link;
    final quiet = OutlinedButton.styleFrom(foregroundColor: Kf.violetInk, side: const BorderSide(color: Kf.violetLine), padding: const EdgeInsets.symmetric(horizontal: 10));
    return Container(
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(color: Kf.violetSoft, borderRadius: BorderRadius.circular(Kf.radiusCard), border: Border.all(color: Kf.violetLine)),
      child: Stack(
        children: [
          Positioned(top: 16, right: 10, child: ExcludeSemantics(child: Image.asset('assets/images/refer-parcel-400.webp', width: 96))),
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 18, 16, 14),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                // Kept clear of the picture, which is taller than the headline alone.
                ConstrainedBox(
                  constraints: const BoxConstraints(minHeight: 96),
                  child: Padding(
                    padding: const EdgeInsets.only(right: 96),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Semantics(
                          header: true,
                          child: Text(inviteHeadline(l, program), style: const TextStyle(fontSize: 21, fontWeight: FontWeight.w700, color: Kf.violetInk, height: 1.3)),
                        ),
                        const SizedBox(height: 7),
                        Text(
                          [
                            l.t(
                              'কোডটি বন্ধু, আত্মীয় ও প্রতিবেশীদের পাঠান। তারা এই কোডে সাইন আপ করলে আপনার নামে যোগ হবে।',
                              'Send your code to friends, family and neighbours. Those who sign up with it are added to your count.',
                            ),
                            if (program.friendDeliveries > 0)
                              l.t('আপনার বন্ধুও পাবেন ${freeDeliveriesText(l, program.friendDeliveries)}।', 'Your friend gets ${freeDeliveriesText(l, program.friendDeliveries)} too.'),
                          ].join(' '),
                          style: const TextStyle(fontSize: 13, color: Kf.ink2, height: 1.6),
                        ),
                      ],
                    ),
                  ),
                ),
                const SizedBox(height: 14),
                _Coupon(code: _code, copied: copiedCode, onCopy: () => _copy(_Copied.code)),
                const SizedBox(height: 14),
                Builder(
                  builder: (button) => FilledButton.icon(
                    style: FilledButton.styleFrom(backgroundColor: Kf.violet),
                    onPressed: () => _share(button, message),
                    icon: const Icon(LucideIcons.share2, size: 17),
                    label: Text(l.t('শেয়ার করুন', 'Share')),
                  ),
                ),
                const SizedBox(height: 8),
                Row(
                  children: [
                    Expanded(
                      child: OutlinedButton.icon(
                        style: quiet,
                        // %20 for the spaces: a + would show in the message on some phones.
                        onPressed: () => _send(Uri.parse('https://wa.me/?text=${Uri.encodeComponent(message)}')),
                        icon: const Icon(LucideIcons.messageCircle, size: 17),
                        label: const Text('WhatsApp', maxLines: 1),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: OutlinedButton.icon(
                        style: quiet,
                        onPressed: () => _send(Uri.parse('https://www.facebook.com/sharer/sharer.php?u=${Uri.encodeComponent(_link)}')),
                        icon: const Icon(LucideIcons.users, size: 17),
                        label: const Text('Facebook', maxLines: 1),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                Row(
                  children: [
                    Expanded(
                      child: OutlinedButton.icon(
                        style: quiet,
                        onPressed: () => _send(Uri.parse('sms:?body=${Uri.encodeComponent(message)}')),
                        icon: const Icon(LucideIcons.messageSquareText, size: 17),
                        label: const Text('SMS', maxLines: 1),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: OutlinedButton.icon(
                        style: quiet,
                        onPressed: () => _copy(_Copied.link),
                        icon: Icon(copiedLink ? LucideIcons.check : LucideIcons.link, size: 17),
                        label: Semantics(liveRegion: copiedLink, child: Text(copiedLink ? l.t('কপি হয়েছে', 'Copied') : l.t('লিংক কপি', 'Copy link'), maxLines: 1)),
                      ),
                    ),
                  ],
                ),
                if (_failed) ...[
                  const SizedBox(height: 10),
                  Semantics(
                    liveRegion: true,
                    child: Text(
                      l.t('এখান থেকে পাঠানো গেল না। কোডটি লিখে পাঠান: $_code', "That didn't work here. Send the code yourself: $_code"),
                      style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: Kf.dangerInk, height: 1.5),
                    ),
                  ),
                ],
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// The code on a paper coupon, punched at both ends of its perforation, with Copy past it.
class _Coupon extends ConsumerWidget {
  const _Coupon({required this.code, required this.copied, required this.onCopy});

  final String code;
  final bool copied;
  final VoidCallback onCopy;

  static const _stub = 98.0;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = ref.watch(l10nProvider);
    return PhysicalShape(
      clipper: const _CouponShape(stub: _stub),
      color: Kf.surface,
      elevation: 3,
      shadowColor: Kf.violet.withValues(alpha: 0.5),
      child: IntrinsicHeight(
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Expanded(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(16, 12, 10, 12),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    Text(l.t('আপনার রেফার কোড', 'Your referral code'), style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w500, color: Kf.muted)),
                    const SizedBox(height: 2),
                    FittedBox(
                      fit: BoxFit.scaleDown,
                      // Spelled out letter by letter for a screen reader.
                      child: Text(
                        code,
                        semanticsLabel: code.split('').join(' '),
                        style: const TextStyle(fontSize: 29, fontWeight: FontWeight.w700, color: Kf.violetInk, letterSpacing: 4, height: 1.15),
                      ),
                    ),
                  ],
                ),
              ),
            ),
            SizedBox(
              width: _stub,
              child: CustomPaint(
                painter: const _Dashes(_perforation, color: Kf.violetLine),
                child: Material(
                  type: MaterialType.transparency,
                  child: InkWell(
                    onTap: onCopy,
                    child: Padding(
                      padding: const EdgeInsets.symmetric(vertical: 12, horizontal: 4),
                      child: Column(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          Icon(copied ? LucideIcons.check : LucideIcons.copy, size: 18, color: Kf.violetInk),
                          const SizedBox(height: 4),
                          Semantics(
                            button: true,
                            liveRegion: copied,
                            child: Text(
                              copied ? l.t('কপি হয়েছে', 'Copied') : l.t('কপি করুন', 'Copy'),
                              textAlign: TextAlign.center,
                              style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: Kf.violetInk),
                            ),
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
    );
  }

  /// Down the stub's left edge, between the two notches.
  static Path _perforation(Size size) => Path()
    ..moveTo(0, _CouponShape.notch + 3)
    ..lineTo(0, size.height - _CouponShape.notch - 3);
}

class _CouponShape extends CustomClipper<Path> {
  const _CouponShape({required this.stub});

  /// The width of the part past the perforation.
  final double stub;

  static const notch = 9.0;

  @override
  Path getClip(Size size) {
    final x = size.width - stub;
    final holes = Path()
      ..addOval(Rect.fromCircle(center: Offset(x, 0), radius: notch))
      ..addOval(Rect.fromCircle(center: Offset(x, size.height), radius: notch));
    return Path.combine(PathOperation.difference, Path()..addRRect(RRect.fromRectAndRadius(Offset.zero & size, const Radius.circular(14))), holes);
  }

  @override
  bool shouldReclip(_CouponShape old) => old.stub != stub;
}

/// A dashed line along [path].
class _Dashes extends CustomPainter {
  const _Dashes(this.path, {required this.color});

  final Path Function(Size size) path;
  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    final pen = Paint()
      ..color = color
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2;
    for (final line in path(size).computeMetrics()) {
      for (var from = 0.0; from < line.length; from += 8) {
        canvas.drawPath(line.extractPath(from, from + 4.5), pen);
      }
    }
  }

  @override
  bool shouldRepaint(_Dashes old) => old.color != color || old.path != path;
}

/// The road to the next reward: a stop per friend, filled for those who count and ringed for those still
/// to order.
class _Progress extends ConsumerWidget {
  const _Progress(this.summary);

  final ReferralSummary summary;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = ref.watch(l10nProvider);
    final ReferralSummary(:program, :progress, :pending, :qualified, :rewards) = summary;
    final ReferralProgress(:count, :needed, :left, :open) = progress;
    final waiting = pending.clamp(0, left);
    final when = l.text(program.qualifyOn.label).toLowerCase();
    return SectionCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    _CardTitle(open ? l.t('পরের পুরস্কার পর্যন্ত', 'To your next reward') : l.t('পুরস্কার পেয়েছেন', 'Reward earned')),
                    const SizedBox(height: 2),
                    Text.rich(
                      TextSpan(
                        style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: Kf.muted),
                        children: [
                          TextSpan(text: '${l.digits(count)}/${l.digits(needed)}', style: const TextStyle(fontSize: 26, fontWeight: FontWeight.w700, color: Kf.violetInk)),
                          TextSpan(text: ' ${open ? l.t('আর ${l.digits(left)} জন', '$left to go') : l.t('সম্পূর্ণ', 'Complete')}'),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 10),
              // The prize gives way to the count on a narrow phone or with larger text.
              Flexible(
                child: Align(
                  alignment: Alignment.topRight,
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 7),
                    decoration: BoxDecoration(color: Kf.sun, borderRadius: BorderRadius.circular(999)),
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        const Icon(LucideIcons.gift, size: 16, color: Kf.navy),
                        const SizedBox(width: 6),
                        Flexible(child: Text(freeDeliveriesText(l, program.rewardDeliveries), style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: Kf.navy, height: 1.25))),
                      ],
                    ),
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          Semantics(
            label: l.t('${l.digits(needed)} জনের মধ্যে ${l.digits(count)} জন গোনা হয়েছে', '$count of $needed friends count'),
            excludeSemantics: true,
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 14),
              decoration: BoxDecoration(color: Kf.navy, borderRadius: BorderRadius.circular(14)),
              child: needed <= _maxStops ? _Stops(count: count, waiting: waiting, needed: needed) : _Bar(count: count, waiting: waiting, needed: needed),
            ),
          ),
          const SizedBox(height: 10),
          Text(
            pending > 0 && program.qualifyOn != QualifyEvent.signup
                ? l.t('${l.digits(pending)} জন যোগ দিয়েছেন, $when গোনা হবে।', '$pending joined and will count $when.')
                : l.t('কোডটি পাঠান, বন্ধু যোগ দিলেই এখানে দেখবেন।', 'Send your code; friends show here as they join.'),
            style: const TextStyle(fontSize: 13, color: Kf.ink2, height: 1.55),
          ),
          const Padding(padding: EdgeInsets.symmetric(vertical: 12), child: Divider()),
          IntrinsicHeight(
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                _total(l.t('মোট যোগ দিয়েছেন', 'Joined'), l.digits(pending + qualified)),
                const VerticalDivider(width: 1),
                _total(l.t('গোনা হয়েছে', 'Counted'), l.digits(qualified)),
                const VerticalDivider(width: 1),
                _total(l.t('পুরস্কার', 'Rewards'), l.digits(rewards)),
              ],
            ),
          ),
        ],
      ),
    );
  }

  /// The numbers stay on one line when a label takes two on a narrow phone.
  Widget _total(String label, String value) => Expanded(
    child: MergeSemantics(
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 6),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Text(label, textAlign: TextAlign.center, style: const TextStyle(fontSize: 12, color: Kf.muted, height: 1.35)),
            Padding(
              padding: const EdgeInsets.only(top: 2),
              child: Text(value, style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w700, color: Kf.navy, height: 1.3)),
            ),
          ],
        ),
      ),
    ),
  );
}

class _Stops extends ConsumerWidget {
  const _Stops({required this.count, required this.waiting, required this.needed});

  final int count;
  final int waiting;
  final int needed;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = ref.watch(l10nProvider);
    final columns = needed.clamp(1, _stopsPerRow);
    return Column(
      children: [
        for (var from = 0; from < needed; from += columns)
          Padding(
            padding: EdgeInsets.only(top: from == 0 ? 0 : 10),
            child: Row(
              children: [
                for (var i = from; i < from + columns; i++)
                  Expanded(
                    child: Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 2.5),
                      child: i < needed ? _stop(l, i) : const SizedBox.shrink(),
                    ),
                  ),
              ],
            ),
          ),
      ],
    );
  }

  Widget _stop(L10n l, int index) {
    final counted = index < count, ringed = !counted && index < count + waiting;
    return Center(
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 34),
        child: AspectRatio(
          aspectRatio: 1,
          child: CustomPaint(
            painter: ringed ? const _Dashes(_ring, color: Kf.sun) : null,
            child: Container(
              alignment: Alignment.center,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                color: counted ? Kf.sun : null,
                border: counted || ringed ? null : Border.all(color: Kf.onNavy.withValues(alpha: 0.5), width: 1.5),
              ),
              child: counted
                  ? const Icon(LucideIcons.check, size: 15, color: Kf.navy)
                  : Padding(
                      padding: const EdgeInsets.all(4),
                      child: FittedBox(
                        fit: BoxFit.scaleDown,
                        child: Text(l.digits(index + 1), style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: ringed ? Kf.sun : Kf.onNavy, height: 1)),
                      ),
                    ),
            ),
          ),
        ),
      ),
    );
  }

  static Path _ring(Size size) => Path()..addOval((Offset.zero & size).deflate(1));
}

class _Bar extends StatelessWidget {
  const _Bar({required this.count, required this.waiting, required this.needed});

  final int count;
  final int waiting;
  final int needed;

  @override
  Widget build(BuildContext context) {
    Widget fill(int friends, double alpha) => FractionallySizedBox(
      widthFactor: friends / needed,
      child: DecoratedBox(
        decoration: BoxDecoration(color: Kf.sun.withValues(alpha: alpha), borderRadius: BorderRadius.circular(999)),
        child: const SizedBox(height: 14),
      ),
    );
    return Container(
      height: 14,
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(color: Kf.onNavy.withValues(alpha: 0.3), borderRadius: BorderRadius.circular(999)),
      child: Stack(alignment: Alignment.centerLeft, children: [fill(count + waiting, 0.4), fill(count, 1)]),
    );
  }
}

/// The free deliveries the customer has, and where and until when they work.
class _Balance extends ConsumerWidget {
  const _Balance(this.summary);

  final ReferralSummary summary;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = ref.watch(l10nProvider);
    final ReferralSummary(:program, :available, :used, :nextExpiresAt) = summary;
    final has = available > 0;
    final most = program.maxDiscount;
    final everywhere = program.services.length == freeDeliveryServices.length;
    final services = [for (final service in program.services) l.text(service.label)].join(', ');
    return Container(
      padding: const EdgeInsets.all(17),
      decoration: BoxDecoration(
        color: has ? Kf.greenSoft : Kf.surface,
        borderRadius: BorderRadius.circular(Kf.radiusCard),
        border: Border.all(color: has ? Kf.greenLine : Kf.line),
        boxShadow: Kf.shadowCard,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Container(
                width: 48,
                height: 48,
                alignment: Alignment.center,
                decoration: BoxDecoration(color: has ? Kf.green : Kf.surface3, borderRadius: BorderRadius.circular(14)),
                child: Icon(LucideIcons.ticket, size: 24, color: has ? Colors.white : Kf.muted),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: MergeSemantics(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      _CardTitle(l.t('আপনার ফ্রি ডেলিভারি', 'Your free deliveries')),
                      Text(
                        l.t('${l.digits(available)}টি', '$available'),
                        style: TextStyle(fontSize: 24, fontWeight: FontWeight.w700, color: has ? Kf.greenInk : Kf.muted, height: 1.25),
                      ),
                    ],
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          Text(
            [
              has
                  ? l.t('পরের অর্ডারে নিজে থেকেই ব্যবহার হবে, কিছু চাপতে হবে না।', 'Your next order uses one by itself; there is nothing to tap.')
                  : l.t('পুরস্কার পেলে এখানে জমা হবে, আর পরের অর্ডারে নিজে থেকেই ব্যবহার হবে।', 'Rewards collect here, and your next order uses one by itself.'),
              if (!everywhere) l.t('চলবে: $services।', 'Works on: $services.'),
              if (most != null) l.t('একটিতে সর্বোচ্চ ${l.taka(most)} ছাড়।', 'Each waives up to ${l.taka(most)}.'),
            ].join(' '),
            style: const TextStyle(fontSize: 13, color: Kf.ink2, height: 1.6),
          ),
          if (nextExpiresAt != null) ...[
            const SizedBox(height: 8),
            Text(
              l.t('${l.formatDate(nextExpiresAt)} এর মধ্যে ব্যবহার করুন।', 'Use the first by ${l.formatDate(nextExpiresAt)}.'),
              style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: Kf.orangeInk, height: 1.5),
            ),
          ],
          if (used > 0) ...[
            const SizedBox(height: 8),
            Text(l.t('এ পর্যন্ত ${l.digits(used)}টি ব্যবহার করেছেন', '$used used so far'), style: const TextStyle(fontSize: 12, color: Kf.muted)),
          ],
        ],
      ),
    );
  }
}

/// How it works, in three steps worded by the rules staff set.
class _Steps extends ConsumerWidget {
  const _Steps(this.program);

  final ReferralProgram program;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = ref.watch(l10nProvider);
    final needed = program.referralsNeeded;
    final reward = freeDeliveriesText(l, program.rewardDeliveries);
    final when = l.text(program.qualifyOn.label);
    final steps = [
      l.t('আপনার কোড বা লিংক বন্ধুকে পাঠান।', 'Send a friend your code or link.'),
      program.qualifyOn == QualifyEvent.signup
          ? l.t('বন্ধু কোড দিয়ে সাইন আপ করলেই গোনা হবে।', 'They count as soon as they sign up with it.')
          : l.t('বন্ধু কোড দিয়ে সাইন আপ করেন। তার $when গোনা হবে।', 'They sign up with it, and count ${when.toLowerCase()}.'),
      [
        l.t('${l.digits(needed)} জন হলেই $reward।', 'At $needed, you get $reward.'),
        if (program.repeat) l.t('এরপর প্রতি ${l.digits(needed)} জনে আবার।', 'Every $needed after that earn again.'),
      ].join(' '),
    ];
    return SectionCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          _CardTitle(l.t('যেভাবে কাজ করে', 'How it works')),
          for (final (i, step) in steps.indexed) ...[
            const SizedBox(height: 12),
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Container(
                  width: 28,
                  height: 28,
                  alignment: Alignment.center,
                  decoration: BoxDecoration(color: Kf.violetSoft, borderRadius: BorderRadius.circular(9)),
                  child: Text(l.digits(i + 1), style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: Kf.violetInk, height: 1.2)),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Padding(
                    padding: const EdgeInsets.only(top: 3),
                    child: Text(step, style: const TextStyle(fontSize: 13, color: Kf.ink2, height: 1.6)),
                  ),
                ),
              ],
            ),
          ],
        ],
      ),
    );
  }
}

/// "কোড আছে?": a friend's code after signing up, while the customer has no order yet.
class _ClaimCode extends ConsumerStatefulWidget {
  const _ClaimCode();

  @override
  ConsumerState<_ClaimCode> createState() => _ClaimCodeState();
}

class _ClaimCodeState extends ConsumerState<_ClaimCode> {
  final _code = TextEditingController();
  String? _error;
  bool _busy = false;

  @override
  void dispose() {
    _code.dispose();
    super.dispose();
  }

  Future<void> _add() async {
    FocusManager.instance.primaryFocus?.unfocus();
    final code = normalizeReferralCode(_code.text);
    if (!isReferralCode(code)) return setState(() => _error = 'referral.invalid');
    setState(() {
      _busy = true;
      _error = null;
    });
    final l = ref.read(l10nProvider);
    final messenger = ScaffoldMessenger.of(context);
    try {
      await ref.read(apiProvider).claimReferral(code);
      messenger.showSnackBar(SnackBar(content: Text(l.t('কোড যোগ হয়েছে।', 'Code added.'))));
      // This box goes once the new summary is in, and a gift shows in the balance.
      if (mounted) ref.invalidate(referralProvider);
    } catch (error) {
      if (mounted) setState(() => _error = errorCode(error, const ['referral.invalid']));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = ref.watch(l10nProvider);
    return SectionCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          _CardTitle(l.t('বন্ধুর কোড আছে?', "Have a friend's code?")),
          const SizedBox(height: 4),
          Text(l.t('প্রথম অর্ডারের আগে দিন।', 'Add it before your first order.'), style: const TextStyle(fontSize: 13, color: Kf.muted, height: 1.5)),
          const SizedBox(height: 10),
          Row(
            children: [
              Expanded(
                child: Semantics(
                  label: l.t('রেফার কোড', 'Referral code'),
                  child: TextField(
                    controller: _code,
                    onChanged: (_) {
                      if (_error != null) setState(() => _error = null);
                    },
                    onSubmitted: (_) => _busy ? null : _add(),
                    // Room for a pasted link, which the code is read out of.
                    maxLength: 120,
                    autocorrect: false,
                    enableSuggestions: false,
                    textCapitalization: TextCapitalization.characters,
                    textInputAction: TextInputAction.done,
                    style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w600, letterSpacing: 1.2),
                    decoration: const InputDecoration(hintText: 'K7M2QP', counterText: ''),
                  ),
                ),
              ),
              const SizedBox(width: 8),
              SecondaryButton(label: l.t('যোগ করুন', 'Add'), icon: LucideIcons.userPlus, busy: _busy, onPressed: _add),
            ],
          ),
          if (_error != null) ...[const SizedBox(height: 10), FormErrorBox(code: _error)],
        ],
      ),
    );
  }
}

/// The friends who joined with the customer's code, newest first.
class _Friends extends ConsumerWidget {
  const _Friends({required this.referredBy});

  final String? referredBy;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = ref.watch(l10nProvider);
    final friends = ref.watch(referralFriendsProvider);
    final value = friends.value;
    return SectionCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          _CardTitle(l.t('আপনার আনা বন্ধুরা', 'Friends you brought')),
          if (referredBy != null) ...[
            const SizedBox(height: 4),
            Text(l.t('আপনাকে এনেছেন $referredBy।', '$referredBy invited you.'), style: const TextStyle(fontSize: 12.5, color: Kf.muted, height: 1.5)),
          ],
          const SizedBox(height: 6),
          if (value != null && value.items.isEmpty)
            EmptyNote(l.t('এখনো কেউ যোগ দেননি। প্রথম বন্ধুকে কোডটি পাঠান।', 'Nobody has joined yet. Send the code to your first friend.'), icon: LucideIcons.users)
          else if (value != null) ...[
            for (final (i, friend) in value.items.indexed) ...[if (i > 0) const Divider(), _friend(l, friend)],
            if (value.loadingMore)
              const LoadingNote()
            else if (value.hasMore) ...[
              const SizedBox(height: 10),
              SecondaryButton(
                label: l.t('আরো দেখুন', 'Show more'),
                icon: value.moreFailed ? LucideIcons.rotateCw : null,
                expand: true,
                onPressed: () => ref.read(referralFriendsProvider.notifier).loadMore(),
              ),
            ],
          ] else if (friends.hasError)
            ErrorRetry(code: errorCode(friends.error!), onRetry: () => ref.invalidate(referralFriendsProvider))
          else
            const LoadingNote(),
        ],
      ),
    );
  }

  Widget _friend(L10n l, ReferralFriend friend) {
    final (background, foreground) = friend.counted ? (Kf.statusCompletedSoft, Kf.statusCompleted) : (Kf.warnSoft, Kf.warnInk);
    return MergeSemantics(
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 9),
        child: Row(
          children: [
            ExcludeSemantics(
              child: Container(
                width: 36,
                height: 36,
                alignment: Alignment.center,
                decoration: const BoxDecoration(color: Kf.violetSoft, shape: BoxShape.circle),
                child: Text(initialOf(friend.name), style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w700, color: Kf.violetInk)),
              ),
            ),
            const SizedBox(width: 11),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(friend.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w700, color: Kf.navy, height: 1.4)),
                  Text(l.t('যোগ দিয়েছেন ${l.formatDate(friend.joinedAt)}', 'Joined ${l.formatDate(friend.joinedAt)}'), style: const TextStyle(fontSize: 12, color: Kf.muted)),
                ],
              ),
            ),
            const SizedBox(width: 8),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
              decoration: BoxDecoration(color: background, borderRadius: BorderRadius.circular(999)),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  if (friend.counted) ...[Icon(LucideIcons.check, size: 13, color: foreground), const SizedBox(width: 4)],
                  Text(
                    friend.counted ? l.t('গোনা হয়েছে', 'Counted') : l.t('অপেক্ষায়', 'Waiting'),
                    style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: foreground),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// Home's invitation: the offer, or the free deliveries the customer has. Nothing with the program off and
/// none left.
class InviteCard extends ConsumerWidget {
  const InviteCard({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = ref.watch(l10nProvider);
    final summary = ref.watch(referralProvider).value;
    if (summary == null || !summary.isShown) return const SizedBox.shrink();
    final ReferralSummary(:available, :progress) = summary;
    final title = available > 0
        ? l.t('আপনার ${freeDeliveriesText(l, available)} আছে', 'You have ${freeDeliveriesText(l, available)}')
        : inviteHeadline(l, summary.program);
    final note = available > 0
        ? l.t('পরের অর্ডারে নিজে থেকেই ব্যবহার হবে', 'Your next order uses one by itself')
        : progress.count > 0
        ? l.t('${l.digits(progress.count)}/${l.digits(progress.needed)} হয়েছে, আর ${l.digits(progress.left)} জন', '${progress.count}/${progress.needed} done, ${progress.left} to go')
        : l.t('কোড শেয়ার করুন', 'Share your code');
    return Padding(
      padding: const EdgeInsets.only(top: 22),
      child: Semantics(
        button: true,
        child: Material(
          color: Kf.violetSoft,
          borderRadius: BorderRadius.circular(14),
          child: InkWell(
            borderRadius: BorderRadius.circular(14),
            onTap: () => context.push('/refer'),
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
              decoration: BoxDecoration(borderRadius: BorderRadius.circular(14), border: Border.all(color: Kf.violetLine)),
              child: Row(
                children: [
                  Container(
                    width: 42,
                    height: 42,
                    alignment: Alignment.center,
                    decoration: BoxDecoration(gradient: Kf.fillViolet, borderRadius: BorderRadius.circular(13)),
                    child: const Icon(LucideIcons.gift, size: 21, color: Colors.white),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(title, style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w700, color: Kf.violetInk, height: 1.35)),
                        const SizedBox(height: 1),
                        Text(note, style: const TextStyle(fontSize: 12, color: Kf.ink2, height: 1.45)),
                      ],
                    ),
                  ),
                  const SizedBox(width: 8),
                  const Icon(LucideIcons.chevronRight, size: 18, color: Kf.violetInk),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
