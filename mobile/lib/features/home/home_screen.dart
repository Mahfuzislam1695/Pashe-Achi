import 'dart:async';

import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../config.dart';
import '../../core/data.dart';
import '../../core/domain.dart';
import '../../core/format.dart';
import '../../core/i18n.dart';
import '../../core/models.dart';
import '../../core/session.dart';
import '../../ui/banners.dart';
import '../../ui/location_sheet.dart';
import '../../ui/lucide.dart';
import '../../ui/product_thumb.dart';
import '../../ui/theme.dart';
import '../offers/offers_screen.dart';
import '../services/bazar_type.dart';
import '../services/drafts.dart';
import '../services/service_frame.dart';
import '../shell/main_shell.dart';

/// Home, where the app opens (the website's features/home.tsx): the customer's location and a search
/// that writes the bazar list, then what staff set on /admin/home: the banners, the bazar's categories,
/// the service pictures and each section's heading and visibility. আজকের অফার comes from the Offers page.
/// The bazar has two sections (owner's markup): "কাঁচা বাজার - পাইকারি", with only the categories that
/// have something sold so, and "কাঁচা বাজার - খুচরা", with all of them; a tap opens that list. A category
/// with products opens its page (CategoryScreen: মাছ → রুই, ইলিশ …); one without, and the searches, become
/// bazar list rows. No cart and no prices: staff price the list. If the content can't
/// load, the location, the search and the services still work.
class HomeScreen extends ConsumerWidget {
  const HomeScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = ref.watch(l10nProvider);
    final catalog = ref.watch(catalogProvider).value;
    if (catalog == null) return const SizedBox.shrink();
    final home = ref.watch(homeProvider).value;
    final offers = ref.watch(offersProvider).value ?? const [];
    final categories = home?.categories ?? const <HomeCategory>[];
    final categorySection = home?.sections['categories'];
    final serviceSection = home?.sections['services'];
    final offerSection = home?.sections['offers'];
    final gutter = Kf.gutter(context);
    final wide = MediaQuery.sizeOf(context).width >= 600;

    void openService(ServiceId service) => StatefulNavigationShell.of(context).goBranch(branchOf(service));
    void openBazar([String? item]) {
      if (item != null) addBazarItem(ref, item);
      openService(ServiceId.bazar);
    }

    // A category with products opens its page; otherwise the form, with a row named after it unless it is আরও.
    void openCategory(HomeCategory category) {
      if ((ref.read(bazarDraftProvider).isWholesale ? category.wholesaleCount : category.productCount) > 0) {
        context.push('/category/${category.id}');
      } else if (category.addsItem) {
        openBazar(l.text(category.name));
      } else {
        openBazar();
      }
    }

    // A product goes on the list with its usual quantity, and the variety picked from its lines, if any.
    void openProduct(Product product, String? variety) {
      addBazarRow(ref, productRow(product, l.text(product.name), variety: variety));
      openService(ServiceId.bazar);
    }

    return RefreshIndicator(
      onRefresh: () async {
        ref.invalidate(catalogProvider);
        ref.invalidate(offersProvider);
        ref.invalidate(homeProvider);
        try {
          await ref.read(homeProvider.future);
        } catch (_) {
          // The sections show what loaded.
        }
      },
      child: ListView(
        padding: EdgeInsets.fromLTRB(gutter, 10, gutter, shellBottomSpace + MediaQuery.paddingOf(context).bottom),
        children: [
          Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 720),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  const _LocationRow(),
                  const SizedBox(height: 8),
                  _HomeSearch(categories: categories, onAdd: openBazar, onService: openService, onCategory: openCategory, onProduct: openProduct),
                  if (home != null && home.banners.isNotEmpty) ...[
                    const SizedBox(height: 16),
                    HomeBanners(banners: home.banners, onOpenOffers: () => context.push('/offers'), onOpenService: openService),
                  ],
                  // পাইকারি first, with only the tiles that have something sold so and the way to write the list
                  // oneself; then খুচরা with every tile. The section tapped in decides which list is used.
                  if (categories.isNotEmpty && categorySection != null && categorySection.visible)
                    for (final wholesale in const [true, false]) ...[
                      const SizedBox(height: 22),
                      _BazarHeading(title: l.text(withBazarType(categorySection.heading, wholesale: wholesale)), wholesale: wholesale),
                      const SizedBox(height: 10),
                      if (categories.where((category) => !wholesale || category.wholesaleCount > 0).toList() case final tiles when tiles.isNotEmpty)
                        GridView.count(
                          crossAxisCount: wide ? 6 : 3,
                          shrinkWrap: true,
                          padding: EdgeInsets.zero,
                          physics: const NeverScrollableScrollPhysics(),
                          mainAxisSpacing: 10,
                          crossAxisSpacing: 10,
                          childAspectRatio: 0.92,
                          children: [
                            for (final category in tiles)
                              _CategoryTile(
                                category: category,
                                onTap: () {
                                  setBazarType(ref, wholesale: wholesale);
                                  openCategory(category);
                                },
                              ),
                          ],
                        ),
                      if (wholesale) ...[
                        if (categories.any((category) => category.wholesaleCount > 0)) const SizedBox(height: 10),
                        _WriteListButton(
                          onTap: () {
                            setBazarType(ref, wholesale: true);
                            openBazar();
                          },
                        ),
                      ],
                    ],
                  if (serviceSection == null || serviceSection.visible) ...[
                    const SizedBox(height: 22),
                    _Heading(serviceSection == null ? l.t('আমাদের সেবা', 'Our services') : l.text(serviceSection.heading)),
                    const SizedBox(height: 10),
                    _ServiceGrid(
                      perRow: wide ? 3 : 2,
                      tiles: [
                        for (final service in ServiceId.values)
                          _ServiceTile(service: service, imageUrl: home?.serviceImages[service.name], charge: serviceCharge(l, catalog.pricing, service), onTap: () => openService(service)),
                      ],
                    ),
                  ],
                  if (offers.isNotEmpty && offerSection != null && offerSection.visible) ...[
                    const SizedBox(height: 22),
                    _Heading(
                      l.text(offerSection.heading),
                      action: TextButton(
                        onPressed: () => context.push('/offers'),
                        child: Row(mainAxisSize: MainAxisSize.min, children: [Text(l.t('সব দেখুন', 'See all')), const Icon(LucideIcons.chevronRight, size: 15)]),
                      ),
                    ),
                    const SizedBox(height: 10),
                    SingleChildScrollView(
                      scrollDirection: Axis.horizontal,
                      clipBehavior: Clip.none,
                      child: Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          for (final (i, offer) in offers.indexed)
                            Padding(
                              padding: EdgeInsets.only(right: i == offers.length - 1 ? 0 : 12),
                              child: SizedBox(width: 280, child: OfferCard(offer: offer)),
                            ),
                        ],
                      ),
                    ),
                  ],
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _Heading extends StatelessWidget {
  const _Heading(this.title, {this.action});

  final String title;
  final Widget? action;

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Expanded(child: Semantics(header: true, child: Text(title, style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w700, color: Kf.navy)))),
        ?action,
      ],
    );
  }
}

/// Opens the পাইকারি list to write it oneself (the website's .home-bazar-write). Until staff choose what is
/// sold পাইকারি it is all that section has.
class _WriteListButton extends ConsumerWidget {
  const _WriteListButton({required this.onTap});

  final VoidCallback onTap;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = ref.watch(l10nProvider);
    final tone = ServiceTone.of(ServiceId.bazar);
    return Semantics(
      button: true,
      child: Material(
        color: tone.soft,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14), side: BorderSide(color: tone.line)),
        child: InkWell(
          borderRadius: BorderRadius.circular(14),
          onTap: onTap,
          child: ConstrainedBox(
            constraints: const BoxConstraints(minHeight: 48),
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
              child: Row(
                children: [
                  Icon(LucideIcons.pencilLine, size: 17, color: tone.ink),
                  const SizedBox(width: 9),
                  Expanded(
                    child: Text(
                      l.t('পাইকারি লিস্ট নিজে লিখুন', 'Write your wholesale list'),
                      style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: tone.ink, height: 1.35),
                    ),
                  ),
                  const SizedBox(width: 9),
                  Icon(LucideIcons.chevronRight, size: 17, color: tone.ink),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// The head of one of the bazar's two sections, with its kind's icon and hint.
class _BazarHeading extends ConsumerWidget {
  const _BazarHeading({required this.title, required this.wholesale});

  final String title;
  final bool wholesale;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = ref.watch(l10nProvider);
    final tone = ServiceTone.of(ServiceId.bazar);
    return Row(
      children: [
        Container(
          width: 38,
          height: 38,
          alignment: Alignment.center,
          decoration: BoxDecoration(gradient: Kf.fillGreen, borderRadius: BorderRadius.circular(12)),
          child: Icon(bazarTypeIcon(wholesale: wholesale), size: 20, color: Colors.white),
        ),
        const SizedBox(width: 10),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Semantics(header: true, child: Text(title, style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w700, color: Kf.navy, height: 1.3))),
              Text(bazarTypeHint(l, wholesale: wholesale), style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600, color: tone.ink, height: 1.4)),
            ],
          ),
        ),
      ],
    );
  }
}

/// The delivery location (আমার লোকেশন) at the top; a tap changes it (typed, with an optional map pin),
/// as in Profile.
class _LocationRow extends ConsumerWidget {
  const _LocationRow();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = ref.watch(l10nProvider);
    final location = ref.watch(customerProvider)?.location;
    return InkWell(
      borderRadius: BorderRadius.circular(12),
      onTap: () => pickPlace(
        context,
        title: l.t('আমার লোকেশন', 'My location'),
        initial: location,
        submitLabel: l.t('সেভ করুন', 'Save'),
        onSave: (place) async {
          final updated = await ref.read(apiProvider).setLocation(place);
          ref.read(sessionProvider.notifier).updateCustomer(updated);
        },
      ),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 2, vertical: 6),
        child: Row(
          children: [
            const Icon(LucideIcons.mapPin, size: 19, color: Kf.blue),
            const SizedBox(width: 10),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(l.t('ডেলিভারি লোকেশন', 'Delivery location'), style: const TextStyle(fontSize: 11.5, color: Kf.muted)),
                  Text(
                    location == null ? l.t('লোকেশন দিন', 'Set your location') : shortArea(location.address),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(fontSize: 15.5, fontWeight: FontWeight.w700, color: Kf.navy),
                  ),
                ],
              ),
            ),
            const Icon(LucideIcons.chevronDown, size: 17, color: Kf.muted2),
          ],
        ),
      ),
    );
  }
}

/// "কী খুঁজছেন?": suggests the services, categories and bazar products that match (a product goes on
/// the list with its usual quantity), and always offers to put the words on the bazar list (the
/// keyboard's Go does that too). While the পাইকারি list is in use it finds only what is also sold so,
/// without prices.
class _HomeSearch extends ConsumerStatefulWidget {
  const _HomeSearch({required this.categories, required this.onAdd, required this.onService, required this.onCategory, required this.onProduct});

  final List<HomeCategory> categories;
  final void Function([String? item]) onAdd;
  final ValueChanged<ServiceId> onService;
  final ValueChanged<HomeCategory> onCategory;
  final void Function(Product product, String? variety) onProduct;

  @override
  ConsumerState<_HomeSearch> createState() => _HomeSearchState();
}

class _HomeSearchState extends ConsumerState<_HomeSearch> {
  final _controller = TextEditingController();
  Timer? _wait;

  /// The newest product search asked; an older answer is dropped.
  int _asked = 0;
  List<Product> _products = const [];

  /// The list (পাইকারি or not) [_products] were found for.
  bool _foundWholesale = false;

  @override
  void dispose() {
    _wait?.cancel();
    _controller.dispose();
    super.dispose();
  }

  /// After a pause in typing, the bazar products that match (any failure suggests none).
  void _changed(String _) {
    final query = _controller.text.trim();
    final asked = ++_asked;
    _wait?.cancel();
    setState(() {
      if (query.isEmpty) _products = const [];
    });
    if (query.isEmpty) return;
    _wait = Timer(const Duration(milliseconds: 250), () async {
      try {
        final wholesale = ref.read(bazarDraftProvider).isWholesale;
        final found = await ref.read(apiProvider).products(ServiceId.bazar, query, wholesale: wholesale);
        if (!mounted || asked != _asked) return;
        setState(() {
          _products = found.take(5).toList();
          _foundWholesale = wholesale;
        });
      } catch (_) {
        if (mounted && asked == _asked) setState(() => _products = const []);
      }
    });
  }

  /// Closes the search before leaving it.
  void _close() {
    FocusScope.of(context).unfocus();
    _wait?.cancel();
    _asked++;
    _controller.clear();
    setState(() => _products = const []);
  }

  void _add([String? item]) {
    _close();
    widget.onAdd(item);
  }

  @override
  Widget build(BuildContext context) {
    final l = ref.watch(l10nProvider);
    final words = _controller.text.trim();
    final needle = words.toLowerCase();
    bool matches(Bilingual label) => needle.isNotEmpty && (label.bn.contains(words) || label.en.toLowerCase().contains(needle));
    final services = ServiceId.values.where((service) => matches(service.label) || service.keywords.any(matches));
    final wholesale = ref.watch(bazarDraftProvider.select((draft) => draft.isWholesale));
    // The other list has other products, so what was found for it no longer shows.
    final products = _foundWholesale == wholesale ? _products : const <Product>[];
    final categories = widget.categories.where((category) => matches(category.name) && (!wholesale || category.wholesaleCount > 0));
    String detailsOf(Product product) => (wholesale ? product.unpriced : product).details;

    Widget suggestion({required IconData icon, required Color color, required String label, required VoidCallback onTap}) => InkWell(
      borderRadius: BorderRadius.circular(10),
      onTap: onTap,
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 12),
        child: Row(
          children: [
            Icon(icon, size: 17, color: color),
            const SizedBox(width: 10),
            Expanded(child: Text(label, style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w600, color: Kf.ink))),
          ],
        ),
      ),
    );

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        TextField(
          controller: _controller,
          onChanged: _changed,
          onSubmitted: (value) {
            if (value.trim().isNotEmpty) _add(value.trim());
          },
          textInputAction: TextInputAction.go,
          decoration: InputDecoration(
            hintText: l.t('কী খুঁজছেন? (মাছ, সবজি, মাংস...)', 'What do you need? (fish, vegetables, meat...)'),
            prefixIcon: const Icon(LucideIcons.search, size: 18),
          ),
        ),
        if (words.isNotEmpty)
          Container(
            margin: const EdgeInsets.only(top: 6),
            padding: const EdgeInsets.all(6),
            decoration: BoxDecoration(color: Kf.surface, borderRadius: BorderRadius.circular(14), border: Border.all(color: Kf.line), boxShadow: Kf.shadowCard),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                for (final service in services)
                  suggestion(
                    icon: ServiceTone.of(service).icon,
                    color: ServiceTone.of(service).color,
                    label: l.text(service.label),
                    onTap: () {
                      FocusScope.of(context).unfocus();
                      widget.onService(service);
                    },
                  ),
                for (final category in categories)
                  suggestion(
                    icon: LucideIcons.shoppingBag,
                    color: ServiceTone.tile(category.tone).color,
                    label: l.text(category.name),
                    onTap: () {
                      _close();
                      widget.onCategory(category);
                    },
                  ),
                for (final product in products)
                  if (product.choices.isNotEmpty)
                    // The product once, then a line per variety with its price, to add that one.
                    _VarietyLines(
                      product: product,
                      hidePrices: wholesale,
                      onPick: (variety) {
                        _close();
                        widget.onProduct(product, variety);
                      },
                    )
                  else
                  InkWell(
                    borderRadius: BorderRadius.circular(10),
                    onTap: () {
                      _close();
                      widget.onProduct(product, null);
                    },
                    child: Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 7),
                      child: Row(
                        children: [
                          ProductThumb(product: product, size: 30),
                          const SizedBox(width: 10),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(l.text(product.name), maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w600, color: Kf.ink)),
                                if (detailsOf(product).isNotEmpty)
                                  Text(detailsOf(product), maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 11.5, color: Kf.muted)),
                              ],
                            ),
                          ),
                          const Icon(LucideIcons.plus, size: 16, color: Kf.green),
                        ],
                      ),
                    ),
                  ),
                suggestion(
                  icon: LucideIcons.plus,
                  color: Kf.green,
                  label: l.t('বাজারের লিস্টে যোগ করুন: “$words”', 'Add “$words” to the bazar list'),
                  onTap: () => _add(words),
                ),
              ],
            ),
          ),
      ],
    );
  }
}

/// A product with varieties in Home's search (the website's .home-suggestion-group): its picture, name
/// and what the prices are for, then a line per variety with its price and a +.
class _VarietyLines extends ConsumerWidget {
  const _VarietyLines({required this.product, required this.hidePrices, required this.onPick});

  final Product product;

  /// For a পাইকারি list.
  final bool hidePrices;
  final ValueChanged<String> onPick;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = ref.watch(l10nProvider);
    final name = l.text(product.name);
    final per = hidePrices ? null : pricesPer(l, product);
    String what(ProductVariant variant) => [name, varietyLabel(l, variant.variety), if (!hidePrices) varietyPrice(l, variant)].join(', ');
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(10, 7, 10, 2),
          child: Row(
            children: [
              ProductThumb(product: product, size: 30),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(name, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w600, color: Kf.ink)),
                    if (per != null) Text(per, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 11.5, color: Kf.muted)),
                  ],
                ),
              ),
            ],
          ),
        ),
        for (final variant in product.choices)
          Semantics(
            button: true,
            label: l.t('বাজারের লিস্টে যোগ করুন: ${what(variant)}', 'Add to the bazar list: ${what(variant)}'),
            onTap: () => onPick(variant.variety ?? ''),
            excludeSemantics: true,
            child: InkWell(
              borderRadius: BorderRadius.circular(10),
              onTap: () => onPick(variant.variety ?? ''),
              child: ConstrainedBox(
                constraints: const BoxConstraints(minHeight: 44),
                child: Padding(
                  padding: const EdgeInsetsDirectional.only(start: 50, end: 10),
                  child: Row(
                    children: [
                      Expanded(
                        child: Text(
                          varietyLabel(l, variant.variety),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w500, color: Kf.ink),
                        ),
                      ),
                      if (!hidePrices) ...[
                        const SizedBox(width: 10),
                        Text(varietyPrice(l, variant), style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600, color: Kf.muted)),
                      ],
                      const SizedBox(width: 10),
                      const Icon(LucideIcons.plus, size: 16, color: Kf.green),
                    ],
                  ),
                ),
              ),
            ),
          ),
      ],
    );
  }
}

/// A category: its picture, with the name on the category's tint below it. Without a picture, or
/// without a connection, the tint alone.
class _CategoryTile extends ConsumerWidget {
  const _CategoryTile({required this.category, required this.onTap});

  final HomeCategory category;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = ref.watch(l10nProvider);
    final tone = ServiceTone.tile(category.tone);
    final imageUrl = category.imageUrl;
    final blank = ColoredBox(color: tone.line);
    return Material(
      color: tone.soft,
      clipBehavior: Clip.antiAlias,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14), side: BorderSide(color: tone.line)),
      child: InkWell(
        onTap: onTap,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Expanded(
              child: imageUrl == null
                  ? blank
                  : CachedNetworkImage(imageUrl: '${AppConfig.origin}$imageUrl', fit: BoxFit.cover, placeholder: (_, _) => blank, errorWidget: (_, _, _) => blank),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(6, 7, 6, 8),
              child: Text(l.text(category.name), textAlign: TextAlign.center, maxLines: 2, style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: tone.ink, height: 1.2)),
            ),
          ],
        ),
      ),
    );
  }
}

/// The services, [perRow] to a row; the tiles of a shorter last row share its whole width.
class _ServiceGrid extends StatelessWidget {
  const _ServiceGrid({required this.perRow, required this.tiles});

  final int perRow;
  final List<Widget> tiles;

  @override
  Widget build(BuildContext context) {
    const gap = 10.0;
    return LayoutBuilder(
      builder: (context, constraints) {
        final height = (constraints.maxWidth - gap * (perRow - 1)) / perRow / (perRow > 2 ? 2.3 : 1.9);
        return Column(
          children: [
            for (var start = 0; start < tiles.length; start += perRow) ...[
              if (start > 0) const SizedBox(height: gap),
              SizedBox(
                height: height,
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    for (final (i, tile) in tiles.skip(start).take(perRow).indexed) ...[if (i > 0) const SizedBox(width: gap), Expanded(child: tile)],
                  ],
                ),
              ),
            ],
          ],
        );
      },
    );
  }
}

class _ServiceTile extends ConsumerWidget {
  const _ServiceTile({required this.service, required this.imageUrl, required this.charge, required this.onTap});

  final ServiceId service;

  /// The picture staff set; until it loads, or without a connection, the bundled square one.
  final String? imageUrl;
  final String charge;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = ref.watch(l10nProvider);
    final tone = ServiceTone.of(service);
    final bundled = Image.asset(serviceTile(service), width: 48, height: 48, fit: BoxFit.cover, cacheWidth: 144, excludeFromSemantics: true);
    final url = imageUrl;
    return Material(
      color: Kf.surface,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14), side: const BorderSide(color: Kf.line)),
      child: InkWell(
        borderRadius: BorderRadius.circular(14),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(10),
          child: Row(
            children: [
              ClipRRect(
                borderRadius: BorderRadius.circular(12),
                child: url == null
                    ? bundled
                    : CachedNetworkImage(imageUrl: '${AppConfig.origin}$url', width: 48, height: 48, fit: BoxFit.cover, memCacheWidth: 144, placeholder: (_, _) => bundled, errorWidget: (_, _, _) => bundled),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(l.text(service.label), maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: Kf.navy, height: 1.25)),
                    const SizedBox(height: 2),
                    Text(charge, maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: tone.ink)),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
