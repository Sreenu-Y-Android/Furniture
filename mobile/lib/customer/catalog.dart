import 'package:flutter/material.dart';

import '../api.dart';
import '../session.dart';
import '../shared/auth.dart';
import '../shared/chat.dart';
import '../widgets.dart';
import 'cart.dart';
import 'engage.dart';

class CartButton extends StatelessWidget {
  const CartButton({super.key});

  @override
  Widget build(BuildContext context) => ListenableBuilder(
        listenable: session,
        builder: (context, _) => IconButton(
          tooltip: 'Cart',
          onPressed: () => open(context, const CartPage()),
          icon: Badge.count(count: session.cartCount, isLabelVisible: session.cartCount > 0, child: const Icon(Icons.shopping_cart_outlined, color: green)),
        ),
      );
}

class ProductGrid extends StatelessWidget {
  const ProductGrid(this.products, {super.key, this.shrink = false});
  final List products;
  final bool shrink;

  @override
  Widget build(BuildContext context) => GridView.builder(
        shrinkWrap: shrink,
        physics: shrink ? const NeverScrollableScrollPhysics() : const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.symmetric(horizontal: 14),
        gridDelegate: const SliverGridDelegateWithMaxCrossAxisExtent(maxCrossAxisExtent: 220, childAspectRatio: .72, crossAxisSpacing: 10, mainAxisSpacing: 10),
        itemCount: products.length,
        itemBuilder: (context, i) => ProductCard(products[i] as Map),
      );
}

/// One sideways-scrolling row of products, used on the home screen.
class ProductRow extends StatelessWidget {
  const ProductRow(this.products, {super.key});
  final List products;

  @override
  Widget build(BuildContext context) => SizedBox(
        height: 205,
        child: ListView(scrollDirection: Axis.horizontal, padding: const EdgeInsets.symmetric(horizontal: 10), children: [
          for (final p in products) SizedBox(width: 142, child: ProductCard(p as Map)),
        ]),
      );
}

class ProductCard extends StatelessWidget {
  const ProductCard(this.p, {super.key});
  final Map p;

  @override
  Widget build(BuildContext context) => ListenableBuilder(
        listenable: session,
        builder: (context, _) {
          final id = p['_id'] as String;
          final images = p['images'] as List? ?? [];
          final wished = session.wishlist.contains(id);
          return Card(
            clipBehavior: Clip.antiAlias,
            child: InkWell(
              onTap: () => open(context, ProductPage(id: id)),
              child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                Expanded(
                  child: Stack(fit: StackFit.expand, children: [
                    ColoredBox(color: Colors.white, child: Photo(images.isEmpty ? null : images.first as String, radius: 0, fit: BoxFit.contain)),
                    Positioned(
                      right: 0,
                      top: 0,
                      child: IconButton(
                        tooltip: 'Wishlist',
                        onPressed: () => session.toggleWish(id),
                        icon: Icon(wished ? Icons.favorite : Icons.favorite_border, color: wished ? Colors.red : Colors.black54),
                      ),
                    ),
                  ]),
                ),
                Padding(
                  padding: const EdgeInsets.all(8),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text('${p['name']}', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w600)),
                    Text(inr(p['price']), style: const TextStyle(fontWeight: FontWeight.w800)),
                    Text('★ ${p['rating']} (${p['ratingCount']})${p['stock'] == 0 ? ' · Out of stock' : ''}', maxLines: 1, style: const TextStyle(fontSize: 11)),
                  ]),
                ),
              ]),
            ),
          );
        },
      );
}

class CategoriesPage extends StatelessWidget {
  const CategoriesPage({super.key});

  @override
  Widget build(BuildContext context) => Loader(
        load: () => Api.get('/categories'),
        builder: (context, data, reload) => listOrEmpty(
          data as List,
          'No categories yet',
          (c) => ListTile(
            leading: Photo(c['image'] as String?, width: 56, height: 56, radius: 28),
            title: Text('${c['name']}'),
            trailing: const Icon(Icons.chevron_right),
            onTap: () => open(context, ListingPage(title: '${c['name']}', filters: {'category': '${c['slug']}'})),
          ),
        ),
      );
}

class ListingPage extends StatefulWidget {
  const ListingPage({super.key, required this.title, this.filters = const {}});
  final String title;
  final Map<String, String> filters;

  @override
  State<ListingPage> createState() => _ListingPageState();
}

class _ListingPageState extends State<ListingPage> {
  String sort = 'popular';

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: Text(widget.title), actions: [
          PopupMenuButton<String>(
            icon: const Icon(Icons.sort),
            initialValue: sort,
            onSelected: (v) => setState(() => sort = v),
            itemBuilder: (_) => const [
              PopupMenuItem(value: 'popular', child: Text('Popular')),
              PopupMenuItem(value: 'new', child: Text('Newest')),
              PopupMenuItem(value: 'price-asc', child: Text('Price: low to high')),
              PopupMenuItem(value: 'price-desc', child: Text('Price: high to low')),
              PopupMenuItem(value: 'rating', child: Text('Rating')),
            ],
          ),
          const CartButton(),
        ]),
        body: Loader(
          key: ValueKey(sort),
          load: () => Api.get('/products?${Uri(queryParameters: {...widget.filters, 'sort': sort}).query}'),
          builder: (context, data, reload) => (data as List).isEmpty ? listOrEmpty(data, 'Nothing matched', (_) => const SizedBox()) : ProductGrid(data),
        ),
      );
}

class WishlistPage extends StatelessWidget {
  const WishlistPage({super.key});

  @override
  Widget build(BuildContext context) {
    if (session.wishlist.isEmpty) return const Empty('Nothing saved yet');
    final ids = session.wishlist.join(',');
    return Loader(key: ValueKey(ids), load: () => Api.get('/products?ids=$ids'), builder: (context, data, reload) => ProductGrid(data as List));
  }
}

class StoreTile extends StatelessWidget {
  const StoreTile(this.store, {super.key});
  final Map store;

  @override
  Widget build(BuildContext context) => ListTile(
        leading: Photo(store['banner'] as String?, width: 72, height: 56),
        title: Text('${store['name']}', style: const TextStyle(fontWeight: FontWeight.w700)),
        subtitle: Text('★ ${store['rating']} · ${store['city']}${store['distance'] != null ? ' · ${store['distance']} km' : ''}'),
        onTap: () => open(context, StorePage(id: store['_id'] as String)),
      );
}

class StoresPage extends StatelessWidget {
  const StoresPage({super.key});

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: const Text('Furniture stores')),
        body: Loader(
          load: () => Api.get('/dealers?lat=${session.city.lat}&lng=${session.city.lng}'),
          builder: (context, data, reload) => listOrEmpty(data as List, 'No stores near you yet', (s) => StoreTile(s as Map)),
        ),
      );
}

class StorePage extends StatelessWidget {
  const StorePage({super.key, required this.id});
  final String id;

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: const Text('Store'), actions: const [CartButton()]),
        body: Loader(
          load: () => Api.get('/dealers/$id?lat=${session.city.lat}&lng=${session.city.lng}'),
          builder: (context, data, reload) {
            final d = data['dealer'] as Map;
            return ListView(children: [
              Photo(d['banner'] as String?, height: 160, radius: 0),
              ListTile(
                title: Text('${d['name']}', style: Theme.of(context).textTheme.titleLarge),
                subtitle: Text('${d['address']}\n${d['isOpen'] == true ? 'Open now' : 'Closed now'} · ${d['opensAt']}–${d['closesAt']}'),
              ),
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 14),
                child: OutlinedButton.icon(
                  icon: const Icon(Icons.event_outlined),
                  label: const Text('Book a visit'),
                  onPressed: () => open(context, session.user == null ? const AuthPage() : BookVisitPage(dealerId: id)),
                ),
              ),
              sectionTitle(context, 'Furniture from this store'),
              ProductGrid(data['products'] as List, shrink: true),
            ]);
          },
        ),
      );
}

class ProductPage extends StatelessWidget {
  const ProductPage({super.key, required this.id});
  final String id;

  Future<void> ask(BuildContext context) async {
    if (session.user == null) return open(context, const AuthPage());
    final message = TextEditingController();
    final text = await showDialog<String>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Message the dealer'),
        content: TextField(controller: message, autofocus: true, maxLines: 3, maxLength: 1000),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context), child: const Text('Close')),
          FilledButton(onPressed: () => Navigator.pop(context, message.text.trim()), child: const Text('Send')),
        ],
      ),
    );
    if (text == null || text.isEmpty || !context.mounted) return;
    await attempt(context, () async {
      final thread = await Api.post('/threads', {'productId': id, 'message': text});
      if (context.mounted) await open(context, ChatPage(id: thread['id'] as String));
    });
  }

  @override
  Widget build(BuildContext context) => Loader(
        load: () => Api.get('/products/$id?lat=${session.city.lat}&lng=${session.city.lng}'),
        builder: (context, data, reload) {
          final p = data['product'] as Map;
          final d = p['dealer'] as Map;
          final stock = p['stock'] as num;
          final price = p['price'] as num, mrp = p['mrp'] as num? ?? price;
          final specs = {'Material': p['material'], 'Brand': p['brand'], 'Colour': p['colour'], 'Size': p['dimensions'], 'Warranty': p['warranty']};
          return Scaffold(
            appBar: AppBar(title: Text('${p['name']}'), actions: const [CartButton()]),
            body: ListView(children: [
              SizedBox(height: 260, child: PageView(children: [for (final i in p['images'] as List) ColoredBox(color: Colors.white, child: Photo(i as String, radius: 0, fit: BoxFit.contain))])),
              Padding(
                padding: const EdgeInsets.all(14),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text('${p['name']}', style: Theme.of(context).textTheme.titleLarge),
                  Text.rich(TextSpan(children: [
                    TextSpan(text: inr(price), style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w800)),
                    if (mrp > price) TextSpan(text: '  ${inr(mrp)}', style: const TextStyle(decoration: TextDecoration.lineThrough)),
                    if (mrp > price) TextSpan(text: '  ${((1 - price / mrp) * 100).round()}% off', style: const TextStyle(color: green)),
                  ])),
                  Text('★ ${p['rating']} (${p['ratingCount']}) · ${stock == 0 ? 'Out of stock' : stock <= 3 ? 'Only $stock left' : 'In stock'}'),
                  const SizedBox(height: 8),
                  Text('GST, delivery and installation are shown in your cart. Delivery in about ${p['deliveryDays']} days.', style: Theme.of(context).textTheme.bodySmall),
                  const SizedBox(height: 8),
                  Text('${p['description'] ?? ''}'),
                  const SizedBox(height: 8),
                  for (final e in specs.entries)
                    if ('${e.value ?? ''}'.isNotEmpty) Text('${e.key}: ${e.value}'),
                  Card(
                    margin: const EdgeInsets.symmetric(vertical: 12),
                    child: Column(children: [
                      ListTile(
                        leading: const Icon(Icons.verified, color: green),
                        title: Text('${d['name']}'),
                        subtitle: Text('${d['address']}'),
                        onTap: () => open(context, StorePage(id: d['_id'] as String)),
                      ),
                      TextButton.icon(onPressed: () => ask(context), icon: const Icon(Icons.chat_bubble_outline), label: const Text('Ask dealer')),
                    ]),
                  ),
                  Text('Reviews', style: Theme.of(context).textTheme.titleMedium),
                  if ((data['reviews'] as List).isEmpty) const Text('No written reviews yet.'),
                  for (final r in data['reviews'] as List)
                    ListTile(
                      contentPadding: EdgeInsets.zero,
                      title: Text('${'★' * (r['rating'] as int)} ${r['userName']}${r['verified'] == true ? ' · Verified Purchase' : ''}'),
                      subtitle: Text('${r['text'] ?? ''}'),
                    ),
                ]),
              ),
              if ((data['similar'] as List).isNotEmpty) ...[sectionTitle(context, 'Similar products'), ProductGrid(data['similar'] as List, shrink: true)],
            ]),
            bottomNavigationBar: SafeArea(
              child: Padding(
                padding: const EdgeInsets.all(12),
                child: Row(children: [
                  Expanded(
                    child: OutlinedButton(
                      onPressed: stock == 0 ? null : () {
                        session.setQty(id, (session.cart[id] ?? 0) + 1);
                        toast(context, 'Added to cart');
                      },
                      child: Text(stock == 0 ? 'Out of stock' : 'Add to Cart'),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: FilledButton(
                      onPressed: stock == 0 ? null : () {
                        if (!session.cart.containsKey(id)) session.setQty(id, 1);
                        open(context, const CartPage());
                      },
                      child: const Text('Buy Now'),
                    ),
                  ),
                ]),
              ),
            ),
          );
        },
      );
}
