# Współtworzenie InstalPlan

Zgłoszenia i propozycje zmian przyjmujemy przez GitHub Issues i pull requesty. W zgłoszeniu opisz kroki, spodziewany wynik i wersję przeglądarki. Używaj fikcyjnych danych. Nie załączaj prawdziwych rzutów, kopii projektów, danych klientów ani sekretów.

## Organizacja kodu

- `app/template.html` i pliki CSS tworzą interfejs. `app/build.mjs` ustala kolejność skryptów, osadza zasoby i wylicza skrót skryptu do polityki CSP.
- `app/project.js`, `workspace.js`, `geometry.js` i `plan-touch.js` obsługują edytor, skalę i gesty.
- `app/levels.js` obsługuje kondygnacje i piony, `floor-ui.js` filtruje instalacje, a `scene.js` przelicza współrzędne na podgląd 3D. Wysokości elementów są w cm, wymiary kondygnacji w m.
- `app/project-data.js` sprawdza strukturę projektu. `storage.js` odpowiada za IndexedDB, a `backup.js` za kopie plikowe.
- `app/energy.js`, `heat.js`, `house.js`, `vent.js` i `ecalc.js` zawierają obliczenia. Do zmian wzorów dodaj test wartości granicznych i opisz jednostki.
- `app/design.js` i `drain.js` zawierają obliczenia pomieszczeń, dobór pompy i kontrolę spadków. Widoki znajdują się w `rooms.js`, `sizing.js` i `drain-view.js`.
- `app/quote.js`, `plan-tables.js`, `planpdf.js` i `reports.js` przygotowują wyceny oraz eksporty.

## Przed wysłaniem zmian

1. Uruchom `npm test` oraz `npm run build` w Node.js 22 lub nowszym.
2. Otwórz `dist/index.html`. Utwórz projekt, ustal skalę i narysuj trasę. Po odświeżeniu sprawdź, czy rysunek się zachował.
3. Pobierz i ponownie otwórz kopię. Sprawdź PDF oraz CSV, jeśli zmiana dotyczy zestawień. Przy zmianach interfejsu sprawdź także wąski ekran.
4. W pull requeście podaj zakres zmiany i wykonane testy. Dołącz wyłącznie źródła oraz potrzebne zasoby. Plik wynikowy powstaje w procesie budowania.

## Opcjonalny test w Chrome

Test używa odizolowanego profilu Chrome i fikcyjnego projektu. Sprawdza edycję i skalę, zapis lokalny, eksport PDF i CSV, import, wąski ekran, konflikt w dwóch kartach i archiwizację. Drugi scenariusz sprawdza warstwy hydrauliki, piony, trzy rzuty, widok 3D i przenoszenie bilansu domu do kalkulatora pompy. Trzeci obejmuje OZC, dobór katalogowy i własny, profil kanalizacji i kopie w formacie 3. Pliki wynikowe trafiają do ignorowanego katalogu `test-results/`.

Przy zainstalowanym Google Chrome uruchom w katalogu repozytorium

```sh
npm install --no-save --package-lock=false playwright-core@1.66.1
npm run build
node tests/browser.cjs
node tests/building.cjs
node tests/design.cjs
```

## Publikacja

Testy i kompilację można też uruchomić ręcznie w GitHub Actions. Wersję na GitHub Pages utrzymujemy oddzielnie. Gałąź `gh-pages` zawiera wyłącznie wynikowy `index.html` i pusty plik `.nojekyll`. Przy wydaniu sprawdź, czy treść strony i załącznik HTML wydania odpowiadają tej samej kompilacji.
