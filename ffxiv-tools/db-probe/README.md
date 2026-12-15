# FFXIV Database — etap 1: test wykonalności

Status: PROTOTYP, bramka mobilna otwarta. Żaden moduł nie korzysta z nowej bazy.

- Silnik kandydacki: SQLite WASM, VFS opfs-sahpool, jeden worker obsługujący połączenie. Nie wymaga COOP/COEP, ale nie wspiera transparentnej współbieżności wielu kart.
- Testowy pakiet przypięty: @sqlite.org/sqlite-wasm@3.54.1-build1 (CDN tylko na potrzeby prototypu). Przed produkcją przechowywać runtime we własnym repozytorium lub wersjonowanych zasobach.
- Próbka: 30 000 syntetycznych przedmiotów, receptura, relacja składników i metadata. Klucze są typowane przez tabelę, bez słowników translacji. Nie jest to jeszcze docelowy schemat gry.
- Test OPFS: plik 20 MiB, zapis i pełna weryfikacja bajtów przez nowy worker. Baza: relacje, wyszukiwanie, klucze obce, rollback, integrity_check, marker trwałości, ponowne otwarcie tylko do odczytu. Nazwy katalogów wyłącznie testowe.
- Bramka: uruchomić pełny test, zamknąć stronę/aplikację, otworzyć ponownie i wykonać kontrolę trwałości na Androidzie i iOS, oraz desktopie. Wynik PASS tylko po udanym odczycie bazy w odrębnym workerze.
- Wynik środowiska roboczego: natywny SQLite 3.46.1 — PASS (30 000 rekordów, relacje, wyszukiwanie, rollback, integrity_check i reopen, 1 196 032 B). To nie jest wynik WASM. Chromium 144 blokował localhost przez politykę środowiska, DNS CDN również niedostępny. Test przeglądarkowy pozostaje niepotwierdzony.
- Następne decyzje: jeden właściciel połączenia dla iframe i wielu kart; trwałość storage, limity, pobieranie baz strumieniowo do pliku staging, walidacja przed przełączeniem, zachowanie starej wersji; analiza licencji źródeł i grafik.

Dokumentacja: https://www.sqlite.org/wasm/doc/trunk/persistence.md ; https://github.com/sqlite/sqlite-wasm/releases
