import 'package:ethio_home/l10n.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('English and Amharic catalogues are complete and non-empty', () {
    final english = translations['en']!;
    final amharic = translations['am']!;
    expect(amharic.keys.toSet(), equals(english.keys.toSet()));
    for (final key in english.keys) {
      expect(english[key]!.trim(), isNotEmpty);
      expect(amharic[key]!.trim(), isNotEmpty);
    }
    expect(translate('am', 'home'), 'ቤቶችን ይመልከቱ');
  });
}
