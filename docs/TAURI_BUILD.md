# Tauri 2: Windows- en Androidbuild

OpenWrite gebruikt **Tauri 2** om dezelfde React-frontend als native app voor Windows en Android te verpakken. De volledige native broncode staat in `src-tauri/`.

> **Status: beide apps zijn nu gebouwd, maar niet op Windows of Android gedraaid.**
>
> | Bestand | Grootte | Wat het is | Controle |
> | --- | --- | --- | --- |
> | `release/windows/OpenWrite_1.0.0_x64-setup.exe` | 5,0 MB | NSIS-installer voor 64-bit Windows 10/11, per gebruiker (geen beheerdersrechten), met snelkoppelingen in startmenu en op bureaublad en controle/installatie van WebView2 Runtime | PE32 NSIS-installer; niet ondertekend; niet op Windows uitgevoerd |
> | `release/windows/OpenWrite_1.0.0_x64_en-US.msi` | 3,4 MB | MSI-installer voor 64-bit Windows, per gebruiker, in `%LOCALAPPDATA%\OpenWrite`, met snelkoppelingen en pictogram | Gebouwd met wixl (msitools) op Linux; `msiinfo` en `msiextract` controleren de inhoud; niet ondertekend; controleert WebView2 **niet**; niet op Windows uitgevoerd |
> | `release/windows/openwrite.exe` | 5,6 MB | Losse app (x64, PE32+ GUI) met de frontend ingebakken | Gecompileerd en gelinkt met `cargo-xwin`; niet op Windows gestart |
> | `release/android/OpenWrite_1.0.0_arm64.apk` | 9,8 MB | Release-APK, package `nl.openwrite.app`, versie 1.0.0 (versionCode 1000000), minSdk 24, targetSdk/compileSdk 36, alleen `arm64-v8a`, ondertekend | `aapt2` en `apksigner` controleren de APK; niet op een toestel of emulator geïnstalleerd |
>
> - **MSI**: gemaakt met `wixl` uit msitools op Linux, niet met de WiX Toolset op Windows. De MSI controleert of installeert WebView2 Runtime niet; de NSIS-installer doet dat wel. **Geen `.aab`**: er is alleen een APK gebouwd.
> - **Bouwwijze**: beide apps zijn op Linux x86_64 cross-gecompileerd, zonder beheerdersrechten. De toolchains stonden in `/tmp` en horen niet bij het project.
> - **Afwijkend releaseprofiel**: door het geheugen van deze omgeving (3,9 GB) zijn de builds gemaakt met `CARGO_PROFILE_RELEASE_LTO=false`, `CARGO_PROFILE_RELEASE_CODEGEN_UNITS=16` en `CARGO_PROFILE_RELEASE_OPT_LEVEL=1` (Android) respectievelijk de ingestelde `opt-level = "s"` (Windows). `Cargo.toml` zelf staat nog op `lto = true`, `codegen-units = 1`, `opt-level = "s"`; de binaries zijn daardoor iets minder geoptimaliseerd dan een normale releasebuild.
> - **Niet uitgevoerd**: de app starten op Windows, Android of een emulator; `cargo test` (de Linux-host mist de GTK/WebKit-ontwikkelbibliotheken); code-signing van de Windows-bestanden.
> - **APK-inhoud**: `lib/arm64-v8a/libopenwrite_lib.so` (7,0 MB, met de frontend erin), `classes.dex` (2,1 MB), `assets/tauri.conf.json`, 957 bestanden totaal. De ondertekening gebruikt APK Signature Scheme v2.
> - **Android-sleutel**: zelfondertekend (`CN=OpenWrite, OU=OpenWrite, O=OpenWrite, L=Amsterdam, C=NL`), SHA-256-vingerafdruk `b87ba3ff781f2c93aa8f1e892295fd6247315d8ea7ac89ec1c52d45df3e2a2e3`. De sleutel en het wachtwoord staan in `src-tauri/gen/android/openwrite-release.keystore` en `keystore.properties` (alias `openwrite`, wachtwoord `openwrite-release`). Gebruik voor de Play Store een eigen, geheime sleutel.

## Downloadlinks (openbaar)

De installatiebestanden staan ook op de gepubliceerde site onder `/downloads/`. `worker/index.js` serveert ze met `Content-Disposition: attachment` en een passend contenttype.

- Windows-installer (NSIS): <https://openwrite-e8343z-preview.freebuff.site/downloads/OpenWrite_1.0.0_x64-setup.exe>
- Windows MSI: <https://openwrite-e8343z-preview.freebuff.site/downloads/OpenWrite_1.0.0_x64_en-US.msi>
- Losse Windows-app: <https://openwrite-e8343z-preview.freebuff.site/downloads/openwrite-portable.exe>
- Android-APK (arm64): <https://openwrite-e8343z-preview.freebuff.site/downloads/OpenWrite_1.0.0_arm64.apk>

De kopieën staan in `public/downloads/`; bij `npm run build` gaan ze mee naar `dist/downloads/`. De service worker cachet ze niet vooraf.

## Bestanden

```
src-tauri/
  Cargo.toml               Pakket, dependencies (tauri 2, tauri-plugin-dialog 2, serde) en releaseprofiel
  Cargo.lock               Vastgezette versies van de build (tauri 2.13.1, tauri-plugin-dialog 2.9.0)
  build.rs                 tauri_build::build()
  tauri.conf.json          App-configuratie, venster, CSP, bundel, bestandskoppelingen
  capabilities/
    default.json           Rechten voor het hoofdvenster: core:default, dialog:allow-open, dialog:allow-save
  icons/                   32x32.png, 128x128.png, 128x128@2x.png, icon.png, icon.ico, icon.icns
  windows/
    installer.nsi          NSIS-script voor de per-gebruiker-installer (startmenu, bureaublad, WebView2, verwijderen)
    installer.wxs          WiX-bron voor de MSI (gebouwd met wixl; startmenu, bureaublad, icoon)
  gen/android/             Gegenereerd Android-project (Gradle 8.14.3, Kotlin, MainActivity, release-keystore)
  src/
    main.rs                Start de bibliotheek; verbergt de console op Windows in release
    lib.rs                 Commando's read_binary_file/save_binary_file, pluginregistratie, tests
release/
  windows/                 OpenWrite_1.0.0_x64-setup.exe, OpenWrite_1.0.0_x64_en-US.msi en openwrite.exe
  android/                 OpenWrite_1.0.0_arm64.apk
public/downloads/          Kopieën van de vier installatiebestanden voor de downloadlinks
```

## Frontend ↔ backend

| Commando | Signatuur | Werking |
| --- | --- | --- |
| `read_binary_file` | `(path: String) -> Result<Vec<u8>, String>` | Weigert lege paden en niet-reguliere bestanden, leest maximaal 200 MB en geeft de bytes als getallenreeks terug. De frontend roept dit alleen aan met een pad uit de native open-dialoog. |
| `save_binary_file` | `(path: String, data: Vec<u8>) -> Result<(), String>` | Weigert lege paden en meer dan 300 MB, maakt ontbrekende bovenliggende mappen aan en schrijft de bytes. De frontend gebruikt alleen een pad uit de native opslaan-dialoog. |

Beide commando's staan in `src/lib.rs` en zijn met `tauri::generate_handler![...]` geregistreerd. De frontend (`src/lib/fileIO.ts`) controleert `isTauri()` en gebruikt in de browser de File System Access API of een gewone download.

De configuratie `"dragDropEnabled": false` zorgt ervoor dat HTML5-slepen-en-neerzetten in de webview werkt (documenten openen, afbeeldingen invoegen). Tauri's eigen drop-gebeurtenis staat daardoor uit.

## Configuratie in het kort

- **Venster**: 1380 × 900, minimaal 900 × 620, gecentreerd, label `main`.
- **Dev-URL**: `http://localhost:3000` (`npm run dev`); **productie**: `../dist` na `npm run build`.
- **CSP** (`app.security.csp`):
  `default-src 'self'; base-uri 'self'; object-src 'none'; frame-src 'none'; form-action 'none'; img-src 'self' data: blob: asset: …; style-src 'self' 'unsafe-inline'; font-src 'self' data:; script-src 'self'; worker-src 'self' blob:; connect-src 'self' ipc: http://ipc.localhost http://localhost:3000 ws://localhost:3000 ws://127.0.0.1:3000 https:`
  - `style-src 'unsafe-inline'` is nodig voor de inline stijlen van de editor en pagina's.
  - `connect-src https:` staat de optionele AI-provider toe; er zijn geen andere externe verbindingen.
  - De websocket-uitzonderingen zijn voor Vite HMR tijdens ontwikkeling.
- **Bundel**: alle doelen, pictogrammen voor Windows/macOS/Linux, bestandskoppelingen voor `.wrdpro` en `.docx`, NSIS-installer per gebruiker.
- **Capabilities**: alleen `core:default`, `dialog:allow-open` en `dialog:allow-save`. De webview krijgt geen shell-, fs- of HTTP-pluginrechten.

## Windows bouwen

### Kant-en-klaar gebruiken

1. Kopieer `release/windows/OpenWrite_1.0.0_x64-setup.exe` (NSIS) of `release/windows/OpenWrite_1.0.0_x64_en-US.msi` (MSI) naar een Windows 10/11-pc (64-bit) en open het bestand.
2. Beide installeren per gebruiker in `%LOCALAPPDATA%\OpenWrite` en maken snelkoppelingen in het startmenu en op het bureaublad. De NSIS-installer controleert de WebView2 Runtime en start de officiële Microsoft-bootstrapper als die ontbreekt (daarvoor is internet nodig). De MSI doet dat niet: installeer WebView2 Runtime vooraf als die nog niet aanwezig is (standaard aanwezig op Windows 11).
3. Verwijderen gaat via **Instellingen → Apps** (of `uninstall.exe` in de installatiemap bij de NSIS-versie).
4. De bestanden zijn **niet ondertekend**: Windows SmartScreen kan waarschuwen. Kies dan **Meer informatie → Toch uitvoeren**.
5. Geen van beide installers registreert bestandsassociaties voor `.wrdpro` of `.docx`. `tauri.conf.json` declareert ze wel, maar de frontend heeft nog geen handler voor een bestand dat via het opstartargument wordt meegegeven; openen gaat via **Bestand → Openen** of slepen en neerzetten.

### Zelf bouwen op Windows (aanbevolen route)

- Windows 10/11 (64-bit).
- [Rust](https://www.rust-lang.org/tools/install) met de **MSVC**-toolchain (`rustup default stable-msvc`).
- Visual Studio Build Tools 2022 met de workload **Desktop development with C++** (inclusief Windows 10/11 SDK).
- WebView2 Runtime (standaard aanwezig op Windows 11; op Windows 10 te installeren via Microsoft).
- Node.js 20+ en npm.
- Optioneel voor het maken van een MSI: WiX Toolset (Tauri regelt dit via de CLI; NSIS wordt automatisch gedownload).

```powershell
npm install
npm run tauri:dev        # ontwikkelversie met hot reload
npm run tauri:build      # release: installer(s) en losse .exe
```

Resultaten (standaardpaden):

- `src-tauri/target/release/bundle/nsis/OpenWrite_1.0.0_x64-setup.exe`
- `src-tauri/target/release/bundle/msi/OpenWrite_1.0.0_x64_en-US.msi`
- losse executable: `src-tauri/target/release/openwrite.exe`

### Zo zijn de bestanden in `release/windows/` gemaakt (cross-compilatie op Linux)

Deze omgeving had geen root en geen Windows. Gebruikte, los in `/tmp` geïnstalleerde hulpmiddelen:

- Rust 1.100.1 (rustup, profiel minimal) met target `x86_64-pc-windows-msvc`;
- `cargo-xwin` 0.25.0 (haalt Microsofts MSVC CRT en Windows 11 SDK 10.0.26100 binnen);
- LLVM 18.1.3 uit Ubuntu-pakketten (`clang-cl`, `lld-link`, `llvm-rc`, `llvm-lib`, `llvm-dlltool`), als symbolische links in een eigen `bin`-map;
- NSIS 3.09 voor Linux (`makensis`) en de officiële WebView2-bootstrapper (`MicrosoftEdgeWebview2Setup.exe`).

```bash
export RUSTUP_HOME=/tmp/tc/rustup CARGO_HOME=/tmp/tc/cargo
export PATH=/tmp/tc/cargo/bin:/tmp/tc/llvm/usr/lib/llvm-18/bin:/tmp/tc/bin:$PATH
export LD_LIBRARY_PATH=/tmp/tc/llvm/usr/lib/x86_64-linux-gnu
export CARGO_TARGET_DIR=/tmp/tc/twin XWIN_CACHE_DIR=/tmp/tc/xwin-cache XWIN_ACCEPT_LICENSE=1
export CARGO_BUILD_JOBS=2 CARGO_PROFILE_RELEASE_LTO=false CARGO_PROFILE_RELEASE_CODEGEN_UNITS=16
rustup target add x86_64-pc-windows-msvc
cargo install cargo-xwin --locked
npx tauri build --runner cargo-xwin --target x86_64-pc-windows-msvc --no-bundle
cp /tmp/tc/twin/x86_64-pc-windows-msvc/release/openwrite.exe release/windows/openwrite.exe
```

De Tauri CLI 2.9.6 op Linux accepteert alleen `deb`, `rpm` en `appimage` voor `--bundles`; daarom is de installer daarna met `makensis` en het eigen script gemaakt:

```bash
NSISDIR=/tmp/tc/nsis/usr/share/nsis /tmp/tc/nsis/usr/bin/makensis -V2 \
  -DAPP_EXE="$PWD/release/windows/openwrite.exe" \
  -DICON_FILE="$PWD/src-tauri/icons/icon.ico" \
  -DWEBVIEW2_BOOTSTRAPPER=/tmp/tc/nsis-extra/MicrosoftEdgeWebview2Setup.exe \
  -DOUTFILE="$PWD/release/windows/OpenWrite_1.0.0_x64-setup.exe" \
  src-tauri/windows/installer.nsi
```

De linkerstap gaf één onschadelijke waarschuwing (`LNK4099`: geen PDB-bestand voor `libcmt.lib`). De build duurde lang doordat de gedeelde machine zwaar belast was; met `LTO=false` en 16 codegen-units werd het haalbaar.

### MSI bouwen met wixl (Linux)

De MSI is op Linux gemaakt met `wixl` 0.103 uit msitools (met libmsi, libgsf, libgcab en libglib uit Ubuntu-pakketten, los in `/tmp` uitgepakt):

```bash
export LD_LIBRARY_PATH=/tmp/tc/msi/usr/lib/x86_64-linux-gnu
/tmp/tc/msi/usr/bin/wixl -a x64 \
  -I /tmp/tc/msi/usr/share/wixl-0.103/include \
  --extdir /tmp/tc/msi/usr/share/wixl-0.103/ext \
  -o release/windows/OpenWrite_1.0.0_x64_en-US.msi \
  src-tauri/windows/installer.wxs
```

`installer.wxs` installeert `openwrite.exe` in `LocalAppDataFolder\OpenWrite`, maakt de twee snelkoppelingen (startmenu en bureaublad), zet `ARPPRODUCTICON` en verwijdert de snelkoppelingen bij deinstallatie. Een WebView2-controle zit er niet in.

Gecontroleerd met msitools: `msiinfo suminfo` toont `Template: x64;1033` en versie 500; de tabellen `Directory` (installatiemap onder `LocalAppDataFolder`), `Shortcut`, `File`, `Icon`, `Property` en `RemoveFile` staan erin; `msiextract` pakt `OpenWrite/openwrite.exe` uit met dezelfde SHA-256 als `release/windows/openwrite.exe`. De MSI is **niet** met Windows Installer (`msiexec`) uitgevoerd.

### Wat is niet geverifieerd op Windows

- Of de app start en de webview de frontend laadt (niet uitgevoerd; er was geen Windows of Wine).
- De NSIS-installer en de MSI in Windows Installer, de snelkoppelingen, de WebView2-controle en het verwijderen in de praktijk.
- Bestandskoppelingen via dubbele klik (de frontend heeft geen handler voor het opstartargument; zie hierboven).

### Code-signing (optioneel)

Voor verspreiding zonder beveiligingswaarschuwingen heb je een code-signingcertificaat nodig. Stel de omgevingsvariabelen in die Tauri verwacht (bijvoorbeeld `TAURI_SIGNING_PRIVATE_KEY` voor updates en Windows-certificaatvariabelen voor signtool) en bouw opnieuw. Zonder certificaat werkt de app lokaal, maar toont Windows SmartScreen een waarschuwing.

## Android bouwen

### Kant-en-klaar gebruiken

1. Kopieer `release/android/OpenWrite_1.0.0_arm64.apk` naar een Android-toestel (Android 7.0 of nieuwer, arm64-v8a; dit geldt voor vrijwel alle telefoons vanaf ongeveer 2016).
2. Sta installatie van apps uit onbekende bronnen toe en open het APK-bestand.
3. De app heet **OpenWrite**, gebruikt package `nl.openwrite.app` en draait dezelfde frontend en lokale opslag (IndexedDB) als de webversie.
4. De APK is ondertekend met een eigen, zelfondertekende releasesleutel. Voor publicatie in de Play Store is een eigen `.aab` met een eigen, geheime sleutel nodig.

### Zo is de APK gemaakt (Linux, zonder root)

Gebruikte hulpmiddelen, alle in `/tmp`:

- Temurin JDK 17 (17.0.21.1);
- Android SDK Command-line Tools 12.0 met `platform-tools`, `platforms;android-36`, `build-tools;36.0.0` en `ndk;27.2.12479018` in `/tmp/tc/android`;
- Rust 1.100.1 met het target `aarch64-linux-android`;
- Gradle 8.14.3 (via de wrapper in `src-tauri/gen/android`), Android Gradle Plugin 8.11.0, Kotlin 1.9.25.

```bash
export JAVA_HOME=/tmp/tc/jdk PATH=/tmp/tc/jdk/bin:/tmp/tc/cargo/bin:$PATH
export ANDROID_HOME=/tmp/tc/android ANDROID_SDK_ROOT=/tmp/tc/android
export NDK_HOME=/tmp/tc/android/ndk/27.2.12479018
export RUSTUP_HOME=/tmp/tc/rustup CARGO_HOME=/tmp/tc/cargo
export CARGO_TARGET_DIR=/tmp/tc/tandro GRADLE_USER_HOME=/tmp/tc/gradle ANDROID_USER_HOME=/tmp/tc/.android
export CARGO_PROFILE_RELEASE_LTO=false CARGO_PROFILE_RELEASE_CODEGEN_UNITS=16
export CARGO_PROFILE_RELEASE_OPT_LEVEL=1 CARGO_BUILD_JOBS=1

rustup target add aarch64-linux-android
npx tauri android init --ci --skip-targets-install   # deed dit project al; staat in src-tauri/gen/android
npx tauri android build --target aarch64 --apk true --aab false --ci
cp src-tauri/gen/android/app/build/outputs/apk/universal/release/app-universal-release.apk \
   release/android/OpenWrite_1.0.0_arm64.apk
```

- De eerste poging met de standaard Gradle-daemon (`-Xmx2048m`, 2 workers) liep in deze 3,9 GB-machine vast op geheugen: de Gradle-daemon werd afgebroken tijdens het compileren van de Rust-bibliotheek. Daarom staat in `src-tauri/gen/android/gradle.properties` nu `org.gradle.daemon=false`, `-Xmx1536m`, `org.gradle.workers.max=1` en `kotlin.daemon.jvmargs=-Xmx512m`. Daarmee lukte de build in ruim 5 minuten.
- De map `src-tauri/gen/android/app/build/` is na het kopiëren verwijderd om het project klein te houden; een nieuwe build maakt die opnieuw aan.
- De release-ondertekening staat in `app/build.gradle.kts` (leest `keystore.properties` uit `src-tauri/gen/android/`). De sleutel is gegenereerd met `keytool -genkeypair -keystore openwrite-release.keystore -alias openwrite -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=OpenWrite, OU=OpenWrite, O=OpenWrite, L=Amsterdam, C=NL"`.
- De Tauri CLI noemt de APK `app-universal-release.apk`, ook al bevat hij maar één architectuur (`arm64-v8a`).

### Controleren van de APK

```bash
export JAVA_HOME=/tmp/tc/jdk PATH=/tmp/tc/jdk/bin:$PATH
BT=/tmp/tc/android/build-tools/36.0.0
$BT/aapt2 dump badging release/android/OpenWrite_1.0.0_arm64.apk | grep -E "^package:|^sdkVersion|^targetSdkVersion|^application-label:|^launchable-activity|^native-code"
$BT/apksigner verify --print-certs -v release/android/OpenWrite_1.0.0_arm64.apk
```

Waargenomen: `package: name='nl.openwrite.app' versionCode='1000000' versionName='1.0.0'`, `targetSdkVersion:'36'`, `application-label:'OpenWrite'`, `launchable-activity: name='nl.openwrite.app.MainActivity'`, `native-code: 'arm64-v8a'`; `apksigner`: **Verifies**, v2-schema `true`, certificaat `CN=OpenWrite, …`.

### Aandachtspunten voor Android

- **Opslag**: documenten, herstelpunten, versies en sjablonen staan in IndexedDB van de WebView. Bestanden delen/openen gaat via de Tauri-dialoogplugin en de Web Share API waar beschikbaar.
- **Interface**: onder 820 px schakelt de app automatisch naar de mobiele schil (`MobileApp.tsx`) met bottom-sheetlint en bodemnavigatie.
- **Pictogram**: de app gebruikt `src-tauri/icons/icon.png`; voor een adaptief Android-pictogram kan `npx tauri icon public/icons/icon-512.png` opnieuw pictogrammen genereren.
- **Permissies**: de standaard Tauri Android-configuratie volstaat; de app heeft geen internetpermissie nodig voor lokale functies, maar de WebView-configuratie kan internettoegang toestaan voor de optionele AI-provider.
- **Andere architecturen of een app bundle**: bouw zelf met bijvoorbeeld `--target armv7 x86_64` of `--aab true` (met uw eigen ondertekeningssleutel).
- **Niet geverifieerd**: de app is niet op een toestel of emulator geïnstalleerd of gestart.

## Handmatige controle na het bouwen

1. Start de app en controleer of het welkomstdocument verschijnt.
2. **Bestand → Opslaan als**, kies een map en controleer of het `.wrdpro`-bestand daar staat.
3. **Bestand → Openen** en open een `.docx`-bestand.
4. **Bestand → Exporteren → PDF** en **DOCX**; controleer de bestanden.
5. Open een bestand via slepen en neerzetten.
6. Schakel desgewenst de AI-module in met een eigen provider en test één verzoek (alleen met expliciete toestemming).

## Native tests

`src-tauri/src/lib.rs` bevat twee eenheidstests (`read_and_write_roundtrip`, `empty_path_is_rejected`). Ze kunnen op een machine met Rust en de Linux WebKit/GTK-ontwikkelbibliotheken worden uitgevoerd met:

```bash
cd src-tauri
cargo test
```

In deze omgeving zijn de tests **niet** gedraaid: `cargo test` voor de Linux-host vraagt `webkit2gtk`- en GTK-ontwikkelpakketten, en die konden zonder root niet worden geïnstalleerd. De bibliotheek en het binaire bestand zijn wel voor beide native targets gecompileerd (Windows x64 en Android arm64).
