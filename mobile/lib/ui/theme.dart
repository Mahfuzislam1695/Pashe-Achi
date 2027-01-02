import 'package:material_ui/material_ui.dart';

import '../core/domain.dart';
import 'lucide.dart';

/// The Kingfisher palette from the website (:root in src/app/(customer)/globals.css): river teal on warm
/// paper, from the owner's design kit (design/serenity). Screens use these tokens, never raw colours. The names
/// are older than the values: [blue] is the primary (teal now), [navy] the headings and the dark surfaces.
abstract final class Kf {
  static const blue = Color(0xFF11645F);
  static const blueHover = Color(0xFF0A504C);
  static const blueInk = Color(0xFF0A504C);
  static const blueSoft = Color(0xFFE2F0EC);
  static const blueSoft2 = Color(0xFFCEE4D8);
  static const blueLine = Color(0xFFA9CFC2);
  static const blueTint = Color(0xFFF1F7F3);

  /// LPG's colours (--teal); [tealIcon] is its --svc.
  static const teal = Color(0xFF14807B);
  static const tealInk = Color(0xFF0B5A56);
  static const tealSoft = Color(0xFFDFF1EE);
  static const tealLine = Color(0xFFA9D5CF);
  static const tealIcon = Color(0xFF14807B);
  static const sky = Color(0xFF2B7690);

  /// Apricot, a fill only, always with [navy] on it: too light for words on paper.
  static const sun = Color(0xFFF2BE82);

  /// Rose: offers and the coral category.
  static const coral = Color(0xFFC04B72);
  static const coralInk = Color(0xFF7E2A4A);
  static const coralSoft = Color(0xFFFAE8EF);
  static const coralLine = Color(0xFFEBC3D0);

  static const navy = Color(0xFF18383C);
  static const ink = Color(0xFF18383C);
  static const ink2 = Color(0xFF3A5452);
  static const muted = Color(0xFF506865);

  /// The lightest grey for words; [muted3] is for icons and for boxes that are empty or off.
  static const muted2 = Color(0xFF5F7370);
  static const muted3 = Color(0xFF7C918A);
  static const onNavy = Color(0xFFD5E3DC);

  static const canvas = Color(0xFFF4F5EF);
  static const surface = Color(0xFFFFFEF9);
  static const surface2 = Color(0xFFFAFAF4);
  static const surface3 = Color(0xFFEEF1EA);
  static const line = Color(0xFFDCE4DC);
  static const lineStrong = Color(0xFFB4C4BB);

  /// The edge of a box to fill in (--field-line).
  static const fieldLine = Color(0xFF7C918A);

  /// The fresh market, and success.
  static const green = Color(0xFF4C7D34);
  static const greenInk = Color(0xFF33591F);
  static const greenSoft = Color(0xFFEDF3E6);
  static const greenLine = Color(0xFFC5D6B4);

  /// House shifting, and the blue category and menu tiles.
  static const river = Color(0xFF2B6595);
  static const riverInk = Color(0xFF1F4E75);
  static const riverSoft = Color(0xFFE5EEF5);
  static const riverLine = Color(0xFFB7CEE0);

  /// Medicine, and the orange category.
  static const clay = Color(0xFFB4502C);
  static const clayInk = Color(0xFF833718);
  static const claySoft = Color(0xFFFAE9E0);
  static const clayLine = Color(0xFFEBC4B2);

  /// Parcels.
  static const kraft = Color(0xFF8F6A1E);
  static const kraftInk = Color(0xFF654A10);
  static const kraftSoft = Color(0xFFF7EEDA);
  static const kraftLine = Color(0xFFE3D2A6);

  /// Notices, points, and prices still to come.
  static const orange = Color(0xFFC27F33);
  static const orangeIcon = Color(0xFFA9651A);
  static const orangeInk = Color(0xFF7A450C);
  static const orangeSoft = Color(0xFFFBEFDD);
  static const orangeLine = Color(0xFFEBCFA4);

  static const warnInk = Color(0xFF884900);
  static const warnSoft = Color(0xFFFFF3D9);

  /// Plum: refer & share, and the violet category.
  static const violet = Color(0xFF76499A);
  static const violetInk = Color(0xFF573674);
  static const violetSoft = Color(0xFFF1EAF6);
  static const violetTint = Color(0xFFF1EAF6);
  static const violetLine = Color(0xFFD6C6E3);

  static const danger = Color(0xFFA62E38);
  static const dangerInk = Color(0xFF9C233F);
  static const dangerSoft = Color(0xFFFFF0F3);
  static const dangerLine = Color(0xFFF0C4C9);

  /// Order statuses have their own colours, so a service's colour never changes what a status looks like.
  static const statusPending = Color(0xFF884900);
  static const statusPendingSoft = Color(0xFFFFF3D9);
  static const statusQuoted = Color(0xFF7A450C);
  static const statusQuotedSoft = Color(0xFFFBEFDD);
  static const statusQuotedLine = Color(0xFFEBCFA4);
  static const statusBooked = Color(0xFF054FAF);
  static const statusBookedSoft = Color(0xFFE5F0FF);
  static const statusProgress = Color(0xFF5C39AA);
  static const statusProgressSoft = Color(0xFFF1EDFF);
  static const statusCompleted = Color(0xFF006342);
  static const statusCompletedSoft = Color(0xFFDBF9EA);
  static const statusCancelled = Color(0xFF9C233F);
  static const statusCancelledSoft = Color(0xFFFCE9EF);

  /// The flat plates behind the painted pictures (--svc-plate), with [sun] for medicine: fresh market,
  /// shifting, parcels, and the cream of the painted street, which is LPG's too.
  static const sage = Color(0xFFCEE4D8);
  static const haze = Color(0xFFAECBD0);
  static const kraftPlate = Color(0xFFF3E6C8);
  static const dawn = Color(0xFFFCE9D0);

  /// --brand-gradient: teal → sky → blue at 120°.
  static const brandGradient = LinearGradient(
    begin: Alignment(-0.87, -0.5),
    end: Alignment(0.87, 0.5),
    colors: [teal, sky, blue],
    stops: [0, 0.45, 1],
  );

  /// The menus' solid tiles (--svc-fill), each from its light end to its deep one.
  static const fillGreen = LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: [Color(0xFF65974B), green]);
  static const fillBlue = LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: [Color(0xFF3F7FB2), river], stops: [0, 0.75]);
  static const fillOrange = LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: [Color(0xFFCB6C45), clay], stops: [0, 0.65]);
  static const fillKraft = LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: [Color(0xFFAD8636), kraft]);
  static const fillTeal = LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: [Color(0xFF2B9690), teal]);
  static const fillCoral = LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: [Color(0xFFD66F90), coral], stops: [0, 0.6]);
  static const fillViolet = LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: [Color(0xFF8F63B3), violet]);
  static const fillIndigo = LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: [blue, navy]);

  /// Ends at 70% sun with 30% orange, light enough for [navy] on it.
  static const fillSun = LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: [sun, Color(0xFFE4AB6A)]);

  /// Starts at 78% danger with white.
  static const fillDanger = LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: [Color(0xFFBA5C64), danger], stops: [0, 0.6]);

  /// The customer's own mark: the circle with their initial, and the drawer's card behind it.
  static const fillAvatar = LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: [sun, orange]);
  static const fillCard = LinearGradient(begin: Alignment(-0.95, 0.4), end: Alignment(0.95, -0.7), colors: [navy, blue, sky], stops: [0, 0.72, 1]);

  static const radiusCard = 16.0;
  static const radiusControl = 12.0;

  /// --shadow-card
  static const shadowCard = [
    BoxShadow(color: Color(0x0D18383C), blurRadius: 2, offset: Offset(0, 1)),
    BoxShadow(color: Color(0x0F18383C), blurRadius: 24, offset: Offset(0, 8)),
  ];

  /// --shadow-raised
  static const shadowRaised = [BoxShadow(color: Color(0x1A18383C), blurRadius: 32, offset: Offset(0, 12))];

  /// The page gutter (the website's .page-body: 20px, 14px on narrow phones).
  static double gutter(BuildContext context) => MediaQuery.sizeOf(context).width <= 390 ? 14 : 20;
}

/// A service's colours (.svc-bazar … .svc-lpg) and icon.
class ServiceTone {
  const ServiceTone(this.color, this.soft, this.ink, this.line, this.icon);

  final Color color;
  final Color soft;
  final Color ink;
  final Color line;
  final IconData icon;

  static ServiceTone of(ServiceId service) => switch (service) {
    ServiceId.bazar => const ServiceTone(Kf.green, Kf.greenSoft, Kf.greenInk, Kf.greenLine, LucideIcons.shoppingBag),
    ServiceId.shifting => const ServiceTone(Kf.river, Kf.riverSoft, Kf.riverInk, Kf.riverLine, LucideIcons.truck),
    ServiceId.medicine => const ServiceTone(Kf.clay, Kf.claySoft, Kf.clayInk, Kf.clayLine, LucideIcons.pill),
    ServiceId.parcel => const ServiceTone(Kf.kraft, Kf.kraftSoft, Kf.kraftInk, Kf.kraftLine, LucideIcons.packageCheck),
    ServiceId.lpg => const ServiceTone(Kf.tealIcon, Kf.tealSoft, Kf.tealInk, Kf.tealLine, LucideIcons.flame),
  };

  /// Offers without a service use the coral (rose) tone.
  static const offer = ServiceTone(Kf.coral, Kf.coralSoft, Kf.coralInk, Kf.coralLine, LucideIcons.badgePercent);

  /// A Home category tile's colours, by the name staff picked (the website's .tone-* classes).
  static ServiceTone tile(String name) => switch (name) {
    'coral' => const ServiceTone(Kf.coral, Kf.coralSoft, Kf.coralInk, Kf.coralLine, LucideIcons.shoppingBag),
    'green' => const ServiceTone(Kf.green, Kf.greenSoft, Kf.greenInk, Kf.greenLine, LucideIcons.shoppingBag),
    'orange' => const ServiceTone(Kf.clay, Kf.claySoft, Kf.clayInk, Kf.clayLine, LucideIcons.shoppingBag),
    'violet' => const ServiceTone(Kf.violet, Kf.violetTint, Kf.violetInk, Kf.violetLine, LucideIcons.shoppingBag),
    'neutral' => const ServiceTone(Kf.muted, Kf.surface2, Kf.ink2, Kf.line, LucideIcons.shoppingBag),
    _ => const ServiceTone(Kf.river, Kf.riverSoft, Kf.riverInk, Kf.riverLine, LucideIcons.shoppingBag),
  };
}

/// A menu destination's look: a solid tile ([fill]) behind its icon, and the open one's row in [soft] with
/// [ink] text (the website's .menu-tile and .tone-* classes). A service keeps the colour of its form.
class MenuTone {
  const MenuTone(this.icon, this.fill, this.soft, this.ink, {this.onFill = Colors.white});

  final IconData icon;
  final LinearGradient fill;
  final Color soft;
  final Color ink;

  /// The icon's colour on [fill].
  final Color onFill;

  static MenuTone of(ServiceId service) {
    final tone = ServiceTone.of(service);
    final fill = switch (service) {
      ServiceId.bazar => Kf.fillGreen,
      ServiceId.shifting => Kf.fillBlue,
      ServiceId.medicine => Kf.fillOrange,
      ServiceId.parcel => Kf.fillKraft,
      ServiceId.lpg => Kf.fillTeal,
    };
    return MenuTone(tone.icon, fill, tone.soft, tone.ink);
  }

  static const home = MenuTone(LucideIcons.house, Kf.fillIndigo, Kf.blueSoft, Kf.blueInk);
  static const offers = MenuTone(LucideIcons.badgePercent, Kf.fillCoral, Kf.coralSoft, Kf.coralInk);
  static const referral = MenuTone(LucideIcons.gift, Kf.fillViolet, Kf.violetSoft, Kf.violetInk);
  static const orders = MenuTone(LucideIcons.clipboardList, Kf.fillBlue, Kf.riverSoft, Kf.riverInk);
  static const notifications = MenuTone(LucideIcons.bell, Kf.fillSun, Kf.warnSoft, Kf.warnInk, onFill: Kf.navy);
  static const profile = MenuTone(LucideIcons.userRound, Kf.fillIndigo, Kf.blueSoft, Kf.blueInk);
  static const signOut = MenuTone(LucideIcons.logOut, Kf.fillDanger, Kf.dangerSoft, Kf.dangerInk);
}

/// Inter for Latin text with Hind Siliguri for Bangla, letter-spacing 0 so Bangla keeps its headstroke (মাত্রা).
ThemeData buildTheme() {
  const scheme = ColorScheme(
    brightness: Brightness.light,
    primary: Kf.blue,
    onPrimary: Colors.white,
    primaryContainer: Kf.blueSoft,
    onPrimaryContainer: Kf.blueInk,
    secondary: Kf.teal,
    onSecondary: Colors.white,
    secondaryContainer: Kf.tealSoft,
    onSecondaryContainer: Kf.tealInk,
    tertiary: Kf.orangeIcon,
    onTertiary: Colors.white,
    error: Kf.danger,
    onError: Colors.white,
    errorContainer: Kf.dangerSoft,
    onErrorContainer: Kf.dangerInk,
    surface: Kf.surface,
    onSurface: Kf.ink,
    onSurfaceVariant: Kf.ink2,
    surfaceContainerLowest: Kf.surface,
    surfaceContainerLow: Kf.surface2,
    surfaceContainer: Kf.surface3,
    surfaceContainerHigh: Kf.surface3,
    surfaceContainerHighest: Kf.line,
    outline: Kf.lineStrong,
    outlineVariant: Kf.line,
    shadow: Color(0xFF18383C),
    scrim: Color(0x6618383C),
    inverseSurface: Kf.navy,
    onInverseSurface: Colors.white,
    inversePrimary: Kf.blueSoft2,
    surfaceTint: Colors.transparent,
  );

  final base = ThemeData(
    useMaterial3: true,
    colorScheme: scheme,
    fontFamily: 'Inter',
    fontFamilyFallback: const ['HindSiliguri'],
    scaffoldBackgroundColor: Kf.canvas,
    materialTapTargetSize: MaterialTapTargetSize.padded,
  );
  final text = base.textTheme.apply(bodyColor: Kf.ink, displayColor: Kf.navy, fontFamily: 'Inter', fontFamilyFallback: const ['HindSiliguri']);
  TextStyle? zero(TextStyle? style) => style?.copyWith(letterSpacing: 0, height: 1.45);

  final controlShape = RoundedRectangleBorder(borderRadius: BorderRadius.circular(Kf.radiusControl));
  const buttonText = TextStyle(fontSize: 14, fontWeight: FontWeight.w600, letterSpacing: 0);
  OutlineInputBorder border(Color color, [double width = 1]) =>
      OutlineInputBorder(borderRadius: BorderRadius.circular(Kf.radiusControl), borderSide: BorderSide(color: color, width: width));

  return base.copyWith(
    textTheme: text.copyWith(
      headlineSmall: zero(text.headlineSmall)?.copyWith(fontWeight: FontWeight.w700, color: Kf.navy),
      titleLarge: zero(text.titleLarge)?.copyWith(fontSize: 18, fontWeight: FontWeight.w700, color: Kf.navy),
      titleMedium: zero(text.titleMedium)?.copyWith(fontSize: 15, fontWeight: FontWeight.w700, color: Kf.navy),
      titleSmall: zero(text.titleSmall)?.copyWith(fontSize: 13, fontWeight: FontWeight.w600, color: Kf.ink),
      bodyLarge: zero(text.bodyLarge)?.copyWith(fontSize: 15),
      bodyMedium: zero(text.bodyMedium)?.copyWith(fontSize: 14),
      bodySmall: zero(text.bodySmall)?.copyWith(fontSize: 12, color: Kf.muted),
      labelLarge: zero(text.labelLarge)?.copyWith(fontSize: 14, fontWeight: FontWeight.w600),
      labelMedium: zero(text.labelMedium)?.copyWith(fontSize: 12, fontWeight: FontWeight.w600, color: Kf.ink2),
      labelSmall: zero(text.labelSmall)?.copyWith(fontSize: 11),
    ),
    appBarTheme: const AppBarTheme(
      backgroundColor: Kf.surface,
      foregroundColor: Kf.navy,
      elevation: 0,
      scrolledUnderElevation: 0,
      surfaceTintColor: Colors.transparent,
      centerTitle: false,
      titleSpacing: 4,
      titleTextStyle: TextStyle(fontFamily: 'Inter', fontFamilyFallback: ['HindSiliguri'], fontSize: 18, fontWeight: FontWeight.w700, color: Kf.navy, letterSpacing: 0),
      shape: Border(bottom: BorderSide(color: Kf.line)),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        backgroundColor: Kf.blue,
        foregroundColor: Colors.white,
        disabledBackgroundColor: Kf.blue.withValues(alpha: 0.45),
        disabledForegroundColor: Colors.white,
        minimumSize: const Size(48, 48),
        padding: const EdgeInsets.symmetric(horizontal: 18),
        shape: controlShape,
        textStyle: buttonText,
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        backgroundColor: Kf.surface,
        foregroundColor: Kf.ink,
        minimumSize: const Size(48, 48),
        padding: const EdgeInsets.symmetric(horizontal: 16),
        side: const BorderSide(color: Kf.lineStrong),
        shape: controlShape,
        textStyle: buttonText,
      ),
    ),
    textButtonTheme: TextButtonThemeData(
      style: TextButton.styleFrom(foregroundColor: Kf.blue, minimumSize: const Size(48, 44), shape: controlShape, textStyle: buttonText),
    ),
    iconButtonTheme: IconButtonThemeData(style: IconButton.styleFrom(minimumSize: const Size(48, 48), foregroundColor: Kf.navy)),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: Kf.surface,
      isDense: true,
      contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
      hintStyle: const TextStyle(color: Kf.muted2, fontSize: 14, letterSpacing: 0),
      border: border(Kf.fieldLine),
      enabledBorder: border(Kf.fieldLine),
      focusedBorder: border(Kf.blue, 1.6),
      errorBorder: border(Kf.danger),
      focusedErrorBorder: border(Kf.danger, 1.6),
      disabledBorder: border(Kf.line),
    ),
    cardTheme: CardThemeData(
      color: Kf.surface,
      elevation: 0,
      margin: EdgeInsets.zero,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(Kf.radiusCard), side: const BorderSide(color: Kf.line)),
    ),
    dividerTheme: const DividerThemeData(color: Kf.line, thickness: 1, space: 1),
    snackBarTheme: SnackBarThemeData(
      behavior: SnackBarBehavior.floating,
      backgroundColor: Kf.navy,
      contentTextStyle: const TextStyle(color: Colors.white, fontSize: 14, letterSpacing: 0),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
      insetPadding: const EdgeInsets.fromLTRB(16, 0, 16, 96),
    ),
    dialogTheme: DialogThemeData(
      backgroundColor: Kf.surface,
      surfaceTintColor: Colors.transparent,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
      titleTextStyle: const TextStyle(fontFamily: 'Inter', fontFamilyFallback: ['HindSiliguri'], fontSize: 18, fontWeight: FontWeight.w700, color: Kf.navy, letterSpacing: 0),
    ),
    bottomSheetTheme: const BottomSheetThemeData(
      backgroundColor: Kf.surface,
      surfaceTintColor: Colors.transparent,
      showDragHandle: true,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(24))),
    ),
    switchTheme: SwitchThemeData(
      thumbColor: WidgetStateProperty.resolveWith((states) => states.contains(WidgetState.selected) ? Colors.white : Kf.muted2),
      trackColor: WidgetStateProperty.resolveWith((states) => states.contains(WidgetState.selected) ? Kf.blue : Kf.surface3),
      trackOutlineColor: WidgetStateProperty.resolveWith((states) => states.contains(WidgetState.selected) ? Kf.blue : Kf.lineStrong),
    ),
    progressIndicatorTheme: const ProgressIndicatorThemeData(color: Kf.blue),
    datePickerTheme: const DatePickerThemeData(backgroundColor: Kf.surface, surfaceTintColor: Colors.transparent, headerBackgroundColor: Kf.blue, headerForegroundColor: Colors.white),
    timePickerTheme: const TimePickerThemeData(backgroundColor: Kf.surface),
    drawerTheme: const DrawerThemeData(backgroundColor: Kf.surface, surfaceTintColor: Colors.transparent, width: 280),
  );
}
