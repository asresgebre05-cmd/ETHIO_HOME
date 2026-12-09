# Known limitations

- Docker, PostgreSQL client/server, Flutter, Dart, Java, Android SDK and Gradle were absent during implementation; Docker and Android build paths are unverified, and no APK/AAB exists.
- There is no production data, seeded national location directory, real provider credentials, or deployment target.
- Payment checkout deliberately returns HTTP 503. Email, SMS and push are interfaces only; no messages leave the application.
- Amharic/English strings are centralized for the implemented web screens; Flutter has a smaller app-specific catalogue. Backend validation/authentication errors are not translated yet, and translation coverage is not complete across all workflows.
- The web client provides core search, detail, listing, favorite, viewing, reporting, profile and moderation flows; dashboard/admin and verification UX are partial compared with the backend model/API surface.
- Offline mode caches the PWA shell and supports Android draft persistence with server-side idempotent sync records; it does not provide complete offline browsing or automatic conflict resolution into live property listings.
- No automated browser/e2e, Flutter analysis, Android build, Docker integration test, penetration test or live-provider verification was possible.
- The test runner was upgraded after the initial dependency audit; the final full `npm audit` completed with zero reported vulnerabilities.
