import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'package:crypto/crypto.dart';
import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import 'local_diagnostics.dart';

class ReleaseInfo {
  const ReleaseInfo(this.version, this.build, this.url, this.sha256);
  final String version;
  final int build;
  final Uri url;
  final String sha256;
}

class DesktopReleases {
  static const version = String.fromEnvironment(
    'KINDNESS_APP_VERSION',
    defaultValue: '1.0.0',
  );
  static const build = int.fromEnvironment(
    'KINDNESS_APP_BUILD',
    defaultValue: 1,
  );
  static const feed = String.fromEnvironment('KINDNESS_RELEASE_FEED_URL');
  static final available = ValueNotifier<ReleaseInfo?>(null);
  static bool get configured => feed.isNotEmpty;

  static List<int> _versionParts(String value) {
    if (!RegExp(r'^\d+\.\d+\.\d+$').hasMatch(value)) {
      throw const FormatException('Invalid release version.');
    }
    return value.split('.').map(int.parse).toList();
  }

  static bool _newer(String candidate, int candidateBuild) {
    final a = _versionParts(candidate), b = _versionParts(version);
    for (var i = 0; i < 3; i++) {
      if (a[i] != b[i]) return a[i] > b[i];
    }
    return candidateBuild > build;
  }

  static bool _safeUri(Uri uri) =>
      uri.scheme == 'https' && uri.host.isNotEmpty && uri.userInfo.isEmpty;
  static Future<ReleaseInfo?> check() async {
    if (!configured) return null;
    final source = Uri.tryParse(feed);
    if (source == null || !_safeUri(source))
      throw const FormatException('Release feed must use HTTPS.');
    final client = http.Client();
    try {
      final response = await client
          .send(http.Request('GET', source)..followRedirects = false)
          .timeout(const Duration(seconds: 15));
      if (response.statusCode != 200)
        throw const FormatException('Release feed is unavailable.');
      final bytes = <int>[];
      await for (final chunk in response.stream.timeout(
        const Duration(seconds: 15),
      )) {
        if (bytes.length + chunk.length > 32768)
          throw const FormatException('Release feed is too large.');
        bytes.addAll(chunk);
      }
      final data = jsonDecode(utf8.decode(bytes));
      if (data is! Map ||
          data['version'] is! String ||
          data['build'] is! int ||
          data['url'] is! String ||
          data['sha256'] is! String) {
        throw const FormatException('Invalid release feed.');
      }
      final url = Uri.tryParse(data['url'] as String);
      final hash = (data['sha256'] as String).toLowerCase();
      final releaseVersion = data['version'] as String;
      final releaseBuild = data['build'] as int;
      if (url == null ||
          !_safeUri(url) ||
          url.host != source.host ||
          url.port != source.port ||
          !url.path.toLowerCase().endsWith('.exe') ||
          !RegExp(r'^[a-f0-9]{64}$').hasMatch(hash) ||
          releaseBuild < 1) {
        throw const FormatException('Invalid release metadata.');
      }
      final info = _newer(releaseVersion, releaseBuild)
          ? ReleaseInfo(releaseVersion, releaseBuild, url, hash)
          : null;
      available.value = info;
      return info;
    } finally {
      client.close();
    }
  }

  static Future<void> checkInBackground() async {
    if (!configured) return;
    try {
      await check();
    } catch (_) {
      LocalDiagnostics.record('release_check_failed');
    }
  }

  static Future<File> download(ReleaseInfo info) async {
    final home = Platform.environment['USERPROFILE'];
    if (home == null)
      throw const FileSystemException('Downloads folder is unavailable.');
    final folder = Directory('$home\\Downloads');
    await folder.create(recursive: true);
    final temp = await Directory.systemTemp.createTemp('kindness-update-');
    final partial = File('${temp.path}\\installer.part');
    final client = http.Client();
    try {
      final response = await client
          .send(http.Request('GET', info.url)..followRedirects = false)
          .timeout(const Duration(seconds: 20));
      if (response.statusCode != 200)
        throw const FormatException('Installer download failed.');
      final sink = partial.openWrite();
      var count = 0;
      try {
        await for (final chunk in response.stream.timeout(
          const Duration(seconds: 30),
        )) {
          count += chunk.length;
          if (count > 512 * 1024 * 1024)
            throw const FormatException('Installer exceeds the size limit.');
          sink.add(chunk);
        }
      } finally {
        await sink.close();
      }
      final digest = await sha256.bind(partial.openRead()).first;
      if (digest.toString() != info.sha256)
        throw const FormatException('Installer checksum does not match.');
      final target = File(
        '${folder.path}\\Kindness-One-${info.version}-${info.build}-${DateTime.now().millisecondsSinceEpoch}.exe',
      );
      return await partial.copy(target.path);
    } finally {
      client.close();
      if (await partial.exists()) await partial.delete();
      await temp.delete();
    }
  }
}
