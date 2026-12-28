import 'package:flutter/material.dart';
import 'release_centre.dart';
import 'catalog_workspace.dart';
import 'desktop_service_routes.dart';
import 'support_contact.dart';
import 'teacher_workspace.dart' show openWorkspace;
import '../services/api_client.dart';

import '../app_theme.dart';

const _toolbar = Color(0xFF30434B);
const _brand = Color(0xFF3524B8);

class PublicHomeScreen extends StatelessWidget {
  const PublicHomeScreen({
    super.key,
    required this.themePreference,
    required this.onThemeChanged,
    required this.onSignIn,
    required this.onRegister,
    required this.api,
    required this.onOpenService,
  });

  final ThemePreference themePreference;
  final ValueChanged<ThemePreference> onThemeChanged;
  final VoidCallback onSignIn;
  final VoidCallback onRegister;
  final ApiClient api;
  final ValueChanged<String> onOpenService;

  static const _sections = <_ServiceSection>[
    _ServiceSection('STUDY & LEARNING', [
      _ServiceItem(
        Icons.edit_note_rounded,
        'CBT Practice & Exams',
        'Timed practice, mock exams and saved offline packs.',
        Color(0xFF4D46D8),
      ),
      _ServiceItem(
        Icons.library_books_outlined,
        'Question Bank',
        'Past questions by exam, subject and year.',
        Color(0xFF397C91),
      ),
      _ServiceItem(
        Icons.science_outlined,
        'Science Class',
        'Science learning materials and guided study.',
        Color(0xFF4B8C69),
      ),
      _ServiceItem(
        Icons.insights_outlined,
        'Results & Progress',
        'Review sessions, scores and learning progress.',
        Color(0xFF8B67C2),
      ),
      _ServiceItem(
        Icons.newspaper_outlined,
        'Education News',
        'Exam updates, admissions and scholarships.',
        Color(0xFFB66A44),
      ),
      _ServiceItem(
        Icons.menu_book_outlined,
        'Books & Resources',
        'Digital books and learning resources.',
        Color(0xFFB48A2F),
      ),
      _ServiceItem(
        Icons.support_agent_outlined,
        'Student Help Desk',
        'Get help with learning and platform services.',
        Color(0xFF4B7DB7),
      ),
    ]),
    _ServiceSection('TEACHERS & LEARNING SUPPORT', [
      _ServiceItem(
        Icons.person_search_outlined,
        'Find a Teacher',
        'Connect with teachers for lessons and exam prep.',
        Color(0xFF6A58B8),
      ),
      _ServiceItem(
        Icons.co_present_outlined,
        'Teacher Workspace',
        'Manage your teaching profile and availability.',
        Color(0xFF3D8790),
      ),
      _ServiceItem(
        Icons.fact_check_outlined,
        'Teacher Assessments',
        'Create subject assessments for your learners.',
        Color(0xFF6B8B48),
      ),
      _ServiceItem(
        Icons.event_note_outlined,
        'Lesson Requests',
        'Manage lesson and training requests.',
        Color(0xFFB67645),
      ),
      _ServiceItem(
        Icons.family_restroom_outlined,
        'Parent & Guardian',
        'Follow learning and connect with education support.',
        Color(0xFF5877AF),
      ),
      _ServiceItem(
        Icons.storefront_outlined,
        'Agent & Reseller',
        'Explore the service reseller workspace.',
        Color(0xFF6D6CBB),
      ),
    ]),
    _ServiceSection('EXAM & DIGITAL SERVICES', [
      _ServiceItem(
        Icons.confirmation_number_outlined,
        'Exam PINs & Tokens',
        'WAEC, NECO, NABTEB and NBAIS tokens.',
        Color(0xFF3F7794),
      ),
      _ServiceItem(
        Icons.fact_check_outlined,
        'Result Checking',
        'Purchase result-checking tokens and submit checks.',
        Color(0xFF66834B),
      ),
      _ServiceItem(
        Icons.assignment_outlined,
        'JAMB Services',
        'Access available JAMB services.',
        Color(0xFFB2783C),
      ),
      _ServiceItem(
        Icons.phone_android_outlined,
        'Airtime (VTU)',
        'Top up supported mobile networks.',
        Color(0xFF4A86A0),
      ),
      _ServiceItem(
        Icons.wifi_rounded,
        'Data Bundles (VTU)',
        'Buy mobile data bundles for supported networks.',
        Color(0xFF4A8A6B),
      ),
      _ServiceItem(
        Icons.badge_outlined,
        'NIN Verification',
        'Request NIN verification and download a slip.',
        Color(0xFF5B6FB0),
      ),
      _ServiceItem(
        Icons.verified_user_outlined,
        'BVN Verification',
        'Request BVN verification and download a slip.',
        Color(0xFF8664B2),
      ),
      _ServiceItem(
        Icons.account_balance_wallet_outlined,
        'Wallet & Transfers',
        'Fund your wallet and manage bank transfers.',
        Color(0xFF3C887C),
      ),
      _ServiceItem(
        Icons.receipt_long_outlined,
        'Orders & Transactions',
        'Track service orders and transaction history.',
        Color(0xFF9B7148),
      ),
    ]),
  ];

  void _showUnderConstruction(BuildContext context, String feature) {
    showDialog<void>(
      context: context,
      builder: (context) => AlertDialog(
        icon: const Icon(Icons.construction_outlined, color: _brand, size: 32),
        title: Text(feature),
        content: const Text(
          'This service is under construction in Kindness One Desktop. We are preparing the services one by one.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context),
            child: const Text('Close'),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    floatingActionButton: SupportFloatingButton(
      onRequestHelp: () => onOpenService('Student Help Desk'),
    ),
    body: Column(
      children: [
        _menuBar(context),
        Expanded(
          child: LayoutBuilder(
            builder: (context, constraints) {
              final wide = constraints.maxWidth >= 1180;
              return SingleChildScrollView(
                padding: EdgeInsets.symmetric(
                  horizontal: wide ? 42 : 22,
                  vertical: 26,
                ),
                child: Center(
                  child: ConstrainedBox(
                    constraints: const BoxConstraints(maxWidth: 1440),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        _hero(context, wide),
                        const SizedBox(height: 26),
                        if (wide)
                          Row(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Expanded(
                                flex: 7,
                                child: _serviceCatalog(context),
                              ),
                              const SizedBox(width: 20),
                              Expanded(flex: 3, child: _sidePanel(context)),
                            ],
                          )
                        else ...[
                          _serviceCatalog(context),
                          const SizedBox(height: 20),
                          _sidePanel(context),
                        ],
                        const SizedBox(height: 30),
                        Center(
                          child: Text(
                            'KINDNESS ONE  •  FORWARDED BY IMAM MUSA FAMILY',
                            textAlign: TextAlign.center,
                            style: Theme.of(
                              context,
                            ).textTheme.labelSmall?.copyWith(letterSpacing: .7),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              );
            },
          ),
        ),
      ],
    ),
  );

  Widget _menuBar(BuildContext context) => Container(
    height: 52,
    color: _toolbar,
    padding: const EdgeInsets.symmetric(horizontal: 22),
    child: LayoutBuilder(
      builder: (context, constraints) {
        final compact = constraints.maxWidth < 900;
        return Row(
          children: [
            ClipRRect(
              borderRadius: BorderRadius.circular(8),
              child: Image.asset(
                'assets/brand/kindness-one-logo.png',
                width: 32,
                height: 32,
                fit: BoxFit.contain,
                errorBuilder: (_, _, _) =>
                    const Icon(Icons.school_rounded, color: Colors.white),
              ),
            ),
            const SizedBox(width: 10),
            const Text(
              'Kindness One',
              style: TextStyle(
                color: Colors.white,
                fontWeight: FontWeight.w800,
                fontSize: 16,
              ),
            ),
            const SizedBox(width: 30),
            if (!compact) ...[
              _MenuItem(
                label: 'File',
                onPressed: () => _showUnderConstruction(context, 'File'),
              ),
              _MenuItem(
                label: 'Study',
                onPressed: () => _showUnderConstruction(context, 'Study'),
              ),
              _MenuItem(
                label: 'Services',
                onPressed: () => _showUnderConstruction(context, 'Services'),
              ),
              _MenuItem(
                label: 'Help',
                onPressed: () => _showUnderConstruction(context, 'Help'),
              ),
              _MenuItem(
                label: 'Web Resources',
                onPressed: () =>
                    _showUnderConstruction(context, 'Web Resources'),
              ),
            ],
            const Spacer(),
            const ReleaseCentreButton(color: Colors.white70),
            PopupMenuButton<ThemePreference>(
              tooltip: 'Choose theme',
              initialValue: themePreference,
              onSelected: onThemeChanged,
              itemBuilder: (context) => ThemePreference.values
                  .map(
                    (theme) => PopupMenuItem<ThemePreference>(
                      value: theme,
                      child: Row(
                        children: [
                          Icon(theme.icon, size: 18),
                          const SizedBox(width: 10),
                          Text(theme.label),
                        ],
                      ),
                    ),
                  )
                  .toList(),
              child: Padding(
                padding: const EdgeInsets.all(9),
                child: Icon(
                  themePreference.icon,
                  color: Colors.white70,
                  semanticLabel: themePreference.label,
                ),
              ),
            ),
            const SizedBox(width: 6),
            OutlinedButton(
              onPressed: onSignIn,
              style: OutlinedButton.styleFrom(
                foregroundColor: Colors.white,
                side: const BorderSide(color: Colors.white54),
              ),
              child: const Text('Sign in'),
            ),
            const SizedBox(width: 9),
            FilledButton(
              onPressed: onRegister,
              style: FilledButton.styleFrom(
                backgroundColor: _brand,
                foregroundColor: Colors.white,
              ),
              child: Text(compact ? 'Join' : 'Create account'),
            ),
          ],
        );
      },
    ),
  );

  Widget _hero(BuildContext context, bool wide) => Container(
    padding: EdgeInsets.all(wide ? 30 : 22),
    decoration: BoxDecoration(
      borderRadius: BorderRadius.circular(22),
      gradient: const LinearGradient(
        colors: [Color(0xFF1D1A52), Color(0xFF3628B8), Color(0xFF4E61E3)],
        begin: Alignment.bottomLeft,
        end: Alignment.topRight,
      ),
      boxShadow: [
        BoxShadow(
          color: _brand.withValues(alpha: .2),
          blurRadius: 25,
          offset: const Offset(0, 12),
        ),
      ],
    ),
    child: Row(
      children: [
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text(
                'STUDENT • TEACHER • AGENT',
                style: TextStyle(
                  color: Colors.white70,
                  letterSpacing: 1.7,
                  fontSize: 11,
                  fontWeight: FontWeight.w800,
                ),
              ),
              const SizedBox(height: 12),
              Text(
                'One workspace.\nMany ways forward.',
                style: Theme.of(context).textTheme.headlineMedium?.copyWith(
                  color: Colors.white,
                  height: 1.08,
                  fontWeight: FontWeight.w800,
                ),
              ),
              const SizedBox(height: 12),
              Text(
                'Learn, prepare for exams, connect with teachers and explore useful education services.',
                style: TextStyle(
                  color: Colors.white.withValues(alpha: .84),
                  height: 1.5,
                  fontSize: 15,
                ),
              ),
              const SizedBox(height: 20),
              Wrap(
                spacing: 10,
                runSpacing: 10,
                children: [
                  FilledButton.icon(
                    onPressed: onSignIn,
                    icon: const Icon(Icons.login),
                    label: const Text('Sign in'),
                  ),
                  OutlinedButton.icon(
                    onPressed: onRegister,
                    style: OutlinedButton.styleFrom(
                      foregroundColor: Colors.white,
                      side: const BorderSide(color: Colors.white54),
                    ),
                    icon: const Icon(Icons.person_add_alt_1),
                    label: const Text('Create account'),
                  ),
                ],
              ),
            ],
          ),
        ),
        if (wide) ...[
          const SizedBox(width: 24),
          Container(
            width: 174,
            height: 174,
            decoration: BoxDecoration(
              color: Colors.white.withValues(alpha: .09),
              borderRadius: BorderRadius.circular(34),
              border: Border.all(color: Colors.white24),
            ),
            alignment: Alignment.center,
            child: Image.asset(
              'assets/brand/kindness-one-logo.png',
              width: 118,
              height: 118,
              fit: BoxFit.contain,
              errorBuilder: (_, _, _) => const Icon(
                Icons.school_rounded,
                color: Colors.white,
                size: 96,
              ),
            ),
          ),
        ],
      ],
    ),
  );

  Widget _serviceCatalog(BuildContext context) => LayoutBuilder(
    builder: (context, constraints) {
      final count = constraints.maxWidth >= 780
          ? 3
          : constraints.maxWidth >= 540
          ? 2
          : 1;
      final width = (constraints.maxWidth - (count - 1) * 10) / count;
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          for (final section in _sections) ...[
            Padding(
              padding: const EdgeInsets.only(bottom: 10, top: 6),
              child: Text(
                section.title,
                style: Theme.of(context).textTheme.labelLarge?.copyWith(
                  color: _brand,
                  fontWeight: FontWeight.w900,
                  letterSpacing: 1.2,
                ),
              ),
            ),
            Wrap(
              spacing: 10,
              runSpacing: 10,
              children: [
                for (final item in section.items)
                  SizedBox(
                    width: width,
                    child: _ServiceTile(
                      item: item,
                      action: item.title == 'Education News'
                          ? 'Read news'
                          : 'Sign in to open',
                      onTap: () {
                        if (item.title == 'Education News') {
                          openWorkspace(
                            context,
                            EducationNewsPage(api: api),
                            'Education news',
                          );
                        } else if (DesktopServiceRoute.routes.containsKey(
                          item.title,
                        )) {
                          onOpenService(item.title);
                        }
                      },
                    ),
                  ),
              ],
            ),
            const SizedBox(height: 18),
          ],
        ],
      );
    },
  );

  Widget _sidePanel(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      Container(
        padding: const EdgeInsets.all(24),
        decoration: BoxDecoration(
          color: const Color(0xFF193761),
          borderRadius: BorderRadius.circular(20),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Icon(
              Icons.workspace_premium_outlined,
              color: Color(0xFFFFD47B),
              size: 34,
            ),
            const SizedBox(height: 15),
            const Text(
              'Built for your next move',
              style: TextStyle(
                color: Colors.white,
                fontSize: 23,
                fontWeight: FontWeight.w800,
                height: 1.15,
              ),
            ),
            const SizedBox(height: 10),
            const Text(
              'Prepare for exams, find teaching support and access digital services from one workspace.',
              style: TextStyle(color: Colors.white70, height: 1.5),
            ),
            const SizedBox(height: 20),
            for (final line in const [
              'Learn at your pace',
              'Connect with educators',
              'Keep your services together',
            ])
              Padding(
                padding: const EdgeInsets.only(bottom: 11),
                child: Row(
                  children: [
                    const Icon(
                      Icons.check_circle_outline,
                      color: Color(0xFFFFD47B),
                      size: 18,
                    ),
                    const SizedBox(width: 9),
                    Expanded(
                      child: Text(
                        line,
                        style: const TextStyle(
                          color: Colors.white,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            const SizedBox(height: 8),
            SizedBox(
              width: double.infinity,
              child: FilledButton(
                onPressed: onRegister,
                style: FilledButton.styleFrom(
                  backgroundColor: const Color(0xFF0C8695),
                  foregroundColor: Colors.white,
                ),
                child: const Text('Create your account'),
              ),
            ),
          ],
        ),
      ),
      const SizedBox(height: 14),
      Card(
        child: Padding(
          padding: const EdgeInsets.all(20),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text(
                'Explore services',
                style: TextStyle(fontWeight: FontWeight.w800, fontSize: 17),
              ),
              const SizedBox(height: 8),
              Text(
                'Select a service to open it. Sign in to access your account and role workspace.',
                style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                  color: Theme.of(context).colorScheme.onSurfaceVariant,
                  height: 1.45,
                ),
              ),
            ],
          ),
        ),
      ),
    ],
  );
}

class _MenuItem extends StatelessWidget {
  const _MenuItem({required this.label, required this.onPressed});
  final String label;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) => TextButton(
    onPressed: onPressed,
    style: TextButton.styleFrom(
      foregroundColor: Colors.white70,
      padding: const EdgeInsets.symmetric(horizontal: 8),
    ),
    child: Text(label),
  );
}

class _ServiceSection {
  const _ServiceSection(this.title, this.items);
  final String title;
  final List<_ServiceItem> items;
}

class _ServiceItem {
  const _ServiceItem(this.icon, this.title, this.description, this.color);
  final IconData icon;
  final String title;
  final String description;
  final Color color;
}

class _ServiceTile extends StatelessWidget {
  const _ServiceTile({
    required this.item,
    required this.onTap,
    required this.action,
  });
  final _ServiceItem item;
  final VoidCallback onTap;
  final String action;

  @override
  Widget build(BuildContext context) => Card(
    margin: EdgeInsets.zero,
    clipBehavior: Clip.antiAlias,
    child: InkWell(
      onTap: onTap,
      child: ConstrainedBox(
        constraints: const BoxConstraints(minHeight: 84),
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
          child: Row(
            children: [
              Container(
                width: 40,
                height: 40,
                decoration: BoxDecoration(
                  color: item.color.withValues(alpha: .12),
                  borderRadius: BorderRadius.circular(11),
                ),
                child: Icon(item.icon, color: item.color, size: 23),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    Text(
                      item.title,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(fontWeight: FontWeight.w800),
                    ),
                    Text(
                      item.description,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: Theme.of(context).textTheme.bodySmall?.copyWith(
                        color: Theme.of(context).colorScheme.onSurfaceVariant,
                      ),
                    ),
                    Text(
                      action,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        color: item.color,
                        fontSize: 11,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ],
                ),
              ),
              const Icon(
                Icons.chevron_right_rounded,
                size: 19,
                color: Color(0xFF76809A),
              ),
            ],
          ),
        ),
      ),
    ),
  );
}
