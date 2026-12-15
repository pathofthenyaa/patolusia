# FFXIV Database — etap 2: źródła

Status: implementacja pobierania i inwentaryzacja gotowe; pełny pobór wymaga wykonania w środowisku z dostępem do sieci. Etap 1: Android OPFS/SQLite WASM PASS (raport użytkownika: 20 MiB read 174 ms, SQLite init 52 ms, 30k rows query 2 ms), iOS/desktop WASM nadal do odbioru.

`sources.json` przypina commity i oczekiwane liczby plików. GitHub Actions pobiera dane na runnerze, sprawdza commit, liczbę plików i SHA-256, zapisuje raport jako artifact. Nie publikuje surowych danych w publicznym repozytorium lub Pages, dopóki nie zostanie rozstrzygnięta redystrybucja. Dane na runnerze są efemeryczne; aby zachować pełny snapshot, uruchomić lokalnie:

```sh
python3 scripts/ffxiv-db/test_acquire.py
python3 scripts/ffxiv-db/acquire.py --output "$HOME/ffxiv-source-2026-12-15" --report "$HOME/ffxiv-source-report.json"
python3 scripts/ffxiv-db/acquire.py --output "$HOME/ffxiv-source-2026-12-15" --report "$HOME/ffxiv-source-report.json" --verify
```

Zachować poprzednie snapshoty; wyjściowy katalog musi być nowy. Kolejny etap może generować SQLite bezpośrednio na runnerze z tego samego snapshotu lub z lokalnej kopii. API nie jest niezmienne — zapisujemy odpowiedź, URL, czas snapshotu i SHA-256. Paginacja lub nieobsługiwane endpointy nie są uznawane za kompletny pobór. Optional FAIL = PARTIAL; wymagane FAIL = FAIL. Brak danych nie jest sukcesem. Dane grafik i modeli są poza etapem 2; brak kompletnego potwierdzenia licencji, pozostałych zewnętrznych źródeł i zgodności patchy. Nie ingerujemy w aktualne moduły.

Źródła: oryginalne CSV gry (EN), wszystkie JSON Teamcraft z wybranych katalogów, CSV Lumina, dane todo/Tsukimichi, Lodestone mapping (tylko generator), istniejące indeksy projektu, FFXIV Collect i statyczne listy Universalis. Identyfikatory są zachowane bez konwersji. Dynamiczne ceny i konta graczy nie są pobierane.
