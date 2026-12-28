import 'dart:async';
import 'package:flutter/material.dart';

import '../app_theme.dart';
import '../models/app_user.dart';
import '../services/api_client.dart';
import '../services/offline_vault.dart';
import '../services/desktop_notifications.dart';
import 'cbt_screen.dart';
import 'workspace_common.dart';
import 'teacher_workspace.dart';
import 'service_workspace.dart';
import 'wallet_workspace.dart';
import 'learning_workspace.dart';
import 'release_centre.dart';
import 'catalog_workspace.dart';
import 'desktop_service_routes.dart';
import 'support_contact.dart';
import 'notification_center.dart';

class WorkspaceScreen extends StatefulWidget {
  const WorkspaceScreen({
    super.key,
    required this.session,
    required this.api,
    required this.vault,
    required this.themePreference,
    required this.onThemeChanged,
    required this.onSignOut,
    this.initialService,
  });

  final AuthSession session;
  AppUser get user => session.user;
  final ApiClient api;
  final OfflineVault vault;
  final ThemePreference themePreference;
  final ValueChanged<ThemePreference> onThemeChanged;
  final Future<void> Function() onSignOut;
  final String? initialService;

  @override
  State<WorkspaceScreen> createState() => _WorkspaceScreenState();
}

class _WorkspaceScreenState extends State<WorkspaceScreen> {
  late final DesktopNotifications _notifications;
  @override
  void initState() {
    super.initState();
    _notifications = DesktopNotifications(
      widget.api,
      widget.session,
      onNew: (title) {
        if (!mounted) return;
        ScaffoldMessenger.maybeOf(
          context,
        )?.showSnackBar(SnackBar(content: Text('New notification: $title')));
      },
    );
    unawaited(_startNotifications());
  }

  Future<void> _startNotifications() async {
    await _notifications.start();
    if (!mounted || _notifications.enabled || widget.session.isOffline) return;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted && !_notifications.enabled) {
        unawaited(askForDesktopAlerts(context, _notifications));
      }
    });
  }

  @override
  void dispose() {
    _notifications.dispose();
    super.dispose();
  }

  bool _noticeDismissed = false;
  late final DesktopServiceRoute? _route =
      DesktopServiceRoute.routes[widget.initialService];
  late int _selected = _initialIndex();

  int _initialIndex() {
    if (_route == null || !_route.roles.contains(widget.user.role)) return 0;
    final index = _destinations.indexWhere((d) => d.title == _route.workspace);
    return index < 0 ? 0 : index;
  }

  List<_Destination> get _roleDestinations {
    switch (widget.user.role) {
      case 'TEACHER':
        return const [
          _Destination('Overview', Icons.space_dashboard_outlined),
          _Destination('Teacher profile', Icons.assignment_ind_outlined),
          _Destination('Assessments', Icons.fact_check_outlined),
          _Destination('Lesson requests', Icons.people_alt_outlined),
          _Destination('Services', Icons.miscellaneous_services_outlined),
          _Destination('Wallet', Icons.account_balance_wallet_outlined),
          _Destination('My service orders', Icons.receipt_long_outlined),
        ];
      case 'AGENT':
        return const [
          _Destination('Overview', Icons.space_dashboard_outlined),
          _Destination('Exam PINs', Icons.confirmation_number_outlined),
          _Destination('JAMB services', Icons.school_outlined),
          _Destination('Result checks', Icons.verified_outlined),
          _Destination('VTU', Icons.signal_cellular_alt_outlined),
          _Destination('NIN verification', Icons.person_search_outlined),
          _Destination('BVN verification', Icons.verified_user_outlined),
          _Destination('Wallet', Icons.account_balance_wallet_outlined),
          _Destination('My service orders', Icons.receipt_long_outlined),
        ];
      case 'GUARDIAN':
        return const [
          _Destination('Overview', Icons.space_dashboard_outlined),
          _Destination('Find a teacher', Icons.groups_outlined),
          _Destination('My lesson requests', Icons.insights_outlined),
          _Destination('Services', Icons.miscellaneous_services_outlined),
          _Destination('Wallet', Icons.account_balance_wallet_outlined),
          _Destination('My service orders', Icons.receipt_long_outlined),
        ];
      case 'ADMIN':
      case 'EDITOR':
        return const [
          _Destination('Overview', Icons.space_dashboard_outlined),
          _Destination('Services', Icons.miscellaneous_services_outlined),
          _Destination('Wallet', Icons.account_balance_wallet_outlined),
          _Destination('My service orders', Icons.receipt_long_outlined),
        ];
      default:
        return const [
          _Destination('Overview', Icons.space_dashboard_outlined),
          _Destination('CBT Practice', Icons.edit_note_outlined),
          _Destination('Question bank', Icons.menu_book_outlined),
          _Destination('My results', Icons.bar_chart_outlined),
          _Destination('Science class', Icons.science_outlined),
          _Destination('Find a teacher', Icons.groups_outlined),
          _Destination('My lesson requests', Icons.people_alt_outlined),
          _Destination('Services', Icons.miscellaneous_services_outlined),
          _Destination('Wallet', Icons.account_balance_wallet_outlined),
          _Destination('My service orders', Icons.receipt_long_outlined),
        ];
    }
  }

  List<_Destination> get _destinations {
    final items = [..._roleDestinations];
    const common = [
      _Destination('Education news', Icons.newspaper_outlined),
      _Destination('Books and resources', Icons.menu_book_outlined),
      _Destination('Student help desk', Icons.support_agent_outlined),
    ];
    for (final item in common) {
      if (!items.any((d) => d.title == item.title)) items.add(item);
    }
    final route = _route;
    if (route != null &&
        route.roles.contains(widget.user.role) &&
        !items.any((d) => d.title == route.workspace)) {
      items.add(_Destination(route.workspace, Icons.open_in_new));
    }
    return items;
  }

  Widget _workspacePage(_Destination destination) {
    final access = WorkspaceAccess(widget.api, widget.session);
    return switch (destination.title) {
      'Teacher profile' => TeacherProfilePage(access: access),
      'Assessments' => TeacherAssessmentPage(access: access),
      'Lesson requests' => LessonRequestsPage(access: access, asTeacher: true),
      'My lesson requests' => LessonRequestsPage(
        access: access,
        asTeacher: false,
      ),
      'Find a teacher' => TeacherDirectoryPage(access: access),
      'Services' => ServiceHubPage(access: access),
      'Exam PINs' => ServiceHubPage(access: access, only: 'PIN'),
      'JAMB services' => ServiceHubPage(access: access, only: 'JAMB'),
      'NIN verification' => ServiceHubPage(access: access, only: 'NIN'),
      'BVN verification' => ServiceHubPage(access: access, only: 'BVN'),
      'VTU' => ServiceHubPage(access: access, only: 'VTU'),
      'Airtime' => ServiceHubPage(access: access, only: 'AIRTIME'),
      'Data bundles' => ServiceHubPage(access: access, only: 'DATA'),
      'Result checks' => const ResultChecksPage(),
      'Wallet' => WalletPage(access: access),
      'My service orders' => ServiceOrdersPage(access: access),
      'Question bank' => QuestionBankPage(access: access),
      'Science class' => ScienceClassPage(access: access),
      'Education news' => EducationNewsPage(api: widget.api),
      'Books and resources' => BooksPage(access: access),
      'Student help desk' => HelpDeskPage(access: access),
      'My results' => LocalResultsPage(
        vault: widget.vault,
        userId: widget.user.id,
      ),
      _ => _ComingSoon(destination: destination, role: widget.user.role),
    };
  }

  @override
  Widget build(BuildContext context) {
    final destinations = _destinations;
    if (_route != null &&
        !_route.roles.contains(widget.user.role) &&
        !_noticeDismissed) {
      return Scaffold(
        appBar: AppBar(title: const Text('Service access')),
        body: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 480),
            child: Padding(
              padding: const EdgeInsets.all(24),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  const Icon(Icons.manage_accounts_outlined, size: 42),
                  const SizedBox(height: 12),
                  Text(
                    '${widget.initialService} is available to ${_route.roles.join(' or ')} accounts.',
                    textAlign: TextAlign.center,
                  ),
                  Text('Signed in as ${widget.user.role}.'),
                  const SizedBox(height: 16),
                  FilledButton(
                    onPressed: () => setState(() => _noticeDismissed = true),
                    child: const Text('Open workspace'),
                  ),
                  TextButton(
                    onPressed: widget.onSignOut,
                    child: const Text('Sign out'),
                  ),
                ],
              ),
            ),
          ),
        ),
      );
    }
    if (widget.user.role == 'STUDENT' &&
        destinations[_selected].title == 'CBT Practice') {
      return Scaffold(
        body: SafeArea(
          child: CbtScreen(
            session: widget.session,
            api: widget.api,
            vault: widget.vault,
            onExit: () => setState(() => _selected = 0),
          ),
        ),
      );
    }
    return LayoutBuilder(
      builder: (context, constraints) {
        final extendedRail = constraints.maxWidth >= 1120;
        return Scaffold(
          floatingActionButton: SupportFloatingButton(
            onRequestHelp: () {
              final index = destinations.indexWhere(
                (d) => d.title == 'Student help desk',
              );
              if (index >= 0) setState(() => _selected = index);
            },
          ),
          body: Row(
            children: [
              NavigationRail(
                scrollable: true,
                selectedIndex: _selected,
                extended: extendedRail,
                labelType: extendedRail
                    ? NavigationRailLabelType.none
                    : NavigationRailLabelType.all,
                groupAlignment: -0.85,
                onDestinationSelected: (index) =>
                    setState(() => _selected = index),
                leading: Padding(
                  padding: const EdgeInsets.fromLTRB(12, 18, 12, 24),
                  child: Row(
                    mainAxisSize: extendedRail
                        ? MainAxisSize.max
                        : MainAxisSize.min,
                    children: [
                      Image.asset(
                        'assets/brand/kindness-one-logo.png',
                        width: 38,
                        height: 38,
                        fit: BoxFit.contain,
                        errorBuilder: (_, _, _) => const Icon(
                          Icons.school,
                          size: 34,
                          color: Color(0xFF3524B8),
                        ),
                      ),
                      if (extendedRail) ...[
                        const SizedBox(width: 10),
                        const Text(
                          'Kindness One',
                          style: TextStyle(
                            fontWeight: FontWeight.w800,
                            fontSize: 17,
                          ),
                        ),
                      ],
                    ],
                  ),
                ),
                destinations: [
                  for (final destination in destinations)
                    NavigationRailDestination(
                      icon: Icon(destination.icon),
                      selectedIcon: Icon(destination.icon),
                      label: Text(destination.title),
                    ),
                ],
              ),
              const VerticalDivider(width: 1),
              Expanded(
                child: Column(
                  children: [
                    _WorkspaceBar(
                      user: widget.user,
                      notifications: _notifications,
                      onOpenNotifications: () => openWorkspace(
                        context,
                        NotificationCenter(notifications: _notifications),
                        'Notifications',
                      ),
                      isOffline: widget.session.isOffline,
                      themePreference: widget.themePreference,
                      onThemeChanged: widget.onThemeChanged,
                      onSignOut: widget.onSignOut,
                    ),
                    Expanded(
                      child: AnimatedSwitcher(
                        duration: const Duration(milliseconds: 180),
                        child: _selected == 0
                            ? _Overview(
                                user: widget.user,
                                destinations: destinations,
                                onOpen: (index) =>
                                    setState(() => _selected = index),
                              )
                            : _workspacePage(destinations[_selected]),
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
        );
      },
    );
  }
}

class _WorkspaceBar extends StatelessWidget {
  const _WorkspaceBar({
    required this.user,
    required this.notifications,
    required this.onOpenNotifications,
    required this.isOffline,
    required this.themePreference,
    required this.onThemeChanged,
    required this.onSignOut,
  });

  final AppUser user;
  final DesktopNotifications notifications;
  final VoidCallback onOpenNotifications;
  final bool isOffline;
  final ThemePreference themePreference;
  final ValueChanged<ThemePreference> onThemeChanged;
  final Future<void> Function() onSignOut;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Container(
      height: 74,
      padding: const EdgeInsets.symmetric(horizontal: 26),
      decoration: BoxDecoration(
        color: theme.colorScheme.surface,
        border: Border(
          bottom: BorderSide(color: theme.dividerColor.withValues(alpha: .25)),
        ),
      ),
      child: Row(
        children: [
          const Expanded(
            child: Text(
              'YOUR WORKSPACE',
              style: TextStyle(
                letterSpacing: 1.5,
                fontWeight: FontWeight.w800,
                fontSize: 11,
              ),
            ),
          ),
          const ReleaseCentreButton(),
          NotificationButton(
            notifications: notifications,
            onOpen: onOpenNotifications,
          ),
          PopupMenuButton<ThemePreference>(
            tooltip: 'Choose theme',
            initialValue: themePreference,
            onSelected: onThemeChanged,
            itemBuilder: (context) => ThemePreference.values
                .map(
                  (item) => PopupMenuItem(
                    value: item,
                    child: Row(
                      children: [
                        Icon(item.icon, size: 18),
                        const SizedBox(width: 10),
                        Text(item.label),
                      ],
                    ),
                  ),
                )
                .toList(),
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 9),
              decoration: BoxDecoration(
                border: Border.all(color: theme.colorScheme.outlineVariant),
                borderRadius: BorderRadius.circular(10),
              ),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Icon(themePreference.icon, size: 18),
                  const SizedBox(width: 8),
                  Text(themePreference.label),
                ],
              ),
            ),
          ),
          const SizedBox(width: 16),
          if (isOffline) ...[
            const Icon(Icons.cloud_off_outlined, size: 18),
            const SizedBox(width: 5),
            const Text(
              'Offline',
              style: TextStyle(fontWeight: FontWeight.w700),
            ),
            const SizedBox(width: 14),
          ],
          CircleAvatar(radius: 19, child: Text(_initials(user.name))),
          const SizedBox(width: 10),
          ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 180),
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  user.name,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(fontWeight: FontWeight.w700),
                ),
                Text(
                  _roleLabel(user.role),
                  style: theme.textTheme.bodySmall?.copyWith(
                    color: theme.colorScheme.onSurfaceVariant,
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(width: 6),
          IconButton(
            tooltip: 'Sign out',
            onPressed: onSignOut,
            icon: const Icon(Icons.logout),
          ),
        ],
      ),
    );
  }
}

class _Overview extends StatelessWidget {
  const _Overview({
    required this.user,
    required this.destinations,
    required this.onOpen,
  });
  final AppUser user;
  final List<_Destination> destinations;
  final ValueChanged<int> onOpen;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final role = _roleLabel(user.role);
    final cards = destinations.skip(1).take(3).toList();
    return SingleChildScrollView(
      padding: const EdgeInsets.all(32),
      child: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 1160),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                'KINDNESS ONE  /  $role',
                style: theme.textTheme.labelLarge?.copyWith(
                  color: theme.colorScheme.primary,
                  letterSpacing: 1.2,
                  fontWeight: FontWeight.w800,
                ),
              ),
              const SizedBox(height: 8),
              Text(
                'Good to see you, ${user.name.split(' ').first}.',
                style: theme.textTheme.headlineMedium?.copyWith(
                  fontWeight: FontWeight.w800,
                ),
              ),
              const SizedBox(height: 8),
              Text(
                'Your ${role.toLowerCase()} workspace is ready.',
                style: theme.textTheme.titleMedium?.copyWith(
                  color: theme.colorScheme.onSurfaceVariant,
                ),
              ),
              const SizedBox(height: 28),
              Container(
                width: double.infinity,
                padding: const EdgeInsets.all(30),
                decoration: BoxDecoration(
                  borderRadius: BorderRadius.circular(22),
                  gradient: const LinearGradient(
                    colors: [Color(0xFF17173D), Color(0xFF3928BA)],
                    begin: Alignment.centerLeft,
                    end: Alignment.centerRight,
                  ),
                ),
                child: Row(
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Text(
                            'STUDY AND SERVICE WORKSPACE',
                            style: TextStyle(
                              color: Color(0xFFC7C8FF),
                              letterSpacing: 1.4,
                              fontWeight: FontWeight.w700,
                              fontSize: 11,
                            ),
                          ),
                          const SizedBox(height: 12),
                          Text(
                            _heroTitle(user.role),
                            style: const TextStyle(
                              color: Colors.white,
                              fontSize: 30,
                              fontWeight: FontWeight.w800,
                            ),
                          ),
                          const SizedBox(height: 8),
                          Text(
                            _heroSubtitle(user.role),
                            style: TextStyle(
                              color: Colors.white.withValues(alpha: .82),
                              fontSize: 15,
                              height: 1.5,
                            ),
                          ),
                          const SizedBox(height: 20),
                          const _ReadyBadge(),
                        ],
                      ),
                    ),
                    const SizedBox(width: 22),
                    Container(
                      width: 116,
                      height: 116,
                      decoration: BoxDecoration(
                        color: Colors.white.withValues(alpha: .1),
                        borderRadius: BorderRadius.circular(26),
                      ),
                      child: Icon(
                        _roleIcon(user.role),
                        color: Colors.white,
                        size: 64,
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 24),
              Text(
                'Your workspace',
                style: theme.textTheme.titleLarge?.copyWith(
                  fontWeight: FontWeight.w800,
                ),
              ),
              const SizedBox(height: 14),
              LayoutBuilder(
                builder: (context, constraints) {
                  final count = constraints.maxWidth > 850
                      ? 3
                      : constraints.maxWidth > 570
                      ? 2
                      : 1;
                  return GridView.builder(
                    shrinkWrap: true,
                    physics: const NeverScrollableScrollPhysics(),
                    itemCount: cards.length,
                    gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
                      crossAxisCount: count,
                      crossAxisSpacing: 14,
                      mainAxisSpacing: 14,
                      mainAxisExtent: 150,
                    ),
                    itemBuilder: (context, index) {
                      final item = cards[index];
                      final destinationIndex = index + 1;
                      return Card(
                        child: InkWell(
                          borderRadius: BorderRadius.circular(18),
                          onTap: () => onOpen(destinationIndex),
                          child: Padding(
                            padding: const EdgeInsets.all(18),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Icon(
                                  item.icon,
                                  color: theme.colorScheme.primary,
                                ),
                                const Spacer(),
                                Text(
                                  item.title,
                                  style: theme.textTheme.titleMedium?.copyWith(
                                    fontWeight: FontWeight.w700,
                                  ),
                                ),
                                const SizedBox(height: 4),
                                Text(
                                  'Open workspace',
                                  style: theme.textTheme.bodySmall?.copyWith(
                                    color: theme.colorScheme.onSurfaceVariant,
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ),
                      );
                    },
                  );
                },
              ),
              const SizedBox(height: 20),
              Text(
                'KINDNESS ONE  •  FORWARDED BY IMAM MUSA FAMILY',
                style: theme.textTheme.labelSmall?.copyWith(
                  color: theme.colorScheme.onSurfaceVariant,
                  letterSpacing: .4,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _ComingSoon extends StatelessWidget {
  const _ComingSoon({required this.destination, required this.role});
  final _Destination destination;
  final String role;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Center(
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 620),
        child: Padding(
          padding: const EdgeInsets.all(28),
          child: Card(
            child: Padding(
              padding: const EdgeInsets.all(32),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Icon(
                    destination.icon,
                    size: 48,
                    color: theme.colorScheme.primary,
                  ),
                  const SizedBox(height: 18),
                  Text(
                    destination.title,
                    style: theme.textTheme.headlineSmall?.copyWith(
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                  const SizedBox(height: 12),
                  Text(
                    'This $role workspace section will be connected to the Kindness One API in the next development phase.',
                    textAlign: TextAlign.center,
                    style: theme.textTheme.bodyLarge?.copyWith(
                      color: theme.colorScheme.onSurfaceVariant,
                      height: 1.5,
                    ),
                  ),
                  const SizedBox(height: 18),
                  const Chip(label: Text('Workspace foundation is ready')),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _ReadyBadge extends StatelessWidget {
  const _ReadyBadge();
  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
    decoration: BoxDecoration(
      color: Colors.white.withValues(alpha: .13),
      borderRadius: BorderRadius.circular(99),
    ),
    child: const Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Icon(Icons.verified_outlined, size: 16, color: Colors.white),
        SizedBox(width: 7),
        Text(
          'Signed in securely',
          style: TextStyle(
            color: Colors.white,
            fontWeight: FontWeight.w600,
            fontSize: 12,
          ),
        ),
      ],
    ),
  );
}

class _Destination {
  const _Destination(this.title, this.icon);
  final String title;
  final IconData icon;
}

String _roleLabel(String role) => switch (role) {
  'TEACHER' => 'Teacher',
  'AGENT' => 'Agent',
  'GUARDIAN' => 'Parent / Guardian',
  'ADMIN' => 'Administrator',
  'EDITOR' => 'Editor',
  _ => 'Student',
};

String _heroTitle(String role) => switch (role) {
  'TEACHER' => 'Teach with confidence.',
  'AGENT' => 'Grow your service desk.',
  'GUARDIAN' => 'Support every learning step.',
  _ => 'Your next exam starts here.',
};

String _heroSubtitle(String role) => switch (role) {
  'TEACHER' =>
    'Manage your teaching profile, assessments and learner support from one workspace.',
  'AGENT' =>
    'Reach the services, orders and wallet tools designed for your work.',
  'GUARDIAN' =>
    'Keep learner activity and support services together in one place.',
  _ =>
    'Build confidence with focused practice, past questions and progress you can track.',
};

IconData _roleIcon(String role) => switch (role) {
  'TEACHER' => Icons.cast_for_education_outlined,
  'AGENT' => Icons.storefront_outlined,
  'GUARDIAN' => Icons.family_restroom_outlined,
  _ => Icons.school_outlined,
};

String _initials(String name) {
  final parts = name
      .trim()
      .split(RegExp(r'\s+'))
      .where((part) => part.isNotEmpty)
      .take(2);
  final result = parts.map((part) => part[0].toUpperCase()).join();
  return result.isEmpty ? 'K' : result;
}
