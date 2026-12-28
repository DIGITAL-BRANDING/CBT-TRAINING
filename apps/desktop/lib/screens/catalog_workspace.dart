import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../services/api_client.dart';
import 'service_workspace.dart' show requestUuid;
import 'teacher_workspace.dart' show openWorkspace;
import 'workspace_common.dart';

class EducationNewsPage extends StatefulWidget {
  const EducationNewsPage({super.key, required this.api});
  final ApiClient api;
  @override
  State<EducationNewsPage> createState() => _EducationNewsPageState();
}

class _EducationNewsPageState extends State<EducationNewsPage> {
  String category = '', search = '';
  int page = 1;
  final searchController = TextEditingController();
  String get path =>
      '/news?' +
      Uri(
        queryParameters: {
          'page': '$page',
          'limit': '30',
          if (category.isNotEmpty) 'category': category,
          if (search.isNotEmpty) 'search': search,
        },
      ).query;
  static const cacheKey = 'desktop.educationNews.public.v1';
  late Future<({dynamic rows, bool cached})> data = load();

  Future<void> saveNews(dynamic rows) async {
    try {
      await SharedPreferencesAsync().setString(cacheKey, jsonEncode(rows));
    } catch (_) {}
  }

  Future<({dynamic rows, bool cached})> load() async {
    final currentPath = path;
    final currentCategory = category;
    final currentSearch = search.toLowerCase();
    final currentPage = page;
    try {
      final rows = await widget.api.getJson(currentPath);
      if (currentPage == 1 &&
          currentCategory.isEmpty &&
          currentSearch.isEmpty) {
        unawaited(saveNews(rows));
      }
      return (rows: rows, cached: false);
    } catch (_) {
      if (currentPage != 1) rethrow;
      final saved = await SharedPreferencesAsync().getString(cacheKey);
      if (saved == null) rethrow;
      final now = DateTime.now();
      final rows = asRows(jsonDecode(saved)).where((row) {
        final expiry = DateTime.tryParse(textOf(row['expiresAt']));
        if (expiry != null && !expiry.isAfter(now)) return false;
        if (currentCategory.isNotEmpty && row['category'] != currentCategory)
          return false;
        return currentSearch.isEmpty ||
            ['title', 'summary', 'sourceName'].any(
              (key) => textOf(row[key]).toLowerCase().contains(currentSearch),
            );
      }).toList();
      return (rows: rows, cached: true);
    }
  }

  @override
  void dispose() {
    searchController.dispose();
    super.dispose();
  }

  void reload() => setState(() => data = load());
  Future<void> openSource(String value) async {
    final uri = Uri.tryParse(value);
    if (uri == null ||
        !['https', 'http'].contains(uri.scheme) ||
        uri.host.isEmpty ||
        uri.userInfo.isNotEmpty)
      return;
    try {
      await Process.start('explorer.exe', [uri.toString()]);
    } catch (_) {
      if (mounted)
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Could not open the source link.')),
        );
    }
  }

  @override
  Widget build(BuildContext context) => WorkspaceFrame(
    title: 'Education news',
    subtitle: 'Published education updates, admissions and scholarships.',
    children: [
      Wrap(
        spacing: 10,
        runSpacing: 10,
        crossAxisAlignment: WrapCrossAlignment.center,
        children: [
          DropdownButton<String>(
            value: category,
            items: [
              for (final c in const [
                '',
                'JAMB',
                'WAEC',
                'NECO',
                'ADMISSION',
                'SCHOLARSHIP',
                'GENERAL',
              ])
                DropdownMenuItem(
                  value: c,
                  child: Text(c.isEmpty ? 'All categories' : c),
                ),
            ],
            onChanged: (v) {
              category = v ?? '';
              page = 1;
              reload();
            },
          ),
          SizedBox(
            width: 240,
            child: TextField(
              controller: searchController,
              decoration: const InputDecoration(labelText: 'Search news'),
              onSubmitted: (_) {
                search = searchController.text.trim();
                page = 1;
                reload();
              },
            ),
          ),
          FilledButton(
            onPressed: () {
              search = searchController.text.trim();
              page = 1;
              reload();
            },
            child: const Text('Search'),
          ),
          IconButton(
            onPressed: reload,
            tooltip: 'Refresh',
            icon: const Icon(Icons.refresh),
          ),
        ],
      ),
      FutureBuilder<({dynamic rows, bool cached})>(
        future: data,
        builder: (context, snapshot) {
          if (snapshot.connectionState == ConnectionState.waiting)
            return const LinearProgressIndicator();
          if (snapshot.hasError)
            return const Text(
              'Could not load news. Check your connection and refresh.',
            );
          final rows = asRows(snapshot.data?.rows);
          return Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              if (snapshot.data?.cached == true)
                const Text('Showing saved news. Connect to refresh.'),
              if (rows.isEmpty)
                const Text('No published news matches your search.'),
              for (final row in rows)
                Card(
                  child: Padding(
                    padding: const EdgeInsets.all(18),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          '${textOf(row['category'])} · ${textOf(row['sourceName'])}',
                          style: Theme.of(context).textTheme.labelMedium,
                        ),
                        Text(
                          textOf(row['title']),
                          style: Theme.of(context).textTheme.titleLarge,
                        ),
                        const SizedBox(height: 8),
                        Text(textOf(row['summary'])),
                        if (textOf(row['sourceUrl']).isNotEmpty)
                          TextButton.icon(
                            onPressed: () =>
                                openSource(textOf(row['sourceUrl'])),
                            icon: const Icon(Icons.open_in_new),
                            label: const Text('Read source'),
                          ),
                      ],
                    ),
                  ),
                ),
              Row(
                children: [
                  TextButton(
                    onPressed: page > 1
                        ? () {
                            page--;
                            reload();
                          }
                        : null,
                    child: const Text('Previous'),
                  ),
                  Text('Page $page'),
                  TextButton(
                    onPressed: rows.length == 30
                        ? () {
                            page++;
                            reload();
                          }
                        : null,
                    child: const Text('Next'),
                  ),
                ],
              ),
            ],
          );
        },
      ),
    ],
  );
}

class BooksPage extends StatefulWidget {
  const BooksPage({super.key, required this.access});
  final WorkspaceAccess access;
  @override
  State<BooksPage> createState() => _BooksPageState();
}

class _BooksPageState extends State<BooksPage> {
  bool mine = false, busy = false;
  String query = '';
  int refresh = 0;
  Future<void> buy(Json book) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Confirm book purchase'),
        content: Text(
          'Buy ${textOf(book['title'])} for ${money(book['priceKobo'])} from your wallet?',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(context, true),
            child: const Text('Confirm purchase'),
          ),
        ],
      ),
    );
    if (confirmed != true || !mounted || busy) return;
    setState(() => busy = true);
    try {
      await widget.access.send('/library/books/${textOf(book['id'])}/buy');
      if (mounted)
        setState(() {
          mine = true;
          refresh++;
        });
    } catch (_) {
      if (mounted)
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Check My books and wallet history before retrying.'),
          ),
        );
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => WorkspaceFrame(
    title: 'Books and resources',
    subtitle:
        'Browse published learning resources or open your purchased books.',
    children: [
      Wrap(
        spacing: 8,
        children: [
          ChoiceChip(
            label: const Text('All books'),
            selected: !mine,
            onSelected: (_) => setState(() {
              mine = false;
              refresh++;
            }),
          ),
          ChoiceChip(
            label: const Text('My books'),
            selected: mine,
            onSelected: (_) => setState(() {
              mine = true;
              refresh++;
            }),
          ),
        ],
      ),
      TextField(
        decoration: const InputDecoration(labelText: 'Search title or author'),
        onChanged: (v) => setState(() => query = v.trim().toLowerCase()),
      ),
      const SizedBox(height: 14),
      WorkspaceResource(
        key: ValueKey('$mine-$refresh'),
        access: widget.access,
        path: mine ? '/library/mine' : '/library/books',
        builder: (context, data, _) {
          final rows = asRows(data)
              .where(
                (b) => '${textOf(b['title'])} ${textOf(b['author'])}'
                    .toLowerCase()
                    .contains(query),
              )
              .toList();
          return Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              if (rows.isEmpty) const Text('No books found.'),
              for (final book in rows)
                Card(
                  child: ListTile(
                    title: Text(textOf(book['title'])),
                    subtitle: Text(
                      '${textOf(book['author'])}\n${textOf(book['description'])}',
                    ),
                    isThreeLine: true,
                    trailing: mine || book['priceKobo'] == 0
                        ? TextButton(
                            onPressed: () => openWorkspace(
                              context,
                              BookReaderPage(
                                access: widget.access,
                                id: textOf(book['id']),
                              ),
                              textOf(book['title']),
                            ),
                            child: const Text('Read'),
                          )
                        : TextButton(
                            onPressed: busy ? null : () => buy(book),
                            child: Text('Buy ${money(book['priceKobo'])}'),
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

class BookReaderPage extends StatelessWidget {
  const BookReaderPage({super.key, required this.access, required this.id});
  final WorkspaceAccess access;
  final String id;
  Future<void> download(BuildContext context) async {
    try {
      access.requireOnline();
      final bytes = await access.api.authenticatedPdf(
        '/library/books/$id/file',
        access.token,
      );
      final home = Platform.environment['USERPROFILE'];
      if (home == null)
        throw const FileSystemException('Downloads unavailable');
      final dir = Directory('$home\\Downloads');
      await dir.create(recursive: true);
      final file = File('${dir.path}\\Kindness-Book-$id.pdf');
      await file.writeAsBytes(bytes, flush: true);
      if (context.mounted)
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text('Saved to ${file.path}')));
    } catch (e) {
      if (context.mounted)
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(e.toString())));
    }
  }

  @override
  Widget build(BuildContext context) => WorkspaceFrame(
    title: 'Book reader',
    subtitle: 'Read your available learning resource.',
    children: [
      WorkspaceResource(
        access: access,
        path: '/library/books/$id/read',
        builder: (context, data, _) {
          final book = asMap(data);
          return Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                textOf(book['title']),
                style: Theme.of(context).textTheme.headlineSmall,
              ),
              Text(textOf(book['author'])),
              if (book['hasFile'] == true)
                OutlinedButton.icon(
                  onPressed: () => download(context),
                  icon: const Icon(Icons.download),
                  label: const Text('Save PDF'),
                ),
              SelectableText(textOf(book['content'])),
            ],
          );
        },
      ),
    ],
  );
}

class HelpDeskPage extends StatefulWidget {
  const HelpDeskPage({super.key, required this.access});
  final WorkspaceAccess access;
  @override
  State<HelpDeskPage> createState() => _HelpDeskPageState();
}

class _HelpDeskPageState extends State<HelpDeskPage> {
  int refresh = 0;
  Future<void> request(Json service) async {
    await Navigator.of(context).push<void>(
      MaterialPageRoute(
        builder: (_) => Scaffold(
          appBar: AppBar(title: const Text('Request help')),
          body: SafeArea(
            child: HelpRequestPage(access: widget.access, service: service),
          ),
        ),
      ),
    );
    if (mounted) setState(() => refresh++);
  }

  @override
  Widget build(BuildContext context) => WorkspaceFrame(
    title: 'Student help desk',
    subtitle: 'Send a request to our team and follow its progress.',
    children: [
      WorkspaceResource(
        access: widget.access,
        path: '/assist/services',
        builder: (context, data, _) {
          final services = asRows(data);
          return Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              if (services.isEmpty)
                const Text('No help services are currently available.'),
              for (final s in services)
                Card(
                  child: ListTile(
                    title: Text(textOf(s['title'])),
                    subtitle: Text(
                      '${textOf(s['description'])}\n${s['priceKobo'] == 0 ? 'Free' : money(s['priceKobo'])}',
                    ),
                    isThreeLine: true,
                    trailing: TextButton(
                      onPressed: () => request(s),
                      child: const Text('Request'),
                    ),
                  ),
                ),
            ],
          );
        },
      ),
      const SizedBox(height: 20),
      Text('My requests', style: Theme.of(context).textTheme.titleLarge),
      WorkspaceResource(
        key: ValueKey(refresh),
        access: widget.access,
        path: '/assist/requests',
        builder: (context, data, reload) {
          final rows = asRows(data);
          return Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              TextButton.icon(
                onPressed: reload,
                icon: const Icon(Icons.refresh),
                label: const Text('Refresh requests'),
              ),
              if (rows.isEmpty) const Text('No help requests yet.'),
              for (final r in rows)
                Card(
                  child: ListTile(
                    title: Text(textOf(asMap(r['service'])['title'])),
                    subtitle: Text(
                      '${textOf(r['status'])}\n${textOf(r['response'])}',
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

class HelpRequestPage extends StatefulWidget {
  const HelpRequestPage({
    super.key,
    required this.access,
    required this.service,
  });
  final WorkspaceAccess access;
  final Json service;
  @override
  State<HelpRequestPage> createState() => _HelpRequestPageState();
}

class _HelpRequestPageState extends State<HelpRequestPage> {
  final id = requestUuid();
  bool consent = false;
  @override
  Widget build(BuildContext context) => WorkspaceFrame(
    title: textOf(widget.service['title']),
    subtitle:
        'Cost: ${widget.service['priceKobo'] == 0 ? 'Free' : money(widget.service['priceKobo'])}. Never enter a portal password.',
    children: [
      CheckboxListTile(
        value: consent,
        onChanged: (v) => setState(() => consent = v ?? false),
        title: const Text(
          'I consent to staff using these details to complete my request.',
        ),
      ),
      WorkspaceEditor(
        fields: const [
          WorkspaceField('fullName', 'Candidate full name', min: 3, max: 120),
          WorkspaceField('examNumber', 'Exam number', optional: true, max: 40),
          WorkspaceField('examYear', 'Exam year', optional: true, number: true),
          WorkspaceField(
            'note',
            'Additional details',
            optional: true,
            max: 1000,
            lines: 3,
          ),
        ],
        button: 'Send request',
        onSave: (values) async {
          if (!consent) throw const ApiException('Consent is required.');
          await widget.access.send('/assist/requests', {
            ...values,
            'clientRequestId': id,
            'serviceId': widget.service['id'],
            'consent': true,
          });
        },
      ),
    ],
  );
}
