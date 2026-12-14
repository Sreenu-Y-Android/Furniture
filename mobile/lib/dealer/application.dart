import 'package:flutter/material.dart';

import '../api.dart';
import '../session.dart';
import '../widgets.dart';

/// Shop details sent for approval. The same rules as the website, checked by the server.
class DealerApplicationPage extends StatelessWidget {
  const DealerApplicationPage({super.key});

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: const Text('Sell on FurnitureHub')),
        body: Loader(
          load: () async {
            final data = await Api.get('/dealer/application');
            await session.refresh(); // picks up an approval, which switches to the dealer screens
            return data;
          },
          builder: (context, data, reload) {
            final dealer = data['dealer'] as Map?;
            if (dealer == null || dealer['status'] == 'rejected') return _Form(previous: dealer, onDone: reload);
            final suspended = dealer['status'] == 'suspended';
            return ListView(children: [
              Empty(suspended
                  ? 'Account suspended\n${dealer['statusNote'] ?? ''}'
                  : 'Application received\nWe will verify your documents and visit your showroom. You will be notified.'),
            ]);
          },
        ),
      );
}

const _fields = {
  'name': 'Showroom name',
  'address': 'Street and area',
  'phone': 'Showroom mobile number',
  'description': 'About your showroom (optional)',
  'gstin': 'GSTIN',
  'pan': 'PAN',
  'bankHolder': 'Bank account holder',
  'accountNumber': 'Bank account number',
  'ifsc': 'IFSC code',
};

class _Form extends StatefulWidget {
  const _Form({required this.previous, required this.onDone});
  final Map? previous;
  final Future<void> Function() onDone;

  @override
  State<_Form> createState() => _FormState();
}

class _FormState extends State<_Form> {
  final inputs = {for (final k in _fields.keys) k: TextEditingController()};
  late final lat = TextEditingController(text: '${session.city.lat}');
  late final lng = TextEditingController(text: '${session.city.lng}');
  late City city = session.city;
  late String state = session.city.state;
  bool busy = false;

  @override
  void initState() {
    super.initState();
    inputs['phone']!.text = '${session.user?['phone'] ?? ''}';
  }

  Future<void> submit() async {
    setState(() => busy = true);
    final ok = await attempt(context, () => Api.post('/dealer/application', {
          for (final e in inputs.entries) e.key: e.value.text.trim(),
          'city': city.name,
          'state': state,
          'lat': lat.text.trim(),
          'lng': lng.text.trim(),
        }), done: 'Application sent');
    if (!mounted) return;
    setState(() => busy = false);
    if (ok) await widget.onDone();
  }

  Widget field(TextEditingController c, String label, {TextInputType? keyboard}) => Padding(
        padding: const EdgeInsets.only(bottom: 12),
        child: TextField(controller: c, keyboardType: keyboard, decoration: InputDecoration(labelText: label, border: const OutlineInputBorder())),
      );

  // Not a lazy list, so what was typed at the top survives scrolling to the bottom.
  @override
  Widget build(BuildContext context) => SingleChildScrollView(
        padding: const EdgeInsets.all(16),
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          const Text('No monthly fee. We charge a commission on successful orders. Our team visits your showroom before approval.'),
          if (widget.previous != null) Text('Previous application rejected: ${widget.previous!['statusNote'] ?? ''}', style: const TextStyle(color: Colors.red)),
          const SizedBox(height: 16),
          field(inputs['name']!, _fields['name']!),
          field(inputs['address']!, _fields['address']!),
          DropdownButtonFormField<City>(
            value: city,
            decoration: const InputDecoration(labelText: 'City', border: OutlineInputBorder()),
            items: [for (final c in cities) DropdownMenuItem(value: c, child: Text(c.name))],
            onChanged: (c) => setState(() {
              city = c!;
              state = c.state;
              lat.text = '${c.lat}';
              lng.text = '${c.lng}';
            }),
          ),
          const SizedBox(height: 12),
          Text('State: $state'),
          const SizedBox(height: 12),
          Row(children: [
            Expanded(child: field(lat, 'Latitude', keyboard: TextInputType.number)),
            const SizedBox(width: 10),
            Expanded(child: field(lng, 'Longitude', keyboard: TextInputType.number)),
          ]),
          const Text('These start at the city centre. Enter your showroom\'s own position if you know it.', style: TextStyle(fontSize: 12)),
          const SizedBox(height: 12),
          field(inputs['phone']!, _fields['phone']!, keyboard: TextInputType.phone),
          field(inputs['description']!, _fields['description']!),
          Text('Business verification', style: Theme.of(context).textTheme.titleMedium),
          const SizedBox(height: 12),
          for (final k in ['gstin', 'pan', 'bankHolder', 'accountNumber', 'ifsc'])
            field(inputs[k]!, _fields[k]!, keyboard: k == 'accountNumber' ? TextInputType.number : null),
          const Text('Only the last 4 digits of your account number are stored.', style: TextStyle(fontSize: 12)),
          const SizedBox(height: 12),
          FilledButton(onPressed: busy ? null : submit, child: const Text('Submit application')),
        ]),
      );
}
