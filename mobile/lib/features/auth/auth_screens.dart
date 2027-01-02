import 'dart:async';

import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../ui/lucide.dart';
import '../../config.dart';
import '../../core/api.dart';
import '../../core/data.dart';
import '../../core/domain.dart';
import '../../core/format.dart';
import '../../core/i18n.dart';
import '../../core/messages.dart';
import '../../core/models.dart';
import '../../core/referral.dart';
import '../../core/session.dart';
import '../../core/validation.dart';
import '../../ui/theme.dart';
import '../../ui/widgets.dart';

const _welcome = Bilingual('কিংফিশার BD24-এ স্বাগতম', 'WELCOME TO KINGFISHER BD24');
const _tagline = Bilingual('উন্নত জীবনের – সহজ সমাধান', 'Better living – simple solutions');

/// While the saved session is checked at launch, or when the server couldn't be reached to check it.
class StartingScreen extends ConsumerWidget {
  const StartingScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final offline = ref.watch(sessionProvider) is SessionOffline;
    return Scaffold(
      backgroundColor: Kf.surface,
      body: SafeArea(
        child: Center(
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Image.asset('assets/logo/logo-512.webp', width: 112, height: 112),
                const SizedBox(height: 24),
                if (offline)
                  ErrorRetry(code: 'network', onRetry: () => ref.read(sessionProvider.notifier).restore())
                else
                  const SizedBox(width: 24, height: 24, child: CircularProgressIndicator(strokeWidth: 2.4)),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// The entry screen: the painted doorway (design/serenity/login.png) with the logo, the language,
/// sign up and login, and the five services.
class WelcomeScreen extends ConsumerWidget {
  const WelcomeScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = ref.watch(l10nProvider);
    final session = ref.watch(sessionProvider);
    final reason = session is SignedOut && !session.passwordChanged ? session.reason : null;
    final width = MediaQuery.sizeOf(context).width;
    return Scaffold(
      backgroundColor: Kf.surface,
      body: SafeArea(
        child: Stack(
          children: [
            ListView(
              padding: EdgeInsets.fromLTRB(22, 18, 22, 96 + MediaQuery.paddingOf(context).bottom),
              children: [
                Center(
                  child: ConstrainedBox(
                    constraints: const BoxConstraints(maxWidth: 460),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        Stack(
                          clipBehavior: Clip.none,
                          alignment: Alignment.bottomCenter,
                          children: [
                            ClipRRect(
                              borderRadius: BorderRadius.circular(22),
                              child: AspectRatio(
                                aspectRatio: 16 / 10,
                                child: Stack(
                                  fit: StackFit.expand,
                                  children: [
                                    // Above the middle, so both faces show over the logo.
                                    Image.asset(
                                      'assets/images/welcome-800.webp',
                                      fit: BoxFit.cover,
                                      alignment: const Alignment(0, -0.4),
                                      semanticLabel: l.t('ডেলিভারিম্যান দরজায় বাজারের ব্যাগ তুলে দিচ্ছেন', 'A rider hands a bag of groceries to a customer at the door'),
                                    ),
                                    DecoratedBox(
                                      decoration: BoxDecoration(
                                        gradient: LinearGradient(
                                          begin: Alignment.topCenter,
                                          end: Alignment.bottomCenter,
                                          colors: [Colors.transparent, Kf.navy.withValues(alpha: 0.45)],
                                          stops: const [0.5, 1],
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ),
                            Positioned(
                              bottom: -44,
                              child: Container(
                                width: 96,
                                height: 96,
                                padding: const EdgeInsets.all(8),
                                decoration: BoxDecoration(
                                  color: Kf.surface,
                                  shape: BoxShape.circle,
                                  border: Border.all(color: Kf.teal.withValues(alpha: 0.35), width: 4),
                                  boxShadow: Kf.shadowRaised,
                                ),
                                child: Image.asset('assets/logo/logo-512.webp', semanticLabel: appName.of(ref.watch(langProvider))),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 60),
                        if (reason != null) ...[
                          reason == 'account.deleted'
                              ? NoteBox(text: l.text(messageText(reason)), icon: LucideIcons.circleCheck, tone: NoteTone.green)
                              : FormErrorBox(code: reason),
                          const SizedBox(height: 16),
                        ],
                        BrandText(l.text(_welcome), textAlign: TextAlign.center, style: const TextStyle(color: Kf.blue, fontSize: 12, fontWeight: FontWeight.w600)),
                        const SizedBox(height: 6),
                        Text(l.text(_tagline), textAlign: TextAlign.center, style: const TextStyle(fontSize: 26, fontWeight: FontWeight.w700, color: Kf.navy, height: 1.3)),
                        const SizedBox(height: 8),
                        Text(
                          l.t('কাঁচা বাজার, বাসা বদল, জরুরী ঔষুধ, পণ্য আদান প্রদান ও LPG — এক জায়গায়।', 'Fresh market, house shifting, emergency medicine, parcel delivery and LPG, in one place.'),
                          textAlign: TextAlign.center,
                          style: const TextStyle(color: Kf.muted, fontSize: 14, height: 1.6),
                        ),
                        const SizedBox(height: 24),
                        const Center(child: LangToggle()),
                        const SizedBox(height: 14),
                        Row(
                          children: [
                            Expanded(child: PrimaryButton(label: l.t('সাইন আপ', 'Sign up'), icon: LucideIcons.userPlus, onPressed: () => context.go('/signup'))),
                            const SizedBox(width: 10),
                            Expanded(child: SecondaryButton(label: l.t('লগইন', 'Login'), icon: LucideIcons.logIn, onPressed: () => context.go('/login'))),
                          ],
                        ),
                        const SizedBox(height: 28),
                        Row(
                          children: [
                            for (final service in ServiceId.values) ...[
                              if (service.index > 0) const SizedBox(width: 6),
                              Expanded(
                                child: Container(
                                  padding: const EdgeInsets.symmetric(vertical: 12, horizontal: 3),
                                  decoration: BoxDecoration(color: ServiceTone.of(service).soft, borderRadius: BorderRadius.circular(14)),
                                  child: Column(
                                    children: [
                                      Icon(ServiceTone.of(service).icon, size: 20, color: ServiceTone.of(service).color),
                                      const SizedBox(height: 7),
                                      // Five in a row: the short names, shrunk rather than broken.
                                      FittedBox(
                                        fit: BoxFit.scaleDown,
                                        child: Text(
                                          l.text(service.navLabel),
                                          maxLines: 1,
                                          style: TextStyle(fontSize: width < 360 ? 10 : 11, fontWeight: FontWeight.w600, color: ServiceTone.of(service).ink, height: 1.3),
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                              ),
                            ],
                          ],
                        ),
                        const SizedBox(height: 24),
                        const Center(child: DeveloperCredit()),
                      ],
                    ),
                  ),
                ),
              ],
            ),
            if (!keyboardOpen(context)) Positioned(left: 0, right: 0, bottom: 16, child: const Center(child: ContactDock())),
          ],
        ),
      ),
    );
  }
}

/// Login and sign up (the website's AuthScreen). While the Super admin's switch is off (the
/// production default) the mobile number alone signs up and logs in.
class AuthScreen extends ConsumerStatefulWidget {
  const AuthScreen({super.key, required this.signup, this.referralCode = ''});

  final bool signup;

  /// A friend's code carried over from the other of the two screens (the website's ?ref=), so going
  /// to Login and back doesn't lose what was typed.
  final String referralCode;

  @override
  ConsumerState<AuthScreen> createState() => _AuthScreenState();
}

class _AuthScreenState extends ConsumerState<AuthScreen> {
  final _name = TextEditingController();
  final _mobile = TextEditingController();
  final _password = TextEditingController();
  final _address = TextEditingController();
  late final _code = TextEditingController(text: _carried);
  final _mobileFocus = FocusNode();
  bool _showPassword = false;
  bool _busy = false;
  String? _error;

  /// Whose the friend's code in the box is, asked after a pause in typing; null while that isn't known.
  ReferralCheck? _codeCheck;
  Timer? _codeWait;

  /// The code the screen opened with, tidied and no longer than a code with its dashes.
  String get _carried {
    final code = normalizeReferralCode(widget.referralCode);
    return code.length > 12 ? code.substring(0, 12) : code;
  }

  /// The other screen's address, with the code in the box (sign up) or the one carried here (login).
  String _switchPath({required bool codeOn}) {
    final code = widget.signup ? (codeOn ? normalizeReferralCode(_code.text) : '') : _carried;
    return '${widget.signup ? '/login' : '/signup'}${code.isEmpty ? '' : '?ref=${Uri.encodeQueryComponent(code)}'}';
  }

  @override
  void initState() {
    super.initState();
    if (widget.signup) _askWhose(_carried);
    // Checked when the box loses focus, as on the website.
    _mobileFocus.addListener(() {
      // Focus also drops while the screen is being closed.
      if (!mounted) return;
      final value = _mobile.text;
      if (!_mobileFocus.hasFocus && value.trim().isNotEmpty && !mobilePattern.hasMatch(normalizeMobile(value))) {
        setState(() => _error = 'mobile.invalid');
      }
    });
  }

  @override
  void dispose() {
    _name.dispose();
    _mobile.dispose();
    _password.dispose();
    _address.dispose();
    _code.dispose();
    _codeWait?.cancel();
    _mobileFocus.dispose();
    super.dispose();
  }

  void _changed() {
    if (_error != null) setState(() => _error = null);
  }

  void _codeChanged(String value) {
    _changed();
    _askWhose(value);
  }

  /// Says whose code it is, after a pause in typing.
  void _askWhose(String value) {
    _codeWait?.cancel();
    if (_codeCheck != null) setState(() => _codeCheck = null);
    final code = normalizeReferralCode(value);
    if (!isReferralCode(code)) return;
    _codeWait = Timer(const Duration(milliseconds: 350), () async {
      try {
        final check = await ref.read(apiProvider).checkReferral(code);
        if (mounted && normalizeReferralCode(_code.text) == code) setState(() => _codeCheck = check);
      } catch (_) {
        // Only a courtesy: signing up checks the code itself.
      }
    });
  }

  Future<void> _submit({required bool passwordOn, required bool codeOn}) async {
    final password = passwordOn ? _password.text : null;
    final referralCode = codeOn ? _code.text : '';
    // Blank once tidied (only spaces or dashes) is no code.
    final friendCode = normalizeReferralCode(referralCode);
    final check = widget.signup
        ? validateSignup(name: _name.text, mobile: _mobile.text, location: _address.text, password: password, passwordOn: passwordOn, referralCode: referralCode)
        : validateLogin(mobile: _mobile.text, password: password, passwordOn: passwordOn);
    if (check != null) return setState(() => _error = check);
    setState(() {
      _busy = true;
      _error = null;
    });
    final session = ref.read(sessionProvider.notifier);
    try {
      if (widget.signup) {
        await session.signup(
          name: _name.text.trim(),
          mobile: normalizeMobile(_mobile.text),
          location: Place(address: _address.text.trim()),
          password: password,
          referralCode: friendCode.isEmpty ? null : friendCode,
        );
      } else {
        await session.login(mobile: normalizeMobile(_mobile.text), password: password);
      }
      // The router moves on to the home screen.
    } catch (error) {
      if (mounted) setState(() => _error = errorCode(error, formErrorPriority[widget.signup ? 'signup' : 'login']!));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = ref.watch(l10nProvider);
    final catalog = ref.watch(catalogProvider).value;
    final passwordOn = catalog?.passwordOn ?? false;
    final signup = widget.signup;
    final codeOn = signup && (catalog?.referral.enabled ?? false);
    void submit() => _submit(passwordOn: passwordOn, codeOn: codeOn);

    return Scaffold(
      backgroundColor: Kf.surface,
      body: SafeArea(
        child: Stack(
          children: [
            ListView(
              padding: EdgeInsets.fromLTRB(22, 16, 22, 96 + MediaQuery.paddingOf(context).bottom),
              children: [
                Center(
                  child: ConstrainedBox(
                    constraints: const BoxConstraints(maxWidth: 460),
                    child: AutofillGroup(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          const Align(alignment: Alignment.centerLeft, child: KfLogo()),
                          const SizedBox(height: 28),
                          Row(
                            children: [
                              TextButton.icon(
                                onPressed: () => context.go('/welcome'),
                                icon: const Icon(LucideIcons.arrowLeft, size: 15),
                                label: Text(l.t('ফিরে যান', 'Back')),
                              ),
                              const Spacer(),
                              const LangToggle(compact: true),
                            ],
                          ),
                          const SizedBox(height: 10),
                          Semantics(
                            header: true,
                            child: Text(signup ? l.t('সাইন আপ', 'Sign up') : l.t('লগইন', 'Login'), style: const TextStyle(fontSize: 28, fontWeight: FontWeight.w700, color: Kf.navy)),
                          ),
                          const SizedBox(height: 4),
                          Text(
                            signup
                                ? l.t('নতুন অ্যাকাউন্ট খুলুন, সব সেবা এক জায়গায় পান।', 'Create an account to use every service.')
                                : l.t('আপনার মোবাইল নম্বর দিয়ে লগইন করুন।', 'Log in with your mobile number.'),
                            style: const TextStyle(color: Kf.muted, fontSize: 13.5, height: 1.6),
                          ),
                          const SizedBox(height: 22),
                          if (signup) ...[
                            LabeledField(
                              label: l.t('নাম', 'Name'),
                              child: TextField(
                                controller: _name,
                                onChanged: (_) => _changed(),
                                textInputAction: TextInputAction.next,
                                textCapitalization: TextCapitalization.words,
                                autofillHints: const [AutofillHints.name],
                                maxLength: 80,
                                decoration: InputDecoration(hintText: l.t('আপনার নাম', 'Your name'), prefixIcon: const Icon(LucideIcons.userRound, size: 17), counterText: ''),
                              ),
                            ),
                            const SizedBox(height: 14),
                          ],
                          LabeledField(
                            label: l.t('মোবাইল নম্বর', 'Mobile number'),
                            child: TextField(
                              controller: _mobile,
                              focusNode: _mobileFocus,
                              onChanged: (_) => _changed(),
                              keyboardType: TextInputType.phone,
                              textInputAction: passwordOn || signup ? TextInputAction.next : TextInputAction.done,
                              autofillHints: const [AutofillHints.telephoneNumber],
                              maxLength: 16,
                              // Digits (Latin or Bangla), +, spaces and dashes; +880 and the rest are normalised.
                              inputFormatters: [FilteringTextInputFormatter.allow(RegExp(r'[0-9০-৯+\s-]'))],
                              onSubmitted: (_) => passwordOn || signup ? null : submit(),
                              decoration: const InputDecoration(hintText: '01XXXXXXXXX', prefixIcon: Icon(LucideIcons.phone, size: 17), counterText: ''),
                            ),
                          ),
                          if (signup) ...[
                            const SizedBox(height: 14),
                            // Typed, as on the website: no map (owner's choice).
                            LabeledField(
                              label: l.t('লোকেশন', 'Location'),
                              child: TextField(
                                controller: _address,
                                onChanged: (_) => _changed(),
                                maxLength: 300,
                                textInputAction: passwordOn || codeOn ? TextInputAction.next : TextInputAction.done,
                                autofillHints: const [AutofillHints.fullStreetAddress],
                                onSubmitted: (_) => passwordOn || codeOn ? null : submit(),
                                decoration: InputDecoration(
                                  hintText: l.t('যেমন: বাসা ১২, রোড ৫, মিরপুর ১০, ঢাকা', 'e.g. House 12, Road 5, Mirpur 10, Dhaka'),
                                  prefixIcon: const Icon(LucideIcons.house, size: 17),
                                  counterText: '',
                                ),
                              ),
                            ),
                          ],
                          if (passwordOn) ...[
                            const SizedBox(height: 14),
                            LabeledField(
                              label: l.t('পাসওয়ার্ড', 'Password'),
                              child: TextField(
                                controller: _password,
                                onChanged: (_) => _changed(),
                                obscureText: !_showPassword,
                                textInputAction: codeOn ? TextInputAction.next : TextInputAction.done,
                                autofillHints: [signup ? AutofillHints.newPassword : AutofillHints.password],
                                onSubmitted: (_) => codeOn ? null : submit(),
                                decoration: InputDecoration(
                                  hintText: l.t('পাসওয়ার্ড দিন', 'Enter password'),
                                  prefixIcon: const Icon(LucideIcons.lockKeyhole, size: 17),
                                  suffixIcon: IconButton(
                                    tooltip: _showPassword ? l.t('পাসওয়ার্ড লুকান', 'Hide password') : l.t('পাসওয়ার্ড দেখুন', 'Show password'),
                                    icon: Icon(_showPassword ? LucideIcons.eyeOff : LucideIcons.eye, size: 17),
                                    onPressed: () => setState(() => _showPassword = !_showPassword),
                                  ),
                                ),
                              ),
                            ),
                          ],
                          if (codeOn) ...[
                            const SizedBox(height: 14),
                            LabeledField(
                              label: l.t('রেফার কোড (থাকলে)', 'Referral code (if you have one)'),
                              child: TextField(
                                controller: _code,
                                onChanged: _codeChanged,
                                // Room for a pasted link, which the code is read out of.
                                maxLength: 120,
                                autocorrect: false,
                                enableSuggestions: false,
                                textCapitalization: TextCapitalization.characters,
                                textInputAction: TextInputAction.done,
                                onSubmitted: (_) => submit(),
                                decoration: const InputDecoration(hintText: 'K7M2QP', prefixIcon: Icon(LucideIcons.gift, size: 17), counterText: ''),
                              ),
                            ),
                            if (_codeCheck case final check?) ...[
                              const SizedBox(height: 6),
                              Semantics(
                                liveRegion: true,
                                child: Text(
                                  check.valid
                                      ? l.t('✓ ${check.name}-এর আমন্ত্রণ', '✓ Invited by ${check.name}')
                                      : l.t('এই কোডটি কারো নয়। মিলিয়ে দেখুন।', "This code isn't anyone's. Please check it."),
                                  style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600, color: check.valid ? Kf.greenInk : Kf.dangerInk),
                                ),
                              ),
                            ],
                          ],
                          const SizedBox(height: 16),
                          if (_error != null) ...[FormErrorBox(code: _error), const SizedBox(height: 12)],
                          PrimaryButton(
                            label: signup ? l.t('সাইন আপ', 'Sign up') : l.t('লগইন', 'Login'),
                            icon: signup ? LucideIcons.userPlus : LucideIcons.logIn,
                            busy: _busy,
                            onPressed: submit,
                          ),
                          if (signup) ...[
                            const SizedBox(height: 12),
                            Text.rich(
                              TextSpan(
                                style: const TextStyle(fontSize: 12, color: Kf.muted, height: 1.6),
                                children: [
                                  TextSpan(text: l.t('সাইন আপ করে আপনি আমাদের ', 'By signing up you agree to our ')),
                                  WidgetSpan(
                                    alignment: PlaceholderAlignment.baseline,
                                    baseline: TextBaseline.alphabetic,
                                    child: GestureDetector(
                                      onTap: () => openLink(Uri.parse(AppConfig.privacyUrl), inApp: true),
                                      child: Text(l.t('প্রাইভেসি পলিসি', 'Privacy Policy'), style: const TextStyle(fontSize: 12, color: Kf.blue, fontWeight: FontWeight.w600)),
                                    ),
                                  ),
                                  TextSpan(text: l.t(' মেনে নিচ্ছেন।', '.')),
                                ],
                              ),
                              textAlign: TextAlign.center,
                            ),
                          ],
                          const SizedBox(height: 14),
                          Row(
                            mainAxisAlignment: MainAxisAlignment.center,
                            children: [
                              Flexible(
                                child: BrandText(
                                  signup ? l.t('আগে থেকেই অ্যাকাউন্ট আছে?', 'Already have an account?') : l.t('নতুন গ্রাহক?', 'New to ${appName.en}?'),
                                  style: const TextStyle(color: Kf.muted, fontSize: 13),
                                ),
                              ),
                              TextButton(
                                onPressed: () => context.go(_switchPath(codeOn: codeOn)),
                                child: Text(signup ? l.t('লগইন', 'Login') : l.t('সাইন আপ', 'Sign up')),
                              ),
                            ],
                          ),
                          if (catalog != null && catalog.supportPhone.isNotEmpty)
                            Center(
                              child: TextButton.icon(
                                onPressed: () => openLink(Uri(scheme: 'tel', path: catalog.supportPhone)),
                                icon: const Icon(LucideIcons.headset, size: 15),
                                label: Text(
                                  signup ? l.t('সাহায্য দরকার? কল করুন ${catalog.supportPhone}', 'Need help? Call ${catalog.supportPhone}') : l.t('লগইনে সমস্যা? কল করুন ${catalog.supportPhone}', 'Trouble logging in? Call ${catalog.supportPhone}'),
                                  style: const TextStyle(fontSize: 12.5),
                                ),
                              ),
                            ),
                          const SizedBox(height: 10),
                          const Center(child: DeveloperCredit()),
                        ],
                      ),
                    ),
                  ),
                ),
              ],
            ),
            if (!keyboardOpen(context)) Positioned(left: 0, right: 0, bottom: 16, child: const Center(child: ContactDock())),
          ],
        ),
      ),
    );
  }
}
