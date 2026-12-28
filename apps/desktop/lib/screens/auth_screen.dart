import 'package:flutter/material.dart';

import '../app_theme.dart';
import '../services/api_client.dart';
import '../widgets/kindness_loading.dart';

class AuthScreen extends StatefulWidget {
  const AuthScreen({
    super.key,
    required this.initiallyRegistering,
    required this.onBackToHome,
    required this.themePreference,
    required this.onThemeChanged,
    required this.onSignIn,
    required this.onRegister,
  });

  final bool initiallyRegistering;
  final VoidCallback onBackToHome;
  final ThemePreference themePreference;
  final ValueChanged<ThemePreference> onThemeChanged;
  final Future<void> Function({
    required String identifier,
    required String password,
  })
  onSignIn;
  final Future<void> Function({
    required String name,
    required String identifier,
    required String password,
    required String role,
  })
  onRegister;

  @override
  State<AuthScreen> createState() => _AuthScreenState();
}

class _AuthScreenState extends State<AuthScreen> {
  final _formKey = GlobalKey<FormState>();
  final _name = TextEditingController();
  final _identifier = TextEditingController();
  final _password = TextEditingController();
  bool _registering = false;
  bool _busy = false;
  bool _showPassword = false;
  String _role = 'STUDENT';
  String? _error;

  @override
  void initState() {
    super.initState();
    _registering = widget.initiallyRegistering;
  }

  @override
  void dispose() {
    _name.dispose();
    _identifier.dispose();
    _password.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!_formKey.currentState!.validate()) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      if (_registering) {
        await widget.onRegister(
          name: _name.text.trim(),
          identifier: _identifier.text.trim(),
          password: _password.text,
          role: _role,
        );
      } else {
        await widget.onSignIn(
          identifier: _identifier.text.trim(),
          password: _password.text,
        );
      }
    } on ApiException catch (error) {
      if (mounted) setState(() => _error = error.message);
    } catch (_) {
      if (mounted)
        setState(
          () =>
              _error = 'The request could not be completed. Please try again.',
        );
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Scaffold(
      body: Stack(
        children: [
          SafeArea(
            child: LayoutBuilder(
              builder: (context, constraints) {
                final wide = constraints.maxWidth >= 900;
                return Center(
                  child: ConstrainedBox(
                    constraints: const BoxConstraints(maxWidth: 1180),
                    child: Padding(
                      padding: const EdgeInsets.all(28),
                      child: wide
                          ? Row(
                              children: [
                                Expanded(flex: 5, child: _brandPanel(theme)),
                                const SizedBox(width: 26),
                                Expanded(flex: 4, child: _formPanel(theme)),
                              ],
                            )
                          : SingleChildScrollView(child: _formPanel(theme)),
                    ),
                  ),
                );
              },
            ),
          ),
          if (_busy)
            KindnessLoadingOverlay(
              title: _registering ? 'Creating your account' : 'Signing you in',
              message: _registering
                  ? 'Getting your Kindness One workspace ready…'
                  : 'Checking your details and opening your workspace…',
            ),
        ],
      ),
    );
  }

  Widget _brandPanel(ThemeData theme) => Container(
    height: 560,
    padding: const EdgeInsets.all(42),
    decoration: BoxDecoration(
      borderRadius: BorderRadius.circular(28),
      gradient: const LinearGradient(
        colors: [Color(0xFF1B174F), Color(0xFF3928BA), Color(0xFF4E62E9)],
        begin: Alignment.bottomLeft,
        end: Alignment.topRight,
      ),
    ),
    child: Column(
      mainAxisAlignment: MainAxisAlignment.center,
      crossAxisAlignment: CrossAxisAlignment.center,
      children: [
        Container(
          width: 104,
          height: 104,
          alignment: Alignment.center,
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            border: Border.all(color: Colors.white, width: 2.5),
          ),
          child: _logo(size: 78),
        ),
        const SizedBox(height: 26),
        const Text(
          'Learn. Practice.\nMove forward.',
          textAlign: TextAlign.center,
          style: TextStyle(
            color: Colors.white,
            fontSize: 42,
            height: 1.12,
            fontWeight: FontWeight.w800,
          ),
        ),
        const SizedBox(height: 16),
        Text(
          'Your study space, teacher support and education services in one place.',
          textAlign: TextAlign.center,
          style: TextStyle(
            color: Colors.white.withValues(alpha: .84),
            fontSize: 16,
            height: 1.55,
          ),
        ),
        const SizedBox(height: 24),
        Wrap(
          alignment: WrapAlignment.center,
          spacing: 10,
          runSpacing: 10,
          children: const [
            _BrandPill(icon: Icons.edit_note, label: 'CBT practice'),
            _BrandPill(icon: Icons.school_outlined, label: 'Teacher support'),
            _BrandPill(
              icon: Icons.account_balance_wallet_outlined,
              label: 'Services',
            ),
          ],
        ),
        const SizedBox(height: 26),
        const Text(
          'FORWARDED BY: IMAM MUSA FAMILY\nDEVELOPED BY: YOUNG MAYOR',
          textAlign: TextAlign.center,
          style: TextStyle(
            color: Colors.white,
            fontSize: 14,
            height: 1.35,
            fontWeight: FontWeight.w800,
          ),
        ),
        const SizedBox(height: 14),
        Text(
          'KINDNESS ONE  •  WINDOWS DESKTOP',
          textAlign: TextAlign.center,
          style: TextStyle(
            color: Colors.white.withValues(alpha: .66),
            letterSpacing: 1.3,
            fontSize: 10,
            fontWeight: FontWeight.w700,
          ),
        ),
      ],
    ),
  );

  Widget _formPanel(ThemeData theme) => Card(
    child: Padding(
      padding: const EdgeInsets.fromLTRB(34, 28, 34, 30),
      child: Form(
        key: _formKey,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              children: [
                IconButton(
                  tooltip: 'Back to services',
                  onPressed: _busy ? null : widget.onBackToHome,
                  icon: const Icon(Icons.arrow_back_rounded),
                ),
                Expanded(
                  child: Text(
                    _registering ? 'Create your account' : 'Welcome back',
                    style: theme.textTheme.headlineSmall?.copyWith(
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                ),
                _ThemePicker(
                  value: widget.themePreference,
                  onChanged: widget.onThemeChanged,
                ),
              ],
            ),
            const SizedBox(height: 8),
            Text(
              _registering
                  ? 'Choose your workspace and get started.'
                  : 'Sign in to continue to your workspace.',
              style: theme.textTheme.bodyMedium?.copyWith(
                color: theme.colorScheme.onSurfaceVariant,
              ),
            ),
            const SizedBox(height: 26),
            if (_error != null) ...[
              _MessageBox(
                message: _error!,
                icon: Icons.error_outline,
                isError: true,
              ),
              const SizedBox(height: 16),
            ],
            if (_registering) ...[
              TextFormField(
                controller: _name,
                textInputAction: TextInputAction.next,
                decoration: const InputDecoration(
                  labelText: 'Full name',
                  prefixIcon: Icon(Icons.person_outline),
                ),
                validator: (value) =>
                    (value?.trim().length ?? 0) < 2 ? 'Enter your name.' : null,
              ),
              const SizedBox(height: 14),
            ],
            TextFormField(
              controller: _identifier,
              keyboardType: TextInputType.emailAddress,
              textInputAction: TextInputAction.next,
              decoration: const InputDecoration(
                labelText: 'Email or phone number',
                prefixIcon: Icon(Icons.alternate_email),
              ),
              validator: (value) => (value?.trim().isEmpty ?? true)
                  ? 'Enter your email or phone number.'
                  : null,
            ),
            const SizedBox(height: 14),
            TextFormField(
              controller: _password,
              obscureText: !_showPassword,
              onFieldSubmitted: (_) {
                if (!_busy) _submit();
              },
              decoration: InputDecoration(
                labelText: 'Password',
                prefixIcon: const Icon(Icons.lock_outline),
                suffixIcon: IconButton(
                  tooltip: _showPassword ? 'Hide password' : 'Show password',
                  onPressed: () =>
                      setState(() => _showPassword = !_showPassword),
                  icon: Icon(
                    _showPassword
                        ? Icons.visibility_off_outlined
                        : Icons.visibility_outlined,
                  ),
                ),
              ),
              validator: (value) => (value?.length ?? 0) < 8
                  ? 'Password must be at least 8 characters.'
                  : null,
            ),
            if (_registering) ...[
              const SizedBox(height: 14),
              DropdownButtonFormField<String>(
                initialValue: _role,
                decoration: const InputDecoration(
                  labelText: 'I am joining as',
                  prefixIcon: Icon(Icons.badge_outlined),
                ),
                items: const [
                  DropdownMenuItem(value: 'STUDENT', child: Text('Student')),
                  DropdownMenuItem(value: 'TEACHER', child: Text('Teacher')),
                  DropdownMenuItem(
                    value: 'AGENT',
                    child: Text('Agent / Reseller'),
                  ),
                  DropdownMenuItem(
                    value: 'GUARDIAN',
                    child: Text('Parent / Guardian'),
                  ),
                ],
                onChanged: _busy
                    ? null
                    : (value) => setState(() => _role = value ?? 'STUDENT'),
              ),
            ],
            const SizedBox(height: 22),
            ElevatedButton.icon(
              onPressed: _busy ? null : _submit,
              icon: Icon(
                _registering ? Icons.person_add_alt_1 : Icons.arrow_forward,
              ),
              label: Text(_registering ? 'Create account' : 'Sign in'),
            ),
            const SizedBox(height: 14),
            Center(
              child: TextButton(
                onPressed: _busy
                    ? null
                    : () => setState(() {
                        _registering = !_registering;
                        _error = null;
                      }),
                child: Text(
                  _registering
                      ? 'Already have an account? Sign in'
                      : 'New to Kindness One? Create an account',
                ),
              ),
            ),
            const SizedBox(height: 6),
            Text(
              'After one successful online sign-in, this device can verify your password offline. Your password is never saved.',
              textAlign: TextAlign.center,
              style: theme.textTheme.bodySmall?.copyWith(
                color: theme.colorScheme.onSurfaceVariant,
              ),
            ),
          ],
        ),
      ),
    ),
  );
}

class _ThemePicker extends StatelessWidget {
  const _ThemePicker({required this.value, required this.onChanged});
  final ThemePreference value;
  final ValueChanged<ThemePreference> onChanged;

  @override
  Widget build(BuildContext context) => PopupMenuButton<ThemePreference>(
    tooltip: 'Choose theme',
    initialValue: value,
    onSelected: onChanged,
    itemBuilder: (context) => ThemePreference.values
        .map(
          (theme) => PopupMenuItem(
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
      padding: const EdgeInsets.all(10),
      child: Icon(value.icon, semanticLabel: value.label),
    ),
  );
}

Widget _logo({double size = 46}) => Image.asset(
  'assets/brand/kindness-one-logo.png',
  width: size,
  height: size,
  fit: BoxFit.contain,
  errorBuilder: (_, _, _) => Container(
    width: size,
    height: size,
    alignment: Alignment.center,
    decoration: BoxDecoration(
      color: const Color(0xFF4739DC),
      borderRadius: BorderRadius.circular(size * .22),
    ),
    child: Text(
      'K',
      style: TextStyle(
        color: Colors.white,
        fontWeight: FontWeight.w900,
        fontSize: size * .62,
      ),
    ),
  ),
);

class _BrandPill extends StatelessWidget {
  const _BrandPill({required this.icon, required this.label});
  final IconData icon;
  final String label;

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 9),
    decoration: BoxDecoration(
      color: Colors.white.withValues(alpha: .11),
      borderRadius: BorderRadius.circular(99),
      border: Border.all(color: Colors.white24),
    ),
    child: Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Icon(icon, size: 16, color: Colors.white),
        const SizedBox(width: 7),
        Text(
          label,
          style: const TextStyle(
            color: Colors.white,
            fontSize: 12,
            fontWeight: FontWeight.w600,
          ),
        ),
      ],
    ),
  );
}

class _MessageBox extends StatelessWidget {
  const _MessageBox({
    required this.message,
    required this.icon,
    required this.isError,
  });
  final String message;
  final IconData icon;
  final bool isError;

  @override
  Widget build(BuildContext context) {
    final color = isError
        ? Theme.of(context).colorScheme.error
        : Theme.of(context).colorScheme.primary;
    return Container(
      padding: const EdgeInsets.all(13),
      decoration: BoxDecoration(
        color: color.withValues(alpha: .09),
        borderRadius: BorderRadius.circular(12),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(icon, color: color, size: 20),
          const SizedBox(width: 10),
          Expanded(
            child: Text(message, style: TextStyle(color: color)),
          ),
        ],
      ),
    );
  }
}
