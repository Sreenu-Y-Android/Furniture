import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../api.dart';
import '../dealer/application.dart';
import '../session.dart';
import '../widgets.dart';

enum _Mode { password, code, register, reset }

const _titles = {
  _Mode.password: 'Sign in',
  _Mode.code: 'Sign in with a code',
  _Mode.register: 'Create your free account',
  _Mode.reset: 'Reset password',
};

/// Password sign-in, or an emailed 6-digit code for sign-in, registration and reset.
class AuthPage extends StatefulWidget {
  const AuthPage({super.key});

  @override
  State<AuthPage> createState() => _AuthPageState();
}

class _AuthPageState extends State<AuthPage> {
  final form = GlobalKey<FormState>();
  final name = TextEditingController(), phone = TextEditingController(), email = TextEditingController();
  final password = TextEditingController(), code = TextEditingController();
  _Mode mode = _Mode.password;
  Map? sent;
  bool asDealer = false; // chosen on the sign-up screen
  bool busy = false;
  int wait = 0;
  Timer? timer;

  @override
  void dispose() {
    timer?.cancel();
    for (final c in [name, phone, email, password, code]) {
      c.dispose();
    }
    super.dispose();
  }

  void change(_Mode next) => setState(() {
        mode = next;
        sent = null;
        code.clear();
      });

  Future<void> run(Future<void> Function() work) async {
    setState(() => busy = true);
    await attempt(context, work);
    if (mounted) setState(() => busy = false);
  }

  Future<void> sendCode() => run(() async {
        final purpose = mode == _Mode.code ? 'login' : mode.name;
        final result = await Api.post('/auth/otp', {'email': email.text.trim(), 'purpose': purpose}) as Map;
        if (!mounted) return;
        setState(() {
          sent = result;
          wait = 60;
          code.clear();
        });
        timer?.cancel();
        timer = Timer.periodic(const Duration(seconds: 1), (t) {
          if (wait <= 1) t.cancel();
          if (mounted) setState(() => wait--);
        });
      });

  Future<void> submit() async {
    if (!form.currentState!.validate()) return;
    if (mode != _Mode.password && sent == null) return sendCode();
    final path = mode == _Mode.password ? 'login' : mode == _Mode.code ? 'login-code' : mode.name;
    await run(() async {
      final result = await Api.post('/auth/$path', {
        'name': name.text.trim(),
        'phone': phone.text.trim(),
        'email': email.text.trim(),
        'password': password.text,
        'code': code.text,
      });
      if (!mounted) return;
      final navigator = Navigator.of(context);
      final toShopForm = mode == _Mode.register && asDealer;
      navigator.popUntil((route) => route.isFirst);
      await session.login(result as Map<String, dynamic>);
      // A new dealer goes straight to the shop form; an admin must still approve it.
      if (toShopForm && session.role == Role.customer) {
        navigator.push(MaterialPageRoute(builder: (_) => const DealerApplicationPage()));
      }
    });
  }

  Widget field(TextEditingController controller, String label,
          {bool secret = false, TextInputType? keyboard, String? Function(String)? check}) =>
      Padding(
        padding: const EdgeInsets.only(bottom: 12),
        child: TextFormField(
          controller: controller,
          obscureText: secret,
          keyboardType: keyboard,
          decoration: InputDecoration(labelText: label, border: const OutlineInputBorder()),
          validator: check == null ? null : (v) => check(v ?? ''),
        ),
      );

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: Text(_titles[mode]!)),
        body: Form(
          key: form,
          child: ListView(padding: const EdgeInsets.all(20), children: [
            const Text('You can browse as a guest. An account is needed to order.'),
            const SizedBox(height: 16),
            if (sent == null) ...[
              if (mode == _Mode.register) ...[
                SegmentedButton<bool>(
                  segments: const [
                    ButtonSegment(value: false, label: Text('Customer'), icon: Icon(Icons.person_outline)),
                    ButtonSegment(value: true, label: Text('Dealer'), icon: Icon(Icons.storefront_outlined)),
                  ],
                  selected: {asDealer},
                  onSelectionChanged: (v) => setState(() => asDealer = v.first),
                ),
                if (asDealer)
                  const Padding(
                    padding: EdgeInsets.only(top: 8),
                    child: Text('Next you will add your shop details. An admin approves dealers before they can sell.'),
                  ),
                const SizedBox(height: 16),
                field(name, 'Full name', check: (v) => v.trim().isEmpty ? 'Enter your name' : null),
                field(phone, 'Mobile number (optional)', keyboard: TextInputType.phone),
              ],
              field(email, 'Email', keyboard: TextInputType.emailAddress, check: (v) => v.contains('@') ? null : 'Enter a valid email'),
              if (mode != _Mode.code)
                field(password, mode == _Mode.reset ? 'New password' : 'Password', secret: true, check: (v) => v.length < 8 ? 'At least 8 characters' : null),
            ] else ...[
              Text(sent!['devCode'] != null
                  ? 'Email is not set up (local mode). Your code is ${sent!['devCode']}.'
                  : 'If the address is right, we emailed a 6-digit code to ${email.text.trim()}.'),
              const SizedBox(height: 12),
              TextFormField(
                controller: code,
                autofocus: true,
                textAlign: TextAlign.center,
                keyboardType: TextInputType.number,
                maxLength: 6,
                inputFormatters: [FilteringTextInputFormatter.digitsOnly],
                style: const TextStyle(fontSize: 24, letterSpacing: 10),
                decoration: const InputDecoration(labelText: '6-digit code', border: OutlineInputBorder()),
                validator: (v) => (v?.length ?? 0) == 6 ? null : 'Enter the 6 digits',
              ),
            ],
            FilledButton(
              onPressed: busy ? null : submit,
              child: Text(sent != null ? 'Verify' : mode == _Mode.password ? 'Sign in' : 'Send code'),
            ),
            if (sent != null) ...[
              TextButton(onPressed: busy || wait > 0 ? null : sendCode, child: Text(wait > 0 ? 'Resend code in ${wait}s' : 'Resend code')),
              TextButton(onPressed: () => setState(() => sent = null), child: const Text('Change email or details')),
            ] else if (mode == _Mode.password) ...[
              TextButton(onPressed: () => change(_Mode.code), child: const Text('Email me a code instead')),
              TextButton(onPressed: () => change(_Mode.reset), child: const Text('Forgot password?')),
              TextButton(onPressed: () => change(_Mode.register), child: const Text('New here? Create an account')),
            ] else
              TextButton(onPressed: () => change(_Mode.password), child: const Text('Back to sign in')),
          ]),
        ),
      );
}
