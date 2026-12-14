import 'package:flutter/material.dart';

import '../api.dart';
import '../session.dart';
import '../shared/auth.dart';
import '../shared/profile.dart';
import '../widgets.dart';
import 'catalog.dart';

const _slides = [
  ('Home Makeover Deals', '40%', 'on Selected Furniture', <String, String>{'offers': '1'}),
  ('Sofa Season', '30%', 'on Fabric Sofas', <String, String>{'category': 'sofas'}),
  ('Sleep Better', '25%', 'on Queen Size Beds', <String, String>{'category': 'beds'}),
  ('Dine Together', '20%', 'on Dining Sets', <String, String>{'category': 'dining'}),
];

class HomePage extends StatelessWidget {
  const HomePage({super.key});

  void browse(BuildContext context, String title, [Map<String, String> filters = const {}]) =>
      open(context, ListingPage(title: title, filters: filters));

  @override
  Widget build(BuildContext context) => Loader(
        key: ValueKey(session.city.name),
        load: () => Api.get('/home?lat=${session.city.lat}&lng=${session.city.lng}'),
        builder: (context, data, reload) => ListView(children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(14, 8, 4, 0),
            child: Row(children: [
              const Icon(Icons.chair, size: 40, color: green),
              const SizedBox(width: 8),
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text.rich(const TextSpan(children: [TextSpan(text: 'Furniture'), TextSpan(text: 'Hub', style: TextStyle(color: green))]),
                      style: Theme.of(context).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800)),
                  const Text('Local Furniture Marketplace', style: TextStyle(fontSize: 11)),
                ]),
              ),
              IconButton(
                tooltip: 'Notifications',
                icon: const Icon(Icons.notifications_outlined, color: green),
                onPressed: () => open(context, session.user == null ? const AuthPage() : const NotificationsPage()),
              ),
              const CartButton(),
            ]),
          ),
          Align(
            alignment: Alignment.centerLeft,
            child: PopupMenuButton<City>(
              onSelected: session.setCity,
              itemBuilder: (_) => [for (final c in cities) PopupMenuItem(value: c, child: Text('${c.name}, ${c.state}'))],
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 6),
                child: Row(mainAxisSize: MainAxisSize.min, children: [
                  const Icon(Icons.location_on, size: 18, color: green),
                  Text(' ${session.city.name}, ${session.city.state}', style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 13)),
                  const Icon(Icons.keyboard_arrow_down, size: 18),
                ]),
              ),
            ),
          ),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 14),
            child: SearchBar(
              leading: const Icon(Icons.search),
              hintText: 'Search for sofas, beds, dining sets...',
              elevation: const WidgetStatePropertyAll(1),
              textInputAction: TextInputAction.search,
              onSubmitted: (q) => browse(context, 'Search', {'q': q.trim()}),
            ),
          ),
          const SizedBox(height: 12),
          const _Banner(),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
            child: Row(children: [
              _Pill(Icons.local_shipping_outlined, 'Local Dealers Near You', () => open(context, const StoresPage())),
              const SizedBox(width: 8),
              _Pill(Icons.verified_user_outlined, 'Verified Stores', () => open(context, const StoresPage())),
              const SizedBox(width: 8),
              _Pill(Icons.percent, 'Best Deals & Offers', () => browse(context, 'Offers', {'offers': '1'})),
            ]),
          ),
          sectionTitle(context, 'Shop by Category'),
          SizedBox(
            height: 92,
            child: ListView(scrollDirection: Axis.horizontal, padding: const EdgeInsets.symmetric(horizontal: 8), children: [
              for (final c in data['categories'] as List)
                InkWell(
                  onTap: () => browse(context, '${c['name']}', {'category': '${c['slug']}'}),
                  child: SizedBox(
                    width: 72,
                    child: Column(children: [
                      Photo(c['image'] as String?, width: 56, height: 56, radius: 28),
                      const SizedBox(height: 4),
                      Text('${c['name']}', textAlign: TextAlign.center, maxLines: 2, style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w600)),
                    ]),
                  ),
                ),
            ]),
          ),
          sectionTitle(context, 'Nearby Furniture Stores', link: 'View All', onTap: () => open(context, const StoresPage())),
          if ((data['stores'] as List).isEmpty)
            const Padding(padding: EdgeInsets.symmetric(horizontal: 14), child: Text('No verified stores within 50 km yet. Try another city.'))
          else
            for (final s in data['stores'] as List) Padding(padding: const EdgeInsets.symmetric(horizontal: 8), child: StoreTile(s as Map)),
          sectionTitle(context, 'Popular Products', link: 'View All', onTap: () => browse(context, 'All furniture')),
          ProductRow(data['popular'] as List),
          sectionTitle(context, 'Recommended For You'),
          ProductRow(data['recommended'] as List),
          const SizedBox(height: 16),
        ]),
      );
}

class _Banner extends StatefulWidget {
  const _Banner();

  @override
  State<_Banner> createState() => _BannerState();
}

class _BannerState extends State<_Banner> {
  int active = 0;

  @override
  Widget build(BuildContext context) => Column(children: [
        SizedBox(
          height: 140,
          child: PageView(onPageChanged: (i) => setState(() => active = i), children: [
            for (final (title, big, line, filters) in _slides)
              GestureDetector(
                onTap: () => open(context, ListingPage(title: title, filters: filters)),
                child: Container(
                  margin: const EdgeInsets.symmetric(horizontal: 14),
                  clipBehavior: Clip.antiAlias,
                  decoration: BoxDecoration(color: const Color(0xFFF6EDDC), borderRadius: BorderRadius.circular(14)),
                  child: Stack(children: [
                    const Positioned(right: 0, top: 0, bottom: 0, width: 200, child: Photo('/img/banner.jpg', radius: 0)),
                    Positioned.fill(
                      child: DecoratedBox(
                        decoration: const BoxDecoration(gradient: LinearGradient(colors: [Color(0xFFF6EDDC), Color(0xFFF6EDDC), Color(0x00F6EDDC)], stops: [0, .42, .62])),
                        child: Padding(
                          padding: const EdgeInsets.fromLTRB(16, 12, 0, 8),
                          child: DefaultTextStyle(
                            style: const TextStyle(color: Color(0xFF143D1B), fontSize: 12),
                            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                              SizedBox(width: 170, child: Text(title, maxLines: 2, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800, height: 1.1))),
                              Text('Up to $big Off', style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w700)),
                              Text(line),
                              const Spacer(),
                              Container(
                                padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 4),
                                decoration: BoxDecoration(color: green, borderRadius: BorderRadius.circular(14)),
                                child: const Text('Shop Now ›', style: TextStyle(color: Colors.white, fontWeight: FontWeight.w600)),
                              ),
                            ]),
                          ),
                        ),
                      ),
                    ),
                  ]),
                ),
              ),
          ]),
        ),
        const SizedBox(height: 6),
        Row(mainAxisAlignment: MainAxisAlignment.center, children: [
          for (var i = 0; i < _slides.length; i++)
            Container(width: 7, height: 7, margin: const EdgeInsets.all(3), decoration: BoxDecoration(shape: BoxShape.circle, color: i == active ? green : Colors.grey.shade400)),
        ]),
      ]);
}

class _Pill extends StatelessWidget {
  const _Pill(this.icon, this.label, this.onTap);
  final IconData icon;
  final String label;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => Expanded(
        child: Material(
          color: Theme.of(context).colorScheme.surfaceContainerHighest.withValues(alpha: .5),
          borderRadius: BorderRadius.circular(20),
          child: InkWell(
            borderRadius: BorderRadius.circular(20),
            onTap: onTap,
            child: SizedBox(
              height: 44,
              child: Row(mainAxisAlignment: MainAxisAlignment.center, children: [
                Icon(icon, size: 20, color: green),
                const SizedBox(width: 4),
                Flexible(child: Text(label, style: const TextStyle(fontSize: 10, fontWeight: FontWeight.w600))),
              ]),
            ),
          ),
        ),
      );
}
