# Treasure Maps — plan i punkty kontrolne

Status: TM-001–013 zapisane w repozytorium. Odbiór rzeczywisty i kalibracja zdjęć pozostają otwarte.
Baza: main, 6f7639a44d3ab272c253a4419202e685b56e8d4b, FFXIV Tools 1.117.

## Zasady pracy
- Małe paczki, każda osobnym commitem na main; nie zaczynać od nowa po przerwaniu.
- Przed pracą odczytać ten plik i aktualny HEAD; sprawdzić, czy wynik poprzedniej paczki faktycznie zapisano.
- Każda paczka aktualizuje ten dokument w tym samym commicie: wynik, testy, ograniczenia i następna paczka.
- Nie oznaczać testów przeglądarkowych, sprzętowych ani skuteczności zdjęć jako PASS bez wykonania.
- Wersję aplikacji zmieniać dopiero przy zmianie publikowanych funkcji/zasobów wymagającej aktualizacji; zachować zgodność shell, modułów, release.json i service workera.
- Nie naruszać stanu kolekcji, ulubionych ani planów innych modułów.

## Zatwierdzony zakres
Siódmy moduł: Treasure Maps. Katalog mapek, lokalizator, miejsca pozyskania, portale i lochy, nagrody, wyszukiwanie odwrotne, integracja Market/Craft/Kolekcje, ulubione, planer i historia wypraw, statystyki. Priorytet: zdjęcie mapki z telewizora podczas gry na konsoli. Aparat, galeria, automatyczny wybór typu mapki, ręczne ograniczenie wyszukiwania opcjonalne, kilka kandydatów przy niepewności, ręczny lokalizator jako fallback. Docelowo podgląd na żywo. Analiza lokalna, bez wysyłania zdjęć lub płatnego API. Offline po pobraniu wymaganych zasobów.

## Zweryfikowany punkt startowy danych
Teamcraft: https://github.com/ffxiv-teamcraft/ffxiv-teamcraft
Przypięty commit: 10df8f61cf94791a32526d6032e405284d68e8ae
- libs/data/src/lib/json/treasures.json, blob b980f9c6686d1cd9f93eff06c0ec7ff568932456: 1005 rekordów, 27 unikalnych item ID, 46 map ID.
- libs/data/src/lib/json/maps.json, blob d06f31005b9a9d2fe258c3a532a411be16b94909: wszystkie 46 map rozwiązane, zero brakujących odwołań.
- apps/data-extraction/src/extractors/treasures.extractor.ts: źródła TreasureSpot, TreasureHuntRank; coords to współrzędne w grze, rawCoords to osie przestrzenne przestawione przez ekstraktor (x=Location.X, y=Location.Z, z=Location.Y). Nie zamieniać ponownie.
- Teamcraft LICENSE: MIT; zachować atrybucję i tekst licencji (istnieje ffxiv-tools/data/TEAMCRAFT-LICENSE.txt, zweryfikować zgodność).
- Tekstury map: URL XIVAPI z maps.json. Dostępność, CORS, skalowanie, prawa do zasobów gry i rzeczywiste kadry sprawdzić w kolejnych paczkach; licencja kodu Teamcraft nie jest licencją na zasoby Square Enix.
- Nazwy, ikony, metadata przedmiotów: XIVAPI; ceny na żywo Universalis; źródła nagród: Teamcraft loot-sources, instance sources, FFXIV Collect. Kompletność i poprawność powiązań nadal niepotwierdzone. Nie przypisywać szans dropu bez wiarygodnych danych.
- 1005 pozycji dotyczy przypiętej migawki, nie gwarantuje kompletności bieżącej wersji gry.

## Kontrakt indeksu v1 (decyzja projektowa)
Plik docelowy ffxiv-tools/data/treasure-index.json. JSON UTF-8, deterministyczny, bez daty generowania zmieniającej wynik bez zmiany wejścia.
Top-level: schema=1, source={repository,commit,treasuresBlob,mapsBlob}, spots[], maps[].
- spots[]: {id:string, item:positive int, map:positive int, partySize:positive int, coords:{x,y,z}, rawCoords:{x,y,z}}; wszystkie współrzędne skończone. ID unikalne, nie scalać pozycji różnych mapek nawet przy tych samych współrzędnych.
- maps[]: {id:positive int, image:HTTPS XIVAPI map URL, sizeFactor:positive finite, offsetX:finite, offsetY:finite, placeNameId:nonnegative int, territoryId:nonnegative int, regionId:nonnegative int}. Zachować map ID i metadane; każda pozycja skarbu musi wskazywać istniejącą mapę.
- Sortowanie stabilne po ID mapy i numerycznych składnikach ID skarbu; generator ma walidować dane przed zapisem, nie zgadywać braków.
- Nazwy i ikony uzupełnić z osobnego katalogu/metadata w następnych paczkach; w razie niedostępności jawny brak danych, nie wymyślać wartości.
- Nie utrwalać wzorców zdjęciowych przed sprawdzeniem transformacji współrzędnych i tekstur. Kandydat identyfikowany przez ID skarbu i mapy, nie przez sam obraz.
- Docelowo IndexedDB w istniejącym mechanizmie indeksów; model i walidator niezależne od UI. Wersja schematu oddzielna od wydania aplikacji.

## Etapy i kryteria odbioru
| Paczka | Zakres | Kryterium | Stan |
|---|---|---|---|
| TM-001 | Plan i kontrakt | Przypięte źródła, dokument, zakres, punkty kontrolne | DONE |
| TM-002 | Generator indeksu | Deterministyczny wynik z przypiętych źródeł, testy pozytywne i negatywne, zapis indeksu | DONE |
| TM-003 | Współrzędne i tekstury | Sprawdzone przeliczenie punktów, mapy różnych skal/offsetów, dostępność obrazów, CORS | PARTIAL |
| TM-004 | Wzorce mapek | Powtarzalne kadrowanie zgodne z Decipher, testy brzegów mapy, indeks cech | PARTIAL |
| TM-005 | Rozpoznawanie zdjęć | Lokalny matcher, normalizacja perspektywy/światła, ranking i odrzucanie niepewnych dopasowań | PARTIAL |
| TM-006 | Testy obrazu | Screenshoty i prawdziwe zdjęcia telewizora, zmierzona trafność top-1/top-k, opóźnienie i pamięć na telefonie, przypadki negatywne | PARTIAL |
| TM-007 | Integracja modułu | Siódmy moduł, menu, wersje, cache, indeks, nawigacja i ulubione | PARTIAL |
| TM-008 | Katalog i lokalizator | Filtry, szczegóły, punkty, zoom, fragmenty, kopiowanie, źródła mapek; zachowanie stanu listy | PARTIAL |
| TM-009 | Lochy i nagrody | Zweryfikowane źródła, rozdzielenie łupów skrzyń i instancji, wyszukiwanie odwrotne | PARTIAL |
| TM-010 | Integracje | Market, Craft i wspólny stan Kolekcji przez istniejące kontrakty | PARTIAL |
| TM-011 | Planer | Lista mapek, grupowanie po strefach, właściciel, ręczna realizacja i kolejność | PARTIAL |
| TM-012 | Historia | Gil, koszty, łupy, portale, statystyki, zapis lokalny | PARTIAL |
| TM-013 | Aparat na żywo | Bezpieczny tryb kamery, zatrzymanie strumienia, stabilizacja wyników, fallback zdjęcia | PARTIAL |

## Dziennik
TM-001: zweryfikowano HEAD i brak wcześniejszych plików Treasure Maps. Odczytano przypięte źródła Teamcraft i policzono rekordy oraz powiązania. Kontrakt jest projektem, nie gotową implementacją. Nie wykonano testów działania aplikacji ani zdjęć. Wydanie pozostaje 1.117.
Następny krok: TM-002; generator + walidator + rzeczywisty indeks + testy, bez zmian UI.

TM-002: generator Node i walidator, indeks 1005/27/46 z przypiętych blobów, 12 asercji wykonanych w środowisku JS (w tym odrzucanie błędnych danych i licencja), składnia CLI i testów sprawdzona. CLI w Node i pobieranie HTTP nie były uruchomione. Brak zmian UI/wydania.
Następny krok: TM-003 — transformacja współrzędnych, dostępność tekstur i CORS.

TM-003: przeliczenie 1005/1005 zgodne dokładnie (maks. błąd 0), wszystkie punkty w granicach tekstury. Skale 95 (102 punkty) i 100 (903); offsety w migawce zerowe, niezerowe sprawdzone syntetycznie. 5 asercji JS PASS. Przykładowy URL https://v2.xivapi.com/api/asset/map/f1f1/00 zwrócił obraz w narzędziu web. Bezpośrednie pobranie z kontenera: DNS niedostępny, CORS i odczyt Canvas niezweryfikowane. Dodano probeTexture do rzeczywistej diagnostyki przeglądarkowej. Pełna mapa i kadry Decipher rozdzielone; kadry wymagają kalibracji. Kontynuować TM-004 na hipotezie Teamcraft, bez deklarowania skuteczności zdjęć.

TM-004: profil kadru 196.2 × 170.1 w przestrzeni 2048 (konwencja Teamcraft), sampler bilinearny z maską brzegów, lokalny deskryptor luminancji i detali z maską centralnego X, deduplikacja wg surowych współrzędnych w mapie bez utraty ID i itemów, generator sekwencyjny z raportem niedostępnych tekstur. 6 asercji JS na syntetycznych obrazach i indeksie PASS. Nie wygenerowano wzorców z rzeczywistych tekstur ani nie skalibrowano kadru z Decipher: brak dostępu sieciowego kontenera/CORS i realnych zdjęć. Wzorce tworzone na urządzeniu, bez przesyłania zdjęć. Następny TM-005.

TM-005: lokalny matcher z wieloma hipotezami kadru (środek i czerwone znaczniki, kilka skal), ręcznym czworokątem i korekcją perspektywy, maską czerwieni, korelacją luminancji/detali odporną na zmianę jasności, rankingiem, filtrem map/item oraz odrzucaniem niskiego wyniku i wskazywaniem niejednoznaczności. 7 asercji syntetycznych PASS. Automatyczna korekcja perspektywy nie jest jeszcze zrealizowana; ręczne narożniki są fallbackiem. Progi i geometria kadru eksperymentalne; brak danych o skuteczności zdjęć ekranu. Następny TM-006: testy negatywne/obciążeniowe, przygotowanie rzeczywistego odbioru.

TM-006: zapisano testy 32 syntetycznych wzorców, 8 obowiązkowych przypadków top-1 PASS oraz odrzucenie jednolitego obrazu. Wyniki dodatkowe (nie bramkują): [{"name":"slight translation","top":11,"top5":true,"score":0.592,"status":"candidate"},{"name":"wrong image","top":23,"top5":true,"score":0.001,"status":"no-match"}]. Procedura rzeczywistego odbioru w TREASURE-TEST.md. Nie wykonano testów na ekranie telewizora ani pomiarów telefonu. Następny TM-007 — integracja modułu z istniejącą aplikacją; rozpoznawanie oznaczyć eksperymentalne.

## Korekta integracyjna — rozdzielenie indeksów
Wydanie 1.119. Kanoniczny treasure-index.json pozostaje w niezmienionym kontrakcie spots/maps, wymaganym przez generator, geometrię i wzorce TM-002–005. Aplikacja używa osobnego treasure-catalogue.json (rows/items/maps), generowanego deterministycznie przez js/ffxiv-treasure-catalogue.js z kanonicznego indeksu i przypiętych metadanych places/items/loot-sources. Zgodność z walidatorem FFXIVIndices oraz 1005/27/46 sprawdzona w JS. Współrzędne źródłowe nie zostały zmienione. Testy na urządzeniu, CORS i trafność zdjęć pozostają otwarte. Nie zastępuje eksperymentalnego matchera TM-005 ani jego testów.

TM-007: wykorzystano istniejący ekran i równoległą korektę 1.119 (osobny treasure-catalogue.json). Sprawdzono zgodność wszystkich 1005 punktów z kanonicznym indeksem, zachowano generator i katalog. Podłączono nowy matcher w Workerze, automatyczny kadr z ręcznym fallbackiem, cache skryptów, anulowanie, ulubione i wersję 1.120. Nie wymuszano aktualizacji ref po wykryciu równoległego commita; baza to 5fd88ec. Składnia plików i zgodność indeksu PASS, browser/PWA/telefon/CORS nieodebrane. Następny TM-008.

TM-008: rozdzielono zdjęcie, lokalizator i katalog; filtr nazwy i party, szczegóły mapki, zachowanie filtrów/scrolla katalogu, ulubione, zoom mapy i ręczny wybór punktów. Dodano pobieranie nazw/ikon XIVAPI i źródeł Teamcraft (ten sam endpoint co Craft Planner), jawne komunikaty błędu; dane pozyskania wymagają realnej weryfikacji. Wersja 1.121, składnia sprawdzona, brak testu DOM/telefonu. Następny TM-009.

TM-009: 10 instancji, osobny przypięty indeks łupów instancji z Teamcraft reverse-instance-sources; nazwy wszystkich pozycji rozwiązano z przypiętego items.json. Powiązania portalowe/poziomy/mechaniki zweryfikowano z https://ffxiv.consolegameswiki.com/wiki/Treasure_Hunt oraz stronami instancji. Rozdzielono skrzynie mapek i instancje, dodano odpowiedniki map specjalnych, wyszukiwanie odwrotne. Dane o loot nie są pełnymi tabelami dropów i nie zawierają prawdopodobieństw. Cztery asercje danych PASS, składnia PASS, testy UI nieuruchomione. Wydanie 1.122. Następny TM-010.

TM-010: linki Market/Craft do istniejących kontraktów openItem, cena mapki z Universalis wg wspólnych ustawień rynku/podatku, powrót do Treasure przez historię. Kolekcje: wyłącznie dokładne itemId z lokalnego katalogu (nie ID kolekcji/nazwa), odczyt wspólnego stanu, link do istniejącego szczegółu; brak własnej bazy posiadania i brak bezpośredniego zapisu. Brak cache lub itemId = brak oznaczenia, nie fałszywe 'brakujące'. Powrót szczegółów mapki do źródłowej zakładki. 5 asercji JS PASS; browser, live API i nawigacja między iframe wymagają odbioru. 1.123. Następny TM-011.

TM-011: lokalny trwały stan wypraw z walidacją, nazwa, właściciel, koszt zakupu, mapki z rozpoznanym punktem albo do przypisania, postęp, zmiana kolejności, usuwanie i heurystyczna trasa (grupy lokacji + najbliższy punkt, bez kosztów teleportacji). 6 asercji JS PASS; składnia PASS; odbiór UI i trwałości na telefonie otwarty. Wydanie 1.124. Następny TM-012 — zamykanie wypraw, łupy, bilans i historia.

TM-012: zakończenie wyprawy z zachowaniem niewykonanych pozycji, historia, ręczne koszty, gil, portale i łupy (ilość, wartość jednostkowa, nazwa własna), dokładne sumy BigInt, bilans szacowany i statystyki. Eksport/import z walidacją i potwierdzeniem zastąpienia. 6 asercji JS PASS; składnia PASS; testy UI/telefonu nieuruchomione. Wydanie 1.125. Następny TM-013 — aparat na żywo.

TM-013: aparat na żywo (getUserMedia z preferencją tylnej kamery, bez audio), sekwencyjne klatki przez Worker i współdzielone wzorce, stabilizacja 3 kolejnych kandydatów tego samego punktu, zatrzymanie strumienia po stabilizacji, ręczny zapis klatki do analizy zdjęcia, anulowanie i zatrzymanie przy zmianie zakładki/modułu lub ukryciu strony. Shell zezwala na kamerę tylko iframe Treasure. 7 asercji stabilizacji i składnia PASS; uprawnienia, kamera, wydajność i skuteczność na prawdziwych mapkach wymagają odbioru na urządzeniu. Wersja 1.126. Nie uznawać podobieństwa za potwierdzenie poprawności. Automatyczna korekcja perspektywy nieukończona; UI ręczny prostokąt. Następny krok: integracyjny odbiór przeglądarkowy/PWA na telefonie, prawdziwe zdjęcia TV i kalibracja.

UI/engine fix 1.131: real photo of The Fringes exposed missing automatic perspective correction and overly broad red mask. Added connected-component parchment outline, robust edge line fitting, perspective/inset hypotheses and UI-overlay masks; gold contours retained. Live candidates can be displayed without three-frame agreement. Real user image used locally to test outline only (not stored in repository). Full texture match still unverified: XIVAPI unavailable from execution container. Six new synthetic checks and existing matcher/photo suite executed. Device acceptance remains open.

1.134 — real-photo calibration: compared manually perspective-rectified, area-downsampled, 4-bit luminance descriptor of user-supplied The Fringes photo against independently retrieved 2048×2048 texture (JianLoong/ff14-maps webp/g3f1-The_Fringes.webp, blob b53df4170c453a331f03786d3ab7654bc4ee9383). Among 16 distinct Fringes spots, best candidate was 13.3 (31.62,20.82); approximate previous profile/score 0.055, new full-window 218×189 with area sampling and smooth/gray/detail weights .65/.25/.10 = 0.559; next 0.152. This is a calibrated regional comparison, not a full end-to-end phone or global accuracy result. No user photo or image descriptor stored in repo. Added full-window profile, supersampling, expanded parchment hypotheses and stronger overlay mask, live presentation of repeatable weak candidates with explicit uncertainty, user-exported numeric diagnostics (no raw photos). Synthetic regression checks executed; XIVAPI/network and all-zone phone acceptance remain open.

1.135 — QR-style live scanner: lightweight parchment + central red marker trigger, automatic freeze of full-resolution frame, stop all camera tracks before a single matcher invocation, preserve frozen preview through results, explicit rescan and manual capture fallback. No repeated full matching while aiming. Synthetic scanner trigger and mocked freeze-order checks PASS; existing matcher regression suites PASS. Real camera/device acceptance remains open.

1.136 — actual 1.135 phone diagnostic: all 46 maps/821 templates loaded, correct prior Fringes candidate 13.3/16.3 ranked first (.56895), other candidates (.52419 and below) originated from much smaller rectangular sub-crops despite valid full parchment. Prioritize usable perspective-corrected full-window descriptors exclusively; generic crops only when no usable full-window descriptor, manual remains independent. Added strategy field to numeric diagnostics, explicit best-candidate emphasis and ambiguous wording; thresholds unchanged. Seven synthetic region-policy checks and existing matcher/photo/perspective/live-trigger regression suites PASS. Actual image not included in diagnostic; cannot replay or assert new phone score from JSON alone. Device retest open.
