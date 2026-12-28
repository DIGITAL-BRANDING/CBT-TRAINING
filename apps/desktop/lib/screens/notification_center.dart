import 'package:flutter/material.dart';

import '../services/desktop_notifications.dart';
import 'workspace_common.dart';

class NotificationButton extends StatelessWidget {
  const NotificationButton({
    super.key,
    required this.notifications,
    required this.onOpen,
  });
  final DesktopNotifications notifications;
  final VoidCallback onOpen;

  @override
  Widget build(BuildContext context) => AnimatedBuilder(
    animation: notifications,
    builder: (context, _) => IconButton(
      tooltip: 'Notifications',
      onPressed: onOpen,
      icon: Badge(
        isLabelVisible: notifications.unreadCount > 0,
        label: Text(
          '${notifications.unreadCount > 99 ? '99+' : notifications.unreadCount}',
        ),
        child: const Icon(Icons.notifications_outlined),
      ),
    ),
  );
}

Future<void> askForDesktopAlerts(
  BuildContext context,
  DesktopNotifications notifications,
) async {
  await showDialog<void>(
    context: context,
    builder: (context) => AlertDialog(
      title: const Text('Enable desktop notifications?'),
      content: const Text(
        'Receive Windows alerts for education news and platform updates while Kindness One is running. You can change this in Notifications.',
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(context),
          child: const Text('Not now'),
        ),
        FilledButton(
          onPressed: () async {
            await notifications.setEnabled(true);
            if (context.mounted) Navigator.pop(context);
          },
          child: const Text('Enable alerts'),
        ),
      ],
    ),
  );
}

class NotificationCenter extends StatelessWidget {
  const NotificationCenter({super.key, required this.notifications});
  final DesktopNotifications notifications;

  @override
  Widget build(BuildContext context) => AnimatedBuilder(
    animation: notifications,
    builder: (context, _) => WorkspaceFrame(
      title: 'Notifications',
      subtitle: 'Education news and platform updates.',
      children: [
        SwitchListTile(
          title: const Text('Windows alerts'),
          subtitle: const Text('Alerts appear while Kindness One is running.'),
          value: notifications.enabled,
          onChanged: (value) => notifications.setEnabled(value),
        ),
        Wrap(
          spacing: 10,
          children: [
            OutlinedButton(
              onPressed: notifications.refresh,
              child: const Text('Refresh'),
            ),
            OutlinedButton(
              onPressed: () => notifications.markRead(),
              child: const Text('Mark all read'),
            ),
            if (notifications.enabled)
              OutlinedButton(
                onPressed: () async {
                  final sent = await notifications.showWindowsAlert(
                    'Kindness One',
                    'Desktop alerts are enabled.',
                  );
                  if (context.mounted) {
                    ScaffoldMessenger.of(context).showSnackBar(
                      SnackBar(
                        content: Text(
                          sent
                              ? 'Alert sent to Windows.'
                              : 'Windows could not display the alert. Check notification settings.',
                        ),
                      ),
                    );
                  }
                },
                child: const Text('Test alert'),
              ),
          ],
        ),
        if (notifications.error != null) Text(notifications.error!),
        if (notifications.items.isEmpty)
          const Text('No notifications available.'),
        for (final item in notifications.items)
          Card(
            child: ListTile(
              leading: Icon(
                item['read'] == true
                    ? Icons.mark_email_read_outlined
                    : Icons.mark_email_unread_outlined,
              ),
              title: Text(textOf(item['title'])),
              subtitle: Text(
                '${textOf(item['message'])}\n${textOf(item['createdAt'])}',
              ),
              onTap: item['read'] == true
                  ? null
                  : () => notifications.markRead(textOf(item['id'])),
            ),
          ),
      ],
    ),
  );
}
