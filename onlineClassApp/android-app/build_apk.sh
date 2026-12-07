#!/bin/zsh
set -e

WORKDIR="/Users/vikasjangid/Downloads/rezworld/onlineClassApp/onlineClassApp"
SDK="/Users/vikasjangid/Library/Android/sdk"
BUILD_TOOLS="$SDK/build-tools/35.0.0"
PLATFORM="$SDK/platforms/android-35/android.jar"
ANDROID_DIR="$WORKDIR/android-app"
BUILD_DIR="$ANDROID_DIR/build"

echo "1. Building React MERN frontend bundle..."
npm --prefix "$WORKDIR/frontend" run build

echo "2. Preparing Android APK build directory..."
rm -rf "$BUILD_DIR"
mkdir -p "$BUILD_DIR/gen" "$BUILD_DIR/obj" "$BUILD_DIR/dex" "$BUILD_DIR/assets/www"
cp -R "$WORKDIR/frontend/dist/"* "$BUILD_DIR/assets/www/"

echo "3. Packaging resources with aapt2..."
"$BUILD_TOOLS/aapt2" link \
  -o "$BUILD_DIR/unaligned.apk" \
  --manifest "$ANDROID_DIR/AndroidManifest.xml" \
  -I "$PLATFORM" \
  -A "$BUILD_DIR/assets" \
  --java "$BUILD_DIR/gen"

echo "4. Compiling Java source..."
javac -source 11 -target 11 \
  -cp "$PLATFORM" \
  -d "$BUILD_DIR/obj" \
  "$ANDROID_DIR/src/com/rizeworld/liveclass/"*.java

echo "5. Converting bytecode to DEX with d8..."
"$BUILD_TOOLS/d8" \
  --lib "$PLATFORM" \
  --output "$BUILD_DIR/dex" \
  "$BUILD_DIR/obj/com/rizeworld/liveclass/"*.class

echo "6. Adding classes.dex into APK..."
cd "$BUILD_DIR/dex"
zip -q "$BUILD_DIR/unaligned.apk" classes.dex

echo "7. Zipaligning APK..."
"$BUILD_TOOLS/zipalign" -f 4 "$BUILD_DIR/unaligned.apk" "$BUILD_DIR/aligned.apk"

echo "8. Signing APK..."
KEYSTORE="$ANDROID_DIR/debug.keystore"
if [ ! -f "$KEYSTORE" ]; then
  keytool -genkeypair \
    -keystore "$KEYSTORE" \
    -storepass android \
    -keypass android \
    -alias androiddebugkey \
    -keyalg RSA \
    -keysize 2048 \
    -validity 10000 \
    -dname "CN=Android Debug,O=Android,C=US" 2>/dev/null
fi

"$BUILD_TOOLS/apksigner" sign \
  --ks "$KEYSTORE" \
  --ks-pass pass:android \
  --key-pass pass:android \
  --out "$ANDROID_DIR/RizeWorldLiveClass.apk" \
  "$BUILD_DIR/aligned.apk"

echo "✅ APK built successfully at: $ANDROID_DIR/RizeWorldLiveClass.apk"
