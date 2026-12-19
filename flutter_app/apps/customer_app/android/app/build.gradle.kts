import java.util.Properties

plugins {
    id("com.android.application")
    id("kotlin-android")
    // The Flutter Gradle Plugin must be applied after the Android and Kotlin Gradle plugins.
    id("dev.flutter.flutter-gradle-plugin")
}

android {
    namespace = "com.lamsa.lamsa_customer"
    compileSdk = flutter.compileSdkVersion
    ndkVersion = flutter.ndkVersion

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = JavaVersion.VERSION_17.toString()
    }

    defaultConfig {
        // TODO: Specify your own unique Application ID (https://developer.android.com/studio/build/application-id.html).
        applicationId = "com.lamsa.lamsa_customer"
        // You can update the following values to match your application needs.
        // For more information, see: https://flutter.dev/to/review-gradle-config.
        minSdk = flutter.minSdkVersion
        targetSdk = flutter.targetSdkVersion
        versionCode = flutter.versionCode
        versionName = flutter.versionName
    }

    val signingFile = rootProject.file(providers.environmentVariable("LAMSA_ANDROID_SIGNING_PROPERTIES").getOrElse("key.properties"))
    signingConfigs {
        create("release") {
            if (signingFile.isFile) {
                val keys = Properties().apply { signingFile.inputStream().use { load(it) } }
                fun value(name: String) = requireNotNull(keys.getProperty(name)?.takeIf { it.isNotBlank() }) {
                    "Missing $name in signing properties"
                }
                storeFile = rootProject.file(value("storeFile"))
                storePassword = value("storePassword")
                keyAlias = value("keyAlias")
                keyPassword = value("keyPassword")
            }
        }
    }
    tasks.matching { it.name == "preReleaseBuild" }.configureEach {
        doFirst { check(signingFile.isFile) { "Release signing requires key.properties or LAMSA_ANDROID_SIGNING_PROPERTIES" } }
    }
    buildTypes {
        release {
            signingConfig = signingConfigs.getByName("release")
        }
    }
}

flutter {
    source = "../.."
}
