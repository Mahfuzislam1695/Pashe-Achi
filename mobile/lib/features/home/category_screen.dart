import 'dart:math' as math;

import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../config.dart';
import '../../core/api.dart';
import '../../core/bazar_price.dart';
import '../../core/data.dart';
import '../../core/domain.dart';
import '../../core/i18n.dart';
import '../../core/models.dart';
import '../../ui/lucide.dart';
import '../../ui/product_thumb.dart';
import '../../ui/theme.dart';
import '../../ui/widgets.dart';
import '../services/bazar_type.dart';
import '../services/drafts.dart';

/// The filter box shows once a page has more products than fit on a phone screen.
const _filterFrom = 7;

/// A কাঁচা বাজার category's page (the website's features/category.tsx; owner's markup: মাছ → রুই,
/// কাতলা, ইলিশ …): the products staff put under the tile on /admin/products, each added to (or taken
/// off) the bazar list with its usual quantity, and the way to the list. A product with varieties
/// lists them with their prices (owner's request: show the varieties); the chosen one goes on the list,
/// and choosing another while it is on the list changes that row. Staff still price the list; the
/// customer can write anything else on it. For the পাইকারি list only what is also sold so shows, at its
/// পাইকারি prices; before the customer has chosen it shows the খুচরা products, so adding one chooses খুচরা.
class CategoryScreen extends ConsumerStatefulWidget {
  const CategoryScreen({super.key, required this.id});

  final String id;

  @override
  ConsumerState<CategoryScreen> createState() => _CategoryScreenState();
}

class _CategoryScreenState extends ConsumerState<CategoryScreen> {
  final _filter = TextEditingController();

  /// The variety chosen on each card not yet on the list, by product id; the first until one is.
  final _chosen = <String, String>{};

  @override
  void dispose() {
    _filter.dispose();
    super.dispose();
  }

  ({String id, bool wholesale}) _page(BazarDraft draft) => (id: widget.id, wholesale: draft.isWholesale);

  void _toggle(Product product, String name, bool added, String? variety) {
    HapticFeedback.selectionClick();
    if (added) {
      removeBazarItem(ref, name);
    } else {
      if (ref.read(bazarDraftProvider).wholesale == null) setBazarType(ref, wholesale: false);
      addBazarRow(ref, productRow(product, name, variety: variety));
    }
  }

  /// A card's variety: on the list it changes that row (never adding one); otherwise it is kept for "যোগ করুন".
  void _choose(Product product, String name, bool added, String variety) {
    HapticFeedback.selectionClick();
    if (added) {
      setBazarVariety(ref, name, variety);
    } else {
      setState(() => _chosen[product.id] = variety);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = ref.watch(l10nProvider);
    final draft = ref.watch(bazarDraftProvider);
    final page = ref.watch(categoryProductsProvider(_page(draft)));
    final names = bazarNames(draft);
    final value = page.value;
    final tone = value == null ? ServiceTone.of(ServiceId.bazar) : ServiceTone.tile(value.category.tone);
    final gutter = Kf.gutter(context);
    final error = page.error;
    final gone = error is ApiError && error.status == 404;

    return Scaffold(
      appBar: AppBar(title: Text(value == null ? l.text(ServiceId.bazar.label) : l.text(value.category.name))),
      body: value != null
          ? _content(l, value, draft, names, tone, gutter)
          : ListView(
              padding: EdgeInsets.fromLTRB(gutter, 16, gutter, 24),
              children: [
                if (gone)
                  EmptyNote(l.t('এই ক্যাটাগরিটি আর নেই।', 'This category is no longer available.'), icon: LucideIcons.shoppingBasket)
                else if (error != null)
                  ErrorRetry(code: errorCode(error), onRetry: () => ref.invalidate(categoryProductsProvider(_page(draft))))
                else
                  const LoadingNote(),
                // The list can still be written by hand when the page can't be shown.
                if (error != null)
                  Center(
                    child: SecondaryButton(label: l.t('বাজারের লিস্ট লিখুন', 'Write the bazar list'), icon: LucideIcons.shoppingBasket, onPressed: () => context.go('/bazar')),
                  ),
              ],
            ),
      bottomNavigationBar: SafeArea(
        top: false,
        child: Padding(
          padding: EdgeInsets.fromLTRB(gutter, 8, gutter, 12),
          child: Center(
            heightFactor: 1,
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 480),
              child: FilledButton(
                style: FilledButton.styleFrom(backgroundColor: tone.color, foregroundColor: Colors.white, minimumSize: const Size.fromHeight(50)),
                onPressed: () => context.go('/bazar'),
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    const Icon(LucideIcons.shoppingBasket, size: 18),
                    const SizedBox(width: 8),
                    Flexible(child: Text(l.t('বাজারের লিস্টে যান (${l.digits(names.length)})', 'Go to the bazar list (${names.length})'), overflow: TextOverflow.ellipsis)),
                    const SizedBox(width: 4),
                    const Icon(LucideIcons.chevronRight, size: 17),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }

  Widget _content(L10n l, CategoryProducts page, BazarDraft draft, Set<String> names, ServiceTone tone, double gutter) {
    final category = page.category;
    final products = page.products;
    final words = _filter.text.trim();
    final needle = words.toLowerCase();
    final shown = words.isEmpty ? products : products.where((p) => p.name.bn.contains(words) || p.name.en.toLowerCase().contains(needle)).toList();
    final scale = MediaQuery.textScalerOf(context);
    // The picture, two lines of name, one of details, the most varieties a card lists, and the button.
    final varieties = shown.fold<int>(0, (most, product) => math.max(most, product.choices.length));
    final varietyRows = varieties == 0 ? 0.0 : 6 + varieties * (math.max(36.0, scale.scale(12.5) * 1.45 + 14) + 4);
    final extent = 112 + scale.scale(14) * 1.3 * 2 + scale.scale(12) * 1.45 + scale.scale(13) + 66 + varietyRows;
    final width = MediaQuery.sizeOf(context).width;
    final side = width > 760 ? (width - 720) / 2 : gutter;

    return RefreshIndicator(
      onRefresh: () => ref.refresh(categoryProductsProvider(_page(draft)).future).then((_) {}, onError: (_) {}),
      child: CustomScrollView(
        physics: const AlwaysScrollableScrollPhysics(),
        slivers: [
          SliverPadding(
            padding: EdgeInsets.fromLTRB(side, 14, side, 0),
            sliver: SliverList.list(
              children: [
                _Header(category: category, count: products.length, tone: tone, wholesale: draft.wholesale),
                if (products.length >= _filterFrom) ...[
                  const SizedBox(height: 12),
                  TextField(
                    controller: _filter,
                    onChanged: (_) => setState(() {}),
                    textInputAction: TextInputAction.search,
                    decoration: InputDecoration(
                      hintText: l.t('${l.text(category.name)} থেকে খুঁজুন', 'Search ${l.text(category.name)}'),
                      prefixIcon: const Icon(LucideIcons.search, size: 18),
                    ),
                  ),
                ],
                const SizedBox(height: 14),
                if (products.isEmpty)
                  EmptyNote(
                    draft.isWholesale ? l.t('এখানে এখনো কোনো পাইকারি পণ্য নেই।', 'Nothing sold wholesale here yet.') : l.t('এখানে এখনো কোনো পণ্য নেই।', 'Nothing here yet.'),
                    icon: LucideIcons.shoppingBasket,
                  ),
                if (words.isNotEmpty && shown.isEmpty)
                  EmptyNote(l.t('“$words” পাওয়া যায়নি। নিচে থেকে লিস্টে নিজে লিখে দিন।', 'No “$words” here. Write it on the list yourself below.'), icon: LucideIcons.search),
              ],
            ),
          ),
          SliverPadding(
            padding: EdgeInsets.symmetric(horizontal: side),
            sliver: SliverGrid.builder(
              gridDelegate: SliverGridDelegateWithMaxCrossAxisExtent(maxCrossAxisExtent: 210, mainAxisExtent: extent, mainAxisSpacing: 10, crossAxisSpacing: 10),
              itemCount: shown.length,
              itemBuilder: (context, index) {
                final product = shown[index];
                final name = l.text(product.name);
                final added = names.contains(name.trim());
                // On the list, its row's variety (priced as the form prices it); else this card's choice.
                final variety = (added ? bazarVariety(draft, name) : null) ?? _chosen[product.id] ?? product.variety ?? '';
                return _ProductCard(
                  // Shown at this list's prices; what goes on the list keeps both.
                  product: draft.isWholesale ? product.wholesalePriced : product,
                  name: name,
                  added: added,
                  tone: tone,
                  variety: variety,
                  onChoose: (chosen) => _choose(product, name, added, chosen),
                  onToggle: () => _toggle(product, name, added, product.choices.isEmpty ? null : variety),
                );
              },
            ),
          ),
          SliverPadding(
            padding: EdgeInsets.fromLTRB(side, 8, side, 16),
            sliver: SliverToBoxAdapter(
              child: Wrap(
                alignment: WrapAlignment.center,
                crossAxisAlignment: WrapCrossAlignment.center,
                children: [
                  Text(l.t('যা খুঁজছেন নেই?', "Can't find it?"), style: const TextStyle(fontSize: 13, color: Kf.muted)),
                  TextButton(
                    onPressed: () => context.go('/bazar'),
                    child: Text(l.t('লিস্টে নিজে লিখুন', 'Write it on the list yourself')),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// The category's picture, name and how many products it has. Once the customer has chosen পাইকারি or
/// খুচরা it says which, since Home opens this page from both of its bazar sections.
class _Header extends ConsumerWidget {
  const _Header({required this.category, required this.count, required this.tone, required this.wholesale});

  final HomeCategory category;
  final int count;
  final ServiceTone tone;

  /// Null until the customer chooses.
  final bool? wholesale;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = ref.watch(l10nProvider);
    final type = wholesale;
    final url = category.imageUrl;
    final blank = ColoredBox(color: tone.line);
    return Row(
      children: [
        ClipRRect(
          borderRadius: BorderRadius.circular(12),
          child: SizedBox(
            width: 72,
            height: 54,
            child: url == null
                ? blank
                : CachedNetworkImage(imageUrl: '${AppConfig.origin}$url', fit: BoxFit.cover, memCacheWidth: 216, placeholder: (_, _) => blank, errorWidget: (_, _, _) => blank),
          ),
        ),
        const SizedBox(width: 14),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              if (type != null)
                Text(
                  l.text(orderServiceLabel(ServiceId.bazar, wholesale: type)),
                  style: TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: ServiceTone.of(ServiceId.bazar).ink, height: 1.35),
                ),
              Semantics(header: true, child: Text(l.text(category.name), style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w700, color: Kf.navy))),
              const SizedBox(height: 2),
              Text(
                type == true
                    ? l.t('${l.digits(count)} টি পণ্য · যোগ করলে পাইকারি লিস্টে যাবে', '$count items · added ones go on your wholesale list')
                    : l.t('${l.digits(count)} টি পণ্য · যোগ করলে বাজারের লিস্টে যাবে', '$count items · added ones go on your bazar list'),
                style: const TextStyle(fontSize: 12, color: Kf.muted),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

/// One product: its picture, name, usual quantity, its varieties to choose from (when it has several)
/// and the add/remove toggle.
class _ProductCard extends ConsumerWidget {
  const _ProductCard({
    required this.product,
    required this.name,
    required this.added,
    required this.tone,
    required this.variety,
    required this.onChoose,
    required this.onToggle,
  });

  final Product product;
  final String name;
  final bool added;
  final ServiceTone tone;

  /// The variety chosen: the list row's while it is on the list.
  final String variety;
  final ValueChanged<String> onChoose;
  final VoidCallback onToggle;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = ref.watch(l10nProvider);
    final choices = product.choices;
    // The variety the list prices the row with; none for the customer's own.
    final checked = choices.isEmpty ? null : pickVariant(choices, variety);
    // "1 কেজি · দেশি · ৳350"; with varieties, what their prices are for ("দর প্রতি 1 কেজি").
    final details = choices.isNotEmpty
        ? pricesPer(l, product) ?? ''
        : [product.quantity, product.variety, product.priceRange].whereType<String>().where((s) => s.isNotEmpty).join(' · ');
    final checkedLabel = checked == null ? null : varietyLabel(l, checked.variety);
    return Container(
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(
        color: Kf.surface,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: added ? tone.color : Kf.line, width: added ? 1.5 : 1),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          SizedBox(height: 112, child: ProductThumb(product: product, tone: tone, radius: 0)),
          Padding(
            padding: const EdgeInsets.fromLTRB(10, 9, 10, 0),
            child: Text(name, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: Kf.ink, height: 1.3)),
          ),
          if (details.isNotEmpty)
            Padding(
              padding: const EdgeInsets.fromLTRB(10, 2, 10, 0),
              child: Text(details, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12, color: Kf.muted)),
            ),
          if (choices.isNotEmpty)
            Padding(
              padding: const EdgeInsets.fromLTRB(10, 6, 10, 0),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  for (final (i, variant) in choices.indexed) ...[
                    if (i > 0) const SizedBox(height: 4),
                    _VarietyRow(
                      label: varietyLabel(l, variant.variety),
                      price: varietyPrice(l, variant),
                      checked: identical(variant, checked),
                      tone: tone,
                      onTap: () => onChoose(variant.variety ?? ''),
                    ),
                  ],
                ],
              ),
            ),
          const Spacer(),
          Padding(
            padding: const EdgeInsets.fromLTRB(10, 8, 10, 10),
            child: Semantics(
              button: true,
              toggled: added,
              label: added ? l.t('$name লিস্ট থেকে বাদ দিন', 'Take $name off the list') : l.t('$name লিস্টে যোগ করুন', 'Add $name to the list'),
              excludeSemantics: true,
              child: Material(
                color: added ? tone.color : tone.soft,
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10), side: BorderSide(color: added ? tone.color : tone.line)),
                child: InkWell(
                  borderRadius: BorderRadius.circular(10),
                  onTap: onToggle,
                  child: SizedBox(
                    height: 40,
                    child: Row(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        Icon(added ? LucideIcons.check : LucideIcons.plus, size: 16, color: added ? Colors.white : tone.ink),
                        const SizedBox(width: 6),
                        Flexible(
                          child: Text(
                            added
                                ? (checkedLabel == null ? l.t('লিস্টে আছে', 'On the list') : l.t('লিস্টে আছে · $checkedLabel', 'On the list · $checkedLabel'))
                                : l.t('যোগ করুন', 'Add'),
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: added ? Colors.white : tone.ink),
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
    );
  }
}

/// One of a card's varieties: a radio dot, its name and its price (the website's .category-variants).
class _VarietyRow extends StatelessWidget {
  const _VarietyRow({required this.label, required this.price, required this.checked, required this.tone, required this.onTap});

  final String label;
  final String price;
  final bool checked;
  final ServiceTone tone;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final ink = checked ? tone.ink : Kf.ink;
    return Semantics(
      inMutuallyExclusiveGroup: true,
      checked: checked,
      label: [label, price].join(', '),
      onTap: onTap,
      excludeSemantics: true,
      child: Material(
        color: checked ? tone.soft : Kf.surface,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10), side: BorderSide(color: checked ? tone.color : Kf.line)),
        child: InkWell(
          borderRadius: BorderRadius.circular(10),
          onTap: onTap,
          child: ConstrainedBox(
            constraints: const BoxConstraints(minHeight: 36),
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 9),
              child: Row(
                children: [
                  Container(
                    width: 15,
                    height: 15,
                    alignment: Alignment.center,
                    decoration: BoxDecoration(shape: BoxShape.circle, border: Border.all(color: checked ? tone.color : Kf.muted3, width: 1.5)),
                    child: checked ? Container(width: 7, height: 7, decoration: BoxDecoration(shape: BoxShape.circle, color: tone.color)) : null,
                  ),
                  const SizedBox(width: 7),
                  Expanded(
                    child: Text(label, maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 12.5, fontWeight: checked ? FontWeight.w600 : FontWeight.w500, color: ink)),
                  ),
                  const SizedBox(width: 6),
                  Text(price, style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600, color: ink)),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// The bazar form's row of categories with products of its kind (the website's BazarCategories): each
/// opens the same page as Home's tile.
class BazarCategories extends ConsumerWidget {
  const BazarCategories({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = ref.watch(l10nProvider);
    final wholesale = ref.watch(bazarDraftProvider.select((draft) => draft.isWholesale));
    final categories = (ref.watch(homeProvider).value?.categories ?? const <HomeCategory>[])
        .where((category) => (wholesale ? category.wholesaleCount : category.productCount) > 0)
        .toList();
    if (categories.isEmpty) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.only(bottom: 14),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(l.t('ক্যাটাগরি থেকে বাছুন', 'Pick from a category'), style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600, color: Kf.muted)),
          const SizedBox(height: 7),
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            clipBehavior: Clip.none,
            child: Row(
              children: [
                for (final (i, category) in categories.indexed)
                  Padding(
                    padding: EdgeInsets.only(right: i == categories.length - 1 ? 0 : 8),
                    child: _CategoryChip(category: category),
                  ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _CategoryChip extends ConsumerWidget {
  const _CategoryChip({required this.category});

  final HomeCategory category;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = ref.watch(l10nProvider);
    final tone = ServiceTone.tile(category.tone);
    final url = category.imageUrl;
    final blank = ColoredBox(color: tone.line);
    return Material(
      color: tone.soft,
      shape: StadiumBorder(side: BorderSide(color: tone.line)),
      child: InkWell(
        customBorder: const StadiumBorder(),
        onTap: () => context.push('/category/${category.id}'),
        child: Padding(
          padding: const EdgeInsets.fromLTRB(4, 4, 14, 4),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              ClipOval(
                child: SizedBox(
                  width: 32,
                  height: 32,
                  child: url == null
                      ? blank
                      : CachedNetworkImage(imageUrl: '${AppConfig.origin}$url', fit: BoxFit.cover, memCacheWidth: 96, placeholder: (_, _) => blank, errorWidget: (_, _, _) => blank),
                ),
              ),
              const SizedBox(width: 8),
              Text(l.text(category.name), style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: tone.ink)),
            ],
          ),
        ),
      ),
    );
  }
}
