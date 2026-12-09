# PowerShell build script for RizeWorld Live Class
$ErrorActionPreference = "Stop"

Write-Host "========================================================" -ForegroundColor Cyan
Write-Host "  RizeWorld Live Class - Android Windows Build (PowerShell)" -ForegroundColor Cyan
Write-Host "========================================================" -ForegroundColor Cyan

$sdk = "$env:LOCALAPPDATA\Android\Sdk"
$buildTools = "$sdk\build-tools\36.0.0"
$platform = "$sdk\platforms\android-37.0\android.jar"
$jbr = "C:\Program Files\Android\Android Studio\jbr"
$env:JAVA_HOME = $jbr
$env:PATH = "$jbr\bin;$buildTools;$sdk\platform-tools;$env:PATH"

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$mainDir = "$scriptDir\app\src\main"
$buildDir = "$scriptDir\build"

Write-Host "`n[1/6] Preparing build directories..." -ForegroundColor Yellow
if (Test-Path $buildDir) { Remove-Item -Recurse -Force $buildDir }
New-Item -ItemType Directory -Force -Path "$buildDir\gen", "$buildDir\obj", "$buildDir\dex", "$buildDir\assets\www" | Out-Null

Write-Host "[2/6] Syncing latest Web frontend assets..." -ForegroundColor Yellow
$frontendDist = "$scriptDir\..\frontend\dist"
if (Test-Path $frontendDist) {
  Write-Host "  -> Copying freshly built frontend from $frontendDist to $mainDir\assets\www" -ForegroundColor Green
  if (Test-Path "$mainDir\assets\www") { Remove-Item -Recurse -Force "$mainDir\assets\www" }
  New-Item -ItemType Directory -Force -Path "$mainDir\assets\www" | Out-Null
  Copy-Item "$frontendDist\*" "$mainDir\assets\www\" -Recurse -Force
}
Copy-Item "$mainDir\assets\www\*" "$buildDir\assets\www\" -Recurse -Force

Write-Host "[3/6] Packaging resources with aapt2..." -ForegroundColor Yellow
& "$buildTools\aapt2.exe" compile --dir "$mainDir\res" -o "$buildDir\res.zip"
if ($LASTEXITCODE -ne 0) { throw "aapt2 compile failed" }
& "$buildTools\aapt2.exe" link `
  -o "$buildDir\unaligned.apk" `
  --manifest "$mainDir\AndroidManifest.xml" `
  -I "$platform" `
  --java "$buildDir\gen" `
  "$buildDir\res.zip"
if ($LASTEXITCODE -ne 0) { throw "aapt2 link failed" }

Write-Host "[3.5/6] Packaging assets with POSIX forward slashes..." -ForegroundColor Yellow
python -c "import zipfile, os; z = zipfile.ZipFile(r'$buildDir\unaligned.apk', 'a', compression=zipfile.ZIP_DEFLATED); [z.write(os.path.join(r, f), 'assets/' + os.path.relpath(os.path.join(r, f), r'$mainDir\assets').replace('\\', '/')) for r, d, files in os.walk(r'$mainDir\assets') for f in files]; z.close()"

Write-Host "[4/6] Compiling Java source with JBR javac..." -ForegroundColor Yellow
$javaFiles = Get-ChildItem "$mainDir\java\com\rizeworld\liveclass\*.java" | Select-Object -ExpandProperty FullName
& "$jbr\bin\javac.exe" -source 11 -target 11 -cp "$platform" -d "$buildDir\obj" $javaFiles

Write-Host "[5/6] Converting bytecode to DEX with d8..." -ForegroundColor Yellow
$classFiles = Get-ChildItem "$buildDir\obj\com\rizeworld\liveclass\*.class" | Select-Object -ExpandProperty FullName
& "$buildTools\d8.bat" --lib "$platform" --output "$buildDir\dex" $classFiles

Write-Host "[6/6] Packaging and signing APK..." -ForegroundColor Yellow
& "$jbr\bin\jar.exe" -uf "$buildDir\unaligned.apk" -C "$buildDir\dex" classes.dex
& "$buildTools\zipalign.exe" -f 4 "$buildDir\unaligned.apk" "$buildDir\aligned.apk"

$keystore = "$scriptDir\debug.keystore"
if (-not (Test-Path $keystore)) {
  Write-Host "Generating debug keystore..." -ForegroundColor Yellow
  & "$jbr\bin\keytool.exe" -genkeypair -keystore "$keystore" -storepass android -keypass android -alias androiddebugkey -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Android Debug,O=Android,C=US"
}

& "$buildTools\apksigner.bat" sign --ks "$keystore" --ks-pass pass:android --key-pass pass:android --out "$scriptDir\RizeWorldLiveClass.apk" "$buildDir\aligned.apk"

Write-Host "`n========================================================" -ForegroundColor Green
Write-Host "  SUCCESS: APK generated at:" -ForegroundColor Green
Write-Host "  $scriptDir\RizeWorldLiveClass.apk" -ForegroundColor Green
Write-Host "========================================================`n" -ForegroundColor Green
