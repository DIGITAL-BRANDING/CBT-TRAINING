import 'package:flutter/material.dart';
import '../services/api_client.dart';
import '../models/app_user.dart';

typedef Json = Map<String, dynamic>;
Json asMap(dynamic value) =>
    value is Map ? Map<String, dynamic>.from(value) : {};
List<Json> asRows(dynamic value) =>
    value is List ? value.whereType<Map>().map(asMap).toList() : [];
String textOf(dynamic value) => value?.toString() ?? '';
String money(dynamic kobo) =>
    '₦' + ((num.tryParse(textOf(kobo)) ?? 0) / 100).toStringAsFixed(2);

class WorkspaceAccess {
  const WorkspaceAccess(this.api, this.session);
  final ApiClient api;
  final AuthSession session;
  String get token => session.accessToken;
  void requireOnline() {
    if (session.isOffline || token.isEmpty) {
      throw const ApiException(
        'Connect and sign in online to use this service.',
      );
    }
  }

  Future<dynamic> get(String path) {
    requireOnline();
    return api.getJson(path, token: token);
  }

  Future<dynamic> send(String path, [Json? body, String method = 'POST']) {
    requireOnline();
    return api.requestJson(
      path,
      method: method,
      token: token,
      body: body ?? {},
      timeout: const Duration(seconds: 210),
    );
  }
}

class WorkspaceResource extends StatefulWidget {
  const WorkspaceResource({
    super.key,
    required this.access,
    required this.path,
    required this.builder,
  });
  final WorkspaceAccess access;
  final String path;
  final Widget Function(BuildContext, dynamic, VoidCallback) builder;
  @override
  State<WorkspaceResource> createState() => _WorkspaceResourceState();
}

class _WorkspaceResourceState extends State<WorkspaceResource> {
  dynamic data;
  String? error;
  bool loading = true;
  int generation = 0;
  @override
  void initState() {
    super.initState();
    load();
  }

  @override
  void didUpdateWidget(WorkspaceResource old) {
    super.didUpdateWidget(old);
    if (old.path != widget.path || old.access != widget.access) load();
  }

  Future<void> load() async {
    final current = ++generation;
    setState(() {
      loading = true;
      error = null;
    });
    try {
      final result = await widget.access.get(widget.path);
      if (mounted && current == generation)
        setState(() {
          data = result;
          loading = false;
        });
    } catch (e) {
      if (mounted && current == generation)
        setState(() {
          error = e.toString();
          loading = false;
        });
    }
  }

  @override
  Widget build(BuildContext context) {
    if (loading)
      return const Padding(
        padding: EdgeInsets.all(24),
        child: LinearProgressIndicator(),
      );
    if (error != null)
      return Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              error!,
              style: TextStyle(color: Theme.of(context).colorScheme.error),
            ),
            TextButton.icon(
              onPressed: load,
              icon: const Icon(Icons.refresh),
              label: const Text('Retry'),
            ),
          ],
        ),
      );
    return widget.builder(context, data, load);
  }
}

class WorkspaceFrame extends StatelessWidget {
  const WorkspaceFrame({
    super.key,
    required this.title,
    required this.subtitle,
    required this.children,
  });
  final String title, subtitle;
  final List<Widget> children;
  @override
  Widget build(BuildContext context) => SingleChildScrollView(
    padding: const EdgeInsets.all(24),
    child: Center(
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 1000),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(
              title,
              style: Theme.of(
                context,
              ).textTheme.headlineMedium?.copyWith(fontWeight: FontWeight.w800),
            ),
            const SizedBox(height: 6),
            Text(subtitle, style: Theme.of(context).textTheme.bodyLarge),
            const SizedBox(height: 24),
            ...children,
          ],
        ),
      ),
    ),
  );
}

class WorkspaceTile extends StatelessWidget {
  const WorkspaceTile({
    super.key,
    required this.title,
    required this.subtitle,
    this.icon = Icons.arrow_forward,
    required this.onTap,
  });
  final String title, subtitle;
  final IconData icon;
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) => Card(
    child: ListTile(
      leading: Icon(icon, color: Theme.of(context).colorScheme.primary),
      title: Text(title, style: const TextStyle(fontWeight: FontWeight.w700)),
      subtitle: Text(subtitle),
      trailing: const Icon(Icons.chevron_right),
      onTap: onTap,
    ),
  );
}

class WorkspaceField {
  const WorkspaceField(
    this.key,
    this.label, {
    this.min = 1,
    this.max = 500,
    this.lines = 1,
    this.options = const [],
    this.number = false,
    this.list = false,
    this.optional = false,
    this.pattern,
    this.optionLabels = const {},
  });
  final String key, label;
  final int min, max, lines;
  final List<String> options;
  final bool number, list, optional;
  final String? pattern;
  final Map<String, String> optionLabels;
}

class WorkspaceEditor extends StatefulWidget {
  const WorkspaceEditor({
    super.key,
    required this.fields,
    this.initial = const {},
    required this.onSave,
    this.button = 'Save',
    this.onChanged,
  });
  final List<WorkspaceField> fields;
  final Json initial;
  final Future<void> Function(Json) onSave;
  final String button;
  final void Function(String, String)? onChanged;
  @override
  State<WorkspaceEditor> createState() => _WorkspaceEditorState();
}

class _WorkspaceEditorState extends State<WorkspaceEditor> {
  final form = GlobalKey<FormState>();
  final values = <String, String>{};
  bool busy = false;
  String? message;
  bool failed = false;
  @override
  void initState() {
    super.initState();
    for (final f in widget.fields) {
      final v = widget.initial[f.key];
      values[f.key] = v is List ? v.join(', ') : textOf(v);
    }
  }

  Future<void> save() async {
    if (!form.currentState!.validate() || busy) return;
    final payload = <String, dynamic>{};
    for (final f in widget.fields) {
      final v = (values[f.key] ?? '').trim();
      if (f.optional && v.isEmpty && !f.list) continue;
      payload[f.key] = f.list
          ? v
                .split(',')
                .map((s) => s.trim())
                .where((s) => s.isNotEmpty)
                .toList()
          : f.number
          ? int.tryParse(v)
          : v;
    }
    setState(() {
      busy = true;
      message = null;
    });
    try {
      await widget.onSave(payload);
      if (mounted)
        setState(() {
          message = 'Saved successfully.';
          failed = false;
        });
    } catch (e) {
      if (mounted)
        setState(() {
          message = e.toString();
          failed = true;
        });
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Card(
    child: Padding(
      padding: const EdgeInsets.all(20),
      child: Form(
        key: form,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            for (final f in widget.fields) ...[
              if (f.options.isNotEmpty && !f.list)
                DropdownButtonFormField<String>(
                  initialValue: f.options.contains(values[f.key])
                      ? values[f.key]
                      : null,
                  isExpanded: true,
                  decoration: InputDecoration(labelText: f.label),
                  items: [
                    for (final o in f.options)
                      DropdownMenuItem(
                        value: o,
                        child: Text(
                          f.optionLabels[o] ?? o,
                          overflow: TextOverflow.ellipsis,
                        ),
                      ),
                  ],
                  onChanged: busy
                      ? null
                      : (v) {
                          values[f.key] = v ?? '';
                          widget.onChanged?.call(f.key, v ?? '');
                        },
                  validator: (v) => !f.optional && (v == null || v.isEmpty)
                      ? 'Choose a value'
                      : null,
                )
              else
                TextFormField(
                  initialValue: values[f.key],
                  enabled: !busy,
                  maxLines: f.lines,
                  keyboardType: f.number
                      ? TextInputType.number
                      : f.lines > 1
                      ? TextInputType.multiline
                      : TextInputType.text,
                  decoration: InputDecoration(
                    labelText: f.label,
                    helperText: f.list ? 'Separate entries with commas' : null,
                  ),
                  onChanged: (v) => values[f.key] = v,
                  validator: (v) {
                    final t = (v ?? '').trim();
                    if (f.optional && t.isEmpty) return null;
                    if (f.number && int.tryParse(t) == null)
                      return 'Enter a whole number';
                    if (f.pattern != null && !RegExp(f.pattern!).hasMatch(t)) {
                      return 'Enter a valid value';
                    }
                    if (t.length < f.min || t.length > f.max)
                      return 'Enter ${f.min}–${f.max} characters';
                    return null;
                  },
                ),
              const SizedBox(height: 16),
            ],
            if (message != null)
              Padding(
                padding: const EdgeInsets.only(bottom: 12),
                child: Text(
                  message!,
                  style: TextStyle(
                    color: failed
                        ? Theme.of(context).colorScheme.error
                        : Colors.teal,
                  ),
                ),
              ),
            FilledButton(
              onPressed: busy ? null : save,
              child: Text(busy ? 'Working…' : widget.button),
            ),
          ],
        ),
      ),
    ),
  );
}
