# Android build

The source is in `android/`. Install a current Flutter stable SDK, Android SDK Platform/Build Tools, Java 17, and accept Android SDK licenses. In a terminal:

```sh
cd android
flutter pub get
flutter analyze
flutter test
flutter build apk --release --dart-define=API_URL=https://your-host/api
```

For a Play Store bundle, replace the APK command with `flutter build appbundle --release --dart-define=API_URL=https://your-host/api` and configure signing through a private, ignored Gradle properties file. Never commit signing keys.

The default emulator API URL is `http://10.0.2.2:8000/api`; use HTTPS for a deployed server. This workspace did not have Flutter, Java, Gradle or Android SDK available, so no Android build was run.
