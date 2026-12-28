// The bill preview (a port of src/shared/pricing.ts). The server recalculates every fee; after an
// order is placed the app shows the server's own snapshot, never these numbers.
import 'format.dart';
import 'models.dart';

class Bill {
  const Bill(this.itemsTotal, this.serviceFee, this.deliveryFee);

  final int itemsTotal;
  final int serviceFee;
  final int deliveryFee;

  int get total => itemsTotal + serviceFee + deliveryFee;
}

int _sum(Iterable<Object?> prices) => prices.fold(0, (total, price) => total + toAmount(price));

/// [deliveryFee] is the chosen delivery type's; without one, the default type's that Catalog sends.
Bill calcBazar(Pricing pricing, Iterable<Object?> prices, {int? deliveryFee}) => Bill(_sum(prices), pricing.bazarShoppingFee, deliveryFee ?? pricing.bazarDeliveryFee);

Bill calcMedicine(Pricing pricing, Iterable<Object?> prices, {int? deliveryFee}) => Bill(_sum(prices), 0, deliveryFee ?? pricing.medicineDeliveryFee);

/// Labour and floors from the Catalog; the vehicle rent is null until staff price it by distance.
Bill calcShifting(Pricing pricing, {int? vehicleRate, required Object? labourers, required Object? loadingFloor, required Object? unloadingFloor}) {
  final labour = toAmount(labourers) * pricing.wagePerLabourer;
  final loading = toAmount(loadingFloor) * pricing.loadingRatePerFloor;
  final unloading = toAmount(unloadingFloor) * pricing.unloadingRatePerFloor;
  return Bill(toAmount(vehicleRate), labour + loading + unloading, 0);
}

Bill calcParcel(Pricing pricing) => Bill(0, 0, pricing.parcelDeliveryFee);

/// An LPG line: the price of one times how many.
int lpgLinePrice(int unitPrice, int count) => toAmount(unitPrice) * toAmount(count);

/// LPG is billed at its exact prices. The order carries this total, and the server refuses it
/// (lpg.price_changed) when its own bill differs.
Bill calcLpg(Pricing pricing, Iterable<({int unitPrice, int count})> lines, {int? deliveryFee}) =>
    Bill(lines.fold(0, (total, line) => total + lpgLinePrice(line.unitPrice, line.count)), 0, deliveryFee ?? pricing.lpgDeliveryFee);
