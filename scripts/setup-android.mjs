import fs from 'fs';
import path from 'path';

const rootDir = process.cwd();
const androidDir = path.join(rootDir, 'android');
const appDir = path.join(androidDir, 'app');

if (!fs.existsSync(androidDir)) {
  console.error('Android folder not found. Run npx cap add android first.');
  process.exit(1);
}

// 1. Validate and copy google-services.json into android/app/
const gsSrc = path.join(rootDir, 'google-services.json');
const gsDest = path.join(appDir, 'google-services.json');
if (!fs.existsSync(gsSrc)) {
  console.error('ERROR: google-services.json not found in repo root.');
  process.exit(1);
}

const gsJson = JSON.parse(fs.readFileSync(gsSrc, 'utf8'));
const matchingClient = (gsJson.client || []).find(
  (c) => c?.client_info?.android_client_info?.package_name === 'com.simplemanfashion.pos'
);
if (!matchingClient) {
  console.error('ERROR: google-services.json does not match com.simplemanfashion.pos');
  process.exit(1);
}

fs.copyFileSync(gsSrc, gsDest);
console.log('Validated and copied google-services.json -> android/app/google-services.json');

// 2. Ensure minSdkVersion = 23 for Capacitor Firebase
const varsPath = path.join(androidDir, 'variables.gradle');
if (fs.existsSync(varsPath)) {
  let varsContent = fs.readFileSync(varsPath, 'utf8');
  varsContent = varsContent.replace(/minSdkVersion\s*=\s*\d+/, 'minSdkVersion = 23');
  fs.writeFileSync(varsPath, varsContent);
  console.log('Updated minSdkVersion = 23 in android/variables.gradle');
}

// 3. Enable multiDexEnabled true in android/app/build.gradle (prevents startup crash)
const appGradlePath = path.join(appDir, 'build.gradle');
if (fs.existsSync(appGradlePath)) {
  let gradle = fs.readFileSync(appGradlePath, 'utf8');
  if (!gradle.includes('multiDexEnabled')) {
    gradle = gradle.replace(
      /defaultConfig\s*\{/,
      'defaultConfig {\n        multiDexEnabled true'
    );
    fs.writeFileSync(appGradlePath, gradle);
    console.log('Enabled multiDexEnabled true in android/app/build.gradle');
  }
}

// 4. Patch AndroidManifest.xml: adjustResize keyboard fix + Camera & Bluetooth permissions
const manifestPath = path.join(appDir, 'src', 'main', 'AndroidManifest.xml');
if (fs.existsSync(manifestPath)) {
  let manifest = fs.readFileSync(manifestPath, 'utf8');

  if (!manifest.includes('android:windowSoftInputMode')) {
    manifest = manifest.replace(
      /<activity([^>]*android:name="[^"]*MainActivity"[^>]*)>/,
      '<activity$1 android:windowSoftInputMode="adjustResize">'
    );
  } else {
    manifest = manifest.replace(
      /android:windowSoftInputMode="[^"]*"/,
      'android:windowSoftInputMode="adjustResize"'
    );
  }

  const permissions = [
    '<uses-permission android:name="android.permission.INTERNET" />',
    '<uses-permission android:name="android.permission.CAMERA" />',
    '<uses-permission android:name="android.permission.BLUETOOTH" android:maxSdkVersion="30" />',
    '<uses-permission android:name="android.permission.BLUETOOTH_ADMIN" android:maxSdkVersion="30" />',
    '<uses-permission android:name="android.permission.BLUETOOTH_CONNECT" />',
    '<uses-permission android:name="android.permission.BLUETOOTH_SCAN" android:usesPermissionFlags="neverForLocation" />',
    '<uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" android:maxSdkVersion="30" />'
  ];

  for (const perm of permissions) {
    const nameMatch = perm.match(/android:name="([^"]+)"/);
    if (nameMatch && !manifest.includes(nameMatch[1])) {
      manifest = manifest.replace('</manifest>', `    ${perm}\n</manifest>`);
    }
  }

  fs.writeFileSync(manifestPath, manifest);
  console.log('Patched AndroidManifest.xml cleanly');
}
