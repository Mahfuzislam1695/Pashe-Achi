import java.util.Properties

plugins {
    id("com.android.application")
    // The Flutter Gradle Plugin must be applied after the Android and Kotlin Gradle plugins.
    id("dev.flutter.flutter-gradle-plugin")
}

// Push notifications when the app is closed (Firebase Cloud Messaging) switch on once
// android/app/google-services.json is added (README.md, "Turning on push"). Without it the app
// still builds, and shows popups from the live connection while it runs.
if (file("google-services.json").exists()) {
    apply(plugin = "com.google.gms.google-services")
}

// The upload key lives outside the repository; android/key.properties (gitignored) points to it.
// Without that file a release build is signed with the debug key: fine for testing, refused by
// Google Play, and it can't update an APK signed with the real key.
val keyProperties =
    Properties().apply {
        val file = rootProject.file("key.properties")
        if (file.exists()) file.inputStream().use { load(it) }
    }

// The website's APK is built with -P websiteApk=true (README.md, "The APK on the website").
val websiteApk = providers.gradleProperty("websiteApk").orNull == "true"

android {
    // The code's package (R, MainActivity). It is not the application id and never has to match it.
    namespace = "com.kingfisherbd24.app"
    compileSdk = 36
    ndkVersion = flutter.ndkVersion

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
        // flutter_local_notifications uses java.time, which older Android versions get this way.
        isCoreLibraryDesugaringEnabled = true
    }

    defaultConfig {
        // Permanent once the app is on Google Play. The Play listing's id is kingfisherbd24.com, so the
        // bundle (and every other build) carries it. The website's APK keeps the id it was first
        // handed out with, com.kingfisherbd24.app, so phones that installed it keep updating from the
        // website. Phones treat the two as separate apps (README.md, "App id").
        applicationId = if (websiteApk) "com.kingfisherbd24.app" else "kingfisherbd24.com"
        minSdk = 24
        // Google Play requires Android 16 (API 36) for new apps and updates from 31 August 2026.
        targetSdk = 36
        // From version: in pubspec.yaml (1.0.0+1 → versionName 1.0.0, versionCode 1).
        versionCode = flutter.versionCode
        versionName = flutter.versionName
    }

    signingConfigs {
        if (keyProperties.isNotEmpty()) {
            create("release") {
                storeFile = file(keyProperties.getProperty("storeFile"))
                storePassword = keyProperties.getProperty("storePassword")
                keyAlias = keyProperties.getProperty("keyAlias")
                keyPassword = keyProperties.getProperty("keyPassword")
            }
        }
    }

    buildTypes {
        release {
            signingConfig = signingConfigs.findByName("release") ?: signingConfigs.getByName("debug")
        }
    }

    // The website's APK carries only the ARM code phones run (x86_64 is for emulators and some
    // Chromebooks, which get the app from Google Play), stored compressed and unpacked at install: a
    // third of the download. Play bundles keep every ABI, uncompressed and 16 KB-aligned, as Play prefers.
    packaging {
        jniLibs {
            useLegacyPackaging = websiteApk
            if (websiteApk) excludes += "lib/x86_64/**"
        }
    }
}

kotlin {
    compilerOptions {
        jvmTarget = org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17
    }
}

dependencies {
    coreLibraryDesugaring("com.android.tools:desugar_jdk_libs:2.1.5")
}

flutter {
    source = "../.."
}
