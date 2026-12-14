import 'dart:async';

import 'package:flutter/material.dart';

import '../api.dart';
import '../widgets.dart';

/// The customer's or the dealer's list of conversations.
class ThreadList extends StatelessWidget {
  const ThreadList({super.key, required this.dealer});
  final bool dealer;

  @override
  Widget build(BuildContext context) => Loader(
        load: () => Api.get(dealer ? '/dealer/threads' : '/threads'),
        builder: (context, data, reload) => listOrEmpty(data as List, 'No messages yet', (t) {
          final messages = t['messages'] as List;
          final who = dealer ? t['userName'] : t['dealer']?['name'];
          return ListTile(
            leading: const CircleAvatar(child: Icon(Icons.chat_bubble_outline)),
            title: Text('${who ?? 'Customer'} · ${t['product']?['name'] ?? ''}', maxLines: 1, overflow: TextOverflow.ellipsis),
            subtitle: Text(messages.isEmpty ? '' : '${messages.last['text']}', maxLines: 1, overflow: TextOverflow.ellipsis),
            onTap: () async {
              await open(context, ChatPage(id: t['_id'] as String));
              reload();
            },
          );
        }),
      );
}

class ChatPage extends StatefulWidget {
  const ChatPage({super.key, required this.id});
  final String id;

  @override
  State<ChatPage> createState() => _ChatPageState();
}

class _ChatPageState extends State<ChatPage> {
  final input = TextEditingController();
  Map? thread;
  Timer? timer;

  @override
  void initState() {
    super.initState();
    load();
    timer = Timer.periodic(const Duration(seconds: 8), (_) => load());
  }

  @override
  void dispose() {
    timer?.cancel();
    input.dispose();
    super.dispose();
  }

  Future<void> load() async {
    try {
      final data = await Api.get('/threads/${widget.id}') as Map;
      if (mounted) setState(() => thread = data);
    } on ApiException {
      // Try again on the next tick.
    }
  }

  Future<void> send() async {
    final message = input.text.trim();
    if (message.isEmpty) return;
    if (await attempt(context, () => Api.post('/threads/${widget.id}/messages', {'message': message}))) {
      input.clear();
      load();
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = thread;
    final messages = t == null ? [] : (t['messages'] as List).reversed.toList();
    final scheme = Theme.of(context).colorScheme;
    return Scaffold(
      appBar: AppBar(title: Text(t == null ? 'Chat' : '${t['side'] == 'dealer' ? t['userName'] : t['dealer']?['name']}')),
      body: Column(children: [
        Expanded(
          child: t == null
              ? const Center(child: CircularProgressIndicator())
              : ListView(reverse: true, padding: const EdgeInsets.all(12), children: [
                  for (final m in messages)
                    Align(
                      alignment: m['from'] == t['side'] ? Alignment.centerRight : Alignment.centerLeft,
                      child: Container(
                        margin: const EdgeInsets.symmetric(vertical: 4),
                        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                        constraints: const BoxConstraints(maxWidth: 280),
                        decoration: BoxDecoration(
                          color: m['from'] == t['side'] ? scheme.primaryContainer : scheme.surfaceContainerHighest,
                          borderRadius: BorderRadius.circular(16),
                        ),
                        child: Text('${m['text']}'),
                      ),
                    ),
                ]),
        ),
        SafeArea(
          top: false,
          child: Padding(
            padding: const EdgeInsets.all(8),
            child: Row(children: [
              Expanded(child: TextField(controller: input, maxLength: 1000, decoration: const InputDecoration(hintText: 'Message', counterText: '', border: OutlineInputBorder()), onSubmitted: (_) => send())),
              IconButton.filled(onPressed: send, icon: const Icon(Icons.send)),
            ]),
          ),
        ),
      ]),
    );
  }
}
