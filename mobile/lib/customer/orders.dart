import 'package:flutter/material.dart';

import '../api.dart';
import '../session.dart';
import '../shared/auth.dart';
import '../widgets.dart';
import 'cart.dart';

class OrdersPage extends StatelessWidget {
  const OrdersPage({super.key});

  @override
  Widget build(BuildContext context) {
    if (session.user == null) return Empty('Sign in to see your orders', action: 'Sign in', onAction: () => open(context, const AuthPage()));
    return Loader(
      load: () => Api.get('/orders'),
      builder: (context, data, reload) => listOrEmpty(
        data as List,
        'No orders yet',
        (o) => Card(
          child: ListTile(
            title: Text('${o['orderId']} · ${o['dealerName']}'),
            subtitle: Text('${o['status']} · ${(o['items'] as List).map((i) => '${i['qty']} × ${i['name']}').join(', ')}'),
            trailing: Text(inr(o['breakdown']['total']), style: const TextStyle(fontWeight: FontWeight.w700)),
            onTap: () async {
              await open(context, OrderPage(orderId: o['orderId'] as String));
              reload();
            },
          ),
        ),
      ),
    );
  }
}

class OrderPage extends StatelessWidget {
  const OrderPage({super.key, required this.orderId});
  final String orderId;

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: Text(orderId)),
        body: Loader(
          load: () => Api.get('/orders/$orderId'),
          builder: (context, o, reload) {
            Future<void> act(String action, [Map<String, String>? body]) async {
              if (await attempt(context, () => Api.post('/orders/$orderId/$action', body), done: 'Done')) await reload();
            }

            final timeline = o['timeline'] as List;
            final delivered = timeline.where((t) => t['status'] == 'Delivered').firstOrNull;
            final canReturn = o['status'] == 'Delivered' && o['returnRequest']?['status'] == null && delivered != null &&
                DateTime.now().difference(DateTime.parse(delivered['at'] as String)).inDays < 7;
            return ListView(padding: const EdgeInsets.all(12), children: [
              Text('${o['status']}', style: Theme.of(context).textTheme.headlineSmall),
              for (final t in timeline)
                ListTile(
                  dense: true,
                  leading: const Icon(Icons.check_circle, color: green),
                  title: Text('${t['status']}'),
                  subtitle: Text('${DateTime.parse(t['at'] as String).toLocal()}'.substring(0, 16) + (t['note'] != null ? ' · ${t['note']}' : '')),
                ),
              for (final i in o['items'] as List)
                ListTile(leading: Photo(i['image'] as String?, width: 48, height: 48), title: Text('${i['name']}'), subtitle: Text('${i['qty']} × ${inr(i['price'])}')),
              Breakdown(o['breakdown'] as Map),
              if (o['status'] == 'Out for delivery') FilledButton(onPressed: () => act('received'), child: const Text('I have received it')),
              if (o['status'] == 'Placed') OutlinedButton(onPressed: () => act('cancel'), child: const Text('Cancel order')),
              if (canReturn)
                OutlinedButton(
                  onPressed: () async {
                    final reason = await askText(context, 'Why are you returning it?');
                    if (reason != null) await act('return', {'reason': reason});
                  },
                  child: const Text('Request return'),
                ),
              if (o['returnRequest']?['status'] != null) Text('Return: ${o['returnRequest']['status']}'),
            ]);
          },
        ),
      );
}
