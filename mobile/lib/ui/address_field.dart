import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../core/i18n.dart';
import '../core/models.dart';
import 'lucide.dart';
import 'widgets.dart';

/// An address box on an order form (owner's choice, as on the website's components/address-field.tsx):
/// the customer types the address; there is no map here. It starts from the customer's location, whose
/// pin goes with the order until the text is edited: typing drops it, because it can't be seen or moved
/// here and may no longer match the text.
class AddressField extends ConsumerStatefulWidget {
  const AddressField({super.key, required this.label, required this.value, required this.onChanged});

  final String label;
  final Place? value;
  final ValueChanged<Place> onChanged;

  @override
  ConsumerState<AddressField> createState() => _AddressFieldState();
}

class _AddressFieldState extends ConsumerState<AddressField> {
  late final _controller = TextEditingController(text: widget.value?.text ?? '');

  @override
  void didUpdateWidget(AddressField old) {
    super.didUpdateWidget(old);
    // A new value from outside (a fresh form after an order): show it.
    final text = widget.value?.text ?? '';
    if (text != _controller.text) _controller.text = text;
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final l = ref.watch(l10nProvider);
    return LabeledField(
      label: widget.label,
      child: TextField(
        controller: _controller,
        onChanged: (text) => widget.onChanged(Place(address: text)),
        maxLength: 300,
        textInputAction: TextInputAction.next,
        autofillHints: const [AutofillHints.fullStreetAddress],
        decoration: InputDecoration(
          hintText: l.t('ঠিকানা লিখুন', 'Type the address'),
          prefixIcon: const Icon(LucideIcons.mapPin, size: 17),
          counterText: '',
        ),
      ),
    );
  }
}
