# FFXIV Tools — wspólny UI Neko

## Podstawa
Źródło: `ui-kit/index.html`, `ui-kit/neko.css` (Neko Style v1.1, bazowe kontrolki). Galeria i prototypy nie są zależnością aplikacji. README galerii zawiera starszą deklarację statusu niż strona katalogu.

## Warstwa wspólna
`css/ffxiv-neko.css?v=13` — załadowana na końcu head w shellu i 12 modułach. Zakres: wyłącznie `html.ffxiv-neko`, bez wpływu na pozostałe gry. Tokeny jasne/ciemne/auto z Neko; kompaktowa odmiana FFXIV zachowuje gęstość dotychczasowych list. Karty 18 px, wiersze 12 px, pola 12 px, przyciski 12 px, segmenty 11 px, zwykłe modale 18 px. Akcje 38 px, pola min. 40 px, ikony nagłówka 42 px, zamykanie modalu 38 px. Tekst neutralny; akcent dla aktywnej kontrolki, nie dla ceny. Specjalne mapy, grafika, 3D, statusy i rozmiary obrazów pozostają lokalne.

## Zakres etapu 1
- Wspólne tokeny, przyciski, pola, segmenty, karty, podstawowe dialogi i menu.
- Nie zmieniono logiki, danych, nawigacji, zapisu ani zachowania alarmów.
- Etap 2: wspólny SearchField i DropdownMenu w `js/ffxiv-neko-controls.js`. Oryginalne selecty zachowują wartości, opcje i zdarzenia; menu jest warstwą prezentacji. Długie listy mają awaryjne przewijanie, aby wszystkie opcje były dostępne na telefonie. Wyszukiwarki mają wysokość 42 px i radius 16 px (kompaktowy wariant dopasowany do przycisku).
- Nie importować demonstracyjnego `neko.js`. Nie przenosić zakładek dokumentów NekoEdytora ani pływających paneli do modułów FFXIV.
- Lokalne reguły układu są zachowane; przy kolejnych poprawkach przenosić powtarzalny styl do warstwy wspólnej, a nie dodawać osobnych wariantów.
- Każda zmiana wersji wspólnego arkusza wymaga aktualizacji URL we wszystkich modułach, listy ASSETS service workera i wersji modułów.

## Odbiór
Sprawdzić telefon (jasny, ciemny, auto), 320/360/393/412 px, klawiaturę, przewijanie, aktywne segmenty, ceny, dialogi i cofanie, alarmy, kamery/mapy oraz kontrolki 3D. Etap 1 nie jest pełną certyfikacją zgodności z UI Kit.

## Reguła DropdownMenu
DropdownMenu pozostaje widoczne w każdym stanie danych. Jeśli nie istnieje żadna dostępna opcja (z wyłączeniem jawnie oznaczonego placeholdera `data-neko-placeholder="true"`), wspólny komponent wyłącza przycisk i pokazuje `Brak dostępnych opcji` lub opis przekazany w `data-neko-empty`. Nie ukrywać kontrolki tylko z powodu braku opcji. Prawidłowa opcja o pustej wartości, np. Wszystkie, pozostaje wybieralna. Po uzupełnieniu opcji komponent sam przywraca aktywność, o ile select nie jest wyłączony przez logikę modułu.

## Reguła SpinEdit
Wszystkie pola `input[type=number]`, również tworzone dynamicznie, otrzymują wspólny SpinEdit Neko (36 px, 124 px, przyciski −/+ po bokach). Zachować oryginalny input, min/max/step, pustą wartość, walidację, disabled/readonly i zdarzenia. Pola dużych kwot i ID są szersze. Suwaki oraz pola czasu pozostają osobnymi kontrolkami. Pierwsze naciśnięcie przy pustym polu ustawia minimum lub zero w granicach zakresu.

## Reguła przycisków standardowych
Używać wspólnego Neko PrimaryButton, OutlineButton lub TextAction. Istniejące `btn primary`, `btn`, `action` i tekstowe `control` korzystają z tych samych wzorców. Standard: min. 43 px, radius 13 px, padding 9/15 px, font 13 px/750; PrimaryButton ma gradient akcentu i cień, OutlineButton neutralne obramowanie, TextAction brak ramki. Stany disabled i danger zachowane. Kontrolki ikonowe, segmenty, kafle, przyciski map i 3D oraz SpinEdit i DropdownMenu pozostają osobnymi komponentami. Nie tworzyć lokalnych wariantów standardowych przycisków.

## Reguła akcji wyszukiwania
Pole wyszukiwania i przycisk mają jednakową wysokość 42 px. Każde pole `input[type=search]` otrzymuje po prawej stronie wspólny Neko IconButton (lupa, 42×42 px, ikona 23 px, radius 13 px, widoczna ramka 1 px i tło powierzchni). W treści ekranu przycisk ikonowy wyszukiwania ma formę przycisku, nie swobodnej ikony; bezramkowy wariant pozostaje dla nagłówków. Istniejący przycisk submit zostaje przeniesiony bez zmiany identyfikatora ani obsługi formularza. Wyszukiwanie jest ręczne: lupa lub Enter zatwierdza tekst i wszystkie filtry. Nie umieszczać tekstowych przycisków Szukaj/Pokaż pod filtrami. Pola i filtry zachowują dotychczasowe wartości i zdarzenia.

## Reguła menu głównego
Wszystkie pozycje menu używają jednolitego wiersza Neko: ikona SVG 19 px w kolumnie 24 px, stroke 1.8, tekst 13 px/400, min. wysokość 46 px, radius 11 px. Ustawienia i kolorystyka nie są wyjątkami. Kolorystyka jest pełnym klikalnym wierszem; wartość motywu znajduje się po prawej. Zachować nawigację oraz istniejące ustawienia.

## Wspólny przepływ wyszukiwania
Sekcja `data-neko-search-panel` należy do bieżącego widoku katalogu/listy. Po zatwierdzeniu wyszukiwania jest chowana, a wyniki pozostają w tym samym widoku. Bez dodatkowego okna wyników i bez modalu filtrów. Bezramkowa lupa w głównym nagłówku (także w samodzielnych modułach) pokazuje/chowa sekcję bez uruchamiania wyszukiwania. Sekcja zachowuje wartości. Zmiany tekstu i filtrów są robocze aż do zatwierdzenia lupą lub Enter; zależne opcje mogą się aktualizować, ale nie lista wyników. Odświeżanie statusów, alarmów i cen używa zatwierdzonych kryteriów. Paginacja używa ostatniego zatwierdzonego zapytania. W Housing/Gear stan logiczny search/results pozostaje dla historii i odtwarzania szczegółów, ale oba są w jednym katalogu. Główna lupa nie występuje w widokach, które nie mają dostępnej sekcji wyszukiwania.

## Minimalna sekcja wyszukiwania
Sekcja zaczyna się bezpośrednio od wspólnego pola z placeholderem `Szukaj…` i przyciskiem lupy. Bez widocznego nagłówka sekcji, podpisu nad polem, przykładów i instrukcji o minimalnej liczbie znaków. Zachować opisowy `aria-label`, właściwe etykiety pozostałych filtrów oraz rzeczywiste statusy i błędy. Zbyt krótkie zapytanie nie uruchamia wyszukiwania, nie zwija sekcji ani nie generuje komunikatu; fokus wraca do pola. Dotychczasowe wyszukiwanie samymi filtrami jest dostępne tam, gdzie było obsługiwane. Tytuły kategorii oraz wyniki nie są nagłówkami sekcji wyszukiwania.

## Geometria i puste sekcje
Wspólny wiersz wyszukiwania: grid `minmax(0,1fr) 42px`, pole zajmuje całą pierwszą kolumnę. Opcjonalne czyszczenie przez `data-neko-search-clear` jest elementem pola; nie tworzyć specjalnego adaptera dla Finder. Biała karta należy do zwijanej sekcji wyszukiwania, nie do wspólnego kontenera listy. Puste statusy i listy nie zajmują miejsca, a zwinięty pusty kontener listy nie tworzy pustej karty ani odstępu. Dotyczy też Craft Planner.

## Sposoby zdobycia
Wspólna karta `FFXIVSourceUI.card` z natywnym details/summary, wszystkie metody domyślnie zwinięte. Nagłówek 44 px, tekst 13 px/650, strzałka po prawej, ramka 1 px, radius 12 px. Dane w środku 13 px, metadane 12 px, akcja na końcu. Market Board: jedna linia, nazwa serwera najtańszej oferty · cena za sztukę (oba wyrównane do lewej, odstęp 6 px wokół separatora) zgodnie z podatkiem, bez etykiet i kolorowych wyróżnień; niżej Sprawdź ceny. Craft: job · Lv · wymagana księga w jednym wierszu, bez powtarzania nazwy przedmiotu, niżej liczba sztuk tylko gdy wynik > 1, Przejdź do planera. Księgę przypisuje pole masterbook danej receptury Teamcraft; nazwę pobierać z Item, jeżeli podano tylko ID. Powielone wpisy typu 12 dla tych samych ksiąg ukrywać, ale zachować inne wymagania, np. folklor gatheringu. Nie zastępować brakujących danych zgadywanymi nazwami. Wiele pozycji: pierwsza widoczna po rozwinięciu, pozostałe w dodatkowej zwijanej grupie. Karty działają niezależnie.

Przełączniki prezentacji wyników (np. Lokacje / Poziomy w FATE) znajdują się poza zwijaną sekcją wyszukiwania. Zmieniają grupowanie od razu na podstawie ostatnio zatwierdzonych filtrów, bez ponownego szukania.

## Duty Browser
Katalog instancji: wspólne wyszukiwanie, filtry dodatku/typu/Lv, zwijane warunki odblokowania, bossowie i nagrody, ulubione wyłącznie na stronie startowej. Bez składu drużyny i limitu czasu. Nagrody odczytują nazwy, ścieżki ikon i kategorie z lokalnego indeksu duty-catalogue (jedna pozycja na ID przedmiotu). Obrazy ikon pobierane są z XIVAPI; Item Finder otwierany po ID. Aktualizacja w Ustawienia → Indeksy danych. Przy zmianie danych źródłowych przebudować snapshot na repozytorium; Duty w Item Finderze otwiera katalog po InstanceContent ID. Brak danych nie oznacza braku nagrody lub warunku. Indeks duty-catalogue zawiera snapshot Teamcraft instances/instance-sources/patch-names/content-type i dokładne, jednoznaczne dopasowania odblokowań ffxiv-todo (licencje w data). Nieznane kategorie/dodatki nie są zgadywane. V1 nie ma kompletnej bazy bossów ani questów odblokowania.

Duty Browser wyświetla wyłącznie kategorie Duty Finder / Raid Finder (Dungeon, Trial, Alliance Raid, Normal Raid, Extreme, Savage, Ultimate, Unreal, Chaotic Alliance Raid) oraz Deep Dungeons i Variant / Criterion. Filtr działa przy wczytaniu każdego indeksu, także starszego z pamięci urządzenia, przed budową listy, filtrów i mapy ID. PvP, Guildhests, nieznane typy oraz instancje z pozostałych osobnych systemów pozostają poza katalogiem widocznym; źródłowy snapshot jest zachowany.

Korekta metadanych Dawntrail: przypisania według zweryfikowanych ID InstanceContent (nie poziomu). Patch i dodatek normalizowane przed filtrami, także dla wcześniej pobranego indeksu. Źródła weryfikacji: https://ffxiv.consolegameswiki.com/wiki/Template:Duty_list ; https://ffxiv.consolegameswiki.com/wiki/The_Arcadion ; https://ffxiv.consolegameswiki.com/wiki/Pilgrim%27s_Traverse ; https://ffxiv.consolegameswiki.com/wiki/The_Merchant%27s_Tale ; oficjalne informacje Lodestone 7.11, 7.2, 7.4, 7.5. Nie przypisujemy nieznanych przyszłych ID na podstawie poziomu.

Duty Browser 1.6: lokalne `details` w duty-catalogue (questy, dostępne współrzędne, walki uporządkowane według FightNo, nagrody skrzyń i dropów). Łączenie przez ContentFinderCondition.ContentLinkType=1 i Content oraz zgodność nazw; questy przez powiązania DutyUnlock i istniejące ID. NPC opcjonalnie przez XIVAPI, brak nie blokuje lokalnych danych. Nagrody bez nazwy pokazują ID. Dane: https://github.com/xenofei/Tsukimichi (MIT; dane kuratorowane odwołują się m.in. do Console Games Wiki CC BY-NC-SA 3.0), https://github.com/Critical-Impact/LuminaSupplemental (GPL-3.0; dotyczy wykorzystanych danych o bossach i loot), https://github.com/xivapi/ffxiv-datamining, Teamcraft i ffxiv-todo. Identyfikatory blobów w detailSources; licencje obok indeksu. Materiały gry © SQUARE ENIX. Brak danych nie oznacza braku warunku lub nagrody.

Duty 1.7: uzupełniono NPC i miejsca rozpoczęcia z Teamcraft quest database / places oraz nazw ENpcResident XIVAPI (po ID questa i zgodnej nazwie). Wcześniejsze dane miejsc zachowano, gdy brak zweryfikowanego miejsca startu. Metadane dodatkowych nagród pobrano z Teamcraft items/item-icons/ui-categories/item-category; brak danych zachowuje dotychczasowe oznaczenie ID. Dane są aktualizowane istniejącą kartą Duty Browser. Zapytania online tylko przy brakującym lokalnym queście lub NPC; ikony nagród używają tekstury standardowej, bez _hr1.

Duty Browser 1.8: sekcja Bossowie zawiera wyłącznie nazwy i kolejność walk; powiązania nagród z bossami pozostają w danych, ale przedmioty wyświetlane są tylko w jednej sekcji Nagrody (unikalne ID). Stopka modułu zawiera wyłącznie © SQUARE ENIX; pełna atrybucja źródeł i licencje pozostają w dokumentacji i plikach danych.

Duty Browser 1.9: bez linków do Wiki w szczegółach instancji. Nagrody grupowane w szerokie kategorie Gear, Akcesoria, Broń (także tarcze), Muzyczki, Miniony, Karty, Meble, Materiały, Inne. Oryginalna kategoria pozostaje w indeksie; filtr i etykiety nagród korzystają ze wspólnego mapowania. Pokazywane są tylko grupy dostępne dla danej instancji.

Duty Browser 1.10 / Item Finder 1.32: zamknięcie modalu przedmiotu przyciskiem X lub zdarzeniem cancel wraca do instancji, jeśli Finder otwarto z Duty. Powrót przez historię zachowuje szczegóły i stan modułu; zwykłe zamknięcie wyników Findera oraz wewnętrzne home/back pozostają lokalne. Samodzielny moduł przekazuje ID instancji w fromDuty.

Item Finder 1.33: opisy przedmiotów z pola Item.Description XIVAPI, dostępne zarówno po wyszukaniu, jak i po otwarciu z innych modułów. Opis wyświetlany bez osobnego nagłówka, pod poziomem/jobami (gdy dotyczy) i nad źródłami pozyskania. Brak opisu nie tworzy pustej sekcji; zachowane podziały wierszy, bez renderowania HTML.
