# Installatiehandleiding

OpenWrite draait op drie manieren:

1. als **PWA / webapp** in een moderne browser (desktop en mobiel);
2. als **Windows-desktopapp** via Tauri 2;
3. als **Android-app** via Tauri 2.

De webapp en PWA zijn in deze omgeving gebouwd en getest. De Windows- en Android-apps zijn **gebouwd** (zie `release/windows/` en `release/android/`), maar niet op Windows of Android gedraaid. Zie [TAURI_BUILD.md](TAURI_BUILD.md) voor de exacte bouwstappen, de gebruikte toolchains en de beperkingen.

## 1. Browser en PWA

### Vereisten

- Node.js 20 of nieuwer (getest met Node 24.22.1) en npm 10 of nieuwer.
- Een moderne browser: Chrome/Edge 111+, Firefox 126+ of Safari 16.4+.

### Lokaal draaien (ontwikkeling)

```bash
npm install
npm run dev
```

Open <http://localhost:3000>. De devserver luistert op `0.0.0.0`, zodat je de app ook vanaf een telefoon in hetzelfde netwerk kunt openen via `http://<ip-van-je-computer>:3000`.

### Productiebuild en PWA

```bash
npm run build
npm run preview
```

- De productiebestanden staan in `dist/` (HTML, JS, CSS, manifest, service worker, pictogrammen en woordenlijsten).
- `npm run preview` serveert de build op <http://localhost:4173>.
- De service worker wordt **alleen in de productiebuild** geregistreerd. Na het eerste bezoek aan de preview (of een HTTPS-hosting) werkt de app offline.
- Installeer de PWA via het installatiepictogram in de adresbalk (Chrome/Edge) of via **Delen → Zet op beginscherm** (Safari/iOS). De app gebruikt de pictogrammen `public/icons/icon-192.png`, `icon-512.png` en `icon-maskable-512.png`.

### Hosten

Zet de inhoud van `dist/` op een statische HTTPS-hosting (bijvoorbeeld GitHub Pages, Netlify, Cloudflare Pages of een eigen webserver). Alle paden zijn absoluut vanaf de root (`/`), dus host de app op het hoofddomein of in een subdomein-root. Zorg dat `.webmanifest` als `application/manifest+json` of `application/json` wordt geserveerd en dat `sw.js` niet langdurig wordt gecachet.

### Gepubliceerde link (Freebuff Sites)

De productiebuild staat online op <https://openwrite-e8343z-preview.freebuff.site> (gepubliceerde previewomgeving). Het oude adres `word-rebuild-pro-wmunu2-preview.freebuff.site` blijft voorlopig als alias werken. Publiceren en bijwerken gebeurt met:

- `sites.manifest.json` — manifest voor de Sites-tool: entrypoint `worker/index.js`, modules, `assetsDirectory: "dist"`, `spa: true`.
- `worker/index.js` — Worker die `dist/` serveert via de `ASSETS`-binding, het manifest en de woordenlijsten het juiste contenttype geeft, SPA-navigatie naar `index.html` laat terugvallen en ontbrekende bestanden met extensie een echte 404 geeft.
- `wrangler.toml` — dezelfde configuratie voor lokaal testen met `npx wrangler dev`.
- `SITE_ID.txt` — de site-id van deze site.

Na een nieuwe `npm run build` volstaat een nieuwe deploy met hetzelfde manifest.

> De service worker cachet de app-shell en statische bestanden (cache-first met netwerkverversing). Na een nieuwe deploy verhoog je de cachenaam in `public/sw.js` (`openwrite-v4` → `openwrite-v5`) om oude bestanden op te ruimen.

### Wat je direct kunt proberen

1. De app opent met een welkomstdocument van twee pagina's.
2. Kies **Bestand → Sjablonen** voor brief, cv, rapport, factuur, projectplan en meer.
3. Bewerk tekst en kies **Bestand → Opslaan** (Ctrl+S). Het document verschijnt in **Bestand → Recent** en in de lokale bibliotheek.
4. Gebruik **Bestand → Exporteren → DOCX** of **PDF** om een bestand te downloaden.
5. Open een eigen `.docx` via **Bestand → Openen** of sleep het bestand op het venster.

### Probleemoplossing (browser)

| Probleem | Oorzaak / oplossing |
| --- | --- |
| Spelling zegt “woordenlijst kon niet worden geladen” | De Hunspell-bestanden staan in `public/dictionaries/` en worden via `/dictionaries/nl.aff` geladen. Start de app via de webserver (dev, preview of hosting), niet door `index.html` rechtstreeks vanaf schijf te openen. |
| Offline werken lukt niet | De service worker werkt alleen in de productiebuild én op `https://` of `http://localhost`. Controleer in DevTools → Application → Service Workers of `sw.js` actief is. |
| “Openen” of “Opslaan als” vraagt iedere keer een locatie | In browsers zonder File System Access API (Firefox, Safari) valt de app terug op een gewone download. Dat is normaal. |
| Bestand te groot | De import weigert bestanden boven 80 MB (DOCX-pakketten boven 60 MB). Splits grote documenten. |
| AI werkt niet | De AI-module is standaard uit en heeft een eigen OpenAI-compatibele provider nodig (URL, model, API-sleutel) plus toestemming. Zie **Bestand → Instellingen → AI-provider**. |

## 2. Windows-app (Tauri 2)

De Windows-versie gebruikt dezelfde frontend in de WebView2 van Windows. De broncode staat in `src-tauri/`.

**Kant-en-klaar in deze projectmap** (64-bit Windows 10/11):

- `release/windows/OpenWrite_1.0.0_x64-setup.exe` — NSIS-installer per gebruiker (geen beheerdersrechten), met snelkoppelingen in startmenu en op bureaublad en een controle/installatie van WebView2 Runtime. Niet ondertekend: Windows SmartScreen kan waarschuwen (**Meer informatie → Toch uitvoeren**).
- `release/windows/OpenWrite_1.0.0_x64_en-US.msi` — MSI-installer per gebruiker (x64), gemaakt met wixl (msitools) op Linux. Zelfde installatiemap en snelkoppelingen, maar controleert of installeert WebView2 Runtime **niet**; installeer die vooraf als hij ontbreekt (standaard aanwezig op Windows 11).
- `release/windows/openwrite.exe` — de losse app (x64); vereist WebView2 Runtime.

**Downloaden van de site:** <https://openwrite-e8343z-preview.freebuff.site/downloads/OpenWrite_1.0.0_x64-setup.exe> · <https://openwrite-e8343z-preview.freebuff.site/downloads/OpenWrite_1.0.0_x64_en-US.msi> · <https://openwrite-e8343z-preview.freebuff.site/downloads/openwrite-portable.exe>

Deze bestanden zijn op Linux cross-gecompileerd en **niet op Windows gedraaid**. De installers registreren geen bestandsassociaties.

Zelf bouwen op een Windows-machine:

1. Installeer de vereisten: [Rust (MSVC-toolchain)](https://www.rust-lang.org/tools/install), Visual Studio Build Tools 2022 met “Desktop development with C++”, WebView2 Runtime (standaard aanwezig op Windows 11) en Node.js 20+.
2. Voer uit in de projectmap:

   ```powershell
   npm install
   npm run tauri:dev      # ontwikkelversie starten
   npm run tauri:build    # NSIS-installer en MSI bouwen
   ```

3. De installatiebestanden komen in `src-tauri/target/release/bundle/nsis/` en `.../bundle/msi/`.

De configuratie bevat bestandskoppelingen voor `.wrdpro` en `.docx`, een NSIS-installer per gebruiker en een CSP. Details en aanpassingen staan in [TAURI_BUILD.md](TAURI_BUILD.md).

## 3. Android-app (Tauri 2)

**Kant-en-klaar in deze projectmap:** `release/android/OpenWrite_1.0.0_arm64.apk` — release-APK voor Android 7.0 of nieuwer (minSdk 24), alleen `arm64-v8a` (de meeste moderne telefoons), package `nl.openwrite.app`, versie 1.0.0 (versionCode 1000000), ondertekend met de eigen releasesleutel in `src-tauri/gen/android/` (zelfondertekend). Downloaden van de site: <https://openwrite-e8343z-preview.freebuff.site/downloads/OpenWrite_1.0.0_arm64.apk>. Zet installatie uit onbekende bronnen aan en open het APK-bestand. De app is **niet op een toestel of emulator geïnstalleerd**. Er is alleen een APK gebouwd, geen `.aab`.

Zelf bouwen (bijvoorbeeld voor andere architecturen of een app bundle):

1. Installeer Android Studio, de Android SDK (API 36), build-tools 36.0.0, NDK 27.2.12479018, JDK 17 en de Rust-targets:

   ```bash
   rustup target add aarch64-linux-android armv7-linux-androideabi i686-linux-android x86_64-linux-android
   ```

2. Stel `ANDROID_HOME` en `NDK_HOME` in (zie [TAURI_BUILD.md](TAURI_BUILD.md)).
3. Initialiseer (alleen nodig als `src-tauri/gen/android` ontbreekt) en bouw:

   ```bash
   npm install
   npm run tauri:android:init     # genereert src-tauri/gen/android
   npx tauri android build --target aarch64 --apk true --aab false --ci
   ```

4. Installeer de APK op een toestel of emulator. De app gebruikt dezelfde lokale opslag (IndexedDB) en bestandsdialogen via de Tauri-dialoogplugin.

Op Android gebruikt de app de mobiele interface (compacte topbar, bottom-sheetlint, bodemnavigatie) die ook in de mobiele browservariant te zien is. Details over de gebruikte toolchains, het ondertekenen en de aandachtspunten staan in [TAURI_BUILD.md](TAURI_BUILD.md).

## 4. Ontwikkelaarscommando's

| Commando | Functie |
| --- | --- |
| `npm run dev` | Vite-devserver op `0.0.0.0:3000`. |
| `npm run build` | `tsc -b` en daarna `vite build` naar `dist/`. |
| `npm run preview` | Productiebuild op `0.0.0.0:4173`. |
| `npm run typecheck` | Alleen TypeScript controleren. |
| `npm run test` | Alle Vitest-tests eenmalig uitvoeren. |
| `npm run test:watch` | Tests in watchmodus. |
| `npm run fixtures` | Testfixtures in `tests/fixtures/` opnieuw genereren. |
| `npm run tauri`, `tauri:dev`, `tauri:build` | Tauri CLI (desktop). |
| `npm run tauri:android:init`, `tauri:android:build` | Tauri Android (na installatie van de Android-toolchain). |

De pictogrammen opnieuw genereren kan met `python3 scripts/generate-icons.py` (Python 3, alleen standaardbibliotheek).
