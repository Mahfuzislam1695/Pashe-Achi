import 'bazar_price.dart';

// How the LPG form finds a gas company and size: a port of src/shared/lpg.ts with the same names, so
// the app and the website list the same things for the same words. src/shared/lpg.cases.json holds the
// cases both test suites run (test/lpg_test.dart here).

/// What the search reads of a choice: its names, staff's other spellings (comma-separated) and its size.
typedef LpgSearchable = ({List<String> names, String? keywords, String? size});

/// Words that say nothing about which gas: "যমুনা গ্যাস ১২ কেজি" looks for যমুনা and 12.
const _commonWords = ['গ্যাস', 'gas', 'এলপিজি', 'lpg', 'এলপি', 'lp', 'সিলিন্ডার', 'cylinder', 'রিফিল', 'refill', 'কেজি', 'কেজী', 'kg', 'kgs', 'কিলো', 'kilo'];

final _digitThenLetter = RegExp(r'(\d)([^\d.\s])');
final _letterThenDigit = RegExp(r'([^\d.\s])(\d)');
final _between = RegExp(r'[^\p{L}\p{M}\p{N}.]+', unicode: true);
final _number = RegExp(r'^\d');
final _endDots = RegExp(r'\.+$');

bool _isNumber(String word) => _number.hasMatch(word);

/// "আই গ্যাস-১২কেজি" as আই, গ্যাস, 12 and কেজি: Latin digits, one spelling, lower case, numbers apart.
List<String> _wordsOf(String text) => [
  for (final word
      in varietyKey(
        text,
      ).replaceAllMapped(_digitThenLetter, (m) => '${m[1]} ${m[2]}').replaceAllMapped(_letterThenDigit, (m) => '${m[1]} ${m[2]}').split(_between))
    if ((_isNumber(word) ? word.replaceFirst(_endDots, '') : word.replaceAll('.', '')) case final clean when clean.isNotEmpty) clean,
];

List<String> _telling(List<String> words) {
  final rest = [
    for (final word in words)
      if (!_commonWords.contains(word)) word,
  ];
  return rest.isEmpty ? words : rest;
}

/// How well a choice matches: 0 by name, 1 by another spelling, 2 by its size or a common word; null when a word matches nothing.
int? _rankOf(LpgSearchable option, List<String> words) {
  final size = _wordsOf(option.size ?? '');
  // Each telling word, and the whole run together ("আইগ্যাস").
  List<String> sayings(Iterable<String> texts) => [
    for (final saying in texts.map(_wordsOf)) ...[..._telling(saying), saying.join()],
  ];
  final names = sayings(option.names);
  final spellings = sayings((option.keywords ?? '').split(','));
  bool starts(List<String> texts, String word) => texts.any((text) => text.startsWith(word));
  // A name written apart: "জে এম আই" is জেএমআই.
  final run = words.where((word) => !_isNumber(word)).join();
  final apart = run.isNotEmpty && starts([...names, ...spellings], run);
  var rank = apart ? 0 : 2;
  for (final word in words) {
    if (_isNumber(word)) {
      if (!starts(size, word) && !starts(names, word)) return null;
    } else if (apart) {
      continue;
    } else if (starts(names, word)) {
      rank = 0;
    } else if (starts(spellings, word)) {
      if (rank > 1) rank = 1;
    } else if (!starts(size, word) && !starts(_commonWords, word)) {
      return null;
    }
  }
  return rank;
}

/// The choices that fit what the customer typed, best first, else in staff's order: every word starts a
/// word of a name, another spelling or the size, in either language and either digits ("যমুনা", "jam",
/// "১২ কেজি", "12"). Nothing typed fits all of them. [read] is what the search reads of a choice.
List<T> searchLpg<T>(Iterable<T> options, String query, LpgSearchable Function(T option) read) {
  final words = _wordsOf(query);
  final ranked = <({T option, int index, int rank})>[];
  for (final (index, option) in options.indexed) {
    final searchable = read(option);
    // A word like গ্যাস must not put "গ্যাস" companies first when another word names one.
    final rank = _rankOf(searchable, _telling(words));
    if (rank != null && _rankOf(searchable, words) != null) ranked.add((option: option, index: index, rank: rank));
  }
  ranked.sort((a, b) => a.rank != b.rank ? a.rank - b.rank : a.index - b.index);
  return [for (final match in ranked) match.option];
}
