import 'package:flutter/material.dart';

enum ThemePreference { reading, light, dark }

extension ThemePreferenceLabel on ThemePreference {
  String get label => switch (this) {
        ThemePreference.reading => 'Reading mode',
        ThemePreference.light => 'Light',
        ThemePreference.dark => 'Dark',
      };

  IconData get icon => switch (this) {
        ThemePreference.reading => Icons.menu_book_outlined,
        ThemePreference.light => Icons.light_mode_outlined,
        ThemePreference.dark => Icons.dark_mode_outlined,
      };
}

ThemeData themeFor(ThemePreference preference) {
  final isDark = preference == ThemePreference.dark;
  final isReading = preference == ThemePreference.reading;
  const brand = Color(0xFF3524B8);
  final background = isDark
      ? const Color(0xFF11131B)
      : isReading
          ? const Color(0xFFF5F0E6)
          : const Color(0xFFF5F6FA);
  final surface = isDark
      ? const Color(0xFF1A1D28)
      : isReading
          ? const Color(0xFFFFFBF3)
          : Colors.white;
  final foreground = isDark ? const Color(0xFFF4F3FA) : const Color(0xFF1C2334);
  final scheme = ColorScheme.fromSeed(
    seedColor: brand,
    brightness: isDark ? Brightness.dark : Brightness.light,
    surface: surface,
  );

  return ThemeData(
    useMaterial3: true,
    colorScheme: scheme,
    scaffoldBackgroundColor: background,
    visualDensity: VisualDensity.standard,
    textTheme: ThemeData(brightness: isDark ? Brightness.dark : Brightness.light)
        .textTheme
        .apply(bodyColor: foreground, displayColor: foreground),
    appBarTheme: AppBarTheme(
      backgroundColor: surface,
      foregroundColor: foreground,
      elevation: 0,
      centerTitle: false,
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: isDark ? const Color(0xFF222633) : surface,
      border: OutlineInputBorder(
        borderRadius: BorderRadius.circular(12),
        borderSide: BorderSide(color: isDark ? Colors.white24 : const Color(0xFFD8DCE8)),
      ),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(12),
        borderSide: BorderSide(color: isDark ? Colors.white24 : const Color(0xFFD8DCE8)),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(12),
        borderSide: const BorderSide(color: brand, width: 1.6),
      ),
      contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 15),
    ),
    elevatedButtonTheme: ElevatedButtonThemeData(
      style: ElevatedButton.styleFrom(
        backgroundColor: brand,
        foregroundColor: Colors.white,
        minimumSize: const Size(0, 48),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
      ),
    ),
    cardTheme: CardThemeData(
      color: surface,
      elevation: 0,
      margin: EdgeInsets.zero,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(18),
        side: BorderSide(color: isDark ? Colors.white12 : const Color(0xFFE3E5EC)),
      ),
    ),
  );
}
