# Treasure Maps — odbiór rozpoznawania zdjęć (TM-006)
Status: syntetyczne testy wykonane, sprzętowe otwarte.

## Materiał testowy
Przygotować co najmniej 40 niezależnych pozycji skarbów z różnych dodatków, w tym skalę 95, skale 100, pozycje blisko brzegów, podobne fragmenty. Dla każdej zebrać screenshot Decipher oraz zdjęcia ekranu telefonu/telewizora: prosto, pod kątem, z odblaskiem, ciemne/jasne, różne rozmiary UI. Zapis prawdy: item ID, map ID, spot ID lub zweryfikowane współrzędne. Dodatkowo co najmniej 20 negatywnych zdjęć niezwiązanych z mapkami. Rozdzielić kalibrację od końcowego zestawu testowego, grupując wg pozycji skarbu.

## Metryki
Top-1 i top-5 dla pozycji fizycznej (nie rozróżniać identycznych miejsc różnych mapek), odsetek błędnie zaakceptowanych negatywów, odsetek odrzuceń, medianę/p95 czasu, szczyt pamięci, liczbę błędów pobierania tekstur. Wynik score nie jest prawdopodobieństwem. Nie ukrywać wyników niejednoznacznych. Proponowane cele do oceny po kalibracji: top-5 >=95% dla screenshotów, >=90% dla zdjęć prostych; fałszywa akceptacja negatywów <=5%; analiza po przygotowaniu wzorców p95 <=5 s na S24 Ultra. Cele nie są wynikami.

## Rzeczywista weryfikacja
Najpierw probeTexture z rzeczywistego origin GitHub Pages/PWA. Przeprowadzić kalibrację rozmiaru i środka kadru z Decipher, dopiero potem mierzyć zdjęcia. Brak zdjęć lub CORS = brak odbioru; nie zastępować syntetykami. Zachować zdjęcia lokalnie; nie commitować prywatnych fotografii bez zgody. Ręczne narożniki są fallbackiem, nie dowodem automatycznego rozpoznania.
