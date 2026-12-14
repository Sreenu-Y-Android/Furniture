import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';

import '../api.dart';
import '../widgets.dart';

class DealerOrders extends StatelessWidget {
  const DealerOrders({super.key});

  @override
  Widget build(BuildContext context) => Loader(
        load: () => Api.get('/dealer/orders'),
        builder: (context, data, reload) => listOrEmpty(data as List, 'No orders yet', (o) {
          final id = o['orderId'];
          final status = o['status'];
          final a = o['address'] as Map;
          Future<void> send(String path, Map<String, Object> body) async {
            if (await attempt(context, () => Api.post('/dealer/orders/$id/$path', body), done: 'Saved')) await reload();
          }

          // Delivery needs a photo as proof.
          Future<void> delivered() async {
            final photo = await ImagePicker().pickImage(source: ImageSource.camera, maxWidth: 1200, imageQuality: 80);
            if (photo == null || !context.mounted) return;
            await attempt(context, () async {
              final url = await Api.upload(await photo.readAsBytes());
              await Api.post('/dealer/orders/$id/status', {'status': 'Delivered', 'proofImage': url});
              await reload();
            }, done: 'Marked delivered');
          }

          return Card(
            child: Padding(
              padding: const EdgeInsets.all(12),
              child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                Text('$id · $status', style: Theme.of(context).textTheme.titleMedium),
                for (final i in o['items'] as List) Text('${i['qty']} × ${i['name']}'),
                Text('${a['name']}, ${a['phone']}\n${a['line']}, ${a['city']} ${a['pincode']}'),
                Text('Total ${inr(o['breakdown']['total'])}', style: const TextStyle(fontWeight: FontWeight.w700)),
                Wrap(spacing: 8, children: [
                  if (status == 'Placed') FilledButton(onPressed: () => send('status', {'status': 'Confirmed'}), child: const Text('Confirm')),
                  if (status == 'Confirmed') FilledButton(onPressed: () => send('status', {'status': 'Out for delivery'}), child: const Text('Out for delivery')),
                  if (status == 'Out for delivery') FilledButton(onPressed: delivered, child: const Text('Delivered (take photo)')),
                  if (status == 'Placed' || status == 'Confirmed')
                    TextButton(
                      onPressed: () async {
                        final reason = await askText(context, 'Reason for cancelling');
                        if (reason != null) await send('status', {'status': 'Cancelled', 'note': reason});
                      },
                      child: const Text('Cancel'),
                    ),
                  if (o['returnRequest']?['status'] == 'Requested') ...[
                    Text('Return requested: ${o['returnRequest']['reason']}'),
                    FilledButton.tonal(onPressed: () => send('return', {'approve': true}), child: const Text('Approve return')),
                    TextButton(onPressed: () => send('return', {'approve': false}), child: const Text('Reject')),
                  ],
                ]),
              ]),
            ),
          );
        }),
      );
}
