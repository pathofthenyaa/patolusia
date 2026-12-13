# Wersje FFXIV Tools

Jedynym źródłem numerów wersji modułów jest `ffxiv-tools/release.json`.
Nie ma numeru głównego interfejsu ani wersji wpisywanych w HTML modułów.

## Zasady wydania

- Zmiana Vist: edytuj potrzebne pliki i zwiększ tylko `modules.vistas` w rejestrze.
- Analogicznie dla innych modułów. Jeżeli zmieniono współdzielony kod, zwiększ wersje wszystkich modułów, na które wpływa zmiana.
- Zmiana samego menu/interfejsu głównego nie wymaga zmiany wersji modułów. Polecenie „Pobierz aktualizację” odświeża również interfejs.
- Zależności otrzymują numer modułu z parametru `v` w adresie, a nie z powielonej stałej.
- Publikuj rejestr wraz z kodem w jednym commicie, nie osobno.
- Service Worker używa własnej rewizji formatu cache, niezależnej od numerów modułów. W trybie offline nie podstawia innej wersji za brakującą wersję z rejestru.

## Rzadkość Vist

Czerwony kolor oznacza średni odstęp między odrębnymi oknami dostępności dłuższy niż 14 dni rzeczywistych. Statystyki obliczane są według tego samego modelu czasu i pogody co alarmy (próbka 2026–2035). Po zmianie warunków Vist uruchom:

```sh
node scripts/update-vista-rarity.js
node scripts/test-ffxiv-versions.js
```

Brak czerwonych oznaczeń jest poprawnym wynikiem, jeśli żadna Vista nie przekracza progu. Statystyka nie oznacza gwarantowanego odstępu do następnego okna.
