import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../core/api.dart';
import '../core/i18n.dart';
import '../core/messages.dart';
import '../core/models.dart';
import 'lucide.dart';
import 'theme.dart';
import 'widgets.dart';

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

/// The customer's one location, typed (owner's choice: no map anywhere, as on the website): the address
/// and an optional house/flat/road.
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

  Future<void> _submit() async {
    if (_saving) return;
    final address = _address.text.trim();
    final details = _details.text.trim();
    if (address.isEmpty) return setState(() => _error = 'location.address');
    if (address.length > 300 || details.length > 120) return setState(() => _error = 'field.invalid');
    final place = Place(address: address, details: details);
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
