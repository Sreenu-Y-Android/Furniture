import 'package:flutter/material.dart';

import '../api.dart';
import '../session.dart';
import '../shared/chat.dart';
import '../shared/profile.dart';
import '../widgets.dart';
import 'orders.dart';
import 'products.dart';

class DealerShell extends StatefulWidget {
  const DealerShell({super.key});

  @override
  State<DealerShell> createState() => _DealerShellState();
}

class _DealerShellState extends State<DealerShell> {
  int tab = 0;

  @override
  Widget build(BuildContext context) {
    const titles = ['Dashboard', 'Orders', 'My products', 'Enquiries', 'Profile'];
    return Scaffold(
      appBar: AppBar(title: Text(tab == 0 ? '${session.user?['dealer']?['name'] ?? titles[0]}' : titles[tab])),
      body: switch (tab) {
        0 => const _Dashboard(),
        1 => const DealerOrders(),
        2 => const DealerProducts(),
        3 => const ThreadList(dealer: true),
        _ => ListenableBuilder(listenable: session, builder: (_, __) => ProfilePage()),
      },
      bottomNavigationBar: NavigationBar(
        selectedIndex: tab,
        onDestinationSelected: (i) => setState(() => tab = i),
        destinations: const [
          NavigationDestination(icon: Icon(Icons.dashboard_outlined), selectedIcon: Icon(Icons.dashboard), label: 'Dashboard'),
          NavigationDestination(icon: Icon(Icons.receipt_long_outlined), selectedIcon: Icon(Icons.receipt_long), label: 'Orders'),
          NavigationDestination(icon: Icon(Icons.chair_outlined), selectedIcon: Icon(Icons.chair), label: 'Products'),
          NavigationDestination(icon: Icon(Icons.chat_bubble_outline), selectedIcon: Icon(Icons.chat_bubble), label: 'Enquiries'),
          NavigationDestination(icon: Icon(Icons.person_outline), selectedIcon: Icon(Icons.person), label: 'Profile'),
        ],
      ),
    );
  }
}

class _Dashboard extends StatelessWidget {
  const _Dashboard();

  @override
  Widget build(BuildContext context) => Loader(
        load: () => Api.get('/dealer/summary'),
        builder: (context, s, reload) {
          Widget stat(String label, String value) => Card(
                child: Padding(
                  padding: const EdgeInsets.all(12),
                  child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
                    Text(value, style: Theme.of(context).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800)),
                    Text(label, textAlign: TextAlign.center),
                  ]),
                ),
              );
          return ListView(padding: const EdgeInsets.all(12), children: [
            GridView.count(crossAxisCount: 2, childAspectRatio: 1.8, shrinkWrap: true, physics: const NeverScrollableScrollPhysics(), children: [
              stat('Sales', inr(s['revenue'])),
              stat('Payout due', inr(s['payoutDue'])),
              stat('Open orders', '${s['open']}'),
              stat('Delivered', '${s['delivered']}'),
              stat('Cancelled', '${s['cancelled']}'),
              stat('Enquiries', '${s['enquiries']}'),
            ]),
            ListTile(
              leading: const Icon(Icons.event_outlined),
              title: const Text('Visit requests'),
              trailing: const Icon(Icons.chevron_right),
              onTap: () => open(context, const DealerVisits()),
            ),
            sectionTitle(context, 'Low stock'),
            if ((s['lowStock'] as List).isEmpty) const Text('Everything is well stocked.'),
            for (final p in s['lowStock'] as List) ListTile(dense: true, title: Text('${p['name']}'), trailing: Text('${p['stock']} left')),
          ]);
        },
      );
}

class DealerVisits extends StatelessWidget {
  const DealerVisits({super.key});

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: const Text('Visit requests')),
        body: Loader(
          load: () => Api.get('/dealer/appointments'),
          builder: (context, data, reload) => listOrEmpty(data as List, 'No visit requests', (v) {
            Future<void> answer(String status) async {
              if (await attempt(context, () => Api.post('/dealer/appointments/${v['_id']}', {'status': status}))) await reload();
            }

            return Card(
              child: ListTile(
                title: Text('${v['name']} · ${v['date']}'),
                subtitle: Text('${v['type']} · ${v['phone']}\n${v['status']}'),
                trailing: v['status'] != 'Requested'
                    ? null
                    : Row(mainAxisSize: MainAxisSize.min, children: [
                        IconButton(tooltip: 'Confirm', onPressed: () => answer('Confirmed'), icon: const Icon(Icons.check, color: green)),
                        IconButton(tooltip: 'Decline', onPressed: () => answer('Declined'), icon: const Icon(Icons.close)),
                      ]),
              ),
            );
          }),
        ),
      );
}
