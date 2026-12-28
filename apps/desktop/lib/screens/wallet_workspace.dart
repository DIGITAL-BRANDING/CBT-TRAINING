import 'dart:io';
import 'package:flutter/material.dart';
import 'wallet_actions.dart';
import 'workspace_common.dart';

class ServiceOrdersPage extends StatelessWidget {
  const ServiceOrdersPage({super.key, required this.access});
  final WorkspaceAccess access;
  Future<void> download(BuildContext context, String id) async {
    try {
      access.requireOnline();
      final bytes = await access.api.authenticatedPdf(
        '/student-services/orders/$id/verification-slip',
        access.token,
      );
      final home = Platform.environment['USERPROFILE'];
      if (home == null)
        throw const FileSystemException('Downloads folder unavailable');
      final folder = Directory('$home\\Downloads');
      await folder.create(recursive: true);
      final file = File(
        folder.path +
            '\\verification-' +
            id +
            '-' +
            DateTime.now().millisecondsSinceEpoch.toString() +
            '.pdf',
      );
      await file.writeAsBytes(bytes, flush: true);
      if (context.mounted)
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text('Saved to ' + file.path)));
    } catch (e) {
      if (context.mounted)
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(e.toString())));
    }
  }

  Future<void> refresh(
    BuildContext context,
    String id,
    VoidCallback reload,
  ) async {
    try {
      await access.send('/student-services/orders/$id/refresh');
      if (context.mounted) reload();
    } catch (e) {
      if (context.mounted)
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(e.toString())));
    }
  }

  @override
  Widget build(BuildContext context) => WorkspaceFrame(
    title: 'My service orders',
    subtitle:
        'Track provider responses and download available verification slips.',
    children: [
      WorkspaceResource(
        access: access,
        path: '/student-services/orders',
        builder: (context, data, reload) {
          final rows = asRows(data);
          if (rows.isEmpty) return const Text('No service orders yet.');
          return Column(
            children: [
              for (final r in rows)
                Card(
                  child: ListTile(
                    title: Text(
                      textOf(r['kind']) + ' · ' + textOf(r['status']),
                    ),
                    subtitle: Text(
                      textOf(r['createdAt']) +
                          '\nReference: ' +
                          textOf(r['id']),
                    ),
                    isThreeLine: true,
                    trailing: PopupMenuButton<String>(
                      onSelected: (action) {
                        if (action == 'pdf') download(context, textOf(r['id']));
                        if (action == 'refresh')
                          refresh(context, textOf(r['id']), reload);
                      },
                      itemBuilder: (_) => [
                        const PopupMenuItem(
                          value: 'refresh',
                          child: Text('Refresh status'),
                        ),
                        if (r['hasVerificationSlip'] == true)
                          const PopupMenuItem(
                            value: 'pdf',
                            child: Text('Download PDF'),
                          ),
                      ],
                    ),
                  ),
                ),
            ],
          );
        },
      ),
    ],
  );
}

class WalletPage extends StatelessWidget {
  const WalletPage({super.key, required this.access});
  final WorkspaceAccess access;
  Future<void> openContact(BuildContext context) async {
    await Navigator.of(context).push<void>(
      MaterialPageRoute(
        builder: (_) => Scaffold(
          appBar: AppBar(title: const Text('Account contact details')),
          body: WorkspaceFrame(
            title: 'Account contact details',
            subtitle: 'KatPay requires an email address to fund your wallet.',
            children: [
              WorkspaceEditor(
                initial: {
                  'email': access.session.user.email,
                  'phone': access.session.user.phone,
                },
                fields: const [
                  WorkspaceField(
                    'email',
                    'Email address',
                    max: 254,
                    pattern: r'^[^@\s]+@[^@\s]+\.[^@\s]+$',
                  ),
                  WorkspaceField(
                    'phone',
                    'Phone number',
                    pattern: r'^\+?[0-9\s()-]{10,18}$',
                  ),
                ],
                onSave: (v) async {
                  await access.send('/auth/profile', v, 'PATCH');
                },
              ),
            ],
          ),
        ),
      ),
    );
  }

  Future<void> openAction(
    BuildContext context,
    bool payout,
    VoidCallback reload,
  ) async {
    await Navigator.of(context).push<void>(
      MaterialPageRoute(
        builder: (_) => Scaffold(
          appBar: AppBar(title: Text(payout ? 'Bank transfer' : 'Fund wallet')),
          body: SafeArea(
            child: WalletActionPage(access: access, payout: payout),
          ),
        ),
      ),
    );
    if (context.mounted) reload();
  }

  Future<void> verify(
    BuildContext context,
    Json tx,
    VoidCallback reload,
  ) async {
    final ref = Uri.encodeComponent(textOf(tx['reference']));
    final path = tx['kind'] == 'FUNDING'
        ? '/wallet/fund/$ref/verify'
        : '/wallet/transfers/$ref/refresh';
    try {
      await access.send(path);
      if (context.mounted) reload();
    } catch (e) {
      if (context.mounted)
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(e.toString())));
    }
  }

  @override
  Widget build(BuildContext context) => WorkspaceFrame(
    title: 'Wallet',
    subtitle: 'View your balance, funding accounts and transaction history.',
    children: [
      WorkspaceResource(
        access: access,
        path: '/wallet',
        builder: (context, data, reload) {
          final wallet = asMap(data);
          final accounts = asRows(wallet['accounts']);
          final transactions = asRows(wallet['transactions']);
          return Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(20),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text('Available balance'),
                      Text(
                        money(wallet['balanceKobo']),
                        style: Theme.of(context).textTheme.headlineMedium,
                      ),
                      for (final a in accounts)
                        SelectableText(
                          [
                            textOf(a['bank_name'] ?? a['bankName']),
                            textOf(a['account_number'] ?? a['accountNumber']),
                            textOf(a['account_name'] ?? a['accountName']),
                          ].join(' · '),
                        ),
                      TextButton.icon(
                        onPressed: reload,
                        icon: const Icon(Icons.refresh),
                        label: const Text('Refresh balance'),
                      ),
                    ],
                  ),
                ),
              ),
              if (wallet['katpayConfigured'] == true) ...[
                WorkspaceTile(
                  title: 'Account contact details',
                  subtitle:
                      'Update the email and phone used for wallet funding',
                  icon: Icons.contact_page_outlined,
                  onTap: () => openContact(context),
                ),
                WorkspaceTile(
                  title: 'Fund wallet',
                  subtitle: 'Create a KatPay funding request',
                  icon: Icons.add_card,
                  onTap: () => openAction(context, false, reload),
                ),
                WorkspaceTile(
                  title: 'Bank transfer',
                  subtitle: 'Send funds to a bank account',
                  icon: Icons.send_outlined,
                  onTap: () => openAction(context, true, reload),
                ),
              ] else
                const Text('Wallet funding is currently unavailable.'),
              const SizedBox(height: 20),
              Text(
                'Recent transactions',
                style: Theme.of(context).textTheme.titleLarge,
              ),
              if (transactions.isEmpty) const Text('No transactions yet.'),
              for (final tx in transactions)
                Card(
                  child: ListTile(
                    title: Text(
                      textOf(tx['description']).isEmpty
                          ? textOf(tx['kind'])
                          : textOf(tx['description']),
                    ),
                    subtitle: Text(
                      textOf(tx['status']) + ' · ' + money(tx['amountKobo']),
                    ),
                    trailing: ifPending(tx)
                        ? TextButton(
                            onPressed: () => verify(context, tx, reload),
                            child: const Text('Verify'),
                          )
                        : null,
                  ),
                ),
            ],
          );
        },
      ),
    ],
  );
  bool ifPending(Json tx) =>
      ['FUNDING', 'PAYOUT'].contains(tx['kind']) &&
      ['PENDING', 'PROCESSING', 'REVIEW'].contains(tx['status']);
}
