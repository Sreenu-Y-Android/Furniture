import 'package:flutter/material.dart';

import 'api.dart';

const green = Color(0xFF1F6B2C);
const cream = Color(0xFFF7F0DF);
const mint = Color(0xFFE4F0E2);

void toast(BuildContext context, String message) {
  ScaffoldMessenger.of(context)
    ..hideCurrentSnackBar()
    ..showSnackBar(SnackBar(content: Text(message)));
}

/// Runs an action and shows its error, if any. Returns true on success.
Future<bool> attempt(BuildContext context, Future<void> Function() work, {String? done}) async {
  try {
    await work();
    if (done != null && context.mounted) toast(context, done);
    return true;
  } on ApiException catch (e) {
    if (context.mounted) toast(context, e.message);
    return false;
  }
}

Future<void> open(BuildContext context, Widget page) =>
    Navigator.of(context).push(MaterialPageRoute(builder: (_) => page));

/// Loads data, shows progress and errors, and supports pull to refresh.
class Loader extends StatefulWidget {
  const Loader({super.key, required this.load, required this.builder});
  final Future<dynamic> Function() load;
  final Widget Function(BuildContext context, dynamic data, Future<void> Function() reload) builder;

  @override
  State<Loader> createState() => _LoaderState();
}

class _LoaderState extends State<Loader> {
  dynamic data;
  String? error;
  bool loading = true;

  @override
  void initState() {
    super.initState();
    reload();
  }

  Future<void> reload() async {
    try {
      final result = await widget.load();
      if (mounted) {
        setState(() {
          data = result;
          error = null;
          loading = false;
        });
      }
    } on ApiException catch (e) {
      if (mounted) {
        setState(() {
          error = e.message;
          loading = false;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    if (loading) return const Center(child: CircularProgressIndicator());
    if (error != null) {
      return Empty(error!, action: 'Try again', onAction: () {
        setState(() => loading = true);
        reload();
      });
    }
    return RefreshIndicator(onRefresh: reload, child: widget.builder(context, data, reload));
  }
}

class Empty extends StatelessWidget {
  const Empty(this.title, {super.key, this.action, this.onAction});
  final String title;
  final String? action;
  final VoidCallback? onAction;

  @override
  Widget build(BuildContext context) => Center(
        child: Padding(
          padding: const EdgeInsets.all(32),
          child: Column(mainAxisSize: MainAxisSize.min, children: [
            Text(title, textAlign: TextAlign.center, style: Theme.of(context).textTheme.titleMedium),
            if (action != null) ...[const SizedBox(height: 12), FilledButton(onPressed: onAction, child: Text(action!))],
          ]),
        ),
      );
}

/// A list that can still be pulled to refresh when it has nothing in it.
Widget listOrEmpty(List items, String empty, Widget Function(dynamic item) row) => ListView(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: const EdgeInsets.all(12),
      children: items.isEmpty ? [Empty(empty)] : [for (final item in items) row(item)],
    );

class Photo extends StatelessWidget {
  const Photo(this.path, {super.key, this.width, this.height, this.radius = 10, this.fit = BoxFit.cover});
  final String? path;
  final double? width, height;
  final double radius;
  final BoxFit fit;

  @override
  Widget build(BuildContext context) => ClipRRect(
        borderRadius: BorderRadius.circular(radius),
        child: Image.network(
          imageUrl(path),
          width: width,
          height: height,
          fit: fit,
          errorBuilder: (_, __, ___) => Container(width: width, height: height, color: mint, child: const Icon(Icons.chair_outlined, color: green)),
        ),
      );
}

Widget sectionTitle(BuildContext context, String title, {String? link, VoidCallback? onTap}) => Padding(
      padding: const EdgeInsets.fromLTRB(14, 16, 6, 8),
      child: Row(children: [
        Expanded(child: Text(title, style: Theme.of(context).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w800))),
        if (link != null) TextButton(onPressed: onTap, child: Text(link)),
      ]),
    );

/// Asks for a short line of text; null if closed or left empty.
Future<String?> askText(BuildContext context, String title) async {
  var value = '';
  final ok = await showDialog<bool>(
    context: context,
    builder: (context) => AlertDialog(
      title: Text(title),
      content: TextField(autofocus: true, maxLength: 200, onChanged: (v) => value = v),
      actions: [
        TextButton(onPressed: () => Navigator.pop(context, false), child: const Text('Close')),
        FilledButton(onPressed: () => Navigator.pop(context, true), child: const Text('OK')),
      ],
    ),
  );
  return ok == true && value.trim().isNotEmpty ? value.trim() : null;
}
