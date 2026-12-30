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
- **Widok 3D** pokazuje rzuty, trasy i piony. Przeciągnij, aby obrócić model. W trybie **Wybierz** kliknij punkt i podaj wysokość w cm od posadzki. Puste pole oznacza 0 cm. Rozsunięcie pięter zmienia tylko obraz. Podejścia między trasą a punktem na tej samej kondygnacji są poglądowe. Uwzględnij ich długości osobno. Do kontroli profilu służy zakładka **Spadki KA**. Widok 3D nie sprawdza kolizji.
- Rysunek PDF i wykaz punktów odpowiadają bieżącemu rzutowi oraz widocznym instalacjom. Zestawienie materiałów obejmuje cały projekt. Wielopiętrowe kopie wymagają InstalPlanu 1.1 lub nowszego.

![Podgląd 3D instalacji na dwóch kondygnacjach](docs/pietra.png)

## Dom i pompa ciepła

W **Hydraulika → Straty ciepła → Z wymiarów domu** podaj wymiary ogrzewanych pięter, zewnętrzne ściany, liczbę i powierzchnię okien oraz pole drzwi. Powierzchnię okien wpisz jako sumę lub średnią. Uzupełnij materiały, grubości i współczynniki λ muru i ocieplenia, dane dachu, mostków, gruntu oraz wentylacji. Możesz też wybrać **Gotowe współczynniki U**.

Bilans zakłada jedną strefę cieplną. Odlicza odzysk ciepła wyłącznie od strumienia wentylacji. Podłogówka podpowiada W35, grzejniki W55. Wybierz punkt pracy zgodny z dokumentacją instalacji i sprawdź moc urządzenia w warunkach projektu. Roczne CO wymaga osobnego wskaźnika z dokumentacji.

W **Ciepła woda użytkowa** wpisz podstawowe zużycie na osobę bez kąpieli w wannie. Liczbę kąpieli na tydzień podaj dla całego domu. Sugestię 200 l bez wanny albo 300 l z wanną możesz zastąpić własną wartością. Energia CWU nie uwzględnia strat zbiornika i cyrkulacji. Wynik wymaga sprawdzenia szczytowego poboru i czasu ponownego nagrzania. Wzory i źródła są pod formularzem.

### Obliczenia i kontrola instalacji

- **Hydraulika → OZC**. Wybierz [strefę klimatyczną](https://www.viessmann.edu.pl/wp-content/uploads/GE__AJT_13_05_2026.pdf#page=63) i zweryfikuj temperatury dla miejscowości. [Dane strefowe](https://ios.edu.pl/wp-content/uploads/2018/02/WIELOWARIANTOWA-ANALIZA.pdf#page=56) można zastąpić danymi z projektu. Obliczaj U z maksymalnie pięciu jednorodnych warstw albo wpisz gotowe U. Transfer powietrza wpisz po stronie odbierającej, oddzielnie od nawiewu zewnętrznego.
- **Grunt**. Wybierz „Grunt · z geometrii płyty” w pokojach najniższej kondygnacji. Aplikacja sumuje pola wspólnej płyty i wyznacza B′ = 2A/P. [Współczynnik Ug](https://www.users.fs.cvut.cz/~zmrhavla/EE/07_EE_Heating_Load.pdf#page=33) uwzględnia opór posadzki, przewodność gruntu i zagłębienie. Straty oblicza się względem średniej rocznej z korektami wody, sezonu i mostka obwodowego. Dla innego układu podaj skorygowane U odniesione do temperatury projektowej. Nie dubluj mostka na styku płyty i ściany.
- **Dobór pompy**. [Panasonic Aquarea 2026](https://www.panasonicproclub.com/uploads/LT/catalogues/AQUAREA_GEN_26_LR.pdf#page=123), tabele HC i COP na stronach 123, 126–127 i 129–131. Dane W35 i W55 sięgają −20 °C, a dla wybranych modeli −25 °C. Między punktami działa interpolacja liniowa. Poza tabelą aplikacja wymaga własnej karty.
- **CWU**. W „Stratach ciepła” wpisz pobór, temperatury i zasobnik. W doborze wybierz „CO i CWU z danych domu”. Program dzieli dobową energię CWU z narzutem strat przez czas grzania wody i sprawdza moc przy W55. Dla CO stosuje współczynnik 24/(24 − godziny CWU). Nie dodawaj ponownie mocy CWU do pola ręcznego. Sprawdź szczyty poboru, wężownicę, temperatury pracy, cykle odmrażania i minimalną modulację.
- **Sieć KA**. Po ustawieniu spadków każdej trasy oznacz przybory, węzły i odpływy. Kierunek tras prowadzi do odpływu, pionu od wyższego do niższego piętra. Użyj wspólnych wierzchołków lub punktu K na osi trasy. Przecięcie samych linii nie łączy rur. Podaj DN, rzeczywistą średnicę wewnętrzną oraz wentylację główną pionu. Sprawdź komunikaty i pobierz raport CSV. Metoda wykorzystuje [dane Wavin AS+](https://mediahub.wavin.com/m/2956a083e4f814c3/original/-ENG-AS-Technical-manual.pdf#page=23) i [wzór Manninga](https://www.epa.gov/sites/default/files/2015-07/documents/appendix-b-hydrology-calibration.pdf#page=5) dla wypełnienia połowy przekroju. To wstępna kontrola kanalizacji sanitarnej grawitacyjnej. Sprawdzenia wymagają rzeczywiste kształtki, wentylacja, cofka, lokalne straty i warunki przyłączenia.

**Ograniczenia**. Bilans stacjonarny i wyniki doboru wymagają weryfikacji projektanta. Pełnej zgodności z [PN-EN 12831-1](https://sklep.pkn.pl/pn-en-12831-1-2017-08e.html), polskimi parametrami i normami kanalizacji nie potwierdzono. Przed aktualizacją zachowaj kopię projektu, potem sprawdź wcześniejszy dobór i wycenę.


## OZC pomieszczeń

1. W **Hydraulika → OZC** podaj temperaturę projektową powietrza zewnętrznego, zimową sprawność odzysku i docelową powierzchnię ogrzewaną każdego piętra. Wartości startowe są kopiowane z formularza domu. Późniejsze zmiany tych formularzy są niezależne. Pusta wysokość pokoju korzysta z bieżącej wysokości jego piętra.
2. Dodaj pokoje. Wprowadź temperatury, metraż i dane wentylacji. Przy ciągłym ogrzewaniu pozostaw 0 W/m² dogrzewania. Dla wentylacji naturalnej liczy się większy ze strumieni minimum higienicznego i infiltracji. Dla mechanicznej odzysk działa tylko na wentylację. Możesz wprowadzić obliczoną infiltrację lub skorzystać z wariantu z n50, osłonięciem i współczynnikiem wysokości.
3. Wpisz pola netto przegród i współczynniki U. Dla gruntu podaj U efektywne po korektach do zewnętrznej różnicy temperatur. Dla stref nieogrzewanych wpisz temperaturę projektową. Dodaj mostki liniowe i punktowe. Nie dubluj mostków w skorygowanym U.
4. Przegrodę wspólną wpisz w jednym pokoju i wskaż drugi pokój. Strumienie między pokojami znoszą się w sumie budynku. Sprawdź zgodność powierzchni pięter. **Pobierz CSV** eksportuje bilans i dane składowe. **Dobierz pompę** przenosi wynik do porównania urządzeń.

To szczegółowy bilans stacjonarny. Wymaga sprawdzonych danych wejściowych i nie stanowi pełnej implementacji [PN-EN 12831-1](https://sklep.pkn.pl/pn-en-12831-1-2017-08e.html). Sprawdź dane klimatyczne, korekty gruntu, mostki i strumienie powietrza. Zakłada równoczesne dogrzewanie pomieszczeń. Wariant n50 jest oparty na [materiale dydaktycznym Politechniki Wrocławskiej dotyczącym wydania z 2006 r.](https://wis.pwr.edu.pl/d/TGBUXFA1dbQ1kAERqX08TEEYEUXJuCx8NBzFDHUQDAz0GFUB4SBs_RQpZEHpSVwFPFh5Rcm4dAUBFZxFuDxNYd1IDTzY/cw_2_straty_ciepla_9.pdf).

## Dobór pompy

Wybierz OZC pomieszczeń, jeden z bilansów domu lub wprowadź gotową moc i temperaturę z projektu. Sprawdź W35 lub W55, liczbę faz, ewentualny zapas i dodatkową moc. CWU uwzględnij zgodnie z projektem. Aplikacja wybiera najmniejszą dostępną moc wystarczającą w punkcie projektowym. Remis rozstrzyga wyższy COP.

Porównanie 26 jednostek zewnętrznych działa offline. Własny model bierze udział wyłącznie w podanym punkcie pracy. **Zastosuj w projekcie** zastępuje nazwę i punkty pompy. Zweryfikuj SPF, obliczenia roczne oraz wycenę. Dobór nie rozstrzyga o minimalnej modulacji, odszranianiu, mocy elektrycznej przyłącza ani dostępności urządzenia.

## Spadki kanalizacji

Na skalibrowanym rzucie zaznacz trasę KA i kliknij **Sprawdź spadek**. Ustaw kierunek od przyboru do odpływu i wybierz kryterium projektu. Dla odpowiednich podejść możesz użyć minimów z [tabeli 6 katalogu Wavin](https://mediahub.wavin.com/asset/1d07e17b-5b6a-484a-8c17-18cdbd91c5cc/Systemy-kanalizacji-wewnetrznej-Katalog-produktow.pdf#page=18). Wartości dla podejść nie są uniwersalnymi kryteriami wszystkich przewodów.

Podaj rzędne dna, niezależne od wysokości montażu przyboru. Wpisz pomiary także w załamaniach. Puste rzędne pośrednie są interpolowane po długości. Kontrola liczy spadek każdego odcinka w zadanym kierunku. Wykres ma powiększoną skalę pionową. Trasy z profilem są widoczne w 3D. Przejdź do „Sieć KA”, aby sprawdzić piony, połączenia, przepustowość i średnice.

## Gdzie są moje projekty?

Automatyczny zapis korzysta z IndexedDB w bieżącym profilu przeglądarki. Aplikacja nie ma kont, telemetrii ani serwera projektów. Połączenie z internetem jest potrzebne do otwarcia wersji online i odnośników do źródeł.

- Pobieraj kopie `.instalplan` przed czyszczeniem danych, zmianą adresu, pliku aplikacji, urządzenia lub przeglądarki. Tryb prywatny może usunąć dane po zamknięciu okna.
- Plik projektu zawiera podkłady wszystkich kondygnacji i wycenę, w tym wpisane dane klienta. Nie jest szyfrowany. Do poufnych projektów używaj pobranej wersji na własnym urządzeniu i przechowuj kopie w chronionym miejscu.
- Do projektów z obliczeniami z warstw, płytą i kontrolą sieci KA używaj wersji 1.3 lub nowszej (format kopii 3). **Otwórz kopię** importuje osobny projekt, również z pliku `.hydrotech` w wersji 1. Po imporcie sprawdź pozycje wyceny i parametry pompy. Ręczne dane pompy sprawdź z kartą urządzenia dla każdej pary temperatur.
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
