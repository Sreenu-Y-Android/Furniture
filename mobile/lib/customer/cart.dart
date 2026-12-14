import 'package:flutter/material.dart';

import '../api.dart';
import '../session.dart';
import '../shared/auth.dart';
import '../widgets.dart';
import 'orders.dart';

List<Map<String, Object>> _items() => [for (final e in session.cart.entries) {'productId': e.key, 'qty': e.value}];

/// Totals always come from the server, so prices and GST cannot drift.
class CartPage extends StatelessWidget {
  const CartPage({super.key});

  @override
  Widget build(BuildContext context) => ListenableBuilder(
        listenable: session,
        builder: (context, _) => Scaffold(
          appBar: AppBar(title: const Text('My cart')),
          body: session.cart.isEmpty
              ? const Empty('Your cart is empty')
              : Loader(
                  key: ValueKey(session.cart.toString()),
                  load: () => Api.post('/quote', {'items': _items()}),
                  builder: (context, data, reload) => ListView(padding: const EdgeInsets.all(12), children: [
                    for (final i in data['items'] as List)
                      Card(
                        child: ListTile(
                          leading: Photo(i['image'] as String?, width: 56, height: 56),
                          title: Text('${i['name']}'),
                          subtitle: Text('${inr(i['price'])} · ${i['dealerName']}'),
                          trailing: Row(mainAxisSize: MainAxisSize.min, children: [
                            IconButton(tooltip: 'Less', onPressed: () => session.setQty(i['product'] as String, (i['qty'] as int) - 1), icon: const Icon(Icons.remove_circle_outline)),
                            Text('${i['qty']}'),
                            IconButton(tooltip: 'More', onPressed: () => session.setQty(i['product'] as String, (i['qty'] as int) + 1), icon: const Icon(Icons.add_circle_outline)),
                          ]),
                        ),
                      ),
                    Breakdown(data['breakdown'] as Map),
                    FilledButton(
                      onPressed: () => open(context, session.user == null ? const AuthPage() : const CheckoutPage()),
                      child: Text(session.user == null ? 'Sign in to order' : 'Proceed to checkout'),
                    ),
                    TextButton(onPressed: session.clearCart, child: const Text('Empty the cart')),
                  ]),
                ),
        ),
      );
}

class Breakdown extends StatelessWidget {
  const Breakdown(this.b, {super.key});
  final Map b;

  @override
  Widget build(BuildContext context) {
    Widget row(String label, dynamic value, [bool bold = false]) {
      final style = TextStyle(fontWeight: bold ? FontWeight.w800 : FontWeight.w400, fontSize: bold ? 17 : 14);
      return Padding(
        padding: const EdgeInsets.symmetric(vertical: 3),
        child: Row(children: [Expanded(child: Text(label, style: style)), Text(inr(value), style: style)]),
      );
    }

    return Card(
      margin: const EdgeInsets.symmetric(vertical: 12),
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(children: [
          row('Products', b['products']),
          row('Delivery', b['delivery']),
          row('Installation', b['installation']),
          row('GST (18%)', b['gst']),
          const Divider(),
          row('Total', b['total'], true),
        ]),
      ),
    );
  }
}

class CheckoutPage extends StatefulWidget {
  const CheckoutPage({super.key});

  @override
  State<CheckoutPage> createState() => _CheckoutPageState();
}

class _CheckoutPageState extends State<CheckoutPage> {
  final form = GlobalKey<FormState>();
  late final name = TextEditingController(text: '${session.user?['name'] ?? ''}');
  late final phone = TextEditingController(text: '${session.user?['phone'] ?? ''}');
  late final city = TextEditingController(text: session.city.name);
  late String state = session.city.state;
  final line = TextEditingController(), pincode = TextEditingController();
  DateTime? date;
  bool busy = false;

  Widget field(TextEditingController c, String label, {TextInputType? keyboard, RegExp? pattern}) => Padding(
        padding: const EdgeInsets.only(bottom: 12),
        child: TextFormField(
          controller: c,
          keyboardType: keyboard,
          decoration: InputDecoration(labelText: label, border: const OutlineInputBorder()),
          validator: (v) => (v ?? '').trim().isEmpty || (pattern != null && !pattern.hasMatch(v!.trim())) ? 'Check $label' : null,
        ),
      );

  Future<void> place() async {
    if (!form.currentState!.validate()) return;
    setState(() => busy = true);
    final ok = await attempt(context, () async {
      await Api.post('/orders', {
        'items': _items(),
        'address': {'name': name.text, 'phone': phone.text.trim(), 'line': line.text, 'city': city.text, 'state': state, 'pincode': pincode.text.trim()},
        if (date != null) 'preferredDate': date!.toIso8601String().substring(0, 10),
      });
    }, done: 'Order placed');
    if (!mounted) return;
    setState(() => busy = false);
    if (ok) {
      session.clearCart();
      Navigator.of(context).popUntil((r) => r.isFirst);
      open(context, Scaffold(appBar: AppBar(title: const Text('My orders')), body: const OrdersPage()));
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: const Text('Checkout')),
        body: Form(
          key: form,
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(16),
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              field(name, 'Full name'),
              field(phone, '10-digit mobile', keyboard: TextInputType.phone, pattern: RegExp(r'^[6-9]\d{9}$')),
              field(line, 'House, street, area'),
              field(city, 'City'),
              DropdownButtonFormField<String>(
                value: state,
                decoration: const InputDecoration(labelText: 'State', border: OutlineInputBorder()),
                items: [for (final s in ['Telangana', 'Andhra Pradesh']) DropdownMenuItem(value: s, child: Text(s))],
                onChanged: (v) => state = v!,
              ),
              const SizedBox(height: 12),
              field(pincode, 'PIN code', keyboard: TextInputType.number, pattern: RegExp(r'^5\d{5}$')),
              OutlinedButton.icon(
                icon: const Icon(Icons.event),
                label: Text(date == null ? 'Preferred delivery date (optional)' : 'Deliver on ${date!.toIso8601String().substring(0, 10)}'),
                onPressed: () async {
                  final tomorrow = DateTime.now().add(const Duration(days: 1));
                  final picked = await showDatePicker(context: context, firstDate: tomorrow, lastDate: tomorrow.add(const Duration(days: 60)));
                  if (picked != null) setState(() => date = picked);
                },
              ),
              const ListTile(contentPadding: EdgeInsets.zero, leading: Icon(Icons.payments_outlined), title: Text('Cash on delivery')),
              FilledButton(onPressed: busy ? null : place, child: const Text('Place order')),
            ]),
          ),
        ),
      );
}
