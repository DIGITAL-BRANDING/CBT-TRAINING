import 'dart:math' as math;
import 'dart:ui' as ui;

import 'package:flutter/material.dart';

const _ivory = Color(0xFFF5F0E6);
const _surface = Color(0xFFFFFBF3);
const _indigo = Color(0xFF3524B8);
const _gold = Color(0xFFE7A943);
const _ink = Color(0xFF34291F);

class KindnessLoadingScreen extends StatelessWidget {
  const KindnessLoadingScreen({
    super.key,
    required this.title,
    required this.subtitle,
    required this.message,
  });

  final String title;
  final String subtitle;
  final String message;

  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: _ivory,
    body: Stack(
      children: [
        const Positioned.fill(
          child: DecoratedBox(
            decoration: BoxDecoration(
              gradient: LinearGradient(
                begin: Alignment.topLeft,
                end: Alignment.bottomRight,
                colors: [_ivory, Color(0xFFF8F3EA), Color(0xFFECE8F7)],
              ),
            ),
          ),
        ),
        Positioned(
          left: -110,
          top: -140,
          child: _Glow(size: 360, color: _indigo.withValues(alpha: .07)),
        ),
        Positioned(
          right: -100,
          bottom: -170,
          child: _Glow(size: 420, color: _gold.withValues(alpha: .12)),
        ),
        Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(28),
            child: _LoadingCard(
              title: title,
              subtitle: subtitle,
              message: message,
              large: true,
            ),
          ),
        ),
      ],
    ),
  );
}

class KindnessLoadingOverlay extends StatelessWidget {
  const KindnessLoadingOverlay({
    super.key,
    required this.title,
    required this.message,
  });

  final String title;
  final String message;

  @override
  Widget build(BuildContext context) => Stack(
    fit: StackFit.expand,
    children: [
      BackdropFilter(
        filter: ui.ImageFilter.blur(sigmaX: 8, sigmaY: 8),
        child: ColoredBox(
          color: const Color(0xFF17152A).withValues(alpha: .58),
        ),
      ),
      const ModalBarrier(dismissible: false, color: Colors.transparent),
      Center(
        child: Padding(
          padding: const EdgeInsets.all(20),
          child: _LoadingCard(title: title, message: message),
        ),
      ),
    ],
  );
}

class _LoadingCard extends StatefulWidget {
  const _LoadingCard({
    required this.title,
    required this.message,
    this.subtitle,
    this.large = false,
  });

  final String title;
  final String message;
  final String? subtitle;
  final bool large;

  @override
  State<_LoadingCard> createState() => _LoadingCardState();
}

class _LoadingCardState extends State<_LoadingCard>
    with SingleTickerProviderStateMixin {
  late final AnimationController _rotation = AnimationController(
    vsync: this,
    duration: const Duration(seconds: 5),
  )..repeat();

  @override
  void dispose() {
    _rotation.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final large = widget.large;
    final logoSize = large ? 118.0 : 82.0;
    return ConstrainedBox(
      constraints: BoxConstraints(maxWidth: large ? 760 : 390),
      child: Container(
        width: double.infinity,
        padding: EdgeInsets.fromLTRB(
          large ? 58 : 34,
          large ? 46 : 34,
          large ? 58 : 34,
          large ? 40 : 30,
        ),
        decoration: BoxDecoration(
          color: _surface,
          borderRadius: BorderRadius.circular(large ? 32 : 24),
          border: Border.all(color: _indigo.withValues(alpha: .1)),
          boxShadow: [
            BoxShadow(
              color: _indigo.withValues(alpha: .11),
              blurRadius: large ? 52 : 40,
              offset: const Offset(0, 20),
            ),
            BoxShadow(
              color: Colors.black.withValues(alpha: .08),
              blurRadius: 18,
              offset: const Offset(0, 7),
            ),
          ],
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            if (large) ...[
              Text(
                'KINDNESS ONE  •  WINDOWS DESKTOP',
                textAlign: TextAlign.center,
                style: TextStyle(
                  color: _indigo.withValues(alpha: .72),
                  fontSize: 11,
                  fontWeight: FontWeight.w800,
                  letterSpacing: 2,
                ),
              ),
              const SizedBox(height: 28),
            ],
            SizedBox(
              width: logoSize,
              height: logoSize,
              child: Stack(
                alignment: Alignment.center,
                children: [
                  SizedBox(
                    width: logoSize,
                    height: logoSize,
                    child: CircularProgressIndicator(
                      strokeWidth: large ? 3 : 2.5,
                      color: _gold,
                      backgroundColor: _indigo.withValues(alpha: .12),
                    ),
                  ),
                  Container(
                    width: logoSize - (large ? 20 : 14),
                    height: logoSize - (large ? 20 : 14),
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      color: _surface,
                      border: Border.all(color: _indigo.withValues(alpha: .12)),
                    ),
                    alignment: Alignment.center,
                    child: RotationTransition(
                      turns: _rotation,
                      child: Image.asset(
                        'assets/brand/kindness-one-logo.png',
                        width: logoSize * .57,
                        height: logoSize * .57,
                        fit: BoxFit.contain,
                        errorBuilder: (_, _, _) => Icon(
                          Icons.school_rounded,
                          size: logoSize * .5,
                          color: _indigo,
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            ),
            SizedBox(height: large ? 30 : 24),
            Text(
              widget.title,
              textAlign: TextAlign.center,
              style: TextStyle(
                fontFamily: 'Georgia',
                color: _ink,
                fontSize: large ? 35 : 25,
                height: 1.18,
                fontWeight: FontWeight.w700,
              ),
            ),
            if (widget.subtitle != null) ...[
              const SizedBox(height: 13),
              Text(
                widget.subtitle!,
                textAlign: TextAlign.center,
                style: TextStyle(
                  color: _indigo,
                  fontSize: large ? 16 : 13,
                  height: 1.45,
                  fontWeight: FontWeight.w800,
                  letterSpacing: large ? 1.55 : .8,
                ),
              ),
            ],
            SizedBox(height: large ? 18 : 12),
            Text(
              widget.message,
              textAlign: TextAlign.center,
              style: TextStyle(
                color: _ink.withValues(alpha: .72),
                fontSize: large ? 16 : 14,
                height: 1.5,
              ),
            ),
            const SizedBox(height: 11),
            AnimatedBuilder(
              animation: _rotation,
              builder: (context, _) => Row(
                mainAxisSize: MainAxisSize.min,
                children: List.generate(3, (index) {
                  final phase = (_rotation.value * 2 * math.pi) - (index * .85);
                  final opacity = .34 + ((math.sin(phase) + 1) * .33);
                  return Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 3),
                    child: Container(
                      width: 7,
                      height: 7,
                      decoration: BoxDecoration(
                        color: _gold.withValues(alpha: opacity),
                        shape: BoxShape.circle,
                      ),
                    ),
                  );
                }),
              ),
            ),
            SizedBox(height: large ? 30 : 22),
            Text(
              'FORWARDED BY IMAM MUSA FAMILY',
              textAlign: TextAlign.center,
              style: TextStyle(
                color: _ink.withValues(alpha: .72),
                fontSize: large ? 11 : 10,
                fontWeight: FontWeight.w800,
                letterSpacing: 1.8,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _Glow extends StatelessWidget {
  const _Glow({required this.size, required this.color});
  final double size;
  final Color color;

  @override
  Widget build(BuildContext context) => Container(
    width: size,
    height: size,
    decoration: BoxDecoration(shape: BoxShape.circle, color: color),
  );
}
