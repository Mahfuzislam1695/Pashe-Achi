import 'dart:async';
import 'dart:math';

import 'package:dio/dio.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:geolocator/geolocator.dart';
import 'package:latlong2/latlong.dart';
import 'package:material_ui/material_ui.dart';

import '../config.dart';
import '../core/api.dart';
import '../core/i18n.dart';
import '../core/messages.dart';
import '../core/models.dart';
import '../core/session.dart';
import 'lucide.dart';
import 'theme.dart';
import 'widgets.dart';

/// Over this many metres, the device's position is only roughly right (typical of Wi-Fi location).
const _roughAccuracyMeters = 100.0;

/// Opens আমার লোকেশন full screen and returns the place saved, or null when cancelled. [onSave] runs
/// before closing (Home and Profile save the location there); a failure keeps the page open with its
/// message.
Future<Place?> pickPlace(
  BuildContext context, {
  required String title,
  Place? initial,
  String? submitLabel,
  Future<void> Function(Place place)? onSave,
}) {
  return Navigator.of(context, rootNavigator: true).push<Place>(
    MaterialPageRoute(
      fullscreenDialog: true,
      builder: (_) => LocationSheet(title: title, initial: initial, submitLabel: submitLabel, onSave: onSave),
    ),
  );
}

/// The customer's one location (owner's choice: typed first, because the map that found the phone by
/// itself troubled customers). The address and an optional house/flat/road are typed; a map pin is
/// optional, and the map opens only when the customer asks for it.
class LocationSheet extends ConsumerStatefulWidget {
  const LocationSheet({super.key, required this.title, this.initial, this.submitLabel, this.onSave});

  final String title;
  final Place? initial;
  final String? submitLabel;
  final Future<void> Function(Place place)? onSave;

  @override
  ConsumerState<LocationSheet> createState() => _LocationSheetState();
}

class _LocationSheetState extends ConsumerState<LocationSheet> {
  late final _address = TextEditingController(text: widget.initial?.address ?? '');
  late final _details = TextEditingController(text: widget.initial?.details ?? '');
  late GeoPoint? _pin = widget.initial?.pin;
  String? _error;
  bool _saving = false;

  @override
  void dispose() {
    _address.dispose();
    _details.dispose();
    super.dispose();
  }

  void _changed() {
    if (_error != null) setState(() => _error = null);
  }

  Future<void> _pickPin() async {
    FocusScope.of(context).unfocus();
    final picked = await Navigator.of(context).push<_PinResult>(
      MaterialPageRoute(fullscreenDialog: true, builder: (_) => _PinPicker(initial: _pin)),
    );
    if (picked == null || !mounted) return;
    setState(() {
      _pin = picked.pin;
      _error = null;
      // The map's address only fills an empty box: it never replaces what the customer typed.
      final mapAddress = picked.address;
      if (_address.text.trim().isEmpty && mapAddress != null) _address.text = mapAddress;
    });
  }

  Future<void> _submit() async {
    if (_saving) return;
    final address = _address.text.trim();
    final details = _details.text.trim();
    if (address.isEmpty) return setState(() => _error = 'location.address');
    if (address.length > 300 || details.length > 120) return setState(() => _error = 'field.invalid');
    final place = Place(address: address, details: details, pin: _pin);
    if (widget.onSave != null) {
      setState(() {
        _saving = true;
        _error = null;
      });
      try {
        await widget.onSave!(place);
      } catch (error) {
        if (mounted) {
          setState(() {
            _saving = false;
            _error = errorCode(error, formErrorPriority['location']!);
          });
        }
        return;
      }
    }
    if (mounted) Navigator.of(context).pop(place);
  }

  @override
  Widget build(BuildContext context) {
    final l = ref.watch(l10nProvider);
    final pin = _pin;

    return Scaffold(
      backgroundColor: Kf.surface,
      appBar: AppBar(
        title: Text(widget.title),
        leading: IconButton(tooltip: l.t('বন্ধ করুন', 'Close'), icon: const Icon(LucideIcons.x), onPressed: () => Navigator.of(context).pop()),
      ),
      body: ListView(
        padding: EdgeInsets.fromLTRB(16, 14, 16, 16 + MediaQuery.paddingOf(context).bottom),
        children: [
          Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 560),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  LabeledField(
                    label: l.t('ঠিকানা', 'Address'),
                    child: TextField(
                      controller: _address,
                      onChanged: (_) => _changed(),
                      maxLength: 300,
                      textInputAction: TextInputAction.next,
                      autofillHints: const [AutofillHints.fullStreetAddress],
                      decoration: InputDecoration(
                        hintText: l.t('যেমন: মিরপুর ১০, সেকশন ২, ঢাকা', 'e.g. Mirpur 10, Section 2, Dhaka'),
                        prefixIcon: const Icon(LucideIcons.mapPin, size: 17),
                        counterText: '',
                      ),
                    ),
                  ),
                  const SizedBox(height: 14),
                  LabeledField(
                    label: l.t('বাসা/ফ্ল্যাট, রোড (ঐচ্ছিক)', 'House, flat, road (optional)'),
                    child: TextField(
                      controller: _details,
                      onChanged: (_) => _changed(),
                      maxLength: 120,
                      textInputAction: TextInputAction.done,
                      autofillHints: const [AutofillHints.streetAddressLine2],
                      decoration: InputDecoration(hintText: l.t('যেমন: বাসা ১২, রোড ৫, ৩য় তলা', 'e.g. House 12, Road 5, 3rd floor'), counterText: ''),
                    ),
                  ),
                  const SizedBox(height: 18),
                  if (pin == null) ...[
                    SecondaryButton(label: l.t('ম্যাপে পিন দিন (ঐচ্ছিক)', 'Add a map pin (optional)'), icon: LucideIcons.map, onPressed: _pickPin),
                    const SizedBox(height: 6),
                    Text(l.t('পিন দিলে ডেলিভারিম্যান সহজে খুঁজে পাবেন।', 'A pin helps the rider find you.'), style: const TextStyle(fontSize: 12, color: Kf.muted)),
                  ] else
                    Container(
                      padding: const EdgeInsets.fromLTRB(12, 4, 4, 4),
                      decoration: BoxDecoration(color: Kf.surface2, borderRadius: BorderRadius.circular(Kf.radiusControl), border: Border.all(color: Kf.line)),
                      child: Row(
                        children: [
                          const Icon(LucideIcons.mapPin, size: 17, color: Kf.blue),
                          const SizedBox(width: 8),
                          Expanded(
                            child: Text(l.t('ম্যাপে পিন দেওয়া আছে', 'Map pin added'), style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w600, color: Kf.ink)),
                          ),
                          TextButton(onPressed: _pickPin, child: Text(l.t('পরিবর্তন', 'Change'))),
                          IconButton(
                            tooltip: l.t('পিন সরান', 'Remove pin'),
                            icon: const Icon(LucideIcons.trash2, size: 17, color: Kf.muted),
                            onPressed: () => setState(() {
                              _pin = null;
                              _error = null;
                            }),
                          ),
                        ],
                      ),
                    ),
                  if (_error != null) ...[const SizedBox(height: 12), FormErrorBox(code: _error)],
                  const SizedBox(height: 18),
                  Row(
                    children: [
                      Expanded(flex: 10, child: SecondaryButton(label: l.t('বাতিল', 'Cancel'), onPressed: () => Navigator.of(context).pop())),
                      const SizedBox(width: 10),
                      Expanded(
                        flex: 16,
                        child: PrimaryButton(
                          label: _saving ? l.t('অপেক্ষা করুন…', 'Please wait…') : (widget.submitLabel ?? l.t('এই লোকেশন ব্যবহার করুন', 'Use this location')),
                          icon: LucideIcons.check,
                          busy: _saving,
                          onPressed: _submit,
                        ),
                      ),
                    ],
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

/// A pin from the map, with the map's address for it when the lookup found one.
class _PinResult {
  const _PinResult(this.pin, this.address);

  final GeoPoint pin;
  final String? address;
}

enum _Lookup { idle, looking, found, failed }

/// Putting the pin on the map: the customer moves the map under a fixed pin. It finds the phone only
/// when Current location is tapped, never by itself. The map's address is shown only as a guide.
class _PinPicker extends ConsumerStatefulWidget {
  const _PinPicker({this.initial});

  final GeoPoint? initial;

  @override
  ConsumerState<_PinPicker> createState() => _PinPickerState();
}

class _PinPickerState extends ConsumerState<_PinPicker> {
  final _map = MapController();

  late GeoPoint? _pin = widget.initial;
  String _address = '';
  _Lookup _lookup = _Lookup.idle;
  bool _locating = false;
  double? _accuracy;
  String? _error;
  bool _openSettings = false;

  Timer? _debounce;
  CancelToken? _inFlight;
  GeoPoint? _lookedUp;

  @override
  void initState() {
    super.initState();
    final initial = widget.initial;
    // The pin already set: show its address.
    if (initial != null) WidgetsBinding.instance.addPostFrameCallback((_) => _settle(initial));
  }

  @override
  void dispose() {
    _debounce?.cancel();
    _inFlight?.cancel();
    super.dispose();
  }

  static double _round6(double value) => (value * 1e6).round() / 1e6;

  void _onMove(LatLng center, bool hasGesture) {
    // Only the customer's own moves place the pin: the map's opening position (Dhaka) is not their
    // place, and _findMe settles the pin itself.
    if (!hasGesture) return;
    if (_accuracy != null || _error != null) {
      setState(() {
        _accuracy = null;
        _error = null;
      });
    }
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 600), () => _settle(GeoPoint(_round6(center.latitude), _round6(center.longitude))));
  }

  /// The map came to rest: the pin is where it points, and its address is looked up.
  void _settle(GeoPoint pin, {bool force = false}) {
    if (!mounted) return;
    setState(() => _pin = pin);
    if (!force && pin == _lookedUp) return;
    _lookedUp = pin;
    _inFlight?.cancel();
    final cancel = _inFlight = CancelToken();
    setState(() {
      _lookup = _Lookup.looking;
      _address = '';
    });
    ref
        .read(apiProvider)
        .reverseGeocode(pin, ref.read(langProvider), cancel: cancel)
        .then((address) {
          if (!mounted || cancel.isCancelled) return;
          setState(() {
            _address = address ?? '';
            _lookup = address == null ? _Lookup.failed : _Lookup.found;
          });
        })
        .catchError((Object error) {
          if (!mounted || cancel.isCancelled || (error is DioException && error.type == DioExceptionType.cancel)) return;
          setState(() => _lookup = _Lookup.failed);
        });
  }

  /// Only on a tap of Current location.
  Future<void> _findMe() async {
    setState(() {
      _locating = true;
      _error = null;
      _openSettings = false;
    });
    try {
      if (!await Geolocator.isLocationServiceEnabled()) throw const _LocationOff(settings: true);
      var permission = await Geolocator.checkPermission();
      if (permission == LocationPermission.denied) permission = await Geolocator.requestPermission();
      if (permission == LocationPermission.deniedForever) throw const _LocationOff(settings: true);
      if (permission == LocationPermission.denied) throw const _LocationOff();
      final position = await Geolocator.getCurrentPosition(
        locationSettings: const LocationSettings(accuracy: LocationAccuracy.high, timeLimit: Duration(seconds: 15)),
      );
      if (!mounted) return;
      final zoom = max(_map.camera.zoom, 17.0);
      _map.move(LatLng(position.latitude, position.longitude), zoom);
      setState(() => _accuracy = position.accuracy);
      _settle(GeoPoint(_round6(position.latitude), _round6(position.longitude)));
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _error = 'location.unavailable';
        _openSettings = error is _LocationOff && error.settings;
      });
    } finally {
      if (mounted) setState(() => _locating = false);
    }
  }

  void _confirm() {
    final pin = _pin;
    if (pin == null) return setState(() => _error = 'location.pin');
    final address = _lookup == _Lookup.found && _address.trim().isNotEmpty ? _address.trim() : null;
    Navigator.of(context).pop(_PinResult(pin, address));
  }

  String _offBy(L10n l) {
    final meters = ((_accuracy ?? 0) / 10).round() * 10;
    if (meters < 1000) return l.t('${l.digits(meters)} মিটার', '$meters m');
    final km = (meters / 100).round() / 10;
    return l.t('${l.digits(km)} কিমি', '$km km');
  }

  @override
  Widget build(BuildContext context) {
    final l = ref.watch(l10nProvider);
    // A new language: the address is looked up again in it.
    ref.listen(langProvider, (_, _) {
      final pin = _pin;
      if (pin != null && _lookup != _Lookup.failed) _settle(pin, force: true);
    });
    final start = widget.initial ?? dhakaCenter;
    final rough = (_accuracy ?? 0) > _roughAccuracyMeters;

    return Scaffold(
      backgroundColor: Kf.surface,
      appBar: AppBar(
        title: Text(l.t('ম্যাপে পিন দিন', 'Map pin')),
        leading: IconButton(tooltip: l.t('বন্ধ করুন', 'Close'), icon: const Icon(LucideIcons.x), onPressed: () => Navigator.of(context).pop()),
      ),
      body: Column(
        children: [
          Expanded(
            flex: 3,
            child: Stack(
              children: [
                FlutterMap(
                  mapController: _map,
                  options: MapOptions(
                    initialCenter: LatLng(start.lat, start.lng),
                    initialZoom: widget.initial != null ? 17 : 13,
                    minZoom: 5,
                    maxZoom: 19,
                    interactionOptions: const InteractionOptions(flags: InteractiveFlag.all & ~InteractiveFlag.rotate),
                    onPositionChanged: (camera, hasGesture) => _onMove(camera.center, hasGesture),
                  ),
                  children: [
                    TileLayer(urlTemplate: AppConfig.tileUrl, userAgentPackageName: AppConfig.applicationId, maxNativeZoom: 19),
                    RichAttributionWidget(
                      alignment: AttributionAlignment.bottomLeft,
                      attributions: [
                        TextSourceAttribution('OpenStreetMap contributors', onTap: () => openLink(Uri.parse('https://www.openstreetmap.org/copyright'), inApp: true)),
                      ],
                    ),
                  ],
                ),
                // The pin stays in the middle; its tip marks the spot.
                const IgnorePointer(
                  child: Center(
                    child: Padding(
                      padding: EdgeInsets.only(bottom: 36),
                      child: Icon(LucideIcons.mapPin, size: 40, color: Kf.blue, fill: 1, shadows: [Shadow(color: Color(0x5510213A), blurRadius: 8)]),
                    ),
                  ),
                ),
                const IgnorePointer(
                  child: Center(
                    child: DecoratedBox(
                      decoration: BoxDecoration(color: Kf.blue, shape: BoxShape.circle, boxShadow: [BoxShadow(color: Color(0x401265D8), spreadRadius: 4)]),
                      child: SizedBox(width: 8, height: 8),
                    ),
                  ),
                ),
                Positioned(
                  top: 12,
                  right: 12,
                  child: Material(
                    color: Kf.surface,
                    borderRadius: BorderRadius.circular(999),
                    elevation: 3,
                    shadowColor: const Color(0x4010213A),
                    child: InkWell(
                      borderRadius: BorderRadius.circular(999),
                      onTap: _locating ? null : _findMe,
                      child: Container(
                        height: 44,
                        padding: const EdgeInsets.symmetric(horizontal: 14),
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            _locating
                                ? const SizedBox(width: 16, height: 16, child: CircularProgressIndicator(strokeWidth: 2))
                                : const Icon(LucideIcons.locateFixed, size: 16, color: Kf.blue),
                            const SizedBox(width: 7),
                            Text(
                              _locating ? l.t('খোঁজা হচ্ছে…', 'Finding you…') : l.t('বর্তমান লোকেশন', 'Current location'),
                              style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: Kf.blue),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
                ),
              ],
            ),
          ),
          Expanded(
            flex: 2,
            child: SingleChildScrollView(
              padding: EdgeInsets.fromLTRB(16, 14, 16, 16 + MediaQuery.paddingOf(context).bottom),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text(
                    rough
                        ? l.t(
                            'আপনার লোকেশন প্রায় ${_offBy(l)} এদিক-ওদিক হতে পারে। ম্যাপ সরিয়ে পিনটি ঠিক জায়গায় বসান।',
                            'Your location may be off by about ${_offBy(l)}. Drag the map to put the pin on the exact place.',
                          )
                        : l.t('ম্যাপ সরিয়ে পিনটি ঠিক জায়গায় বসান।', 'Drag the map to put the pin on the exact place.'),
                    style: TextStyle(fontSize: 12.5, color: rough ? Kf.orangeInk : Kf.muted, height: 1.5),
                  ),
                  const SizedBox(height: 12),
                  LabeledField(
                    label: l.t('ম্যাপের ঠিকানা', 'Address from the map'),
                    child: Container(
                      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 12),
                      decoration: BoxDecoration(color: Kf.surface2, borderRadius: BorderRadius.circular(Kf.radiusControl), border: Border.all(color: Kf.line)),
                      child: Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Padding(padding: EdgeInsets.only(top: 2), child: Icon(LucideIcons.mapPin, size: 15, color: Kf.blue)),
                          const SizedBox(width: 8),
                          Expanded(
                            child: Semantics(
                              liveRegion: true,
                              child: Text(
                                switch (_lookup) {
                                  _Lookup.looking => l.t('ম্যাপ থেকে ঠিকানা খোঁজা হচ্ছে…', 'Looking up the address…'),
                                  _Lookup.found when _address.isNotEmpty => _address,
                                  _Lookup.failed => l.t('ম্যাপে এই জায়গার ঠিকানা পাওয়া যায়নি।', 'The map has no address for this place.'),
                                  _ when _locating => l.t('আপনার বর্তমান লোকেশন খোঁজা হচ্ছে…', 'Finding your current location…'),
                                  _ => l.t('ম্যাপ সরিয়ে বা বর্তমান লোকেশন চেপে জায়গাটি বাছুন।', 'Move the map or tap Current location to pick the place.'),
                                },
                                style: TextStyle(fontSize: 13.5, height: 1.5, color: _lookup == _Lookup.found && _address.isNotEmpty ? Kf.ink : Kf.muted),
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                  if (_error != null) ...[
                    const SizedBox(height: 12),
                    FormErrorBox(code: _error),
                    if (_openSettings)
                      Align(
                        alignment: Alignment.centerLeft,
                        child: TextButton.icon(
                          onPressed: () async {
                            if (!await Geolocator.isLocationServiceEnabled()) {
                              await Geolocator.openLocationSettings();
                            } else {
                              await Geolocator.openAppSettings();
                            }
                          },
                          icon: const Icon(LucideIcons.settings, size: 16),
                          label: Text(l.t('সেটিংস খুলুন', 'Open settings')),
                        ),
                      ),
                  ],
                  const SizedBox(height: 16),
                  Row(
                    children: [
                      Expanded(flex: 10, child: SecondaryButton(label: l.t('বাতিল', 'Cancel'), onPressed: () => Navigator.of(context).pop())),
                      const SizedBox(width: 10),
                      Expanded(
                        flex: 16,
                        child: PrimaryButton(
                          label: l.t('এই জায়গায় পিন দিন', 'Put the pin here'),
                          icon: LucideIcons.check,
                          onPressed: _locating && _pin == null ? null : _confirm,
                        ),
                      ),
                    ],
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

class _LocationOff implements Exception {
  const _LocationOff({this.settings = false});

  /// Location is off or permanently refused: only the settings can change that.
  final bool settings;
}
