import 'package:flutter/material.dart';

import 'customer/shell.dart';
import 'dealer/shell.dart';
import 'session.dart';
import 'widgets.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await session.load();
  runApp(const FurnitureHubApp());
}

class FurnitureHubApp extends StatelessWidget {
  const FurnitureHubApp({super.key});

  ThemeData theme(Brightness brightness) => ThemeData(
        colorScheme: ColorScheme.fromSeed(seedColor: green, brightness: brightness, primary: brightness == Brightness.light ? green : null),
        scaffoldBackgroundColor: brightness == Brightness.light ? Colors.white : null,
        useMaterial3: true,
      );

  @override
  Widget build(BuildContext context) => ListenableBuilder(
        listenable: session,
        builder: (context, _) => MaterialApp(
          // A new key on role change drops any screens left open from the previous account.
          key: ValueKey(session.role == Role.guest ? Role.customer : session.role),
          title: 'FurnitureHub',
          debugShowCheckedModeBanner: false,
          theme: theme(Brightness.light),
          darkTheme: theme(Brightness.dark),
          themeMode: session.dark ? ThemeMode.dark : ThemeMode.light,
          home: switch (session.role) {
            Role.dealer => const DealerShell(),
            Role.admin => const AdminNotice(),
            _ => const CustomerShell(),
          },
        ),
      );
}

class AdminNotice extends StatelessWidget {
  const AdminNotice({super.key});

  @override
  Widget build(BuildContext context) => Scaffold(
        body: Empty('Admin accounts work on the website.\nThis app is for customers and dealers.', action: 'Sign out', onAction: session.logout),
      );
}
