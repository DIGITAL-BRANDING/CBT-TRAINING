import 'dart:math';
import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'workspace_common.dart';
import 'teacher_workspace.dart';
import 'wallet_workspace.dart';
import '../services/api_client.dart';

String requestUuid() {
  final r = Random.secure();
  final b = List<int>.generate(16, (_) => r.nextInt(256));
  b[6] = (b[6] & 15) | 64;
  b[8] = (b[8] & 63) | 128;
  final h = b.map((v) => v.toRadixString(16).padLeft(2, '0')).join();
  return [
    h.substring(0, 8),
    h.substring(8, 12),
    h.substring(12, 16),
    h.substring(16, 20),
    h.substring(20),
  ].join('-');
}

class ServiceHubPage extends StatelessWidget {
  const ServiceHubPage({super.key, required this.access, this.only});
  final WorkspaceAccess access;
  final String? only;
  @override
  Widget build(BuildContext context) {
    final items = [
      (
        'Exam result tokens',
        'WAEC, NECO, NABTEB and NBAIS',
        'PIN',
        Icons.confirmation_number_outlined,
      ),
      (
        'JAMB services',
        'Candidate and admission services',
        'JAMB',
        Icons.school_outlined,
      ),
      ('Airtime', 'Purchase airtime', 'AIRTIME', Icons.phone_android),
      ('Data bundles', 'Purchase mobile data', 'DATA', Icons.data_usage),
      (
        'NIN verification',
        'NIN lookup and verification',
        'NIN',
        Icons.person_search_outlined,
      ),
      (
        'BVN verification',
        'Standard and premium slips',
        'BVN',
        Icons.verified_user_outlined,
      ),
    ];
    return WorkspaceFrame(
      title: 'Services',
      subtitle:
          'Choose a service to see current options. Purchases require an online connection.',
      children: [
        for (final item in items.where(
          (i) =>
              only == null ||
              i.$3 == only ||
              (only == 'VTU' && ['AIRTIME', 'DATA'].contains(i.$3)),
        ))
          WorkspaceTile(
            title: item.$1,
            subtitle: item.$2,
            icon: item.$4,
            onTap: () => openWorkspace(
              context,
              ServiceOrderPage(access: access, kind: item.$3, title: item.$1),
              item.$1,
            ),
          ),
        if (only == null)
          WorkspaceTile(
            title: 'My service orders',
            subtitle: 'Track and reconcile purchases',
            icon: Icons.receipt_long_outlined,
            onTap: () => openWorkspace(
              context,
              ServiceOrdersPage(access: access),
              'My service orders',
            ),
          ),
      ],
    );
  }
}

class ServiceOrderPage extends StatefulWidget {
  const ServiceOrderPage({
    super.key,
    required this.access,
    required this.kind,
    required this.title,
  });
  final WorkspaceAccess access;
  final String kind, title;
  @override
  State<ServiceOrderPage> createState() => _ServiceOrderPageState();
}

class _ServiceOrderPageState extends State<ServiceOrderPage> {
  String? pendingId, pendingKind, message, network, identitySelection;
  bool completed = false;
  Json? lastOrder;
  String? error;
  List<Json> choices = [];
  bool loading = true, busy = false;
  String get kind => widget.kind;
  String get storageKey => 'service-pending-' + widget.access.session.user.id;
  @override
  void initState() {
    super.initState();
    load();
  }

  String code(Json r) =>
      textOf(r['code'] ?? r['examType'] ?? r['service'] ?? r['id']);
  Future<void> load() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final saved = prefs.getString(storageKey)?.split('|');
      if (saved != null && saved.length == 2) {
        pendingId = saved[0];
        pendingKind = saved[1];
      }
      String? path;
      if (kind == 'NIN' || kind == 'BVN')
        path = '/student-services/identity-services';
      if (kind == 'PIN') path = '/student-services/result-pins/prices';
      if (kind == 'JAMB') path = '/student-services/jamb-services/prices';
      if (path != null) {
        final data = asMap(await widget.access.get(path));
        choices = asRows(data[kind == 'PIN' ? 'prices' : 'services']).where((
          r,
        ) {
          if (kind == 'NIN' || kind == 'BVN')
            return code(r).startsWith(kind + '_');
          if (kind == 'PIN')
            return r['isActive'] == true && (r['inStock'] as num? ?? 0) > 0;
          return true;
        }).toList();
      }
      if (mounted)
        setState(() {
          loading = false;
          error = null;
        });
    } catch (e) {
      if (mounted)
        setState(() {
          loading = false;
          error = e.toString();
        });
    }
  }

  Future<void> plans(String value) async {
    setState(() {
      network = value;
      busy = true;
      choices = [];
      error = null;
    });
    try {
      final r = asMap(
        await widget.access.get('/student-services/data-plans/' + value),
      );
      if (mounted) setState(() => choices = asRows(r['plans']));
    } catch (e) {
      if (mounted) setState(() => error = e.toString());
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> reconcile() async {
    setState(() {
      busy = true;
      message = null;
    });
    try {
      final rows = asRows(await widget.access.get('/student-services/orders'));
      final found = rows.where((r) => r['clientRequestId'] == pendingId);
      if (found.isNotEmpty) {
        final prefs = await SharedPreferences.getInstance();
        await prefs.remove(storageKey);
        if (mounted)
          setState(() {
            pendingId = null;
            pendingKind = null;
            message =
                'Order found: ' +
                textOf(found.first['status']) +
                '. See My service orders.';
          });
      } else if (mounted)
        setState(
          () => message =
              'No matching order yet. Retry the same details with the existing reference.',
        );
    } catch (e) {
      if (mounted) setState(() => message = e.toString());
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> submit(Json v) async {
    widget.access.requireOnline();
    if (busy || (pendingKind != null && pendingKind != kind))
      throw const FormatException('Reconcile the previous request first.');
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: const Text('Confirm purchase'),
        content: const Text(
          'This request may debit your wallet. Confirm the details before continuing.',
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
    if (confirmed != true || !mounted)
      throw const FormatException('Purchase cancelled.');
    setState(() {
      busy = true;
      message = null;
    });
    final id = pendingId ?? requestUuid();
    final prefs = await SharedPreferences.getInstance();
    try {
      if (!await prefs.setString(storageKey, id + '|' + kind))
        throw const FormatException('Could not save the request reference.');
      pendingId = id;
      pendingKind = kind;
      final identity = kind == 'NIN' || kind == 'BVN';
      final selection = textOf(v['selection']);
      final body = <String, dynamic>{
        'clientRequestId': id,
        'kind': identity ? 'IDENTITY' : kind,
        if (identity) 'identityService': selection,
        if (kind == 'PIN') 'examType': selection,
        if (kind == 'PIN') 'quantity': v['quantity'],
        if (kind == 'JAMB') 'service': selection,
        if (kind == 'JAMB') 'registrationNumber': v['registrationNumber'],
        if (kind == 'JAMB') 'candidateFullName': v['candidateFullName'],
        if (kind == 'JAMB') 'examYear': v['examYear'],
        if (kind == 'AIRTIME' || kind == 'DATA')
          'network': network ?? v['network'],
        if (kind == 'AIRTIME' || kind == 'DATA') 'phone': v['phone'],
        if (kind == 'AIRTIME') 'amount': v['amount'],
        if (kind == 'DATA') 'planId': selection,
        if (identity && selection.startsWith('BVN_')) 'bvn': v['identifier'],
        if (identity && selection.contains('_BY_PHONE_'))
          'identityPhone': v['identifier'],
        if (identity &&
            !selection.startsWith('BVN_') &&
            !selection.contains('_BY_PHONE_') &&
            selection != 'NIN_BY_DEMOGRAPHIC')
          'nin': v['identifier'],
        if (selection == 'NIN_BY_DEMOGRAPHIC') ...{
          'firstName': v['firstName'],
          'lastName': v['lastName'],
          'dob': v['dob'],
        },
      };
      final order = asMap(
        await widget.access.send('/student-services/orders', body),
      );
      await prefs.remove(storageKey);
      if (mounted)
        setState(() {
          pendingId = null;
          pendingKind = null;
          completed = true;
          lastOrder = order;
          message =
              'Order status: ' +
              textOf(order['status']) +
              '. See My service orders.';
        });
    } catch (e) {
      if (e is ApiException &&
          e.statusCode != null &&
          e.statusCode! >= 400 &&
          e.statusCode! < 500 &&
          e.statusCode != 409) {
        await prefs.remove(storageKey);
        pendingId = null;
        pendingKind = null;
      }
      throw FormatException(
        e.toString() +
            '\nCheck My service orders before making another purchase.',
      );
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final identity = kind == 'NIN' || kind == 'BVN';
    final options = choices
        .map(code)
        .where((s) => s.isNotEmpty)
        .toSet()
        .toList();
    final labels = <String, String>{
      for (final r in choices)
        code(r): [
          textOf(r['label'] ?? r['name'] ?? code(r)),
          if (r['priceNaira'] != null) '₦${r['priceNaira']}',
          if (r['unitPrice'] != null) '₦${r['unitPrice']}',
          if (r['price'] != null) '₦${r['price']}',
        ].join(' · '),
    };
    return WorkspaceFrame(
      title: widget.title,
      subtitle:
          'Review the details before submitting. Track the final status in My service orders.',
      children: [
        if (loading || busy) const LinearProgressIndicator(),
        if (error != null) ...[
          Text(error!),
          TextButton(onPressed: load, child: const Text('Retry')),
        ],
        if (pendingId != null)
          Card(
            child: ListTile(
              title: const Text('Previous request needs reconciliation'),
              subtitle: Text(pendingId!),
              trailing: TextButton(
                onPressed: busy ? null : reconcile,
                child: const Text('Check status'),
              ),
            ),
          ),
        if (message != null) Text(message!),
        if (completed || pendingId != null)
          TextButton.icon(
            onPressed: () => openWorkspace(
              context,
              ServiceOrdersPage(access: widget.access),
              'My service orders',
            ),
            icon: const Icon(Icons.receipt_long_outlined),
            label: const Text('View my service orders'),
          ),
        if (lastOrder?['hasVerificationSlip'] == true)
          FilledButton.icon(
            onPressed: () => ServiceOrdersPage(
              access: widget.access,
            ).download(context, textOf(lastOrder?['id'])),
            icon: const Icon(Icons.picture_as_pdf_outlined),
            label: const Text('Download verification PDF'),
          ),
        if (!loading && kind == 'DATA')
          DropdownButton<String>(
            value: network,
            hint: const Text('Choose network'),
            items: [
              for (final n in ['MTN', 'GLO', 'AIRTEL', '9MOBILE'])
                DropdownMenuItem(value: n, child: Text(n)),
            ],
            onChanged: (n) {
              if (n != null) plans(n);
            },
          ),
        if (!completed &&
            !loading &&
            error == null &&
            (kind == 'AIRTIME' || options.isNotEmpty))
          WorkspaceEditor(
            key: ValueKey(kind + (network ?? '') + options.join(',')),
            fields: [
              if (kind != 'AIRTIME')
                WorkspaceField(
                  'selection',
                  'Service option',
                  options: options,
                  optionLabels: labels,
                ),
              if (kind == 'PIN')
                const WorkspaceField('quantity', 'Quantity', number: true),
              if (kind == 'JAMB') ...[
                const WorkspaceField(
                  'registrationNumber',
                  'Registration number',
                ),
                const WorkspaceField(
                  'candidateFullName',
                  'Candidate name',
                  min: 3,
                ),
                const WorkspaceField('examYear', 'Exam year', number: true),
              ],
              if (kind == 'AIRTIME') ...[
                const WorkspaceField(
                  'network',
                  'Network',
                  options: ['MTN', 'GLO', 'AIRTEL', '9MOBILE'],
                ),
                const WorkspaceField('amount', 'Amount (₦)', number: true),
              ],
              if (kind == 'AIRTIME' || kind == 'DATA')
                const WorkspaceField('phone', 'Phone number', min: 11, max: 11),
              if (identity &&
                  identitySelection != null &&
                  identitySelection != 'NIN_BY_DEMOGRAPHIC')
                WorkspaceField(
                  'identifier',
                  identitySelection!.contains('_BY_PHONE_')
                      ? 'Registered phone'
                      : kind + ' number',
                  pattern: identitySelection!.contains('_BY_PHONE_')
                      ? r'^0[789][0-9]{9}$'
                      : r'^[0-9]{11}$',
                ),
              if (identitySelection == 'NIN_BY_DEMOGRAPHIC') ...[
                const WorkspaceField(
                  'firstName',
                  'First name',
                  min: 2,
                  max: 80,
                ),
                const WorkspaceField('lastName', 'Last name', min: 2, max: 80),
                const WorkspaceField(
                  'dob',
                  'Date of birth (YYYY-MM-DD)',
                  pattern: r'^\d{4}-\d{2}-\d{2}$',
                ),
              ],
            ],
            button: 'Review and purchase',
            onSave: submit,
            onChanged: (key, value) {
              if (key == 'selection' && identity)
                setState(() => identitySelection = value);
            },
          ),
        if (!loading && kind != 'AIRTIME' && options.isEmpty)
          const Text(
            'No options available. Check your connection and service availability.',
          ),
      ],
    );
  }
}
