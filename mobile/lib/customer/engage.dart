import 'package:flutter/material.dart';

import '../api.dart';
import '../session.dart';
import '../widgets.dart';

class BookVisitPage extends StatefulWidget {
  const BookVisitPage({super.key, required this.dealerId});
  final String dealerId;

  @override
  State<BookVisitPage> createState() => _BookVisitPageState();
}

class _BookVisitPageState extends State<BookVisitPage> {
  late final phone = TextEditingController(text: '${session.user?['phone'] ?? ''}');
  final address = TextEditingController();
  String type = 'showroom';
  DateTime date = DateTime.now().add(const Duration(days: 1));

  Future<void> send() async {
    final ok = await attempt(context, () => Api.post('/appointments', {
          'dealerId': widget.dealerId,
          'type': type,
          'phone': phone.text.trim(),
          'address': address.text,
          'date': date.toIso8601String().substring(0, 10),
        }), done: 'Visit requested');
    if (ok && mounted) Navigator.pop(context);
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: const Text('Book a visit')),
        body: ListView(padding: const EdgeInsets.all(16), children: [
          SegmentedButton<String>(
            segments: const [ButtonSegment(value: 'showroom', label: Text('Showroom visit')), ButtonSegment(value: 'measurement', label: Text('Measurement at home'))],
            selected: {type},
            onSelectionChanged: (v) => setState(() => type = v.first),
          ),
          const SizedBox(height: 12),
          TextField(controller: phone, keyboardType: TextInputType.phone, decoration: const InputDecoration(labelText: '10-digit mobile', border: OutlineInputBorder())),
          if (type == 'measurement') ...[
            const SizedBox(height: 12),
            TextField(controller: address, decoration: const InputDecoration(labelText: 'Address to measure', border: OutlineInputBorder())),
          ],
          const SizedBox(height: 12),
          OutlinedButton.icon(
            icon: const Icon(Icons.event),
            label: Text(date.toIso8601String().substring(0, 10)),
            onPressed: () async {
              final tomorrow = DateTime.now().add(const Duration(days: 1));
              final picked = await showDatePicker(context: context, initialDate: date, firstDate: tomorrow, lastDate: tomorrow.add(const Duration(days: 60)));
              if (picked != null) setState(() => date = picked);
            },
          ),
          FilledButton(onPressed: send, child: const Text('Request visit')),
        ]),
      );
}

class VisitsPage extends StatelessWidget {
  const VisitsPage({super.key});

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: const Text('My visits')),
        body: Loader(
          load: () => Api.get('/appointments'),
          builder: (context, data, reload) => listOrEmpty(
            data as List,
            'No visits booked',
            (v) => ListTile(
              title: Text('${v['dealer']?['name']} · ${v['date']}'),
              subtitle: Text('${v['type']} · ${v['status']}'),
              trailing: v['status'] == 'Requested' || v['status'] == 'Confirmed'
                  ? TextButton(
                      onPressed: () async {
                        if (await attempt(context, () => Api.post('/appointments/${v['_id']}/cancel'))) await reload();
                      },
                      child: const Text('Cancel'),
                    )
                  : null,
            ),
          ),
        ),
      );
}
