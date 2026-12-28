import 'dart:io';
import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'workspace_common.dart';

class WalletActionPage extends StatelessWidget {
  const WalletActionPage({
    super.key,
    required this.access,
    required this.payout,
  });
  final WorkspaceAccess access;
  final bool payout;
  @override
  Widget build(BuildContext context) => WorkspaceFrame(
    title: payout ? 'Bank transfer' : 'Fund wallet',
    subtitle:
        'Review the details carefully. Check wallet history if the connection is interrupted.',
    children: [
      if (payout)
        WorkspaceResource(
          access: access,
          path: '/wallet/banks',
          builder: (context, data, _) {
            final banks = asRows(data);
            if (banks.isEmpty) return const Text('No banks are available.');
            return _WalletActionForm(
              access: access,
              payout: true,
              fields: [
                const WorkspaceField('amount', 'Amount (₦)', number: true),
                WorkspaceField(
                  'bankCode',
                  'Bank',
                  options: banks.map((b) => textOf(b['bankCode'])).toList(),
                  optionLabels: {
                    for (final b in banks)
                      textOf(b['bankCode']): textOf(b['bankName']),
                  },
                ),
                const WorkspaceField(
                  'accountNumber',
                  'Account number',
                  pattern: r'^[0-9]{10}$',
                ),
                const WorkspaceField(
                  'accountName',
                  'Account name',
                  min: 3,
                  max: 100,
                ),
              ],
            );
          },
        )
      else
        _WalletActionForm(
          access: access,
          payout: false,
          fields: const [
            WorkspaceField('amountNaira', 'Funding amount (₦)', number: true),
          ],
        ),
    ],
  );
}

class _WalletActionForm extends StatefulWidget {
  const _WalletActionForm({
    required this.access,
    required this.payout,
    required this.fields,
  });
  final WorkspaceAccess access;
  final bool payout;
  final List<WorkspaceField> fields;
  @override
  State<_WalletActionForm> createState() => _WalletActionFormState();
}

class _WalletActionFormState extends State<_WalletActionForm> {
  bool? pending;
  String get keyName =>
      'wallet-action-' +
      widget.access.session.user.id +
      (widget.payout ? '-payout' : '-fund');
  @override
  void initState() {
    super.initState();
    read();
  }

  Future<void> read() async {
    final prefs = await SharedPreferences.getInstance();
    if (mounted) setState(() => pending = prefs.getBool(keyName) ?? false);
  }

  Future<void> unlock() async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: const Text('Confirm wallet review'),
        content: const Text(
          'Check wallet history and verify the previous request before starting another. Have you confirmed its outcome?',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(c, false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(c, true),
            child: const Text('I reviewed it'),
          ),
        ],
      ),
    );
    if (ok != true) return;
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(keyName);
    if (mounted) setState(() => pending = false);
  }

  Future<void> submit(Json v) async {
    widget.access.requireOnline();
    final amount = (v['amountNaira'] ?? v['amount']) as int?;
    if (amount == null ||
        amount < 100 ||
        amount > (widget.payout ? 1000000 : 10000000)) {
      throw const FormatException(
        'Enter an amount within the supported range.',
      );
    }
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: const Text('Confirm wallet request'),
        content: Text(
          widget.payout
              ? 'Transfer ₦$amount to ${v['accountName']} (${v['accountNumber']})?'
              : 'Create a funding request for ₦$amount?',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(c, false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(c, true),
            child: const Text('Confirm'),
          ),
        ],
      ),
    );
    if (confirmed != true || !mounted) return;
    final prefs = await SharedPreferences.getInstance();
    if (!await prefs.setBool(keyName, true))
      throw const FormatException('Could not save the request marker.');
    if (mounted) setState(() => pending = true);
    final body = widget.payout
        ? <String, dynamic>{
            'amountKobo': amount * 100,
            'bankCode': v['bankCode'],
            'accountNumber': v['accountNumber'],
            'accountName': v['accountName'],
          }
        : <String, dynamic>{'amountNaira': amount};
    try {
      final result = asMap(
        await widget.access.send(
          widget.payout ? '/wallet/transfers' : '/wallet/fund',
          body,
        ),
      );
      await prefs.remove(keyName);
      if (!mounted) return;
      final checkout = asMap(asMap(result['details'])['data'])['checkout_url'];
      if (!widget.payout &&
          checkout is String &&
          Uri.tryParse(checkout)?.scheme == 'https') {
        final open = await showDialog<bool>(
          context: context,
          builder: (c) => AlertDialog(
            title: const Text('Continue to payment?'),
            content: const Text(
              'Open the provider payment page in your browser.',
            ),
            actions: [
              TextButton(
                onPressed: () => Navigator.pop(c, false),
                child: const Text('Later'),
              ),
              FilledButton(
                onPressed: () => Navigator.pop(c, true),
                child: const Text('Open browser'),
              ),
            ],
          ),
        );
        if (open == true) await Process.start('explorer.exe', [checkout]);
      }
      if (mounted) Navigator.of(context).pop();
    } catch (e) {
      throw FormatException(
        'Request outcome is uncertain. Review wallet history before retrying. $e',
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    if (pending == null) return const LinearProgressIndicator();
    if (pending!)
      return Card(
        child: Padding(
          padding: const EdgeInsets.all(20),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text(
                'A previous wallet request needs review. Return to Wallet and refresh transaction history.',
              ),
              TextButton(
                onPressed: unlock,
                child: const Text('I have reviewed the previous request'),
              ),
            ],
          ),
        ),
      );
    return WorkspaceEditor(
      fields: widget.fields,
      button: widget.payout ? 'Review transfer' : 'Review funding',
      onSave: submit,
    );
  }
}
