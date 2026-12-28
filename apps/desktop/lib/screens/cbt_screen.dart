import 'dart:async';
import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../models/app_user.dart';
import '../services/api_client.dart';
import '../services/offline_vault.dart';
import '../widgets/kindness_loading.dart';

class CbtScreen extends StatefulWidget {
  const CbtScreen({
    super.key,
    required this.session,
    required this.api,
    required this.vault,
    required this.onExit,
  });
  final AuthSession session;
  final ApiClient api;
  final OfflineVault vault;
  final VoidCallback onExit;

  @override
  State<CbtScreen> createState() => _CbtScreenState();
}

class _CbtScreenState extends State<CbtScreen> {
  List<Map<String, dynamic>> _bodies = [];
  List<Map<String, dynamic>> _packs = [];
  List<Map<String, dynamic>> _sessions = [];
  List<Map<String, dynamic>> _results = [];
  String _exam = 'JAMB';
  String _mode = 'PRACTICE';
  final Set<String> _selected = {'ENG'};
  final TextEditingController _year = TextEditingController();
  final ScrollController _questionScroll = ScrollController();
  final Map<String, int> _questionCounts = {};
  final Map<String, int> _questionYears = {};
  List<int> _years = [];
  int _durationMinutes = 120;
  bool _shuffleQuestions = false;
  bool _shuffleOptions = false;
  bool _busy = false;
  bool _loading = true;
  bool _confirmingSubmit = false;
  bool _confirmingExit = false;
  String? _error;
  Map<String, dynamic>? _active;
  Map<String, dynamic>? _result;
  Map<String, dynamic> _answers = {};
  final Set<String> _checked = {};
  int _questionIndex = 0;
  int _secondsRemaining = 0;
  bool _submitting = false;
  String _resultFilter = 'ALL';
  String _resultTab = 'SUMMARY';
  int _setupStep = 0;
  bool _showSaved = false;
  Timer? _clock;

  String get _userId => widget.session.user.id;
  bool get _isOffline => widget.session.isOffline;

  Map<String, dynamic>? _findBody(String code) {
    for (final body in _bodies) {
      if (body['code'] == code) return body;
    }
    return null;
  }

  int _questionLimit(String code) => code == 'ENG' ? 60 : 40;

  int get _answeredCount => _questions.where((question) {
    final answer = _answers[question['id']];
    return answer is Map && answer['optionLabel'] != null;
  }).length;

  int get _flaggedCount => _questions.where((question) {
    final answer = _answers[question['id']];
    return answer is Map && answer['flagged'] == true;
  }).length;

  @override
  void initState() {
    super.initState();
    HardwareKeyboard.instance.addHandler(_handleCbtKey);
    _loadCache();
  }

  @override
  void dispose() {
    HardwareKeyboard.instance.removeHandler(_handleCbtKey);
    _clock?.cancel();
    _year.dispose();
    _questionScroll.dispose();
    super.dispose();
  }

  void _moveQuestion(int index) {
    final questions = _questions;
    if (questions.isEmpty || !mounted) return;
    setState(
      () => _questionIndex = index.clamp(0, questions.length - 1).toInt(),
    );
    if (_questionScroll.hasClients) _questionScroll.jumpTo(0);
  }

  bool _handleCbtKey(KeyEvent event) {
    if (event is! KeyDownEvent || _active == null || !mounted) return false;
    final key = event.logicalKey;
    if (_confirmingSubmit) {
      if (key == LogicalKeyboardKey.keyY ||
          key == LogicalKeyboardKey.keyR ||
          key == LogicalKeyboardKey.escape) {
        if (key == LogicalKeyboardKey.keyY) {
          unawaited(_submitSession());
        } else {
          setState(() => _confirmingSubmit = false);
        }
        return true;
      }
      return false;
    }
    if (_confirmingExit) return false;
    if (HardwareKeyboard.instance.isControlPressed &&
        key == LogicalKeyboardKey.enter) {
      unawaited(_requestSubmit());
      return true;
    }
    if (HardwareKeyboard.instance.isControlPressed ||
        HardwareKeyboard.instance.isAltPressed ||
        HardwareKeyboard.instance.isMetaPressed)
      return false;
    if (key == LogicalKeyboardKey.arrowRight ||
        key == LogicalKeyboardKey.pageDown ||
        key == LogicalKeyboardKey.keyN) {
      _moveQuestion(_questionIndex + 1);
      return true;
    }
    if (key == LogicalKeyboardKey.arrowLeft ||
        key == LogicalKeyboardKey.pageUp ||
        key == LogicalKeyboardKey.keyP) {
      _moveQuestion(_questionIndex - 1);
      return true;
    }
    if (key == LogicalKeyboardKey.home || key == LogicalKeyboardKey.end) {
      _moveQuestion(key == LogicalKeyboardKey.home ? 0 : _questions.length - 1);
      return true;
    }
    if (key == LogicalKeyboardKey.keyS) {
      unawaited(_requestSubmit());
      return true;
    }
    final questions = _questions;
    if (_questionIndex >= questions.length) return false;
    final question = questions[_questionIndex];
    if (key == LogicalKeyboardKey.keyF) {
      unawaited(_toggleFlag(question['id'].toString()));
      return true;
    }
    final labels = <LogicalKeyboardKey, String>{
      LogicalKeyboardKey.keyA: 'A',
      LogicalKeyboardKey.digit1: 'A',
      LogicalKeyboardKey.numpad1: 'A',
      LogicalKeyboardKey.keyB: 'B',
      LogicalKeyboardKey.digit2: 'B',
      LogicalKeyboardKey.numpad2: 'B',
      LogicalKeyboardKey.keyC: 'C',
      LogicalKeyboardKey.digit3: 'C',
      LogicalKeyboardKey.numpad3: 'C',
      LogicalKeyboardKey.keyD: 'D',
      LogicalKeyboardKey.digit4: 'D',
      LogicalKeyboardKey.numpad4: 'D',
      LogicalKeyboardKey.keyE: 'E',
      LogicalKeyboardKey.digit5: 'E',
      LogicalKeyboardKey.numpad5: 'E',
    };
    final label = labels[key];
    if (label == null) return false;
    final options = _maps(question['options']);
    if (!options.any((option) => option['label'] == label)) return false;
    _chooseOption(question, options, label);
    return true;
  }

  Future<void> _loadCache() async {
    try {
      final data = await widget.vault.read();
      final allBodies = _maps(data['catalog']);
      _packs = await widget.vault.packs(_userId);
      _sessions = await widget.vault.sessions(_userId);
      _results = await widget.vault.results(_userId);
      _bodies = allBodies;
      if (!_isOffline) {
        try {
          final remote = await widget.api.getJson(
            '/exam-bodies',
            token: widget.session.accessToken,
          );
          if (remote is List) {
            _bodies = _maps(remote);
            data['catalog'] = _bodies;
            await widget.vault.write(data);
          }
        } catch (_) {
          // The encrypted copy keeps the subject picker available without network.
        }
        await _loadYears();
      }
    } catch (error) {
      _error = 'The offline cache could not be opened: $error';
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _loadYears() async {
    if (_isOffline) return;
    final exam = _exam;
    try {
      final response = await widget.api.getJson(
        '/questions/years?exam=${Uri.encodeQueryComponent(exam)}',
        token: widget.session.accessToken,
      );
      if (_exam == exam && response is Map && response['years'] is List) {
        _years =
            (response['years'] as List)
                .whereType<num>()
                .map((value) => value.toInt())
                .toSet()
                .toList()
              ..sort((a, b) => b.compareTo(a));
      }
    } catch (_) {
      if (_exam == exam) _years = [];
    }
    if (mounted) setState(() {});
  }

  Map<String, dynamic> _requestFor(String mode) {
    final selected = _selected.toList();
    final year = int.tryParse(_year.text.trim());
    return {
      'exam': _exam,
      'subjects': selected,
      'mode': mode,
      'shuffleQuestions': _shuffleQuestions,
      'shuffleOptions': _shuffleOptions,
      'durationMinutes': _durationMinutes,
      if (_questionYears.isNotEmpty)
        'questionYears': {
          for (final code in selected)
            if (_questionYears.containsKey(code)) code: _questionYears[code],
        },
      if (mode == 'PRACTICE')
        'questionCounts': {
          for (final code in selected)
            code: _questionCounts[code] ?? _questionLimit(code),
        },
      if (year != null) 'year': year,
    };
  }

  Future<void> _preparePack({bool startAfterSave = false}) async {
    if (_selected.isEmpty) {
      setState(() => _error = 'Select at least one subject first.');
      return;
    }
    if (_exam == 'JAMB' &&
        (_selected.length != 4 || !_selected.contains('ENG'))) {
      setState(
        () => _error = 'JAMB needs four subjects, including Use of English.',
      );
      return;
    }
    final yearText = _year.text.trim();
    final selectedYear = int.tryParse(yearText);
    if (yearText.isNotEmpty &&
        (selectedYear == null || selectedYear < 1978 || selectedYear > 2100)) {
      setState(() => _error = 'Enter a valid question year from 1978 to 2100.');
      return;
    }
    if (_isOffline) {
      setState(
        () => _error =
            'Connect to the internet to download a new offline pack. Existing packs remain available offline.',
      );
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final request = _requestFor(_mode);
      final pack = await widget.api.postJson(
        '/sessions/offline-pack',
        request,
        token: widget.session.accessToken,
        timeout: const Duration(seconds: 90),
      );
      await _cacheQuestionImages(pack);
      final id = '${DateTime.now().microsecondsSinceEpoch}';
      final saved = {
        'id': id,
        'savedAt': DateTime.now().toIso8601String(),
        'request': request,
        'pack': pack,
      };
      await widget.vault.savePack(_userId, saved);
      _packs = await widget.vault.packs(_userId);
      if (mounted) setState(() {});
      if (startAfterSave) await _startPack(saved);
    } catch (error) {
      if (mounted) setState(() => _error = error.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _cacheQuestionImages(Map<String, dynamic> pack) async {
    final subjects = pack['subjects'];
    if (subjects is! List) return;
    var cachedImageBytes = 0;
    for (final subject in subjects.whereType<Map>()) {
      final questions = subject['questions'];
      if (questions is! List) continue;
      for (final question in questions.whereType<Map>()) {
        if (cachedImageBytes >= 5 * 1024 * 1024) return;
        final url = question['imageUrl']?.toString();
        if (url == null || url.isEmpty) continue;
        try {
          final bytes = await widget.api.downloadBytes(Uri.parse(url));
          if (bytes != null &&
              bytes.isNotEmpty &&
              bytes.length <= 2 * 1024 * 1024 &&
              cachedImageBytes + bytes.length <= 5 * 1024 * 1024) {
            question['imageData'] = base64Encode(bytes);
            cachedImageBytes += bytes.length;
          }
        } catch (_) {
          // Text and choices are still fully usable when a remote image cannot be cached.
        }
      }
    }
  }

  Future<void> _startPack(Map<String, dynamic> saved) async {
    setState(() {
      _busy = true;
      _error = null;
      _result = null;
    });
    var serverSessionCreated = false;
    try {
      final request = Map<String, dynamic>.from(saved['request'] as Map);
      Map<String, dynamic> sessionData;
      if (!_isOffline) {
        try {
          final online = await widget.api.postJson(
            '/sessions',
            request,
            token: widget.session.accessToken,
            timeout: const Duration(seconds: 60),
          );
          serverSessionCreated = true;
          final serverId = online['sessionId'].toString();
          final savedQuestions = <String, Map<String, dynamic>>{
            for (final subject in _maps((saved['pack'] as Map)['subjects']))
              for (final question in _maps(subject['questions']))
                question['id'].toString(): question,
          };
          var completeKey = true;
          final onlineSubjects = _maps(online['subjects']).map((subject) {
            final questions = _maps(subject['questions']).map((question) {
              final cached = savedQuestions[question['id'].toString()];
              if (cached == null || cached['correctLabel'] == null)
                completeKey = false;
              final merged = Map<String, dynamic>.from(question);
              if (cached != null) {
                merged['correctLabel'] = cached['correctLabel'];
                merged['explanation'] = cached['explanation'];
                if (cached['imageData'] != null)
                  merged['imageData'] = cached['imageData'];
              }
              return merged;
            }).toList();
            return {...subject, 'questions': questions};
          }).toList();
          if (completeKey) {
            sessionData = {
              ...online,
              'subjects': onlineSubjects,
              'localOnly': false,
              'pendingSync': false,
              'answers': <String, dynamic>{},
            };
          } else {
            final exact = await widget.api.getJson(
              '/sessions/$serverId/offline-pack',
              token: widget.session.accessToken,
              timeout: const Duration(seconds: 45),
            );
            if (exact is! Map<String, dynamic>)
              throw const ApiException(
                'The session cache could not be downloaded.',
              );
            await _cacheQuestionImages(exact);
            sessionData = {
              ...exact,
              'localOnly': false,
              'pendingSync': false,
              'answers': <String, dynamic>{},
            };
          }
        } catch (error) {
          // If the server cannot be reached, the already downloaded pack can run locally.
          if (serverSessionCreated ||
              (error is ApiException && error.statusCode != null))
            rethrow;
          sessionData = _localSession(saved['pack'] as Map, localOnly: true);
        }
      } else {
        sessionData = _localSession(saved['pack'] as Map, localOnly: true);
      }
      await widget.vault.saveSession(_userId, sessionData);
      _openSession(sessionData);
      _sessions = await widget.vault.sessions(_userId);
      _results = await widget.vault.results(_userId);
    } catch (error) {
      if (mounted) setState(() => _error = error.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Map<String, dynamic> _localSession(Map pack, {required bool localOnly}) {
    final now = DateTime.now();
    final duration =
        int.tryParse(pack['durationSec']?.toString() ?? '') ?? 7200;
    return {
      'sessionId': 'local-${now.microsecondsSinceEpoch}',
      'exam': pack['exam'],
      'mode': pack['mode'],
      'startedAt': now.toIso8601String(),
      'deadline': now.add(Duration(seconds: duration)).toIso8601String(),
      'durationSec': duration,
      'subjects': pack['subjects'],
      'answers': <String, dynamic>{},
      'localOnly': localOnly,
      'pendingSync': false,
    };
  }

  void _openSession(Map<String, dynamic> session) {
    _clock?.cancel();
    final answers = session['answers'];
    _active = Map<String, dynamic>.from(session);
    _answers = answers is Map
        ? Map<String, dynamic>.from(answers)
        : <String, dynamic>{};
    _questionIndex = 0;
    _checked.clear();
    _confirmingSubmit = false;
    _showSaved = false;
    _resultTab = 'SUMMARY';
    _resultFilter = 'ALL';
    _updateClock();
    _clock = Timer.periodic(const Duration(seconds: 1), (_) {
      if (!mounted || _active == null) return;
      _updateClock();
      setState(() {});
      if (_secondsRemaining <= 0) _submitSession(auto: true);
    });
    setState(() {});
  }

  void _updateClock() {
    final deadline = DateTime.tryParse(_active?['deadline']?.toString() ?? '');
    _secondsRemaining = deadline == null
        ? 0
        : deadline
              .difference(DateTime.now())
              .inSeconds
              .clamp(0, 864000)
              .toInt();
  }

  List<Map<String, dynamic>> get _questions => _maps(
    _active?['subjects'],
  ).expand((item) => _maps(item['questions'])).toList();

  Future<void> _setAnswer(String questionId, String label) async {
    final current = _answers[questionId];
    final answer = {
      'questionId': questionId,
      'optionLabel': label,
      'flagged': current is Map && current['flagged'] == true,
      'clientUpdatedAt': DateTime.now().toUtc().toIso8601String(),
    };
    _answers[questionId] = answer;
    _checked.remove(questionId);
    final updated = {...?_active, 'answers': _answers};
    _active = updated;
    if (mounted) setState(() {});
    await _saveProgress(updated);
  }

  Future<void> _clearAnswer(String questionId) async {
    final current = _answers[questionId];
    _answers[questionId] = {
      'questionId': questionId,
      'optionLabel': null,
      'flagged': current is Map && current['flagged'] == true,
      'clientUpdatedAt': DateTime.now().toUtc().toIso8601String(),
    };
    _checked.remove(questionId);
    final updated = {...?_active, 'answers': _answers};
    _active = updated;
    if (mounted) setState(() {});
    await _saveProgress(updated);
  }

  Future<void> _toggleFlag(String questionId) async {
    final current = _answers[questionId];
    _answers[questionId] = {
      'questionId': questionId,
      'optionLabel': current is Map ? current['optionLabel'] : null,
      'flagged': !(current is Map && current['flagged'] == true),
      'clientUpdatedAt': DateTime.now().toUtc().toIso8601String(),
    };
    final updated = {...?_active, 'answers': _answers};
    _active = updated;
    if (mounted) setState(() {});
    await _saveProgress(updated);
  }

  Future<bool> _saveProgress(Map<String, dynamic> session) async {
    try {
      await widget.vault.saveSession(_userId, session);
      return true;
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text(
              'Could not save progress on this device. Please keep this session open.',
            ),
          ),
        );
      }
      return false;
    }
  }

  Future<void> _requestSubmit() async {
    if (_active == null || _submitting || _confirmingSubmit || _confirmingExit)
      return;
    setState(() => _confirmingSubmit = true);
  }

  Widget _submitReview() {
    final subjects = _maps(_active?['subjects']);
    return Column(
      children: [
        Expanded(
          child: ListView(
            padding: const EdgeInsets.all(24),
            children: [
              Text(
                'Review and submit',
                style: Theme.of(context).textTheme.headlineMedium?.copyWith(
                  fontWeight: FontWeight.w800,
                ),
              ),
              const SizedBox(height: 8),
              Text(
                'Answered ' +
                    _answeredCount.toString() +
                    ' of ' +
                    _questions.length.toString() +
                    ' · Flagged ' +
                    _flaggedCount.toString(),
              ),
              const SizedBox(height: 16),
              for (final subject in subjects)
                Card(
                  child: ListTile(
                    leading: const Icon(Icons.menu_book_outlined),
                    title: Text(subject['name'].toString()),
                    subtitle: Text(
                      _maps(subject['questions'])
                              .where(
                                (q) =>
                                    _answers[q['id']] is Map &&
                                    (_answers[q['id']] as Map)['optionLabel'] !=
                                        null,
                              )
                              .length
                              .toString() +
                          ' / ' +
                          _maps(subject['questions']).length.toString() +
                          ' answered',
                    ),
                  ),
                ),
              const SizedBox(height: 12),
              _notice(
                'Submitting ends this session. Return to the questions if you want to change an answer.',
              ),
              const Text(
                'Y confirms submission · R or Esc returns to questions',
              ),
            ],
          ),
        ),
        Padding(
          padding: const EdgeInsets.all(16),
          child: Row(
            children: [
              OutlinedButton.icon(
                onPressed: () => setState(() => _confirmingSubmit = false),
                icon: const Icon(Icons.arrow_back),
                label: const Text('Return to questions'),
              ),
              const Spacer(),
              FilledButton.icon(
                onPressed: _submitting ? null : _submitSession,
                icon: const Icon(Icons.check_circle_outline),
                label: const Text('Confirm submission'),
              ),
            ],
          ),
        ),
      ],
    );
  }

  Future<void> _exitCbt() async {
    if (_active == null) {
      widget.onExit();
      return;
    }
    if (_confirmingExit) return;
    if (_confirmingSubmit) setState(() => _confirmingSubmit = false);
    _confirmingExit = true;
    final leave = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Leave this CBT session?'),
        content: const Text(
          'Your answers are saved on this device. You can resume from CBT Practice later; the timer will continue from its saved deadline.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: const Text('Stay in session'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(context, true),
            child: const Text('Save and exit'),
          ),
        ],
      ),
    );
    _confirmingExit = false;
    if (leave == true && mounted && _active != null) {
      final saved = await _saveProgress(_active!);
      if (saved && mounted && _active != null) widget.onExit();
    }
  }

  Future<void> _submitSession({bool auto = false}) async {
    if (_active == null || _submitting) return;
    if (auto && _confirmingExit && mounted) {
      Navigator.of(context, rootNavigator: true).pop();
    }
    setState(() {
      _submitting = true;
      _confirmingSubmit = false;
    });
    _clock?.cancel();
    final session = Map<String, dynamic>.from(_active!);
    var result = _calculateResult(session);
    result['localResult'] = true;
    var pendingSync = session['localOnly'] != true;
    final finished = {
      ...session,
      'answers': _answers,
      'completedAt': DateTime.now().toIso8601String(),
      'pendingSync': pendingSync,
    };
    _active = null;
    if (mounted)
      setState(() {
        _result = result;
        _error = null;
      });
    try {
      await widget.vault.saveSession(_userId, finished);
      await widget.vault.saveResult(_userId, result);
      _sessions = await widget.vault.sessions(_userId);
      _results = await widget.vault.results(_userId);
    } catch (error) {
      if (mounted)
        setState(
          () => _error =
              'Result is visible, but this device could not save it: $error',
        );
    }
    if (pendingSync && !_isOffline) {
      try {
        final submitted = await widget.api.postJson(
          '/sessions/${session['sessionId']}/submit',
          {
            'answers': _answers.values
                .whereType<Map>()
                .map((answer) => Map<String, dynamic>.from(answer))
                .toList(),
          },
          token: widget.session.accessToken,
          timeout: const Duration(seconds: 5),
        );
        submitted['localResult'] = false;
        result = submitted;
        await widget.vault.saveSession(_userId, {
          ...finished,
          'pendingSync': false,
        });
        await widget.vault.saveResult(_userId, result);
        _sessions = await widget.vault.sessions(_userId);
        _results = await widget.vault.results(_userId);
        if (mounted) setState(() => _result = result);
      } catch (_) {
        // Keep the local result and its retry marker when the server is unreachable.
      }
    }
    if (mounted)
      setState(() {
        _result = result;
        _submitting = false;
      });
    if (auto && mounted)
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Time is up. Your answers have been submitted.'),
        ),
      );
  }

  Map<String, dynamic> _calculateResult(Map<String, dynamic> session) {
    final subjectTotals = <String, Map<String, dynamic>>{};
    final review = <Map<String, dynamic>>[];
    for (final subject in _maps(session['subjects'])) {
      final code = subject['code'].toString();
      for (final question in _maps(subject['questions'])) {
        final id = question['id'].toString();
        final answer = _answers[id];
        final chosen = answer is Map ? answer['optionLabel']?.toString() : null;
        final correct = question['correctLabel']?.toString();
        final hasAnswerKey = correct != null && correct.isNotEmpty;
        final isCorrect = hasAnswerKey && chosen != null && chosen == correct;
        if (hasAnswerKey) {
          final total = subjectTotals.putIfAbsent(
            code,
            () => {
              'code': code,
              'name': subject['name'],
              'correct': 0,
              'total': 0,
            },
          );
          total['total'] = (total['total'] as int) + 1;
          if (isCorrect) total['correct'] = (total['correct'] as int) + 1;
        }
        review.add({
          'position': question['position'],
          'questionId': id,
          'subject': code,
          'stem': question['stem'],
          'imageUrl': question['imageUrl'],
          'imageData': question['imageData'],
          'options': question['options'],
          'yourAnswer': chosen,
          'correctAnswer': correct,
          'answerKeyAvailable': hasAnswerKey,
          'isCorrect': isCorrect,
          'flagged': answer is Map && answer['flagged'] == true,
          'explanation': question['explanation'],
        });
      }
    }
    for (final total in subjectTotals.values) {
      total['score'] =
          ((total['correct'] as int) / (total['total'] as int) * 100).round();
    }
    return {
      'sessionId': session['sessionId'],
      'exam': session['exam'],
      'mode': session['mode'],
      'status': 'SUBMITTED',
      'startedAt': session['startedAt'],
      'submittedAt': DateTime.now().toIso8601String(),
      'totalScore': subjectTotals.values.fold<int>(
        0,
        (sum, item) => sum + (item['score'] as int),
      ),
      'maxScore': subjectTotals.length * 100,
      'subjects': subjectTotals.values.toList(),
      'review': review,
    };
  }

  Future<void> _syncSession(Map<String, dynamic> session) async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final savedAnswers = session['answers'];
      final answerItems = savedAnswers is Map
          ? savedAnswers.values
                .whereType<Map>()
                .map((answer) => Map<String, dynamic>.from(answer))
                .toList()
          : <Map<String, dynamic>>[];
      final result = await widget.api.postJson(
        '/sessions/${session['sessionId']}/submit',
        {'answers': answerItems},
        token: widget.session.accessToken,
        timeout: const Duration(seconds: 30),
      );
      result['localResult'] = false;
      await widget.vault.saveResult(_userId, result);
      await widget.vault.saveSession(_userId, {
        ...session,
        'pendingSync': false,
      });
      if (mounted)
        setState(() {
          _result = result;
        });
      _sessions = await widget.vault.sessions(_userId);
      _results = await widget.vault.results(_userId);
    } catch (error) {
      if (mounted)
        setState(
          () => _error =
              'Your local result is safe. Sync is still waiting for a connection. $error',
        );
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) {
      return const KindnessLoadingScreen(
        title: 'Opening CBT Practice',
        subtitle: 'YOUR LEARNING SPACE IS GETTING READY',
        message: 'Loading your saved question packs and recent results…',
      );
    }
    final content = _active != null
        ? _confirmingSubmit
              ? _submitReview()
              : _sessionView()
        : _result != null
        ? _resultView()
        : _setupView();
    return Stack(
      fit: StackFit.expand,
      children: [
        Column(
          children: [
            _cbtHeader(),
            Expanded(child: content),
          ],
        ),
        if (_busy)
          const KindnessLoadingOverlay(
            title: 'Preparing your CBT workspace',
            message: 'Your question pack or saved result is being updated…',
          ),
      ],
    );
  }

  Widget _cbtHeader() {
    final theme = Theme.of(context);
    return Container(
      height: 68,
      padding: const EdgeInsets.symmetric(horizontal: 20),
      decoration: BoxDecoration(
        color: theme.colorScheme.surface,
        border: Border(
          bottom: BorderSide(color: theme.colorScheme.outlineVariant),
        ),
      ),
      child: Row(
        children: [
          OutlinedButton.icon(
            onPressed: _exitCbt,
            icon: const Icon(Icons.arrow_back_rounded),
            label: const Text('Exit CBT'),
          ),
          const Spacer(),
          Image.asset(
            'assets/brand/kindness-one-logo.png',
            width: 38,
            height: 38,
            fit: BoxFit.contain,
            errorBuilder: (_, _, _) =>
                Icon(Icons.school, color: theme.colorScheme.primary),
          ),
          const SizedBox(width: 9),
          Column(
            mainAxisAlignment: MainAxisAlignment.center,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text(
                'Kindness One',
                style: TextStyle(fontWeight: FontWeight.w800, height: 1.1),
              ),
              Text(
                'CBT PRACTICE',
                style: theme.textTheme.labelSmall?.copyWith(
                  letterSpacing: 1,
                  color: theme.colorScheme.onSurfaceVariant,
                ),
              ),
            ],
          ),
          const Spacer(),
          Icon(
            _isOffline ? Icons.cloud_off_outlined : Icons.cloud_done_outlined,
            size: 18,
            color: _isOffline ? theme.colorScheme.error : Colors.green,
          ),
          const SizedBox(width: 5),
          Text(
            _isOffline ? 'Offline' : 'Online',
            style: TextStyle(
              color: _isOffline ? theme.colorScheme.error : Colors.green,
              fontWeight: FontWeight.w700,
            ),
          ),
          const SizedBox(width: 18),
          Flexible(
            child: Text(
              widget.session.user.name,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(fontWeight: FontWeight.w700),
            ),
          ),
        ],
      ),
    );
  }

  Widget _setupView() {
    if (_showSaved) return _savedView();
    final theme = Theme.of(context);
    final subjects = _maps(_findBody(_exam)?['subjects']);
    final isSelection = _setupStep == 0;
    return Column(
      children: [
        Expanded(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: Center(
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 1000),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Text(
                      isSelection ? 'Choose your subjects' : 'Session settings',
                      style: theme.textTheme.headlineMedium?.copyWith(
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    const SizedBox(height: 6),
                    Text(
                      isSelection
                          ? 'Step 1 of 2 · Select an exam board and subjects.'
                          : 'Step 2 of 2 · Choose years, mode and time before starting.',
                      style: theme.textTheme.bodyLarge?.copyWith(
                        color: theme.colorScheme.onSurfaceVariant,
                      ),
                    ),
                    const SizedBox(height: 18),
                    LinearProgressIndicator(value: isSelection ? .5 : 1),
                    const SizedBox(height: 18),
                    if (_error != null) _errorBox(_error!),
                    if (_isOffline)
                      _notice(
                        'You are offline. Open a saved pack to start a session.',
                      ),
                    if (isSelection) ...[
                      Row(
                        children: [
                          Expanded(child: _sectionTitle('Exam board')),
                          OutlinedButton.icon(
                            onPressed: () => setState(() {
                              _showSaved = true;
                              _error = null;
                            }),
                            icon: const Icon(Icons.folder_open),
                            label: const Text('Saved sessions'),
                          ),
                        ],
                      ),
                      Wrap(
                        spacing: 10,
                        children: [
                          for (final exam in const ['JAMB', 'WAEC', 'NECO'])
                            ChoiceChip(
                              label: Text(exam),
                              selected: _exam == exam,
                              onSelected: _isOffline
                                  ? null
                                  : (_) {
                                      if (_exam == exam) return;
                                      setState(() {
                                        _exam = exam;
                                        _selected.clear();
                                        if (exam == 'JAMB')
                                          _selected.add('ENG');
                                        _questionCounts.clear();
                                        _questionYears.clear();
                                        _years = [];
                                        _year.clear();
                                        _error = null;
                                      });
                                      unawaited(_loadYears());
                                    },
                            ),
                        ],
                      ),
                      _sectionTitle(
                        'Subjects · ' +
                            _selected.length.toString() +
                            ' selected',
                      ),
                      Text(
                        _exam == 'JAMB'
                            ? 'Choose four subjects. Use of English is required.'
                            : 'Choose up to nine subjects.',
                      ),
                      const SizedBox(height: 10),
                      if (subjects.isEmpty)
                        _notice(
                          'Connect to load the subject catalogue, or open saved sessions.',
                        ),
                      Wrap(
                        spacing: 8,
                        runSpacing: 8,
                        children: [
                          for (final subject in subjects)
                            FilterChip(
                              label: Text(
                                subject['name'].toString() +
                                    ' · ' +
                                    (subject['questionCount'] ?? 0).toString(),
                                overflow: TextOverflow.ellipsis,
                              ),
                              selected: _selected.contains(subject['code']),
                              onSelected:
                                  _isOffline ||
                                      (_exam == 'JAMB' &&
                                          subject['code'] == 'ENG') ||
                                      (!_selected.contains(subject['code']) &&
                                          (_selected.length >=
                                                  (_exam == 'JAMB' ? 4 : 9) ||
                                              subject['questionCount'] == 0))
                                  ? null
                                  : (selected) => setState(() {
                                      final code = subject['code'].toString();
                                      if (selected) {
                                        _selected.add(code);
                                        _questionCounts.putIfAbsent(
                                          code,
                                          () => _questionLimit(code),
                                        );
                                      } else {
                                        _selected.remove(code);
                                        _questionCounts.remove(code);
                                        _questionYears.remove(code);
                                      }
                                    }),
                            ),
                        ],
                      ),
                    ] else ...[
                      _sectionTitle('Session mode'),
                      Wrap(
                        spacing: 10,
                        runSpacing: 8,
                        children: [
                          for (final mode in const ['PRACTICE', 'EXAM'])
                            ChoiceChip(
                              label: Text(
                                mode == 'PRACTICE'
                                    ? 'Practice mode'
                                    : 'Exam mode',
                              ),
                              selected: _mode == mode,
                              onSelected: (_) => setState(() => _mode = mode),
                            ),
                        ],
                      ),
                      const SizedBox(height: 16),
                      Text(
                        _mode == 'PRACTICE'
                            ? 'Check answers when you choose to.'
                            : 'Answers are revealed after submission.',
                      ),
                      _sectionTitle('Time limit'),
                      _settingsField(
                        DropdownButtonFormField<int>(
                          isExpanded: true,
                          initialValue: _durationMinutes,
                          decoration: const InputDecoration(
                            labelText: 'Duration',
                          ),
                          items: [
                            for (final n in [15, 30, 45, 60, 90, 120])
                              DropdownMenuItem(
                                value: n,
                                child: Text(n.toString() + ' minutes'),
                              ),
                          ],
                          onChanged: (value) =>
                              setState(() => _durationMinutes = value ?? 120),
                        ),
                      ),
                      _sectionTitle('Question settings'),
                      _settingsField(
                        DropdownButtonFormField<String>(
                          isExpanded: true,
                          initialValue: _year.text.isEmpty ? '' : _year.text,
                          decoration: const InputDecoration(
                            labelText: 'Default question year',
                          ),
                          items: [
                            const DropdownMenuItem(
                              value: '',
                              child: Text('All available years'),
                            ),
                            for (final year in _years)
                              DropdownMenuItem(
                                value: year.toString(),
                                child: Text(year.toString()),
                              ),
                          ],
                          onChanged: (value) =>
                              setState(() => _year.text = value ?? ''),
                        ),
                      ),
                      const SizedBox(height: 12),
                      for (final code in _selected)
                        Padding(
                          padding: const EdgeInsets.only(bottom: 10),
                          child: LayoutBuilder(
                            builder: (context, constraints) {
                              final name = subjects
                                  .firstWhere(
                                    (s) => s['code'] == code,
                                    orElse: () => {'name': code},
                                  )['name']
                                  .toString();
                              final yearField = DropdownButtonFormField<int>(
                                key: ValueKey('year-' + _exam + '-' + code),
                                isExpanded: true,
                                initialValue: _questionYears[code] ?? 0,
                                decoration: const InputDecoration(
                                  labelText: 'Subject year',
                                ),
                                items: [
                                  const DropdownMenuItem(
                                    value: 0,
                                    child: Text(
                                      'Use default year',
                                      overflow: TextOverflow.ellipsis,
                                    ),
                                  ),
                                  for (final year in _years)
                                    DropdownMenuItem(
                                      value: year,
                                      child: Text(year.toString()),
                                    ),
                                ],
                                onChanged: (value) => setState(() {
                                  if (value == null || value == 0) {
                                    _questionYears.remove(code);
                                  } else {
                                    _questionYears[code] = value;
                                  }
                                }),
                              );
                              final countField = DropdownButtonFormField<int>(
                                key: ValueKey('count-' + code),
                                isExpanded: true,
                                initialValue:
                                    _questionCounts[code] ??
                                    _questionLimit(code),
                                decoration: const InputDecoration(
                                  labelText: 'Questions',
                                ),
                                items: [
                                  for (
                                    var n = 10;
                                    n <= _questionLimit(code);
                                    n += 10
                                  )
                                    DropdownMenuItem(
                                      value: n,
                                      child: Text(n.toString()),
                                    ),
                                ],
                                onChanged: (value) => setState(
                                  () => _questionCounts[code] =
                                      value ?? _questionLimit(code),
                                ),
                              );
                              return Card(
                                child: Padding(
                                  padding: const EdgeInsets.all(14),
                                  child: Column(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: [
                                      Text(
                                        name,
                                        style: const TextStyle(
                                          fontWeight: FontWeight.w800,
                                        ),
                                      ),
                                      const SizedBox(height: 10),
                                      Wrap(
                                        spacing: 10,
                                        runSpacing: 10,
                                        children: [
                                          SizedBox(
                                            width: 190,
                                            child: yearField,
                                          ),
                                          if (_mode == 'PRACTICE')
                                            SizedBox(
                                              width: 140,
                                              child: countField,
                                            ),
                                        ],
                                      ),
                                    ],
                                  ),
                                ),
                              );
                            },
                          ),
                        ),
                      if (_mode == 'EXAM')
                        _notice('Exam mode uses the board question counts.'),
                      CheckboxListTile(
                        contentPadding: EdgeInsets.zero,
                        title: const Text('Shuffle questions'),
                        value: _shuffleQuestions,
                        onChanged: (value) =>
                            setState(() => _shuffleQuestions = value ?? false),
                      ),
                      CheckboxListTile(
                        contentPadding: EdgeInsets.zero,
                        title: const Text('Shuffle options'),
                        value: _shuffleOptions,
                        onChanged: (value) =>
                            setState(() => _shuffleOptions = value ?? false),
                      ),
                    ],
                  ],
                ),
              ),
            ),
          ),
        ),
        SafeArea(
          top: false,
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Row(
              children: [
                if (!isSelection)
                  OutlinedButton.icon(
                    onPressed: () => setState(() {
                      _setupStep = 0;
                      _error = null;
                    }),
                    icon: const Icon(Icons.chevron_left),
                    label: const Text('Back'),
                  ),
                const Spacer(),
                if (isSelection)
                  FilledButton.icon(
                    onPressed: () {
                      if (_selected.isEmpty ||
                          (_exam == 'JAMB' &&
                              (_selected.length != 4 ||
                                  !_selected.contains('ENG')))) {
                        setState(
                          () => _error =
                              'Select the required subjects before continuing.',
                        );
                        return;
                      }
                      setState(() {
                        _setupStep = 1;
                        _error = null;
                      });
                    },
                    icon: const Icon(Icons.chevron_right),
                    label: const Text('Continue'),
                  ),
                if (!isSelection) ...[
                  OutlinedButton.icon(
                    onPressed: _busy || _isOffline ? null : _preparePack,
                    icon: const Icon(Icons.download_outlined),
                    label: const Text('Save offline'),
                  ),
                  const SizedBox(width: 10),
                  FilledButton.icon(
                    onPressed: _busy || _isOffline
                        ? null
                        : () => _preparePack(startAfterSave: true),
                    icon: const Icon(Icons.play_arrow),
                    label: const Text('Start session'),
                  ),
                ],
              ],
            ),
          ),
        ),
      ],
    );
  }

  Widget _settingsField(Widget child) => ConstrainedBox(
    constraints: const BoxConstraints(maxWidth: 260),
    child: child,
  );

  Widget _savedView() {
    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.all(16),
          child: Row(
            children: [
              IconButton(
                onPressed: () => setState(() => _showSaved = false),
                icon: const Icon(Icons.arrow_back),
              ),
              const Text(
                'Saved sessions and results',
                style: TextStyle(fontSize: 22, fontWeight: FontWeight.w800),
              ),
            ],
          ),
        ),
        Expanded(
          child: ListView(
            padding: const EdgeInsets.all(20),
            children: [
              if (_error != null) _errorBox(_error!),
              _sectionTitle('Offline packs'),
              if (_packs.isEmpty) _notice('No offline packs saved yet.'),
              for (final item in _packs)
                Card(
                  child: ListTile(
                    leading: const Icon(Icons.menu_book_outlined),
                    title: Text(
                      (item['request']?['exam'] ?? 'CBT').toString() +
                          ' · ' +
                          (item['request']?['mode'] ?? '').toString(),
                    ),
                    subtitle: Text(
                      _maps(
                        (item['pack'] as Map?)?['subjects'],
                      ).map((s) => s['name'].toString()).join(', '),
                    ),
                    trailing: Wrap(
                      children: [
                        TextButton(
                          onPressed: _busy ? null : () => _startPack(item),
                          child: const Text('Start'),
                        ),
                        IconButton(
                          tooltip: 'Remove pack',
                          onPressed: _busy
                              ? null
                              : () async {
                                  await widget.vault.removePack(
                                    _userId,
                                    item['id'].toString(),
                                  );
                                  _packs = await widget.vault.packs(_userId);
                                  if (mounted) setState(() {});
                                },
                          icon: const Icon(Icons.delete_outline),
                        ),
                      ],
                    ),
                  ),
                ),
              _sectionTitle('Recent sessions'),
              for (final item in _sessions)
                Card(
                  child: ListTile(
                    leading: const Icon(Icons.history),
                    title: Text(
                      item['exam'].toString() + ' · ' + item['mode'].toString(),
                    ),
                    subtitle: Text(
                      item['completedAt'] == null
                          ? 'Resume session'
                          : item['pendingSync'] == true
                          ? 'Waiting to sync'
                          : 'Submitted',
                    ),
                    onTap: item['completedAt'] == null
                        ? () => _openSession(item)
                        : null,
                    trailing: item['pendingSync'] == true && !_isOffline
                        ? TextButton(
                            onPressed: _busy ? null : () => _syncSession(item),
                            child: const Text('Sync'),
                          )
                        : null,
                  ),
                ),
              _sectionTitle('Results'),
              for (final item in _results)
                Card(
                  child: ListTile(
                    leading: const Icon(Icons.emoji_events_outlined),
                    title: Text(
                      item['exam'].toString() + ' · ' + item['mode'].toString(),
                    ),
                    subtitle: Text(
                      item['totalScore'].toString() +
                          ' / ' +
                          item['maxScore'].toString(),
                    ),
                    onTap: () => setState(() {
                      _result = item;
                      _resultTab = 'SUMMARY';
                      _resultFilter = 'ALL';
                    }),
                  ),
                ),
            ],
          ),
        ),
      ],
    );
  }

  Widget _sessionView() {
    final questions = _questions;
    if (questions.isEmpty)
      return Center(
        child: TextButton(
          onPressed: () => setState(() => _active = null),
          child: const Text('Return to CBT setup'),
        ),
      );
    _questionIndex = _questionIndex.clamp(0, questions.length - 1).toInt();
    final question = questions[_questionIndex];
    final answer = _answers[question['id']];
    final selectedLabel = answer is Map
        ? answer['optionLabel']?.toString()
        : null;
    final practice = _active?['mode'] == 'PRACTICE';
    final checked = _checked.contains(question['id'].toString());
    final options = _maps(question['options']);
    final sessionSubjects = _maps(_active?['subjects']);
    final subject = sessionSubjects.firstWhere(
      (item) => _maps(item['questions']).any((q) => q['id'] == question['id']),
      orElse: () => {'name': ''},
    );
    final currentSubjectCode = subject['code']?.toString() ?? '';
    final flagged = answer is Map && answer['flagged'] == true;
    final correctAnswerAvailable = question['correctLabel'] != null;
    void moveTo(int next) {
      setState(
        () => _questionIndex = next.clamp(0, questions.length - 1).toInt(),
      );
      if (_questionScroll.hasClients) _questionScroll.jumpTo(0);
    }

    void moveSubject(Map<String, dynamic> target) {
      final first = questions.indexWhere(
        (item) => _maps(target['questions']).any((q) => q['id'] == item['id']),
      );
      if (first >= 0) moveTo(first);
    }

    return Focus(
      autofocus: true,
      child: Column(
        children: [
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
            color: Theme.of(context).colorScheme.surface,
            child: Row(
              children: [
                Expanded(
                  child: Text(
                    '${_active?['exam']} · ${_active?['mode']} · ${subject['name']}',
                    style: const TextStyle(fontWeight: FontWeight.w700),
                  ),
                ),
                Chip(
                  avatar: const Icon(Icons.timer_outlined, size: 17),
                  label: Text(_formatTime(_secondsRemaining)),
                ),
                const SizedBox(width: 8),
                FilledButton.icon(
                  onPressed: _submitting ? null : _requestSubmit,
                  icon: const Icon(Icons.check_circle_outline),
                  label: const Text('Submit'),
                ),
              ],
            ),
          ),
          if (sessionSubjects.length > 1)
            SingleChildScrollView(
              scrollDirection: Axis.horizontal,
              child: Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  for (final item in sessionSubjects)
                    Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 4),
                      child: ChoiceChip(
                        label: Text(
                          '${item['name']} · ${_maps(item['questions']).where((q) => _answers[q['id']] is Map && (_answers[q['id']] as Map)['optionLabel'] != null).length}/${_maps(item['questions']).length}',
                        ),
                        selected: currentSubjectCode == item['code'],
                        onSelected: (_) => moveSubject(item),
                      ),
                    ),
                ],
              ),
            ),
          LinearProgressIndicator(
            value: (_questionIndex + 1) / questions.length,
          ),
          Expanded(
            child: ListView(
              controller: _questionScroll,
              padding: const EdgeInsets.fromLTRB(28, 24, 28, 16),
              children: [
                Row(
                  children: [
                    Text(
                      'Question ${_questionIndex + 1} of ${questions.length}',
                      style: Theme.of(context).textTheme.titleMedium?.copyWith(
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    const Spacer(),
                    Text('$_answeredCount answered · $_flaggedCount flagged'),
                  ],
                ),
                const SizedBox(height: 6),
                Text(
                  'A–E or 1–5: choose   ·   ← / → or P / N: move   ·   F: flag   ·   S: submit',
                  style: Theme.of(context).textTheme.bodySmall?.copyWith(
                    color: Theme.of(context).colorScheme.onSurfaceVariant,
                  ),
                ),
                const SizedBox(height: 18),
                Text(
                  question['stem']?.toString() ?? '',
                  style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                    fontWeight: FontWeight.w700,
                    height: 1.38,
                  ),
                ),
                if (question['imageData'] is String) ...[
                  const SizedBox(height: 14),
                  Image.memory(
                    base64Decode(question['imageData'] as String),
                    height: 220,
                    fit: BoxFit.contain,
                  ),
                ] else if (question['imageUrl'] is String &&
                    (question['imageUrl'] as String).isNotEmpty) ...[
                  const SizedBox(height: 14),
                  Image.network(
                    question['imageUrl'] as String,
                    height: 220,
                    fit: BoxFit.contain,
                    errorBuilder: (_, _, _) => const SizedBox.shrink(),
                  ),
                ],
                const SizedBox(height: 12),
                for (final option in options)
                  Card(
                    color: selectedLabel == option['label']
                        ? Theme.of(context).colorScheme.secondaryContainer
                        : null,
                    child: Semantics(
                      selected: selectedLabel == option['label'],
                      child: ListTile(
                        onTap: () => _chooseOption(
                          question,
                          options,
                          option['label'].toString(),
                        ),
                        leading: Icon(
                          selectedLabel == option['label']
                              ? Icons.radio_button_checked
                              : Icons.radio_button_unchecked,
                        ),
                        title: Text(
                          '${option['label']}.  ${option['text']}',
                          style: const TextStyle(height: 1.4),
                        ),
                      ),
                    ),
                  ),
                if (practice && checked) _feedback(question, selectedLabel),
                const SizedBox(height: 8),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    if (practice)
                      OutlinedButton.icon(
                        onPressed:
                            selectedLabel == null || !correctAnswerAvailable
                            ? null
                            : () => setState(
                                () => _checked.add(question['id'].toString()),
                              ),
                        icon: const Icon(Icons.visibility_outlined),
                        label: Text(
                          checked ? 'Answer checked' : 'Check answer',
                        ),
                      ),
                    OutlinedButton.icon(
                      onPressed: () =>
                          unawaited(_toggleFlag(question['id'].toString())),
                      icon: Icon(flagged ? Icons.flag : Icons.outlined_flag),
                      label: Text(
                        flagged ? 'Flagged for review' : 'Flag for review',
                      ),
                    ),
                    TextButton.icon(
                      onPressed: selectedLabel == null
                          ? null
                          : () => unawaited(
                              _clearAnswer(question['id'].toString()),
                            ),
                      icon: const Icon(Icons.backspace_outlined),
                      label: const Text('Clear answer'),
                    ),
                  ],
                ),
                const SizedBox(height: 16),
                Row(
                  children: [
                    OutlinedButton.icon(
                      onPressed: _questionIndex == 0
                          ? null
                          : () => moveTo(_questionIndex - 1),
                      icon: const Icon(Icons.chevron_left),
                      label: const Text('Previous'),
                    ),
                    const SizedBox(width: 10),
                    FilledButton.icon(
                      onPressed: _questionIndex >= questions.length - 1
                          ? _requestSubmit
                          : () => moveTo(_questionIndex + 1),
                      icon: Icon(
                        _questionIndex >= questions.length - 1
                            ? Icons.check_circle_outline
                            : Icons.chevron_right,
                      ),
                      label: Text(
                        _questionIndex >= questions.length - 1
                            ? 'Review and submit'
                            : 'Next',
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 12),
                Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 10,
                    vertical: 7,
                  ),
                  decoration: BoxDecoration(
                    color: Theme.of(context).colorScheme.primaryContainer,
                    borderRadius: const BorderRadius.vertical(
                      top: Radius.circular(8),
                    ),
                  ),
                  child: Text(
                    'Question navigator · $_answeredCount/${questions.length} answered',
                    style: const TextStyle(fontWeight: FontWeight.w800),
                  ),
                ),
                Wrap(
                  spacing: 5,
                  runSpacing: 5,
                  children: [
                    for (var index = 0; index < questions.length; index++)
                      Builder(
                        builder: (context) {
                          final itemId = questions[index]['id'].toString();
                          final itemAnswer = _answers[itemId];
                          final hasAnswer =
                              itemAnswer is Map &&
                              itemAnswer['optionLabel'] != null;
                          final isFlagged =
                              itemAnswer is Map &&
                              itemAnswer['flagged'] == true;
                          return OutlinedButton(
                            style: OutlinedButton.styleFrom(
                              backgroundColor: index == _questionIndex
                                  ? Theme.of(context).colorScheme.primary
                                  : isFlagged
                                  ? Theme.of(
                                      context,
                                    ).colorScheme.tertiaryContainer
                                  : hasAnswer
                                  ? Theme.of(
                                      context,
                                    ).colorScheme.secondaryContainer
                                  : null,
                              foregroundColor: index == _questionIndex
                                  ? Theme.of(context).colorScheme.onPrimary
                                  : null,
                              minimumSize: const Size(42, 38),
                              padding: const EdgeInsets.symmetric(
                                horizontal: 9,
                              ),
                              side: BorderSide(
                                color: isFlagged
                                    ? Theme.of(context).colorScheme.tertiary
                                    : Theme.of(
                                        context,
                                      ).colorScheme.outlineVariant,
                              ),
                            ),
                            onPressed: () => moveTo(index),
                            child: Text('${index + 1}${isFlagged ? ' ⚑' : ''}'),
                          );
                        },
                      ),
                  ],
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  void _chooseOption(
    Map<String, dynamic> question,
    List<Map<String, dynamic>> options,
    String label,
  ) {
    if (options.any((option) => option['label'] == label)) {
      unawaited(_setAnswer(question['id'].toString(), label));
    }
  }

  Widget _feedback(Map<String, dynamic> question, String? selected) {
    final correct = selected == question['correctLabel'];
    final color = correct ? Colors.green : Theme.of(context).colorScheme.error;
    return Container(
      margin: const EdgeInsets.only(top: 12),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: color.withValues(alpha: .09),
        borderRadius: BorderRadius.circular(12),
      ),
      child: Text(
        '${correct ? 'Correct' : 'Not correct'} · Correct answer: ${question['correctLabel'] ?? '—'}${question['explanation'] == null ? '' : '\n${question['explanation']}'}',
        style: TextStyle(color: color, height: 1.45),
      ),
    );
  }

  Widget _resultView() {
    final result = _result!;
    final subjects = _maps(result['subjects']);
    final allReview = _maps(result['review']);
    final review = allReview
        .where(
          (item) => switch (_resultFilter) {
            'CORRECT' => item['isCorrect'] == true,
            'INCORRECT' =>
              item['isCorrect'] != true && item['yourAnswer'] != null,
            'UNANSWERED' => item['yourAnswer'] == null,
            'FLAGGED' => item['flagged'] == true,
            _ => true,
          },
        )
        .toList();
    final score = result['totalScore'] ?? 0;
    final maxScore = result['maxScore'] ?? 0;
    final correctCount = allReview
        .where((item) => item['isCorrect'] == true)
        .length;
    final answeredCount = allReview
        .where((item) => item['yourAnswer'] != null)
        .length;
    final percent = maxScore is num && maxScore > 0 && score is num
        ? (score / maxScore * 100).round()
        : 0;
    return Center(
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 900),
        child: ListView(
          padding: const EdgeInsets.all(32),
          shrinkWrap: true,
          children: [
            Row(
              children: [
                IconButton(
                  tooltip: 'Back to CBT setup',
                  onPressed: () => setState(() {
                    _result = null;
                    _setupStep = 0;
                    _showSaved = false;
                    _resultTab = 'SUMMARY';
                    _resultFilter = 'ALL';
                  }),
                  icon: const Icon(Icons.arrow_back),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'CBT result',
                        style: Theme.of(context).textTheme.headlineMedium
                            ?.copyWith(fontWeight: FontWeight.w800),
                      ),
                      Text(
                        '${result['exam']} · ${result['mode']} · ${result['submittedAt'] ?? ''}',
                        style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                          color: Theme.of(context).colorScheme.onSurfaceVariant,
                        ),
                      ),
                    ],
                  ),
                ),
                const Icon(Icons.emoji_events_outlined, size: 38),
              ],
            ),
            if (_error != null) ...[
              const SizedBox(height: 12),
              _errorBox(_error!),
            ],
            const SizedBox(height: 20),
            Card(
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: Column(
                  children: [
                    Text(
                      '$percent%',
                      style: Theme.of(context).textTheme.displaySmall?.copyWith(
                        fontWeight: FontWeight.w900,
                        color: Theme.of(context).colorScheme.primary,
                      ),
                    ),
                    const SizedBox(height: 6),
                    Text(
                      'Score $score / $maxScore',
                      style: Theme.of(context).textTheme.titleMedium?.copyWith(
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    const SizedBox(height: 18),
                    Wrap(
                      alignment: WrapAlignment.center,
                      spacing: 26,
                      runSpacing: 12,
                      children: [
                        Text(
                          'Correct  $correctCount',
                          style: const TextStyle(fontWeight: FontWeight.w700),
                        ),
                        Text(
                          'Attempted  $answeredCount / ${allReview.length}',
                          style: const TextStyle(fontWeight: FontWeight.w700),
                        ),
                        Text(
                          'Flagged  ${allReview.where((item) => item['flagged'] == true).length}',
                          style: const TextStyle(fontWeight: FontWeight.w700),
                        ),
                      ],
                    ),
                    if (result['localResult'] == true) ...[
                      const SizedBox(height: 14),
                      const Text(
                        'Saved on this device. The result is available offline.',
                      ),
                    ],
                  ],
                ),
              ),
            ),
            const SizedBox(height: 12),
            SegmentedButton<String>(
              segments: const [
                ButtonSegment(
                  value: 'SUMMARY',
                  label: Text('Summary'),
                  icon: Icon(Icons.summarize_outlined),
                ),
                ButtonSegment(
                  value: 'CORRECTIONS',
                  label: Text('Corrections'),
                  icon: Icon(Icons.fact_check_outlined),
                ),
              ],
              selected: {_resultTab},
              onSelectionChanged: (value) =>
                  setState(() => _resultTab = value.first),
            ),
            if (_resultTab == 'SUMMARY') ...[
              const SizedBox(height: 16),
              Text(
                'Subject result',
                style: Theme.of(
                  context,
                ).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800),
              ),
              const SizedBox(height: 8),
              for (final subject in subjects)
                Card(
                  child: Padding(
                    padding: const EdgeInsets.all(16),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Expanded(
                              child: Text(
                                subject['name'].toString(),
                                style: const TextStyle(
                                  fontWeight: FontWeight.w800,
                                ),
                              ),
                            ),
                            Text(
                              '${subject['correct']} / ${subject['total']}',
                              style: const TextStyle(
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                            const SizedBox(width: 14),
                            Text('${subject['score']}%'),
                          ],
                        ),
                        const SizedBox(height: 10),
                        LinearProgressIndicator(
                          value:
                              ((subject['score'] as num?)?.toDouble() ?? 0) /
                              100,
                        ),
                      ],
                    ),
                  ),
                ),
              const SizedBox(height: 12),
              FilledButton.icon(
                onPressed: () => setState(() {
                  _resultTab = 'CORRECTIONS';
                  _resultFilter = 'ALL';
                }),
                icon: const Icon(Icons.fact_check_outlined),
                label: const Text('Review questions and answers'),
              ),
            ] else ...[
              const SizedBox(height: 16),
              Text(
                'Corrections',
                style: Theme.of(
                  context,
                ).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800),
              ),
              const SizedBox(height: 8),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  for (final filter in const [
                    ('ALL', 'All'),
                    ('CORRECT', 'Correct'),
                    ('INCORRECT', 'Incorrect'),
                    ('UNANSWERED', 'Unanswered'),
                    ('FLAGGED', 'Flagged'),
                  ])
                    ChoiceChip(
                      label: Text(filter.$2),
                      selected: _resultFilter == filter.$1,
                      onSelected: (_) =>
                          setState(() => _resultFilter = filter.$1),
                    ),
                ],
              ),
              const SizedBox(height: 8),
              if (review.isEmpty)
                _notice('There are no questions in this category.'),
              for (final item in review) _reviewCard(item),
            ],
            const SizedBox(height: 16),
            OutlinedButton.icon(
              onPressed: () => setState(() {
                _result = null;
                _setupStep = 0;
                _showSaved = false;
                _resultTab = 'SUMMARY';
                _resultFilter = 'ALL';
              }),
              icon: const Icon(Icons.refresh),
              label: const Text('Prepare another CBT session'),
            ),
          ],
        ),
      ),
    );
  }

  Widget _reviewCard(Map<String, dynamic> item) {
    final correct = item['isCorrect'] == true;
    final answered = item['yourAnswer'] != null;
    final color = correct
        ? Colors.green
        : answered
        ? Theme.of(context).colorScheme.error
        : Theme.of(context).colorScheme.outline;
    final options = _maps(item['options']);
    final imageData = item['imageData'];
    return Card(
      margin: const EdgeInsets.only(bottom: 9),
      child: ExpansionTile(
        leading: Icon(
          correct
              ? Icons.check_circle_outline
              : answered
              ? Icons.cancel_outlined
              : Icons.radio_button_unchecked,
          color: color,
        ),
        title: Text(
          'Question ${item['position'] ?? ''} · ${item['subject'] ?? ''}',
          style: const TextStyle(fontWeight: FontWeight.w800),
        ),
        subtitle: Text(
          answered
              ? 'Your answer: ${item['yourAnswer']} · Correct answer: ${item['correctAnswer'] ?? 'Unavailable'}'
              : 'Not answered · Correct answer: ${item['correctAnswer'] ?? 'Unavailable'}',
        ),
        childrenPadding: const EdgeInsets.fromLTRB(18, 0, 18, 18),
        children: [
          Align(
            alignment: Alignment.centerLeft,
            child: Text(
              item['stem']?.toString() ?? '',
              style: Theme.of(context).textTheme.titleMedium?.copyWith(
                fontWeight: FontWeight.w700,
                height: 1.45,
              ),
            ),
          ),
          if (imageData is String && imageData.isNotEmpty) ...[
            const SizedBox(height: 12),
            Image.memory(
              base64Decode(imageData),
              height: 220,
              fit: BoxFit.contain,
            ),
          ] else if (item['imageUrl'] is String &&
              (item['imageUrl'] as String).isNotEmpty) ...[
            const SizedBox(height: 12),
            Image.network(
              item['imageUrl'] as String,
              height: 220,
              fit: BoxFit.contain,
              errorBuilder: (_, _, _) => const SizedBox.shrink(),
            ),
          ],
          const SizedBox(height: 8),
          for (final option in options)
            ListTile(
              dense: true,
              contentPadding: EdgeInsets.zero,
              leading: CircleAvatar(
                radius: 14,
                backgroundColor: option['label'] == item['correctAnswer']
                    ? Colors.green.withValues(alpha: .14)
                    : option['label'] == item['yourAnswer']
                    ? Theme.of(context).colorScheme.errorContainer
                    : Theme.of(context).colorScheme.surfaceContainerHighest,
                child: Text(
                  option['label'].toString(),
                  style: const TextStyle(
                    fontSize: 11,
                    fontWeight: FontWeight.w800,
                  ),
                ),
              ),
              title: Text(
                option['text']?.toString() ?? '',
                style: TextStyle(
                  fontWeight: option['label'] == item['correctAnswer']
                      ? FontWeight.w800
                      : FontWeight.normal,
                ),
              ),
            ),
          if (item['explanation'] is String &&
              (item['explanation'] as String).trim().isNotEmpty)
            Container(
              width: double.infinity,
              margin: const EdgeInsets.only(top: 8),
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: Theme.of(
                  context,
                ).colorScheme.primaryContainer.withValues(alpha: .55),
                borderRadius: BorderRadius.circular(10),
              ),
              child: Text('Explanation: ${item['explanation']}'),
            ),
          if (item['flagged'] == true)
            const Align(
              alignment: Alignment.centerLeft,
              child: Padding(
                padding: EdgeInsets.only(top: 8),
                child: Chip(
                  avatar: Icon(Icons.flag, size: 16),
                  label: Text('Flagged'),
                ),
              ),
            ),
        ],
      ),
    );
  }

  Widget _sectionTitle(String title) => Padding(
    padding: const EdgeInsets.fromLTRB(2, 22, 2, 10),
    child: Text(
      title,
      style: Theme.of(
        context,
      ).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800),
    ),
  );
  Widget _notice(String text) => Container(
    margin: const EdgeInsets.symmetric(vertical: 8),
    padding: const EdgeInsets.all(12),
    decoration: BoxDecoration(
      color: Theme.of(
        context,
      ).colorScheme.primaryContainer.withValues(alpha: .6),
      borderRadius: BorderRadius.circular(12),
    ),
    child: Text(text),
  );
  Widget _errorBox(String text) => Container(
    padding: const EdgeInsets.all(12),
    decoration: BoxDecoration(
      color: Theme.of(context).colorScheme.errorContainer,
      borderRadius: BorderRadius.circular(12),
    ),
    child: Text(
      text,
      style: TextStyle(color: Theme.of(context).colorScheme.onErrorContainer),
    ),
  );
}

List<Map<String, dynamic>> _maps(dynamic value) => value is List
    ? value
          .whereType<Map>()
          .map((item) => Map<String, dynamic>.from(item))
          .toList()
    : [];
String _formatTime(int seconds) =>
    '${(seconds ~/ 3600).toString().padLeft(2, '0')}:${((seconds % 3600) ~/ 60).toString().padLeft(2, '0')}:${(seconds % 60).toString().padLeft(2, '0')}';
