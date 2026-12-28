import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'workspace_common.dart';

void openWorkspace(BuildContext context, Widget page, String title) {
  Navigator.of(context).push(
    MaterialPageRoute<void>(
      builder: (_) => Scaffold(
        appBar: AppBar(title: Text(title)),
        body: SafeArea(child: page),
      ),
    ),
  );
}

const levels = ['PRIMARY', 'JSS', 'SSS', 'TERTIARY', 'JAMB', 'OTHER'];

class TeacherProfilePage extends StatelessWidget {
  const TeacherProfilePage({super.key, required this.access});
  final WorkspaceAccess access;
  Future<void> upload(BuildContext context, VoidCallback reload) async {
    try {
      access.requireOnline();
      final path = await const MethodChannel(
        'kindness.one/files',
      ).invokeMethod<String>('pickTeacherDocument');
      if (path == null || !context.mounted) return;
      await access.api.uploadDocument(
        '/teachers/me/document',
        access.token,
        path,
      );
      if (context.mounted) reload();
    } catch (e) {
      if (context.mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(e.toString())));
      }
    }
  }

  @override
  Widget build(BuildContext context) => WorkspaceFrame(
    title: 'Teacher profile',
    subtitle:
        'Maintain your teaching details. Changes return your profile for staff review.',
    children: [
      WorkspaceResource(
        access: access,
        path: '/teachers/me',
        builder: (context, data, reload) {
          final p = asMap(asMap(data)['profile']);
          return Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              if (p.isNotEmpty)
                Padding(
                  padding: const EdgeInsets.only(bottom: 12),
                  child: Text('Review status: ${textOf(p['status'])}'),
                ),
              if (p.isNotEmpty)
                Padding(
                  padding: const EdgeInsets.only(bottom: 12),
                  child: OutlinedButton.icon(
                    onPressed: () => upload(context, reload),
                    icon: const Icon(Icons.upload_file),
                    label: Text(
                      p['documentId'] == null
                          ? 'Upload ID or certificate'
                          : 'Replace ID or certificate',
                    ),
                  ),
                ),
              WorkspaceEditor(
                initial: {
                  ...p,
                  if (p['feeKobo'] is num)
                    'feeNaira': (p['feeKobo'] as num) ~/ 100,
                },
                fields: const [
                  WorkspaceField(
                    'headline',
                    'Professional headline',
                    min: 5,
                    max: 100,
                  ),
                  WorkspaceField(
                    'bio',
                    'Teaching biography',
                    min: 20,
                    max: 1500,
                    lines: 4,
                  ),
                  WorkspaceField(
                    'qualifications',
                    'Qualifications',
                    min: 3,
                    max: 500,
                    lines: 2,
                  ),
                  WorkspaceField(
                    'teacherType',
                    'Teacher type',
                    options: ['ISLAMIC', 'WESTERN', 'BOTH', 'VOCATIONAL'],
                  ),
                  WorkspaceField(
                    'teachingTrack',
                    'Teaching field',
                    optional: true,
                    options: [
                      'SCIENCE',
                      'ART',
                      'COMMERCIAL',
                      'SOCIAL_SCIENCE',
                      'TECHNICAL',
                      'VOCATIONAL',
                      'GENERAL',
                      'ISLAMIC',
                    ],
                  ),
                  WorkspaceField(
                    'subjects',
                    'Subjects or courses',
                    min: 2,
                    max: 500,
                    list: true,
                  ),
                  WorkspaceField(
                    'levels',
                    'Levels: PRIMARY, JSS, SSS, TERTIARY, JAMB, OTHER',
                    list: true,
                  ),
                  WorkspaceField(
                    'islamicSubjects',
                    'Islamic subjects',
                    optional: true,
                    list: true,
                  ),
                  WorkspaceField(
                    'yearsExperience',
                    'Years of experience',
                    number: true,
                    optional: true,
                  ),
                  WorkspaceField('institution', 'Institution', optional: true),
                  WorkspaceField(
                    'teachingLanguages',
                    'Teaching languages',
                    optional: true,
                    list: true,
                  ),
                  WorkspaceField('phone', 'Phone number', min: 11, max: 11),
                  WorkspaceField(
                    'whatsapp',
                    'WhatsApp number',
                    min: 11,
                    max: 11,
                    optional: true,
                  ),
                  WorkspaceField(
                    'availableDays',
                    'Available days (MONDAY to SUNDAY)',
                    optional: true,
                    list: true,
                  ),
                  WorkspaceField('state', 'State', min: 2, max: 40),
                  WorkspaceField('town', 'Town', min: 2, max: 60),
                  WorkspaceField(
                    'mode',
                    'Lesson format',
                    options: ['ONLINE', 'PHYSICAL', 'BOTH'],
                  ),
                  WorkspaceField(
                    'feeNaira',
                    'Fee per lesson (₦)',
                    number: true,
                  ),
                ],
                onSave: (v) async {
                  await access.send('/teachers/me', v, 'PUT');
                  if (context.mounted) reload();
                },
                button: 'Save profile',
              ),
            ],
          );
        },
      ),
    ],
  );
}

class TeacherAssessmentPage extends StatelessWidget {
  const TeacherAssessmentPage({super.key, required this.access});
  final WorkspaceAccess access;
  @override
  Widget build(BuildContext context) => WorkspaceFrame(
    title: 'Teaching assessment',
    subtitle:
        'Submit a teaching demonstration for staff review. This is separate from student CBT practice.',
    children: [
      WorkspaceResource(
        access: access,
        path: '/teachers/me',
        builder: (context, data, _) {
          final p = asMap(asMap(data)['profile']);
          final subjects = (p['subjects'] as List? ?? []).map(textOf).toList();
          final selectedLevels = (p['levels'] as List? ?? [])
              .map(textOf)
              .toList();
          if (subjects.isEmpty || selectedLevels.isEmpty)
            return const Text('Complete your teacher profile first.');
          return WorkspaceResource(
            access: access,
            path: '/teachers/assessments',
            builder: (context, history, reload) {
              final items = asRows(history);
              final pending = items.any((r) => r['status'] == 'PENDING');
              return Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  if (pending)
                    const Text('Your assessment is awaiting staff review.')
                  else
                    WorkspaceEditor(
                      fields: [
                        WorkspaceField('subject', 'Subject', options: subjects),
                        WorkspaceField(
                          'level',
                          'Level',
                          options: selectedLevels,
                        ),
                        const WorkspaceField(
                          'topic',
                          'Topic',
                          min: 3,
                          max: 120,
                        ),
                        const WorkspaceField(
                          'learningGoals',
                          'Learning goals',
                          min: 20,
                          max: 1500,
                          lines: 3,
                        ),
                        const WorkspaceField(
                          'lessonPlan',
                          'Lesson plan',
                          min: 80,
                          max: 4000,
                          lines: 5,
                        ),
                        const WorkspaceField(
                          'evaluationPlan',
                          'Evaluation plan',
                          min: 30,
                          max: 2000,
                          lines: 3,
                        ),
                        const WorkspaceField(
                          'inclusionPlan',
                          'Inclusion plan',
                          min: 30,
                          max: 1500,
                          lines: 3,
                        ),
                      ],
                      button: 'Submit for review',
                      onSave: (v) async {
                        await access.send('/teachers/assessments', v);
                        if (context.mounted) reload();
                      },
                    ),
                  const SizedBox(height: 20),
                  Text(
                    'Assessment history',
                    style: Theme.of(context).textTheme.titleLarge,
                  ),
                  if (items.isEmpty) const Text('No assessments yet.'),
                  for (final r in items)
                    Card(
                      child: ListTile(
                        title: Text(textOf(r['topic'])),
                        subtitle: Text(
                          '${textOf(r['subject'])} · ${textOf(r['status'])}\n${textOf(r['adminNote'])}',
                        ),
                      ),
                    ),
                ],
              );
            },
          );
        },
      ),
    ],
  );
}

class LessonRequestsPage extends StatelessWidget {
  const LessonRequestsPage({
    super.key,
    required this.access,
    required this.asTeacher,
  });
  final WorkspaceAccess access;
  final bool asTeacher;
  Future<void> action(
    BuildContext context,
    String id,
    String action,
    VoidCallback reload,
  ) async {
    String reason = '';
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (c) => StatefulBuilder(
        builder: (c, setDialogState) => AlertDialog(
          title: Text('$action lesson?'),
          content: action == 'DISPUTE'
              ? TextField(
                  maxLength: 1000,
                  maxLines: 3,
                  decoration: const InputDecoration(
                    labelText: 'Explain the problem',
                  ),
                  onChanged: (v) => setDialogState(() => reason = v.trim()),
                )
              : const Text('Confirm this action before continuing.'),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(c, false),
              child: const Text('Cancel'),
            ),
            FilledButton(
              onPressed: action == 'DISPUTE' && reason.isEmpty
                  ? null
                  : () => Navigator.pop(c, true),
              child: const Text('Confirm'),
            ),
          ],
        ),
      ),
    );
    if (confirmed != true || !context.mounted) return;
    try {
      await access.send('/teachers/lessons/$id', {
        'action': action,
        if (reason.isNotEmpty) 'reason': reason,
      });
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
    title: asTeacher ? 'Lesson requests' : 'My lesson requests',
    subtitle: asTeacher
        ? 'Review requests from learners.'
        : 'Track your teaching support requests.',
    children: [
      WorkspaceResource(
        access: access,
        path: '/teachers/lessons',
        builder: (context, data, reload) {
          final rows = asRows(
            asMap(data)[asTeacher ? 'asTeacher' : 'asStudent'],
          );
          if (rows.isEmpty) return const Text('No lesson requests yet.');
          return Column(
            children: [
              for (final r in rows)
                Card(
                  child: Padding(
                    padding: const EdgeInsets.all(16),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        Text(
                          '${textOf(r['subject'])} · ${textOf(r[asTeacher ? 'studentName' : 'teacherName'])}',
                          style: Theme.of(context).textTheme.titleMedium,
                        ),
                        Text(
                          '${textOf(r['status'])} · ${money(r['totalKobo'])} · ${textOf(r['lessons'])} lesson(s)',
                        ),
                        Text(textOf(r['message'])),
                        if (r['status'] == 'REQUESTED')
                          Wrap(
                            spacing: 8,
                            children: [
                              for (final a
                                  in (asTeacher
                                      ? ['ACCEPT', 'DECLINE']
                                      : ['CANCEL']))
                                TextButton(
                                  onPressed: () => action(
                                    context,
                                    textOf(r['id']),
                                    a,
                                    reload,
                                  ),
                                  child: Text(a),
                                ),
                            ],
                          ),
                        if (!asTeacher && r['status'] == 'ACCEPTED')
                          FilledButton(
                            onPressed: () =>
                                action(context, textOf(r['id']), 'PAY', reload),
                            child: const Text('Pay for lesson'),
                          ),
                        if (!asTeacher && r['status'] == 'ACCEPTED')
                          TextButton(
                            onPressed: () => action(
                              context,
                              textOf(r['id']),
                              'CANCEL',
                              reload,
                            ),
                            child: const Text('Cancel request'),
                          ),
                        if (r['status'] == 'PAID' ||
                            (asTeacher && r['status'] == 'DISPUTED'))
                          Wrap(
                            spacing: 8,
                            children: [
                              for (final a
                                  in (asTeacher
                                      ? ['REFUND']
                                      : ['CONFIRM', 'DISPUTE']))
                                TextButton(
                                  onPressed: () => action(
                                    context,
                                    textOf(r['id']),
                                    a,
                                    reload,
                                  ),
                                  child: Text(a),
                                ),
                            ],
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

class TeacherDirectoryPage extends StatelessWidget {
  const TeacherDirectoryPage({super.key, required this.access});
  final WorkspaceAccess access;
  @override
  Widget build(BuildContext context) => WorkspaceFrame(
    title: 'Find a teacher',
    subtitle: 'Browse approved teachers and request a lesson.',
    children: [
      WorkspaceResource(
        access: access,
        path: '/teachers',
        builder: (context, data, _) {
          final rows = asRows(data);
          if (rows.isEmpty)
            return const Text('No approved teachers are available yet.');
          return Column(
            children: [
              for (final r in rows)
                WorkspaceTile(
                  title: textOf(r['name']),
                  subtitle:
                      '${textOf(r['headline'])} · ${money(r['feeKobo'])} per lesson',
                  icon: Icons.school_outlined,
                  onTap: () => openWorkspace(
                    context,
                    LessonBookingPage(access: access, teacher: r),
                    'Request lesson',
                  ),
                ),
            ],
          );
        },
      ),
    ],
  );
}

class LessonBookingPage extends StatefulWidget {
  const LessonBookingPage({
    super.key,
    required this.access,
    required this.teacher,
  });
  final WorkspaceAccess access;
  final Json teacher;
  @override
  State<LessonBookingPage> createState() => _LessonBookingPageState();
}

class _LessonBookingPageState extends State<LessonBookingPage> {
  bool under18 = false;
  bool consent = false;
  @override
  Widget build(BuildContext context) => WorkspaceFrame(
    title: 'Request a lesson',
    subtitle:
        'Teacher: ${textOf(widget.teacher['name'])}. Payment follows acceptance.',
    children: [
      SwitchListTile(
        title: const Text('Learner is under 18'),
        value: under18,
        onChanged: (v) => setState(() {
          under18 = v;
          consent = false;
        }),
      ),
      if (under18)
        CheckboxListTile(
          title: const Text('Parent or guardian consents to this request'),
          value: consent,
          onChanged: (v) => setState(() => consent = v ?? false),
        ),
      WorkspaceEditor(
        fields: [
          WorkspaceField(
            'subject',
            'Subject',
            options: (widget.teacher['subjects'] as List? ?? [])
                .map(textOf)
                .toList(),
          ),
          const WorkspaceField(
            'message',
            'Learning support needed',
            min: 10,
            max: 1000,
            lines: 3,
          ),
          const WorkspaceField('lessons', 'Number of lessons', number: true),
          WorkspaceField(
            'mode',
            'Format',
            options: widget.teacher['mode'] == 'BOTH'
                ? ['ONLINE', 'PHYSICAL']
                : [textOf(widget.teacher['mode'])],
          ),
          const WorkspaceField(
            'contactPhone',
            'Contact phone',
            min: 11,
            max: 11,
          ),
          if (under18)
            const WorkspaceField(
              'guardianName',
              'Guardian name',
              min: 3,
              max: 120,
            ),
        ],
        button: 'Request lesson',
        onSave: (v) async {
          if (under18 && !consent)
            throw const FormatException('Guardian consent is required.');
          await widget.access.send('/teachers/lessons', {
            ...v,
            'teacherId': widget.teacher['id'],
            'under18': under18,
            if (under18) 'guardianConsent': consent,
          });
        },
      ),
    ],
  );
}
