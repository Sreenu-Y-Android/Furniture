import 'package:flutter/material.dart';

import '../session.dart';
import '../shared/profile.dart';
import 'catalog.dart';
import 'home.dart';
import 'orders.dart';

class CustomerShell extends StatefulWidget {
  const CustomerShell({super.key});

  @override
  State<CustomerShell> createState() => _CustomerShellState();
}

class _CustomerShellState extends State<CustomerShell> {
  int tab = 0;

  @override
  Widget build(BuildContext context) {
    const titles = ['', 'Categories', 'Wishlist', 'My orders', 'Profile'];
    return Scaffold(
      appBar: tab == 0 ? null : AppBar(title: Text(titles[tab]), actions: const [CartButton()]),
      // Deliberately not const: the page must rebuild when the session changes.
      body: SafeArea(
        child: ListenableBuilder(
          listenable: session,
          builder: (_, __) => switch (tab) {
            0 => HomePage(),
            1 => CategoriesPage(),
            2 => WishlistPage(),
            3 => OrdersPage(),
            _ => ProfilePage(),
          },
        ),
      ),
      bottomNavigationBar: NavigationBar(
        selectedIndex: tab,
        onDestinationSelected: (i) => setState(() => tab = i),
        destinations: const [
          NavigationDestination(icon: Icon(Icons.home_outlined), selectedIcon: Icon(Icons.home), label: 'Home'),
          NavigationDestination(icon: Icon(Icons.grid_view_outlined), selectedIcon: Icon(Icons.grid_view_rounded), label: 'Categories'),
          NavigationDestination(icon: Icon(Icons.favorite_outline), selectedIcon: Icon(Icons.favorite), label: 'Wishlist'),
          NavigationDestination(icon: Icon(Icons.inventory_2_outlined), selectedIcon: Icon(Icons.inventory_2), label: 'Orders'),
          NavigationDestination(icon: Icon(Icons.person_outline), selectedIcon: Icon(Icons.person), label: 'Profile'),
        ],
      ),
    );
  }
}
