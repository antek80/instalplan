# InstalPlan

Edytor instalacji domowych po polsku. Na jednym rzucie rozplanujesz hydraulikę, elektrykę i rekuperację. Z rysunku przygotujesz zestawienie materiałów, wycenę i arkusz do wydruku.

**[Otwórz aplikację](https://antek80.github.io/instalplan/)** · [Pobierz plik HTML do pracy offline](https://github.com/antek80/instalplan/releases/latest/download/InstalPlan.html) · [Wydania](https://github.com/antek80/instalplan/releases)

![Ekran wyboru instalacji i wczytywania planu](docs/start.png)

## Pierwszy projekt

1. Otwórz aplikację w przeglądarce lub kliknij dwukrotnie pobrany plik HTML. Do pracy offline wystarczy ten jeden plik.
2. Wybierz **Hydraulika** i **Utwórz projekt** albo wgraj własny rzut w formacie PDF, JPG, PNG lub WebP. W przypadku PDF wybierz jedną stronę.
3. Narzędziem **Skala** zaznacz końce odcinka o znanej długości. Podaj wymiar w metrach i sprawdź drugi odcinek.
4. Dodaj punkty poboru, rozdzielacze i odpływy. Narysuj trasy. W zakładce **Przepływ w rurach** uzupełnij średnice i długości poza rzutem.
5. Otwórz **Wycenę**. Sprawdź ilości, podaj ceny, klienta i wykonawcę. Po zmianie rysunku użyj **Z projektu**. Pobierz ofertę A4 lub listę materiałów CSV bez cen i danych klienta.
6. Wybierz **Drukuj / PDF**, żeby pobrać rysunek A3 z wykazem. Użyj **Zapisz plik** lub skrótu Ctrl+S, aby zachować edytowalną kopię.

## Gdzie są moje projekty?

Automatyczny zapis korzysta z IndexedDB w bieżącym profilu przeglądarki. Aplikacja nie ma kont, telemetrii ani serwera projektów. Połączenie z internetem jest potrzebne do otwarcia wersji online i odnośników do źródeł.

- Pobieraj kopie `.instalplan` przed czyszczeniem danych, zmianą adresu, pliku aplikacji, urządzenia lub przeglądarki. Tryb prywatny może usunąć dane po zamknięciu okna.
- Plik projektu zawiera podkład i wycenę, w tym wpisane dane klienta. Nie jest szyfrowany. Do poufnych projektów używaj pobranej wersji na własnym urządzeniu i przechowuj kopie w chronionym miejscu.
- **Otwórz kopię** importuje osobny projekt, również z pliku `.hydrotech` w wersji 1. Po imporcie sprawdź pozycje wyceny i parametry pompy. Model, moc i COP wprowadza się ręcznie z karty urządzenia dla każdej pary temperatur.
- Edytuj dany projekt w jednej karcie. Jeśli inna karta zapisała zmiany, pobierz osobną kopię przed odświeżeniem.

Obliczenia, schematy oraz wyceny są wstępne. Przed zakupem materiałów lub wykonaniem instalacji zweryfikuj wyniki z projektantem.

## Uruchomienie ze źródeł

Potrzebujesz Node.js 22 lub nowszego. Projekt nie wymaga instalacji pakietów, kluczy API ani konfiguracji chmury.

```sh
git clone https://github.com/antek80/instalplan.git
cd instalplan
npm test
npm run build
npm start
```

Otwórz [127.0.0.1:4173](http://127.0.0.1:4173/). Serwer działa tylko lokalnie. Po zmianie kodu uruchom go ponownie. Polecenie `npm run build` tworzy samodzielny plik `dist/index.html`, który można również umieścić na hostingu statycznym.

## Kod i licencja

W [instrukcji dla współtwórców](CONTRIBUTING.md) znajdziesz opis modułów i sposób testowania zmian. Kod InstalPlan jest dostępny na [licencji MIT](LICENSE). Biblioteki PDF i fonty zachowują [własne licencje](THIRD_PARTY.md).
