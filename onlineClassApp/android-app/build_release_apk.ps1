# PowerShell Release APK build script for RizeWorld Live Class
$ErrorActionPreference = "Stop"

Write-Host "========================================================" -ForegroundColor Cyan
Write-Host "  RizeWorld Live Class - Android RELEASE APK Build" -ForegroundColor Cyan
Write-Host "========================================================" -ForegroundColor Cyan

$sdk = "$env:LOCALAPPDATA\Android\Sdk"
$buildTools = "$sdk\build-tools\36.0.0"
$platform = "$sdk\platforms\android-37.0\android.jar"
$jbr = "C:\Program Files\Android\Android Studio\jbr"
$env:JAVA_HOME = $jbr
$env:PATH = "$jbr\bin;$buildTools;$sdk\platform-tools;$env:PATH"

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$mainDir = "$scriptDir\app\src\main"
$buildDir = "$scriptDir\build\release"
$outApk = "$scriptDir\RizeWorldLiveClass-release.apk"

# Read release keystore config from keystore.properties
$propsPath = "$scriptDir\keystore.properties"
if (-not (Test-Path $propsPath)) {
  throw "Missing keystore.properties at $propsPath"
}
$props = @{}
Get-Content $propsPath | ForEach-Object {
  if ($_ -match "^\s*([^#=]+?)\s*=\s*(.+?)\s*$") {
    $props[$matches[1]] = $matches[2]
  }
}
$keystore = Join-Path $scriptDir $props["storeFile"]
if (-not (Test-Path $keystore)) {
  throw "Missing release keystore at $keystore"
}

Write-Host "`n[1/7] Preparing release build directories..." -ForegroundColor Yellow
if (Test-Path $buildDir) { Remove-Item -Recurse -Force $buildDir }
New-Item -ItemType Directory -Force -Path "$buildDir\gen", "$buildDir\obj", "$buildDir\dex", "$buildDir\assets\www" | Out-Null

Write-Host "[2/7] Syncing latest built frontend assets..." -ForegroundColor Yellow
$frontendDist = "$scriptDir\..\frontend\dist"
if (Test-Path $frontendDist) {
  Write-Host "  -> Copying freshly built frontend from $frontendDist to $mainDir\assets\www" -ForegroundColor Green
  if (Test-Path "$mainDir\assets\www") { Remove-Item -Recurse -Force "$mainDir\assets\www" }
  New-Item -ItemType Directory -Force -Path "$mainDir\assets\www" | Out-Null
  Copy-Item "$frontendDist\*" "$mainDir\assets\www\" -Recurse -Force
}
Copy-Item "$mainDir\assets\www\*" "$buildDir\assets\www\" -Recurse -Force

Write-Host "[3/7] Packaging resources with aapt2..." -ForegroundColor Yellow
& "$buildTools\aapt2.exe" compile --dir "$mainDir\res" -o "$buildDir\res.zip"
if ($LASTEXITCODE -ne 0) { throw "aapt2 compile failed" }
& "$buildTools\aapt2.exe" link `
  -o "$buildDir\unaligned.apk" `
  --manifest "$mainDir\AndroidManifest.xml" `
  -I "$platform" `
  --java "$buildDir\gen" `
  "$buildDir\res.zip"
if ($LASTEXITCODE -ne 0) { throw "aapt2 link failed" }

Write-Host "[4/7] Packaging assets with POSIX forward slashes..." -ForegroundColor Yellow
python -c "import zipfile, os; z = zipfile.ZipFile(r'$buildDir\unaligned.apk', 'a', compression=zipfile.ZIP_DEFLATED); [z.write(os.path.join(r, f), 'assets/' + os.path.relpath(os.path.join(r, f), r'$mainDir\assets').replace('\\', '/')) for r, d, files in os.walk(r'$mainDir\assets') for f in files]; z.close()"

Write-Host "[5/7] Compiling optimized Java classes (no debug tables)..." -ForegroundColor Yellow
$javaFiles = Get-ChildItem "$mainDir\java\com\rizeworld\liveclass\*.java" | Select-Object -ExpandProperty FullName
& "$jbr\bin\javac.exe" -g:none -source 11 -target 11 -cp "$platform" -d "$buildDir\obj" $javaFiles

Write-Host "[6/7] Converting bytecode to optimized release DEX with d8 (--release)..." -ForegroundColor Yellow
$classFiles = Get-ChildItem "$buildDir\obj\com\rizeworld\liveclass\*.class" | Select-Object -ExpandProperty FullName
& "$buildTools\d8.bat" --release --min-api 24 --lib "$platform" --output "$buildDir\dex" $classFiles

Write-Host "[7/7] Aligning and signing Release APK..." -ForegroundColor Yellow
& "$jbr\bin\jar.exe" -uf "$buildDir\unaligned.apk" -C "$buildDir\dex" classes.dex
& "$buildTools\zipalign.exe" -f 4 "$buildDir\unaligned.apk" "$buildDir\aligned.apk"

& "$buildTools\apksigner.bat" sign `
  --ks "$keystore" `
  --ks-key-alias $props["keyAlias"] `
  --ks-pass ("pass:" + $props["storePassword"]) `
  --key-pass ("pass:" + $props["keyPassword"]) `
  --v1-signing-enabled true `
  --v2-signing-enabled true `
  --v3-signing-enabled true `
  --out "$outApk" `
  "$buildDir\aligned.apk"

& "$buildTools\apksigner.bat" verify --verbose --print-certs "$outApk"

Write-Host "`n========================================================" -ForegroundColor Green
Write-Host "  SUCCESS: Release APK generated at:" -ForegroundColor Green
Write-Host "  $outApk" -ForegroundColor Green
Write-Host "========================================================`n" -ForegroundColor Green
