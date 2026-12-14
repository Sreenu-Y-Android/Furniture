import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';

import '../api.dart';
import '../widgets.dart';

class DealerProducts extends StatelessWidget {
  const DealerProducts({super.key});

  @override
  Widget build(BuildContext context) => Loader(
        load: () => Api.get('/dealer/products'),
        builder: (context, data, reload) {
          Future<void> edit([Map? product]) async {
            await open(context, ProductForm(product: product));
            await reload();
          }

          return Scaffold(
            floatingActionButton: FloatingActionButton.extended(onPressed: edit, icon: const Icon(Icons.add), label: const Text('Add product')),
            body: listOrEmpty(data as List, 'No products yet', (p) {
              final images = p['images'] as List;
              return Card(
                child: ListTile(
                  leading: Photo(images.isEmpty ? null : images.first as String, width: 56, height: 56),
                  title: Text('${p['name']}'),
                  subtitle: Text('${inr(p['price'])} · stock ${p['stock']} · ${p['status']}${(p['statusNote'] ?? '') != '' ? ': ${p['statusNote']}' : ''}'),
                  trailing: const Icon(Icons.edit_outlined),
                  onTap: () => edit(p as Map),
                ),
              );
            }),
          );
        },
      );
}

const _fields = {
  'name': 'Name',
  'description': 'Description',
  'price': 'Selling price',
  'mrp': 'MRP',
  'stock': 'Stock',
  'material': 'Material',
  'brand': 'Brand',
  'colour': 'Colour',
  'dimensions': 'Size (W × D × H)',
  'warranty': 'Warranty',
  'installationCharge': 'Installation charge',
  'deliveryDays': 'Delivery days',
};
const _numbers = ['price', 'mrp', 'stock', 'installationCharge', 'deliveryDays'];

class ProductForm extends StatefulWidget {
  const ProductForm({super.key, this.product});
  final Map? product;

  @override
  State<ProductForm> createState() => _ProductFormState();
}

class _ProductFormState extends State<ProductForm> {
  late final inputs = {for (final k in _fields.keys) k: TextEditingController(text: '${widget.product?[k] ?? (k == 'deliveryDays' ? 7 : '')}')};
  late final images = <String>[...(widget.product?['images'] as List? ?? []).cast<String>()];
  late String? category = widget.product?['category'] as String?;
  List categories = [];
  bool busy = false;

  @override
  void initState() {
    super.initState();
    Api.get('/categories').then((c) {
      if (mounted) setState(() => categories = c as List);
    }).catchError((_) {});
  }

  Future<void> work(Future<void> Function() job) async {
    setState(() => busy = true);
    await attempt(context, job);
    if (mounted) setState(() => busy = false);
  }

  Future<void> addPhoto() async {
    final photo = await ImagePicker().pickImage(source: ImageSource.gallery, maxWidth: 1200, imageQuality: 80);
    if (photo == null) return;
    await work(() async {
      final url = await Api.upload(await photo.readAsBytes());
      if (mounted) setState(() => images.add(url));
    });
  }

  Future<void> save() => work(() async {
        final body = {
          for (final e in inputs.entries) e.key: _numbers.contains(e.key) ? num.tryParse(e.value.text) ?? 0 : e.value.text,
          'category': category ?? '',
          'images': images,
        };
        final id = widget.product?['_id'];
        final saved = id == null ? await Api.post('/dealer/products', body) : await Api.put('/dealer/products/$id', body);
        if (!mounted) return;
        toast(context, saved['status'] == 'approved' ? 'Saved' : 'Sent for approval');
        Navigator.pop(context);
      });

  Future<void> remove() => work(() async {
        await Api.delete('/dealer/products/${widget.product!['_id']}');
        if (mounted) Navigator.pop(context);
      });

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: Text(widget.product == null ? 'Add product' : 'Edit product'), actions: [
          if (widget.product != null) IconButton(tooltip: 'Delete', onPressed: busy ? null : remove, icon: const Icon(Icons.delete_outline)),
        ]),
        body: SingleChildScrollView(
          padding: const EdgeInsets.all(16),
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Wrap(spacing: 8, runSpacing: 8, children: [
              for (final url in images)
                GestureDetector(onLongPress: () => setState(() => images.remove(url)), child: Photo(url, width: 80, height: 80)),
              if (images.length < 6) IconButton.outlined(tooltip: 'Add photo', onPressed: busy ? null : addPhoto, icon: const Icon(Icons.add_a_photo_outlined)),
            ]),
            const Text('Long-press a photo to remove it.', style: TextStyle(fontSize: 11)),
            const SizedBox(height: 12),
            if (categories.isNotEmpty)
              DropdownButtonFormField<String>(
                value: category,
                decoration: const InputDecoration(labelText: 'Category', border: OutlineInputBorder()),
                items: [for (final c in categories) DropdownMenuItem(value: c['slug'] as String, child: Text('${c['name']}'))],
                onChanged: (v) => category = v,
              ),
            for (final e in _fields.entries)
              Padding(
                padding: const EdgeInsets.only(top: 12),
                child: TextField(
                  controller: inputs[e.key],
                  keyboardType: _numbers.contains(e.key) ? TextInputType.number : null,
                  maxLines: e.key == 'description' ? 3 : 1,
                  decoration: InputDecoration(labelText: e.value, border: const OutlineInputBorder()),
                ),
              ),
            const SizedBox(height: 12),
            FilledButton(onPressed: busy ? null : save, child: const Text('Save')),
          ]),
        ),
      );
}
