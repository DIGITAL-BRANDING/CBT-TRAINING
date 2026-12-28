import 'dart:io';
import 'package:flutter/material.dart';
import '../services/offline_vault.dart';
import 'workspace_common.dart';
import 'teacher_workspace.dart' show openWorkspace;

class ResultChecksPage extends StatelessWidget {
  const ResultChecksPage({super.key});
  static const links = {
    'WAEC': 'https://www.waecdirect.org/default.aspx?lang=en',
    'NECO': 'https://results.neco.gov.ng/',
    'NABTEB': 'https://student.nabteb.gov.ng/exams/results',
    'JAMB': 'https://efacility.jamb.gov.ng/account/',
    'NBAIS': 'https://resultchecker.nbais.com.ng/',
  };
  @override
  Widget build(BuildContext context) => WorkspaceFrame(
    title: 'Result checks',
    subtitle:
        'Open the examination board’s official result portal in your browser.',
    children: [
      for (final e in links.entries)
        WorkspaceTile(
          title: e.key,
          subtitle: 'Official result portal',
          icon: Icons.open_in_new,
          onTap: () async {
            try {
              await Process.start('explorer.exe', [e.value]);
            } catch (error) {
              if (context.mounted)
                ScaffoldMessenger.of(
                  context,
                ).showSnackBar(SnackBar(content: Text(error.toString())));
            }
          },
        ),
    ],
  );
}

class QuestionBankPage extends StatefulWidget {
  const QuestionBankPage({
    super.key,
    required this.access,
    this.initialSubject = '',
  });
  final WorkspaceAccess access;
  final String initialSubject;
  @override
  State<QuestionBankPage> createState() => _QuestionBankPageState();
}

class _QuestionBankPageState extends State<QuestionBankPage> {
  String query = '/questions?limit=20';
  int page = 1;
  String exam = '', subject = '', year = '';
  @override
  void initState() {
    super.initState();
    if (widget.initialSubject.isNotEmpty) {
      exam = 'JAMB';
      subject = widget.initialSubject;
      query = '/questions?limit=20&exam=JAMB&subject=$subject';
    }
  }

  void search() {
    final params = <String, String>{
      'limit': '20',
      'page': page.toString(),
      if (exam.isNotEmpty) 'exam': exam,
      if (subject.isNotEmpty) 'subject': subject,
      if (year.isNotEmpty) 'year': year,
    };
    setState(() => query = '/questions?' + Uri(queryParameters: params).query);
  }

  Future<void> check(String id, String label) async {
    try {
      final result = asMap(
        await widget.access.send('/questions/$id/check', {'label': label}),
      );
      if (mounted)
        showDialog<void>(
          context: context,
          builder: (c) => AlertDialog(
            title: Text(
              result['correct'] == true ? 'Correct answer' : 'Answer checked',
            ),
            content: Text(
              'Correct option: ' +
                  textOf(result['correctLabel']) +
                  '\n' +
                  textOf(result['explanation']),
            ),
            actions: [
              TextButton(
                onPressed: () => Navigator.pop(c),
                child: const Text('Close'),
              ),
            ],
          ),
        );
    } catch (e) {
      if (mounted)
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(e.toString())));
    }
  }

  @override
  Widget build(BuildContext context) => WorkspaceFrame(
    title: 'Question bank',
    subtitle: 'Browse published questions by examination, subject and year.',
    children: [
      Wrap(
        spacing: 12,
        runSpacing: 12,
        children: [
          SizedBox(
            width: 180,
            child: DropdownButtonFormField<String>(
              initialValue: '',
              decoration: const InputDecoration(labelText: 'Exam'),
              items: [
                const DropdownMenuItem(value: '', child: Text('All exams')),
                for (final v in ['JAMB', 'WAEC', 'NECO'])
                  DropdownMenuItem(value: v, child: Text(v)),
              ],
              onChanged: (v) => exam = v ?? '',
            ),
          ),
          SizedBox(
            width: 200,
            child: TextField(
              decoration: const InputDecoration(
                labelText: 'Subject code or name',
              ),
              onChanged: (v) => subject = v.trim(),
            ),
          ),
          SizedBox(
            width: 110,
            child: TextField(
              decoration: const InputDecoration(labelText: 'Year'),
              keyboardType: TextInputType.number,
              onChanged: (v) => year = v.trim(),
            ),
          ),
          FilledButton(
            onPressed: () {
              page = 1;
              search();
            },
            child: const Text('Search'),
          ),
        ],
      ),
      const SizedBox(height: 20),
      WorkspaceResource(
        access: widget.access,
        path: query,
        builder: (context, data, _) {
          final rows = asRows(asMap(data)['items']);
          final total = asMap(data)['total'] as num? ?? 0;
          return Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text('$total questions'),
              if (rows.isEmpty) const Text('No questions match these filters.'),
              for (final r in rows)
                _QuestionCard(
                  key: ValueKey(textOf(r['id'])),
                  row: r,
                  check: check,
                ),
              Row(
                children: [
                  TextButton(
                    onPressed: page > 1
                        ? () {
                            page--;
                            search();
                          }
                        : null,
                    child: const Text('Previous page'),
                  ),
                  Text('Page $page'),
                  TextButton(
                    onPressed: page * 20 < total
                        ? () {
                            page++;
                            search();
                          }
                        : null,
                    child: const Text('Next page'),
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

class ScienceClassPage extends StatelessWidget {
  const ScienceClassPage({super.key, required this.access});
  final WorkspaceAccess access;
  @override
  Widget build(BuildContext context) => WorkspaceFrame(
    title: 'Science class',
    subtitle: 'Browse published JAMB questions by science subject.',
    children: [
      for (final subject in const [
        ('Biology', 'BIO'),
        ('Chemistry', 'CHM'),
        ('Mathematics', 'MTH'),
        ('Physics', 'PHY'),
      ])
        WorkspaceTile(
          title: subject.$1,
          subtitle: 'Open subject questions',
          icon: Icons.science_outlined,
          onTap: () => openWorkspace(
            context,
            QuestionBankPage(access: access, initialSubject: subject.$2),
            subject.$1,
          ),
        ),
    ],
  );
}

class _QuestionCard extends StatefulWidget {
  const _QuestionCard({super.key, required this.row, required this.check});
  final Json row;
  final Future<void> Function(String, String) check;
  @override
  State<_QuestionCard> createState() => _QuestionCardState();
}

class _QuestionCardState extends State<_QuestionCard> {
  String? selected;
  @override
  Widget build(BuildContext context) => Card(
    child: Padding(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            textOf(asMap(widget.row['subject'])['name']) +
                ' · ' +
                textOf(widget.row['year']),
          ),
          Text(
            textOf(widget.row['stem']),
            style: Theme.of(context).textTheme.titleMedium,
          ),
          for (final o in asRows(widget.row['options']))
            RadioListTile<String>(
              value: textOf(o['label']),
              groupValue: selected,
              onChanged: (v) => setState(() => selected = v),
              title: Text(textOf(o['label']) + '. ' + textOf(o['text'])),
            ),
          TextButton(
            onPressed: selected == null
                ? null
                : () => widget.check(textOf(widget.row['id']), selected!),
            child: const Text('Check answer'),
          ),
        ],
      ),
    ),
  );
}

class LocalResultsPage extends StatelessWidget {
  const LocalResultsPage({
    super.key,
    required this.vault,
    required this.userId,
  });
  final OfflineVault vault;
  final String userId;
  @override
  Widget build(BuildContext context) => WorkspaceFrame(
    title: 'My results',
    subtitle: 'Results saved on this device, including offline submissions.',
    children: [
      FutureBuilder<List<Json>>(
        future: vault.results(userId),
        builder: (context, snapshot) {
          if (snapshot.hasError) return Text(snapshot.error.toString());
          if (!snapshot.hasData) return const LinearProgressIndicator();
          final rows = snapshot.data!;
          if (rows.isEmpty)
            return const Text('No saved results on this device yet.');
          return Column(
            children: [
              for (final r in rows)
                Card(
                  child: ListTile(
                    title: Text(textOf(r['exam']) + ' · ' + textOf(r['mode'])),
                    subtitle: Text(
                      'Score: ' +
                          textOf(r['totalScore']) +
                          ' / ' +
                          textOf(r['maxScore']) +
                          '\n' +
                          textOf(r['submittedAt']),
                    ),
                    isThreeLine: true,
                  ),
                ),
            ],
          );
        },
      ),
    ],
  );
}
