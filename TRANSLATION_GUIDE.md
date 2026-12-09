# Translation guide

The React catalogue is `website/src/i18n.ts`; add every UI message in both `en` and `am`. `website/src/i18n.test.ts` checks matching keys and non-empty values. Use `translate(language, key)` or the app context `t(key)` rather than embedding user-facing copy in components.

The Flutter catalogue currently lives in `_copy` in `android/lib/main.dart`. Keep the same keys in both languages and persist language selection through shared preferences. Backend DRF validation and framework-generated errors currently remain English; translate these at the API boundary before claiming full bilingual error coverage.

Use a fluent Amharic reviewer for final language quality review. Preserve Ethiopic text as UTF-8.
