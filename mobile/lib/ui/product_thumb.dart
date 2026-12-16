import 'package:cached_network_image/cached_network_image.dart';
import 'package:material_ui/material_ui.dart';

import '../config.dart';
import '../core/domain.dart';
import '../core/models.dart';
import 'lucide.dart';
import 'theme.dart';

/// A product's picture, or a tile in its category's colour with a basket (the website's ProductThumb).
/// Without a [size] it fills the space it is given.
class ProductThumb extends StatelessWidget {
  const ProductThumb({super.key, required this.product, this.tone, this.size, this.radius = 8});

  final Product product;

  /// The category's colours; the bazar's without one.
  final ServiceTone? tone;
  final double? size;
  final double radius;

  @override
  Widget build(BuildContext context) {
    final colours = tone ?? ServiceTone.of(ServiceId.bazar);
    final side = size;
    final blank = ColoredBox(
      color: Color.alphaBlend(colours.color.withValues(alpha: 0.14), Kf.surface),
      child: Center(child: Icon(LucideIcons.shoppingBag, size: side == null ? 28 : side * 0.5, color: colours.color)),
    );
    final url = product.imageUrl;
    final image = url == null
        ? blank
        : CachedNetworkImage(
            imageUrl: '${AppConfig.origin}$url',
            fit: BoxFit.cover,
            memCacheWidth: side == null ? 480 : (side * 3).round(),
            placeholder: (_, _) => blank,
            errorWidget: (_, _, _) => blank,
          );
    final clipped = ClipRRect(borderRadius: BorderRadius.circular(radius), child: image);
    return ExcludeSemantics(child: side == null ? clipped : SizedBox(width: side, height: side, child: clipped));
  }
}
