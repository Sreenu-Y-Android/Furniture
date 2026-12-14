import 'package:flutter/material.dart';

import '../api.dart';
import '../customer/engage.dart';
import '../dealer/application.dart';
import '../session.dart';
import '../widgets.dart';
import 'auth.dart';
import 'chat.dart';

class ProfilePage extends StatelessWidget {
  const ProfilePage({super.key});

  @override
  Widget build(BuildContext context) {
    final user = session.user;
    Widget link(IconData icon, String title, Widget page) => ListTile(
          leading: Icon(icon),
          title: Text(title),
          trailing: const Icon(Icons.chevron_right),
          onTap: () => open(context, page),
        );
    return ListView(children: [
      if (user == null)
        Empty('Sign in to order, chat with dealers and track deliveries', action: 'Sign in', onAction: () => open(context, const AuthPage()))
      else
        ListTile(
          contentPadding: const EdgeInsets.all(16),
          leading: CircleAvatar(child: Text('${user['name']}'.characters.first.toUpperCase())),
          title: Text('${user['name']}'),
          subtitle: Text('${user['email']}'),
        ),
      if (user != null) link(Icons.notifications_outlined, 'Notifications', const NotificationsPage()),
      if (session.role == Role.customer) ...[
        link(Icons.chat_bubble_outline, 'Messages', Scaffold(appBar: AppBar(title: const Text('Messages')), body: const ThreadList(dealer: false))),
        link(Icons.event_outlined, 'My visits', const VisitsPage()),
      ],
      if (session.role != Role.dealer)
        ListTile(
          leading: const Icon(Icons.storefront_outlined),
          title: const Text('Sell on FurnitureHub'),
          subtitle: Text(user?['dealer'] == null ? 'Register your shop as a dealer' : 'Application ${user!['dealer']['status']}'),
          trailing: const Icon(Icons.chevron_right),
          onTap: () => open(context, user == null ? const AuthPage() : const DealerApplicationPage()),
        ),
      SwitchListTile(secondary: const Icon(Icons.dark_mode_outlined), title: const Text('Dark mode'), value: session.dark, onChanged: session.setDark),
      if (user != null) ListTile(leading: const Icon(Icons.logout), title: const Text('Sign out'), onTap: session.logout),
    ]);
  }
}

class NotificationsPage extends StatelessWidget {
  const NotificationsPage({super.key});

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: const Text('Notifications')),
        body: Loader(
          load: () async {
            final list = await Api.get('/notifications');
            Api.post('/notifications/read').catchError((_) => null);
            return list;
          },
          builder: (context, data, reload) => listOrEmpty(
            data as List,
            'Nothing new',
            (n) => ListTile(
              leading: Icon(n['read'] == true ? Icons.notifications_none : Icons.notifications_active, color: green),
              title: Text('${n['title']}'),
              subtitle: Text('${n['body'] ?? ''}'),
            ),
          ),
        ),
      );
}
