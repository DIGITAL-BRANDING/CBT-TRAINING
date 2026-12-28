import 'dart:io';
import 'package:flutter/material.dart';

class SupportFloatingButton extends StatelessWidget {
  const SupportFloatingButton({super.key, required this.onRequestHelp});
  final VoidCallback onRequestHelp;
  static const chat = 'https://wa.me/2347080913547';
  static const channel =
      'https://whatsapp.com/channel/0029Vb8KzHy5PO0stgnsNy0l';
  static const group = 'https://chat.whatsapp.com/FbMnh7Cj1jfBsXDJdoMT8d';
  static const email = 'mailto:support@k-tech.com.ng';

  Future<void> openLink(BuildContext context, String link) async {
    try {
      await Process.start('rundll32.exe', [
        'url.dll,FileProtocolHandler',
        link,
      ]);
    } catch (_) {
      if (context.mounted)
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Could not open the support link.')),
        );
    }
  }

  void showSupport(BuildContext context) {
    showDialog<void>(
      context: context,
      builder: (dialog) => AlertDialog(
        scrollable: true,
        title: const Text('Kindness One support'),
        content: SizedBox(
          width: 360,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              ListTile(
                leading: const Icon(Icons.support_agent),
                title: const Text('Request help'),
                subtitle: const Text(
                  'Send a request and track it in Help Desk',
                ),
                onTap: () {
                  Navigator.pop(dialog);
                  onRequestHelp();
                },
              ),
              for (final item in const [
                ('WhatsApp chat', '07080913547', chat, Icons.chat_outlined),
                (
                  'WhatsApp channel',
                  'Join our updates channel',
                  channel,
                  Icons.campaign_outlined,
                ),
                (
                  'WhatsApp group',
                  'Join the community group',
                  group,
                  Icons.groups_outlined,
                ),
                (
                  'Email support',
                  'support@k-tech.com.ng',
                  email,
                  Icons.email_outlined,
                ),
              ])
                ListTile(
                  leading: Icon(item.$4),
                  title: Text(item.$1),
                  subtitle: Text(item.$2),
                  trailing: const Icon(Icons.open_in_new, size: 17),
                  onTap: () {
                    Navigator.pop(dialog);
                    openLink(context, item.$3);
                  },
                ),
            ],
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialog),
            child: const Text('Close'),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) => FloatingActionButton(
    heroTag: null,
    backgroundColor: const Color(0xFF128C57),
    foregroundColor: Colors.white,
    tooltip: 'WhatsApp and support',
    onPressed: () => showSupport(context),
    child: const Icon(Icons.chat),
  );
}
