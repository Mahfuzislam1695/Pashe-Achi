import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../ui/lucide.dart';
import '../../core/data.dart';
import '../../core/domain.dart';
import '../../core/i18n.dart';
import '../../core/notifications.dart';
import '../../core/realtime.dart';
import '../../core/session.dart';
import '../../ui/theme.dart';
import '../../ui/widgets.dart';
import '../services/bazar_type.dart';

/// The shell's branch for a service: Home is branch 0, the services follow in ServiceId order.
int branchOf(ServiceId service) => service.index + 1;

/// The signed-in frame (the website's components/app-shell.tsx in its phone layout): a top bar with
/// the menu, the logo, the language, the bell and the avatar; a floating bottom nav (Home and the
/// five services, as the owner asked; orders, offers and the profile are in the menu, the bell and
/// avatar in the top bar); Chat and Call above it. Home and the five services are the
/// shell's branches; orders, notifications, offers, refer & share and the profile open on top of it.
class MainShell extends ConsumerStatefulWidget {
  const MainShell({super.key, required this.shell});

  final StatefulNavigationShell shell;

  @override
  ConsumerState<MainShell> createState() => _MainShellState();
}

/// How long the Catalog, Home, the offers and the customer count as fresh, as on the website
/// (staleTime in src/customer/lib/queries.ts): back in front after that, they are read again.
const _freshFor = Duration(minutes: 5);

class _MainShellState extends ConsumerState<MainShell> {
  late final AppLifecycleListener _lifecycle;
  DateTime _readAt = DateTime.now();

  @override
  void initState() {
    super.initState();
    // Back in front: catch up on what came in meanwhile.
    _lifecycle = AppLifecycleListener(
      onResume: () {
        ref.read(realtimeProvider).resume();
        ref.invalidate(unreadCountProvider);
        ref.invalidate(pushStatusProvider);
        ref.invalidate(lpgProductsProvider);
        ref.invalidate(referralProvider);
        // An order may have moved on while the phone kept the app frozen (the socket hears nothing then).
        ref.invalidate(ordersProvider);
        ref.invalidate(orderProvider);
        _refreshStale();
      },
    );
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final push = ref.read(pushProvider);
      final route = push.pendingRoute;
      push.pendingRoute = null;
      if (route != null && mounted) context.push(route);
    });
  }

  /// Fees, delivery types, vehicles, hours, the password switch, the referral program, Home's content,
  /// the offers and the customer's points, once they are no longer fresh. What is on screen stays
  /// until the new answer arrives, and stays if it doesn't.
  void _refreshStale() {
    final now = DateTime.now();
    if (now.difference(_readAt) < _freshFor) return;
    _readAt = now;
    ref.invalidate(catalogProvider);
    ref.invalidate(homeProvider);
    ref.invalidate(offersProvider);
    final session = ref.read(sessionProvider.notifier);
    unawaited(ref.read(apiProvider).me().then(session.updateCustomer, onError: (_) {}));
  }

  /// LPG's prices are the bill, so they are read again each time its tab opens (the first time, the
  /// screen itself reads them).
  @override
  void didUpdateWidget(MainShell old) {
    super.didUpdateWidget(old);
    final lpg = branchOf(ServiceId.lpg);
    if (widget.shell.currentIndex != lpg || old.shell.currentIndex == lpg || !ref.exists(lpgProductsProvider)) return;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) ref.invalidate(lpgProductsProvider);
    });
  }

  @override
  void dispose() {
    _lifecycle.dispose();
    super.dispose();
  }

  void _goBranch(int branch) => widget.shell.goBranch(branch, initialLocation: branch == widget.shell.currentIndex);

  /// The menu's কাঁচা বাজার asks পাইকারি or খুচরা each time (owner's request); closed without a choice,
  /// the customer stays where they were.
  Future<void> _goService(ServiceId service) async {
    if (service == ServiceId.bazar && !await askBazarType(context, ref)) return;
    if (mounted) _goBranch(branchOf(service));
  }

  @override
  Widget build(BuildContext context) {
    final l = ref.watch(l10nProvider);
    final customer = ref.watch(customerProvider);
    final catalog = ref.watch(catalogProvider);
    if (customer == null) return const Scaffold(body: SizedBox.shrink());

    // Like the website, the shell waits for the catalog (prices, vehicles, support line).
    if (!catalog.hasValue) {
      return Scaffold(
        backgroundColor: Kf.surface,
        body: SafeArea(
          child: Center(
            child: Padding(
              padding: const EdgeInsets.all(24),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Image.asset('assets/logo/logo-512.webp', width: 96, height: 96),
                  const SizedBox(height: 20),
                  if (catalog.hasError)
                    ErrorRetry(code: 'network', onRetry: () => ref.invalidate(catalogProvider))
                  else
                    const SizedBox(width: 24, height: 24, child: CircularProgressIndicator(strokeWidth: 2.4)),
                ],
              ),
            ),
          ),
        ),
      );
    }

    final bottomInset = MediaQuery.paddingOf(context).bottom;
    final index = widget.shell.currentIndex;
    // Back from a service goes Home first; back on Home leaves the app.
    return PopScope(
      canPop: index == 0,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) widget.shell.goBranch(0);
      },
      child: Scaffold(
        drawer: _AppDrawer(current: index == 0 ? null : ServiceId.values[index - 1], onHome: () => _goBranch(0), onService: _goService),
        appBar: AppBar(
          toolbarHeight: 64,
          automaticallyImplyLeading: false,
          titleSpacing: 0,
          leading: Builder(
            builder: (context) => IconButton(
              tooltip: l.t('মেনু খুলুন', 'Open menu'),
              icon: const Icon(LucideIcons.menu, size: 22),
              onPressed: () => Scaffold.of(context).openDrawer(),
            ),
          ),
          title: const KfLogo(),
          actions: [
            const LangToggle(compact: true),
            const SizedBox(width: 4),
            const _BellButton(),
            Padding(
              padding: const EdgeInsets.only(right: 10),
              child: IconButton(
                tooltip: l.t('প্রোফাইল', 'Profile'),
                onPressed: () => context.push('/profile'),
                icon: Avatar(customer.name),
              ),
            ),
          ],
        ),
        body: Stack(
          children: [
            Positioned.fill(child: widget.shell),
            if (!keyboardOpen(context)) ...[
              Positioned(left: 0, right: 0, bottom: 90 + bottomInset, child: const Center(child: ContactDock())),
              Positioned(
                left: 10,
                right: 10,
                bottom: 10 + bottomInset,
                // হোম · কাঁচা বাজার · বাসা-বদল · মেডিসিন · পার্সেল · LPG (owner's choice), the shell's six branches.
                child: _BottomNav(
                  tabs: [
                    _Tab(MenuTone.home, l.t('হোম', 'Home'), selected: index == 0, onTap: () => _goBranch(0)),
                    for (final service in ServiceId.values)
                      _Tab(MenuTone.of(service), l.text(service.navLabel), selected: index == branchOf(service), onTap: () => _goService(service)),
                  ],
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

class _BellButton extends ConsumerWidget {
  const _BellButton();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = ref.watch(l10nProvider);
    final unread = ref.watch(unreadCountProvider).value ?? 0;
    return IconButton(
      tooltip: unread > 0 ? l.t('নোটিফিকেশন, ${l.digits(unread)}টি নতুন', 'Notifications, $unread new') : l.t('নোটিফিকেশন', 'Notifications'),
      onPressed: () => context.push('/notifications'),
      icon: Badge(
        isLabelVisible: unread > 0,
        backgroundColor: Kf.danger,
        label: Text(unread > 99 ? '99+' : l.digits(unread), style: const TextStyle(fontSize: 10, fontWeight: FontWeight.w700)),
        child: const Icon(LucideIcons.bell, size: 21, color: Kf.navy),
      ),
    );
  }
}

/// A menu destination's icon in white on its own colour (the website's .menu-tile).
class _MenuTile extends StatelessWidget {
  const _MenuTile(this.tone, {this.size = 32});

  final MenuTone tone;
  final double size;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: size,
      height: size,
      alignment: Alignment.center,
      decoration: BoxDecoration(
        gradient: tone.fill,
        borderRadius: BorderRadius.circular(size / 3.1),
        boxShadow: [BoxShadow(color: tone.fill.colors.last.withValues(alpha: 0.3), blurRadius: 10, offset: const Offset(0, 4))],
      ),
      child: Icon(tone.icon, size: size * 0.58, color: tone.onFill),
    );
  }
}

/// One bottom nav item: a branch of the shell, selected while open.
class _Tab {
  const _Tab(this.tone, this.label, {required this.onTap, this.selected = false});

  final MenuTone tone;
  final String label;
  final VoidCallback onTap;
  final bool selected;
}

class _BottomNav extends StatelessWidget {
  const _BottomNav({required this.tabs});

  final List<_Tab> tabs;

  @override
  Widget build(BuildContext context) {
    return Container(
      height: 68,
      padding: const EdgeInsets.all(4),
      decoration: BoxDecoration(
        color: Kf.surface,
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: Kf.line),
        boxShadow: Kf.shadowRaised,
      ),
      child: Row(
        children: [
          for (final tab in tabs)
            Expanded(
              child: Semantics(
                selected: tab.selected,
                button: true,
                label: tab.label,
                excludeSemantics: true,
                child: InkWell(
                  borderRadius: BorderRadius.circular(16),
                  onTap: tab.onTap,
                  child: AnimatedContainer(
                    duration: const Duration(milliseconds: 180),
                    padding: const EdgeInsets.symmetric(horizontal: 3, vertical: 2),
                    decoration: BoxDecoration(color: tab.selected ? tab.tone.soft : tab.tone.soft.withValues(alpha: 0), borderRadius: BorderRadius.circular(16)),
                    child: Column(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        _MenuTile(tab.tone, size: 34),
                        const SizedBox(height: 3),
                        // A long label, or the phone's larger text, shrinks to fit rather than being cut.
                        Flexible(
                          child: FittedBox(
                            fit: BoxFit.scaleDown,
                            child: Text(
                              tab.label,
                              maxLines: 1,
                              style: TextStyle(fontSize: 11, fontWeight: tab.selected ? FontWeight.w700 : FontWeight.w600, color: tab.selected ? tab.tone.ink : Kf.ink2),
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }
}

class _AppDrawer extends ConsumerWidget {
  const _AppDrawer({required this.current, required this.onHome, required this.onService});

  /// The open service, or null on Home.
  final ServiceId? current;
  final VoidCallback onHome;
  final ValueChanged<ServiceId> onService;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = ref.watch(l10nProvider);
    final customer = ref.watch(customerProvider);
    final offerCount = ref.watch(offersProvider).value?.length ?? 0;
    final referral = ref.watch(referralProvider).value;
    if (customer == null) return const SizedBox.shrink();

    void go(String path) {
      Scaffold.of(context).closeDrawer();
      context.push(path);
    }

    Widget label(String text) => Padding(
      padding: const EdgeInsets.fromLTRB(14, 18, 14, 6),
      child: Text(text, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: Kf.ink2)),
    );

    Widget item({required MenuTone tone, required String text, required VoidCallback onTap, bool active = false, Color color = Kf.ink, Widget? trailing}) {
      return Padding(
        padding: const EdgeInsets.symmetric(vertical: 1),
        child: Material(
          color: active ? tone.soft : Colors.transparent,
          borderRadius: BorderRadius.circular(12),
          child: InkWell(
            borderRadius: BorderRadius.circular(12),
            onTap: onTap,
            child: Container(
              height: 48,
              padding: const EdgeInsets.only(right: 12),
              child: Row(
                children: [
                  // The open row's coloured edge.
                  Container(
                    width: 4,
                    height: 28,
                    decoration: active ? BoxDecoration(gradient: tone.fill, borderRadius: const BorderRadius.horizontal(right: Radius.circular(4))) : null,
                  ),
                  const SizedBox(width: 8),
                  _MenuTile(tone),
                  const SizedBox(width: 12),
                  Expanded(child: Text(text, style: TextStyle(fontSize: 14, fontWeight: active ? FontWeight.w700 : FontWeight.w600, color: active ? tone.ink : color))),
                  ?trailing,
                ],
              ),
            ),
          ),
        ),
      );
    }

    // How many wait behind an item, on its own colour.
    Widget? badge(int count, LinearGradient fill, {String? label}) => count == 0
        ? null
        : Container(
            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 1),
            decoration: BoxDecoration(gradient: fill, borderRadius: BorderRadius.circular(999)),
            child: Text(l.digits(count), semanticsLabel: label, style: const TextStyle(color: Colors.white, fontSize: 12, fontWeight: FontWeight.w700)),
          );

    return Drawer(
      child: SafeArea(
        child: Column(
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 10, 6, 6),
              child: Row(
                children: [
                  const Expanded(child: KfLogo()),
                  IconButton(tooltip: l.t('মেনু বন্ধ করুন', 'Close menu'), icon: const Icon(LucideIcons.x, size: 20), onPressed: () => Scaffold.of(context).closeDrawer()),
                ],
              ),
            ),
            Expanded(
              child: ListView(
                padding: const EdgeInsets.symmetric(horizontal: 10),
                children: [
                  // The customer's card: deep teal to sky, with apricot on the initial.
                  Material(
                    type: MaterialType.transparency,
                    child: Ink(
                      decoration: BoxDecoration(gradient: Kf.fillCard, borderRadius: BorderRadius.circular(16)),
                      child: InkWell(
                        borderRadius: BorderRadius.circular(16),
                        onTap: () => go('/profile'),
                        child: Padding(
                          padding: const EdgeInsets.all(12),
                          child: Row(
                            children: [
                              Avatar(customer.name, size: 40),
                              const SizedBox(width: 10),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(customer.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w700, color: Colors.white)),
                                    Text('${customer.mobile} · ${l.t('point', 'Points')} ${customer.points}', style: const TextStyle(fontSize: 12, color: Kf.blueSoft)),
                                  ],
                                ),
                              ),
                              const Icon(LucideIcons.chevronRight, size: 16, color: Colors.white),
                            ],
                          ),
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(height: 10),
                  item(
                    tone: MenuTone.home,
                    text: l.t('হোম', 'Home'),
                    active: current == null,
                    onTap: () {
                      Scaffold.of(context).closeDrawer();
                      onHome();
                    },
                  ),
                  label(l.t('সেবাসমূহ', 'Services')),
                  for (final service in ServiceId.values)
                    item(
                      tone: MenuTone.of(service),
                      text: l.text(service.label),
                      active: service == current,
                      onTap: () {
                        Scaffold.of(context).closeDrawer();
                        onService(service);
                      },
                    ),
                  item(
                    tone: MenuTone.offers,
                    text: l.t('আজকের অফার', "Today's offers"),
                    onTap: () => go('/offers'),
                    trailing: badge(offerCount, Kf.fillCoral),
                  ),
                  // With the number of free deliveries ready to use.
                  if (referral != null && referral.isShown)
                    item(
                      tone: MenuTone.referral,
                      text: l.t('রেফার করুন', 'Refer & share'),
                      onTap: () => go('/refer'),
                      trailing: badge(
                        referral.available,
                        Kf.fillViolet,
                        label: l.t('${l.digits(referral.available)}টি ফ্রি ডেলিভারি আছে', '${referral.available} free deliveries ready'),
                      ),
                    ),
                  label(l.t('অ্যাকাউন্ট', 'Account')),
                  item(tone: MenuTone.orders,text: l.t('অর্ডার হিস্ট্রি', 'Order history'), onTap: () => go('/orders')),
                  item(tone: MenuTone.notifications,text: l.t('নোটিফিকেশন', 'Notifications'), onTap: () => go('/notifications')),
                  item(tone: MenuTone.profile,text: l.t('প্রোফাইল', 'Profile'), onTap: () => go('/profile')),
                ],
              ),
            ),
            const Divider(),
            Padding(
              padding: const EdgeInsets.fromLTRB(10, 6, 10, 4),
              child: item(tone: MenuTone.signOut, text: l.t('সাইন আউট', 'Sign out'), color: Kf.dangerInk, onTap: () => confirmSignOut(context, ref)),
            ),
            const Padding(padding: EdgeInsets.only(bottom: 12, top: 4), child: DeveloperCredit()),
          ],
        ),
      ),
    );
  }
}

/// Asks before signing out (the website signs out at once; a phone tap is easier to make by mistake).
Future<void> confirmSignOut(BuildContext context, WidgetRef ref) async {
  final l = ref.read(l10nProvider);
  final yes = await showDialog<bool>(
    context: context,
    builder: (context) => AlertDialog(
      title: Text(l.t('সাইন আউট করবেন?', 'Sign out?')),
      content: Text(l.t('আবার লগইন করলে সব অর্ডার আগের মতোই পাবেন।', 'Your orders will be here when you log in again.')),
      actions: [
        TextButton(onPressed: () => Navigator.of(context).pop(false), child: Text(l.t('থাক', 'Stay'))),
        TextButton(onPressed: () => Navigator.of(context).pop(true), child: Text(l.t('সাইন আউট', 'Sign out'))),
      ],
    ),
  );
  if (yes == true) unawaited(ref.read(sessionProvider.notifier).signOut());
}
