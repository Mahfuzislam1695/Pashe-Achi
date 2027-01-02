import 'dart:async';

import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../config.dart';
import '../core/domain.dart';
import '../core/i18n.dart';
import '../core/models.dart';
import 'lucide.dart';
import 'theme.dart';

/// A service's painted object at the top right of its flat plate ([servicePlate]), clear of most of a banner's
/// words; made from the owner's design kit (design/serenity). Align it to the top, or its top is cut off.
String servicePhoto(ServiceId service) => 'assets/images/${service.name}-800.webp';

/// The same object in the middle of a square, for Home's small tiles.
String serviceTile(ServiceId service) => 'assets/images/tile-${service.name}-400.webp';

/// The colour behind a service's painted object.
Color servicePlate(ServiceId service) => switch (service) {
  ServiceId.bazar => Kf.sage,
  ServiceId.shifting => Kf.haze,
  ServiceId.medicine => Kf.sun,
  ServiceId.parcel => Kf.kraftPlate,
  ServiceId.lpg => Kf.dawn,
};

/// One line under each service's name (src/customer/components/banner.tsx).
Bilingual serviceBlurb(ServiceId service) => switch (service) {
  ServiceId.bazar => const Bilingual('বাজারের লিস্ট লিখে দিন, আমরা বাজার করে বাসায় পৌঁছে দেব।', 'Write your list; we do the shopping and bring it home.'),
  ServiceId.shifting => const Bilingual('গাড়ী, লেবার আর ফ্লোর বেছে নিন; দূরত্ব দেখে গাড়ী ভাড়া জানিয়ে দেব।', 'Pick a vehicle, labourers and floors; we price the vehicle by distance.'),
  ServiceId.medicine => const Bilingual('প্রেসক্রিপশন আপলোড করুন, ঔষুধ পৌঁছে যাবে আপনার ঠিকানায়।', 'Upload your prescription and we deliver the medicine.'),
  ServiceId.lpg => const Bilingual('গ্যাস রিফিল, নতুন সিলিন্ডার, রেগুলেটর ও পাইপ, নির্দিষ্ট দামে বাসায় পৌঁছে দিই।', 'Gas refills, new cylinders, regulators and pipes at fixed prices, brought to your home.'),
  ServiceId.parcel => const Bilingual('পণ্য এক ঠিকানা থেকে নিয়ে আরেক ঠিকানায় পৌঁছে দিই।', 'We collect a parcel from one address and deliver it to another.'),
};

/// "ডেলিভারি 80 টাকা" or, for shifting, "লেবার 150 টাকা/জন", from the live Catalog.
String serviceCharge(L10n l, Pricing pricing, ServiceId service) => switch (service) {
  ServiceId.bazar => '${l.t('ডেলিভারি', 'Delivery')} ${l.taka(pricing.bazarDeliveryFee)}',
  ServiceId.medicine => '${l.t('ডেলিভারি', 'Delivery')} ${l.taka(pricing.medicineDeliveryFee)}',
  ServiceId.parcel => '${l.t('ডেলিভারি', 'Delivery')} ${l.taka(pricing.parcelDeliveryFee)}',
  ServiceId.lpg => '${l.t('ডেলিভারি', 'Delivery')} ${l.taka(pricing.lpgDeliveryFee)}',
  ServiceId.shifting => '${l.t('লেবার', 'Labour')} ${l.taka(pricing.wagePerLabourer)}${l.t('/জন', ' each')}',
};

/// Words on a banner. On a painted picture ([plate]) a long line may cross the object: the plate's colour lies
/// softly under the words, so the ink reads there too (on the plate itself it can't be seen). Without a plate,
/// the words alone. It takes no room of its own.
class _PlateWords extends StatelessWidget {
  const _PlateWords({required this.plate, required this.child});

  final Color? plate;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    final color = plate;
    if (color == null) return child;
    return DecoratedBox(
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(8),
        // It starts at the words' own top edge, so it doesn't fade the line above.
        boxShadow: [BoxShadow(color: color.withValues(alpha: 0.94), blurRadius: 3, spreadRadius: 3, offset: const Offset(0, 3))],
      ),
      child: child,
    );
  }
}

/// The banner on top of the shifting, medicine, parcel and LPG forms: the service's painted object on its
/// plate, with the words in ink.
class ServiceBanner extends ConsumerWidget {
  const ServiceBanner({super.key, required this.service, required this.pricing});

  final ServiceId service;
  final Pricing pricing;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = ref.watch(l10nProvider);
    final tone = ServiceTone.of(service);
    final plate = servicePlate(service);
    return ClipRRect(
      borderRadius: BorderRadius.circular(14),
      child: Container(
        constraints: const BoxConstraints(minHeight: 148),
        color: plate,
        child: Stack(
          children: [
            Positioned.fill(child: Image.asset(servicePhoto(service), fit: BoxFit.cover, alignment: Alignment.topCenter, excludeFromSemantics: true)),
            Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Container(
                    width: 42,
                    height: 42,
                    decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(12)),
                    child: Icon(tone.icon, size: 20, color: tone.color),
                  ),
                  const SizedBox(height: 10),
                  _PlateWords(
                    plate: plate,
                    child: Semantics(header: true, child: Text(l.text(service.label), style: const TextStyle(fontSize: 19, fontWeight: FontWeight.w700, color: Kf.ink))),
                  ),
                  const SizedBox(height: 3),
                  _PlateWords(
                    plate: plate,
                    child: Text(l.text(serviceBlurb(service)), style: const TextStyle(fontSize: 12.5, color: Kf.ink, height: 1.45)),
                  ),
                  const SizedBox(height: 10),
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                    decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(999)),
                    child: Text(serviceCharge(l, pricing, service), style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: tone.ink)),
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

/// Slides that move on every 5 seconds, except while touched or under reduced motion; swipe and the
/// dots work anytime. One slide shows no dots and stays still.
class SlideShow extends ConsumerStatefulWidget {
  const SlideShow({super.key, required this.label, required this.itemCount, required this.itemBuilder, this.height = 186});

  final String label;
  final int itemCount;
  final Widget Function(BuildContext context, int index) itemBuilder;
  final double height;

  @override
  ConsumerState<SlideShow> createState() => _SlideShowState();
}

class _SlideShowState extends ConsumerState<SlideShow> {
  final _controller = PageController();
  Timer? _timer;
  int _index = 0;
  bool _held = false;

  int get _count => widget.itemCount;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _restart();
  }

  @override
  void didUpdateWidget(SlideShow old) {
    super.didUpdateWidget(old);
    if (old.itemCount != widget.itemCount) _restart();
  }

  @override
  void dispose() {
    _timer?.cancel();
    _controller.dispose();
    super.dispose();
  }

  void _restart() {
    _timer?.cancel();
    if (_held || _count < 2 || MediaQuery.disableAnimationsOf(context)) return;
    _timer = Timer(const Duration(seconds: 5), () {
      if (!mounted || !_controller.hasClients) return;
      final next = (_index + 1) % _count;
      _controller.animateToPage(next, duration: const Duration(milliseconds: 450), curve: Curves.easeOutCubic);
    });
  }

  @override
  Widget build(BuildContext context) {
    final l = ref.watch(l10nProvider);
    return Semantics(
      label: widget.label,
      container: true,
      child: Column(
        children: [
          Listener(
            onPointerDown: (_) {
              _held = true;
              _timer?.cancel();
            },
            onPointerUp: (_) {
              _held = false;
              _restart();
            },
            onPointerCancel: (_) {
              _held = false;
              _restart();
            },
            child: SizedBox(
              height: widget.height,
              child: PageView.builder(
                controller: _controller,
                itemCount: _count,
                onPageChanged: (index) {
                  setState(() => _index = index);
                  _restart();
                },
                itemBuilder: (context, index) => Semantics(label: '${l.digits(index + 1)} / ${l.digits(_count)}', child: widget.itemBuilder(context, index)),
              ),
            ),
          ),
          if (_count > 1) ...[
            const SizedBox(height: 10),
            Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                for (var i = 0; i < _count; i++)
                  Semantics(
                    button: true,
                    selected: i == _index,
                    label: l.t('স্লাইড ${l.digits(i + 1)}', 'Slide ${i + 1}'),
                    child: GestureDetector(
                      behavior: HitTestBehavior.opaque,
                      onTap: () => _controller.animateToPage(i, duration: const Duration(milliseconds: 350), curve: Curves.easeOutCubic),
                      child: Padding(
                        padding: const EdgeInsets.symmetric(horizontal: 3, vertical: 8),
                        child: AnimatedContainer(
                          duration: const Duration(milliseconds: 200),
                          width: i == _index ? 22 : 8,
                          height: 8,
                          decoration: BoxDecoration(color: i == _index ? Kf.blue : Kf.lineStrong, borderRadius: BorderRadius.circular(999)),
                        ),
                      ),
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

/// A slide: staff's photo under a dark wash with white words on top, or, with a [plate], a painted picture on
/// that colour with the words in ink ([_PlateWords]).
class _Slide extends StatelessWidget {
  const _Slide({required this.tone, required this.picture, required this.content, this.plate});

  final ServiceTone tone;
  final Widget picture;
  final Widget content;
  final Color? plate;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 2),
      child: ClipRRect(
        borderRadius: BorderRadius.circular(14),
        child: ColoredBox(
          color: plate ?? Kf.navy,
          child: Stack(
            fit: StackFit.expand,
            children: [
              picture,
              if (plate == null)
                DecoratedBox(
                  decoration: BoxDecoration(
                    gradient: LinearGradient(
                      begin: Alignment.centerLeft,
                      end: Alignment.centerRight,
                      colors: [Kf.navy.withValues(alpha: 0.94), Kf.navy.withValues(alpha: 0.68), tone.color.withValues(alpha: 0.2)],
                    ),
                  ),
                ),
              Padding(padding: const EdgeInsets.all(16), child: content),
            ],
          ),
        ),
      ),
    );
  }
}

/// A slide's button: white on a photo, dark on a painted plate ([onPlate]).
class _SlideButton extends StatelessWidget {
  const _SlideButton(this.label, this.onTap, {this.onPlate = false});

  final String label;
  final VoidCallback onTap;
  final bool onPlate;

  @override
  Widget build(BuildContext context) {
    final color = onPlate ? Colors.white : Kf.navy;
    return Material(
      color: onPlate ? Kf.navy : Colors.white,
      borderRadius: BorderRadius.circular(999),
      child: InkWell(
        borderRadius: BorderRadius.circular(999),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 9),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(label, style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700, color: color)),
              const SizedBox(width: 5),
              Icon(LucideIcons.arrowRight, size: 14, color: color),
            ],
          ),
        ),
      ),
    );
  }
}

/// The banners staff set on /admin/home. One stays still; two or more slide.
class HomeBanners extends ConsumerWidget {
  const HomeBanners({super.key, required this.banners, required this.onOpenOffers, required this.onOpenService});

  final List<HomeBanner> banners;
  final VoidCallback onOpenOffers;
  final ValueChanged<ServiceId> onOpenService;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = ref.watch(l10nProvider);
    return SlideShow(
      label: l.t('ব্যানার', 'Banners'),
      itemCount: banners.length,
      itemBuilder: (context, index) {
        final banner = banners[index];
        final service = ServiceId.tryParse(banner.target);
        final target = banner.target;
        final tone = target == 'offers' ? ServiceTone.offer : ServiceTone.of(service ?? ServiceId.bazar);
        final tint = ColoredBox(color: tone.ink);
        final imageUrl = banner.imageUrl;
        return _Slide(
          tone: tone,
          picture: imageUrl == null ? tint : CachedNetworkImage(imageUrl: '${AppConfig.origin}$imageUrl', fit: BoxFit.cover, errorWidget: (_, _, _) => tint, placeholder: (_, _) => tint),
          content: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Semantics(header: true, child: Text(l.text(banner.title), maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w700, color: Colors.white, height: 1.3))),
              if (banner.body != null) ...[
                const SizedBox(height: 4),
                Text(l.text(banner.body!), maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12.5, color: Colors.white, height: 1.45)),
              ],
              if (target != null) ...[
                const SizedBox(height: 10),
                _SlideButton(
                  banner.cta != null ? l.text(banner.cta!) : l.t('এখনই অর্ডার করুন', 'Order now'),
                  () {
                    if (service != null) {
                      onOpenService(service);
                    } else {
                      onOpenOffers();
                    }
                  },
                ),
              ],
            ],
          ),
        );
      },
    );
  }
}

/// The banner on the bazar form: running offers, then the five services.
class PromoSlider extends ConsumerWidget {
  const PromoSlider({super.key, required this.offers, required this.pricing, required this.current, required this.onOpenOffers, required this.onOpenService});

  final List<Offer> offers;
  final Pricing? pricing;
  final ServiceId current;
  final VoidCallback onOpenOffers;
  final ValueChanged<ServiceId> onOpenService;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = ref.watch(l10nProvider);
    return SlideShow(
      label: l.t('অফার ও সেবা', 'Offers and services'),
      itemCount: offers.length + ServiceId.values.length,
      itemBuilder: (context, index) => index < offers.length ? _offerSlide(l, offers[index]) : _serviceSlide(l, ServiceId.values[index - offers.length]),
    );
  }

  Widget _offerSlide(L10n l, Offer offer) {
    final service = offer.service;
    final tone = service == null ? ServiceTone.offer : ServiceTone.of(service);
    final imageUrl = offer.imageUrl;
    // An offer without a photo shows its service's painted picture, or the rider, with the words in ink.
    final plate = imageUrl != null ? null : (service == null ? Kf.dawn : servicePlate(service));
    final words = plate == null ? Colors.white : Kf.ink;
    final chip = plate == null ? Kf.navy : Colors.white;
    // White words need a dark ground while a photo loads, or when it can't.
    final tint = ColoredBox(color: tone.ink);
    return _Slide(
      tone: tone,
      plate: plate,
      picture: imageUrl == null
          ? Image.asset(service == null ? 'assets/images/hero-800.webp' : servicePhoto(service), fit: BoxFit.cover, alignment: Alignment.topCenter, excludeFromSemantics: true)
          : CachedNetworkImage(imageUrl: '${AppConfig.origin}$imageUrl', fit: BoxFit.cover, errorWidget: (_, _, _) => tint, placeholder: (_, _) => tint),
      content: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 3),
            decoration: BoxDecoration(color: plate == null ? Kf.sun : Kf.coral, borderRadius: BorderRadius.circular(999)),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(LucideIcons.badgePercent, size: 13, color: chip),
                const SizedBox(width: 4),
                Text(l.t('আজকের অফার', "Today's offer"), style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700, color: chip)),
              ],
            ),
          ),
          const SizedBox(height: 8),
          _PlateWords(
            plate: plate,
            child: Text(l.text(offer.title), maxLines: 2, overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 18, fontWeight: FontWeight.w700, color: words, height: 1.3)),
          ),
          if (offer.body != null)
            _PlateWords(
              plate: plate,
              child: Text(l.text(offer.body!), maxLines: 2, overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 12.5, color: words, height: 1.45)),
            ),
          const Spacer(),
          _SlideButton(l.t('অফার দেখুন', 'See the offer'), onOpenOffers, onPlate: plate != null),
        ],
      ),
    );
  }

  Widget _serviceSlide(L10n l, ServiceId service) {
    final tone = ServiceTone.of(service);
    final plate = servicePlate(service);
    final charges = pricing;
    return _Slide(
      tone: tone,
      plate: plate,
      picture: Image.asset(servicePhoto(service), fit: BoxFit.cover, alignment: Alignment.topCenter, excludeFromSemantics: true),
      content: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 3),
            decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(999)),
            child: Text(
              charges == null ? l.t('আমাদের সেবা', 'Our service') : serviceCharge(l, charges, service),
              style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700, color: tone.ink),
            ),
          ),
          const SizedBox(height: 8),
          _PlateWords(
            plate: plate,
            child: Text(l.text(service.label), style: const TextStyle(fontSize: 19, fontWeight: FontWeight.w700, color: Kf.ink)),
          ),
          _PlateWords(
            plate: plate,
            child: Text(l.text(serviceBlurb(service)), maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12.5, color: Kf.ink, height: 1.45)),
          ),
          const Spacer(),
          if (service != current) _SlideButton(l.t('অর্ডার করুন', 'Order now'), () => onOpenService(service), onPlate: true),
        ],
      ),
    );
  }
}
