# Współtworzenie InstalPlan

Zgłoszenia i propozycje zmian przyjmujemy przez GitHub Issues i pull requesty. W zgłoszeniu opisz kroki, spodziewany wynik i wersję przeglądarki. Używaj fikcyjnych danych. Nie załączaj prawdziwych rzutów, kopii projektów, danych klientów ani sekretów.

## Organizacja kodu

- `app/template.html` i pliki CSS tworzą interfejs. `app/build.mjs` ustala kolejność skryptów, osadza zasoby i wylicza skrót skryptu do polityki CSP.
- `app/project.js`, `workspace.js`, `geometry.js` i `plan-touch.js` obsługują edytor, skalę i gesty.
- `app/project-data.js` sprawdza strukturę projektu. `storage.js` odpowiada za IndexedDB, a `backup.js` za kopie plikowe.
- `app/energy.js`, `heat.js`, `vent.js` i `ecalc.js` zawierają obliczenia. Do zmian wzorów dodaj test wartości granicznych i opisz jednostki.
- `app/quote.js`, `plan-tables.js`, `planpdf.js` i `reports.js` przygotowują wyceny oraz eksporty.

## Przed wysłaniem zmian

1. Uruchom `npm test` oraz `npm run build` w Node.js 22 lub nowszym.
2. Otwórz `dist/index.html`. Utwórz projekt, ustal skalę i narysuj trasę. Po odświeżeniu sprawdź, czy rysunek się zachował.
3. Pobierz i ponownie otwórz kopię. Sprawdź PDF oraz CSV, jeśli zmiana dotyczy zestawień. Przy zmianach interfejsu sprawdź także wąski ekran.
4. W pull requeście podaj zakres zmiany i wykonane testy. Dołącz wyłącznie źródła oraz potrzebne zasoby. Plik wynikowy powstaje w procesie budowania.
