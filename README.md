# InstalPlan

Edytor instalacji domowych po polsku. Na rzutach kolejnych kondygnacji rozplanujesz hydraulikę, elektrykę i rekuperację. Z rysunku przygotujesz zestawienie materiałów, wycenę i arkusz do wydruku.

**[Otwórz aplikację](https://antek80.github.io/instalplan/)** · [Pobierz plik HTML do pracy offline](https://github.com/antek80/instalplan/releases/latest/download/InstalPlan.html) · [Wydania](https://github.com/antek80/instalplan/releases)

![Ekran wyboru instalacji i wczytywania planu](docs/start.png)

## Pierwszy projekt

1. Otwórz aplikację w przeglądarce lub kliknij dwukrotnie pobrany plik HTML. Do pracy offline wystarczy ten jeden plik.
2. Wybierz **Hydraulika** i **Utwórz projekt** albo wgraj własny rzut w formacie PDF, JPG, PNG lub WebP. W przypadku PDF wybierz jedną stronę.
3. Narzędziem **Skala** zaznacz końce odcinka o znanej długości. Podaj wymiar w metrach i sprawdź drugi odcinek.
4. Dodaj punkty poboru, rozdzielacze i odpływy. Narysuj trasy. W zakładce **Przepływ w rurach** uzupełnij średnice i długości poza rzutem.
5. Otwórz **Wycenę**. Sprawdź ilości, podaj ceny, klienta i wykonawcę. Po zmianie rysunku użyj **Z projektu**. Pobierz ofertę A4 lub listę materiałów CSV bez cen i danych klienta.
6. Wybierz **Drukuj / PDF**, żeby pobrać rysunek A3 z wykazem. Użyj **Zapisz plik** lub skrótu Ctrl+S, aby zachować edytowalną kopię.

## Instalacje na kilku piętrach

- Nad rzutem przełączaj **Woda**, **Ogrzewanie**, **Kanalizacja** lub **Wszystko**. Odznacz **Punkty**, żeby zostawić same trasy. Ukryte punkty nie przyciągają końców rur. Przypisanie punktu do instalacji zmienisz w panelu po jego zaznaczeniu.
- Wybierz **Dodaj piętro**. Wczytaj obraz lub stronę PDF i ustaw skalę na każdym rzucie. Pusty arkusz przejmuje wymiary i skalę bieżącego. W **Ustawieniach piętra** sprawdź wysokość pomieszczeń i grubość stropu. Początkowe wartości wynoszą 2,7 m i 0,3 m.
- W **Nałóż** wybierz inne piętro lub wszystkie pozostałe. Podkłady powinny być jednakowo obrócone. Kliknij **Wyrównaj** na każdym z nich i wskaż ten sam narożnik. Edytujesz tylko bieżący rzut.
- Zaznacz punkt hydrauliczny i wybierz **Połącz z piętrem**. Wybierz przewód i punkt docelowy albo utwórz nowy w tym samym miejscu. Wycena obejmuje wszystkie kondygnacje. Dla skalibrowanych rzutów długość połączenia to różnica poziomów punktów plus proste przesunięcie poziome. Nie doliczaj ponownie tych odcinków jako długości poza rzutem.
- **Widok 3D** pokazuje rzuty, trasy i piony. Przeciągnij, aby obrócić model. W trybie **Wybierz** kliknij punkt i podaj wysokość w cm od posadzki. Puste pole oznacza 0 cm. Rozsunięcie pięter zmienia tylko obraz. Podejścia między trasą a punktem na tej samej kondygnacji są poglądowe. Uwzględnij ich długości osobno. Widok nie sprawdza spadków ani kolizji.
- Rysunek PDF i wykaz punktów odpowiadają bieżącemu rzutowi oraz widocznym instalacjom. Zestawienie materiałów obejmuje cały projekt. Wielopiętrowe kopie wymagają InstalPlanu 1.1 lub nowszego.

![Podgląd 3D instalacji na dwóch kondygnacjach](docs/pietra.png)

## Dom i pompa ciepła

W **Hydraulika → Straty ciepła → Z wymiarów domu** podaj wymiary ogrzewanych pięter, zewnętrzne ściany, liczbę i powierzchnię okien oraz pole drzwi. Powierzchnię okien wpisz jako sumę lub średnią. Uzupełnij materiały, grubości i współczynniki λ muru i ocieplenia, dane dachu, mostków, gruntu oraz wentylacji. Możesz też wybrać **Gotowe współczynniki U**.

Bilans zakłada jedną strefę cieplną. Odlicza odzysk ciepła wyłącznie od strumienia wentylacji. Podłogówka podpowiada W35, grzejniki W55. Wybierz punkt pracy zgodny z dokumentacją instalacji i sprawdź moc urządzenia w warunkach projektu. Roczne CO wymaga osobnego wskaźnika z dokumentacji.

W **Ciepła woda użytkowa** wpisz podstawowe zużycie na osobę bez kąpieli w wannie. Liczbę kąpieli na tydzień podaj dla całego domu. Sugestię 200 l bez wanny albo 300 l z wanną możesz zastąpić własną wartością. Energia CWU nie uwzględnia strat zbiornika i cyrkulacji. Wynik wymaga sprawdzenia szczytowego poboru i czasu ponownego nagrzania. Wzory i źródła są pod formularzem.

## Gdzie są moje projekty?

Automatyczny zapis korzysta z IndexedDB w bieżącym profilu przeglądarki. Aplikacja nie ma kont, telemetrii ani serwera projektów. Połączenie z internetem jest potrzebne do otwarcia wersji online i odnośników do źródeł.

- Pobieraj kopie `.instalplan` przed czyszczeniem danych, zmianą adresu, pliku aplikacji, urządzenia lub przeglądarki. Tryb prywatny może usunąć dane po zamknięciu okna.
- Plik projektu zawiera podkłady wszystkich kondygnacji i wycenę, w tym wpisane dane klienta. Nie jest szyfrowany. Do poufnych projektów używaj pobranej wersji na własnym urządzeniu i przechowuj kopie w chronionym miejscu.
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
