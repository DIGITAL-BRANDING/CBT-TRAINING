import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../services/desktop_releases.dart';
import '../services/local_diagnostics.dart';

class ReleaseCentreButton extends StatelessWidget {
  const ReleaseCentreButton({super.key, this.color});
  final Color? color;
  @override
  Widget build(BuildContext context) => ValueListenableBuilder<ReleaseInfo?>(
    valueListenable: DesktopReleases.available,
    builder: (context, release, _) => IconButton(
      tooltip: 'Updates and diagnostics',
      color: color,
      icon: Badge(
        isLabelVisible: release != null,
        child: const Icon(Icons.system_update_alt),
      ),
      onPressed: () => Navigator.of(context).push<void>(
        MaterialPageRoute(builder: (_) => const ReleaseCentrePage()),
      ),
    ),
  );
}

class ReleaseCentrePage extends StatefulWidget {
  const ReleaseCentrePage({super.key});
  @override
  State<ReleaseCentrePage> createState() => _ReleaseCentrePageState();
}

class _ReleaseCentrePageState extends State<ReleaseCentrePage> {
  bool busy = false;
  String? message;
  List<String> logs = [];
  @override
  void initState() {
    super.initState();
    loadLogs();
  }

  Future<void> loadLogs() async {
    final entries = await LocalDiagnostics.read();
    if (mounted) setState(() => logs = entries);
  }

  Future<void> check() async {
    setState(() {
      busy = true;
      message = null;
    });
    try {
      final release = await DesktopReleases.check();
      if (mounted)
        setState(
          () => message = release == null
              ? 'You are using the latest available version.'
              : 'An update is available.',
        );
    } catch (_) {
      LocalDiagnostics.record('release_check_failed');
      if (mounted)
        setState(
          () => message =
              'Could not check for updates. Check the connection and release feed.',
        );
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> download(ReleaseInfo info) async {
    setState(() {
      busy = true;
      message = null;
    });
    try {
      final file = await DesktopReleases.download(info);
      if (mounted)
        setState(
          () => message =
              'Checksum verified. Installer saved to ${file.path}. Verify its Windows publisher before running it.',
        );
    } catch (_) {
      if (mounted)
        setState(
          () => message =
              'Download or checksum verification failed. No installer was opened.',
        );
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Updates and diagnostics')),
    body: SingleChildScrollView(
      padding: const EdgeInsets.all(24),
      child: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 760),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(
                'Desktop release',
                style: Theme.of(context).textTheme.headlineMedium,
              ),
              Text(
                'Installed version ${DesktopReleases.version} (${DesktopReleases.build})',
              ),
              const SizedBox(height: 16),
              if (!DesktopReleases.configured)
                const Text('This build has no release feed configured.')
              else ...[
                ValueListenableBuilder<ReleaseInfo?>(
                  valueListenable: DesktopReleases.available,
                  builder: (context, info, _) => Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      if (info != null)
                        Text(
                          'Available version ${info.version} (${info.build})',
                        ),
                      if (info != null)
                        FilledButton.icon(
                          onPressed: busy ? null : () => download(info),
                          icon: const Icon(Icons.download),
                          label: const Text('Download installer'),
                        ),
                    ],
                  ),
                ),
                TextButton.icon(
                  onPressed: busy ? null : check,
                  icon: const Icon(Icons.refresh),
                  label: const Text('Check for updates'),
                ),
              ],
              if (busy) const LinearProgressIndicator(),
              if (message != null)
                Padding(
                  padding: const EdgeInsets.symmetric(vertical: 12),
                  child: Text(message!),
                ),
              const Divider(height: 40),
              Text(
                'Local diagnostics',
                style: Theme.of(context).textTheme.titleLarge,
              ),
              const Text(
                'Only event codes and UTC timestamps are stored on this device. Nothing is uploaded automatically.',
              ),
              const SizedBox(height: 12),
              Wrap(
                spacing: 8,
                children: [
                  OutlinedButton(
                    onPressed: logs.isEmpty
                        ? null
                        : () async {
                            await Clipboard.setData(
                              ClipboardData(text: logs.join('\n')),
                            );
                            if (context.mounted)
                              ScaffoldMessenger.of(context).showSnackBar(
                                const SnackBar(
                                  content: Text('Diagnostic codes copied.'),
                                ),
                              );
                          },
                    child: const Text('Copy codes'),
                  ),
                  TextButton(
                    onPressed: () async {
                      await LocalDiagnostics.clear();
                      await loadLogs();
                    },
                    child: const Text('Clear'),
                  ),
                ],
              ),
              if (logs.isEmpty) const Text('No diagnostic events recorded.'),
              for (final log in logs) SelectableText(log),
            ],
          ),
        ),
      ),
    ),
  );
}
