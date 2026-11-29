# NekoSync — UI-MOCK-001

Interaktywna makieta aplikacji NekoSync przygotowana do odbioru przed implementacją Android UI 1:1.

- **Otwórz:** [NekoSync](./index.html) (po publikacji gałęzi na GitHub Pages).
- **Wzorce:** [Neko UI Kit](../index.html), [NekoPass](../nekopass/index.html).
- **Ekrany:** Dashboard, Sync, Backup, Kolejka, Historia, Ustawienia, Debug Room.
- **Interakcje:** nawigacja, motyw Light/Dark, kolory akcentu, polityki konfliktów (demonstracja), kolejka RUNNING/PAUSED/SUCCEEDED, karty diagnostyki, eksport syntetycznego raportu.
- **Rozmiar:** widok 412 CSS px i dostosowanie do szerokości ekranu telefonu; dolna nawigacja pozostaje widoczna.
- **Zależności:** statyczny HTML+CSS+JS i wspólne tokeny `../neko.css`; bez API, kont, tokenów i działania na plikach.

## Granice i odbiór

Makieta korzysta z **fikcyjnych danych** i nie wykonuje operacji. Backup/Restore, nadpisywanie, pytanie o konflikt oraz pełna automatyzacja są oznaczone jako przyszłe. Symulacja kolejki nie dotyka silnika. Eksport raportu tworzy wyłącznie statyczne, syntetyczne dane.

Zatwierdzenie wymaga ręcznego odbioru na Samsung S24 Ultra: Light/Dark, akcenty, wszystkie 7 ekranów, przewijanie, klawiatura, dialog, przyciski i Debug Room. Dopiero po odbiorze należy zamrozić SHA makiety i zlecić wierne odwzorowanie w Androidzie.

**Status:** DRAFT / do odbioru właściciela. Nie scalać ani nie przenosić do NekoBackup przed zatwierdzeniem.
