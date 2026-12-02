# Direcția vizuală: „Carnetul de voluntar"

Platforma e a unui club de tineret din Piatra-Neamț care face lucruri concrete: acțiuni de ecologizare, turnee, serate de caritate, un pom de Crăciun pentru oameni care au nevoie. Estetica pornește de acolo: **hârtie, cerneală, ștampile, afișe prinse cu capse**, adică obiectele pe care le ating voluntarii, nu un tablou de bord de startup.

## Principii (din kill-ai-slop / no-ai-slop / frontend-design)
1. **O singură culoare de accent: albastrul Rotary.** Auriul Rotary apare doar ca material (bandă adezivă, ștampilă, insignă), niciodată ca text pe fundal deschis.
2. **Ierarhie din scală și spațiu**, nu din culori, majuscule peste tot sau etichete deasupra fiecărui titlu.
3. **Scădere întâi.** Fără gradient atmosferic, fără strălucire (glow), fără glassmorphism, fără emoji în interfață, fără pastile și insigne decorative, fără carduri în carduri, fără „01 / 02 / 03".
4. **Decorul înseamnă ceva.** Capsa ține un afiș, ștampila spune o stare reală („Voluntar activ", „Prezent"), banda ține o fotografie. Nimic nu e pus doar ca să umple.
5. **Text specific.** Fraze scurte, fapte reale din pagină (numere deja existente; nu inventa statistici). Fără „nu doar X, ci Y", fără „împuternicim / transformăm / ecosistem". Română corectă, cu diacritice.

## Culori (jetoane)
| Rol | Valoare | Folosire |
| :-- | :-- | :-- |
| Cerneală | `#101D34` | text, titluri, linii |
| Hârtie | `#FAF5E9` | fundal pagină (cald, nu alb pur) |
| Hârtie-card | `#FFFDF7` | suprafețe ridicate |
| Albastru Rotary | `#17458F` | singurul accent: link, buton principal, stare activă |
| Aur Rotary | `#F7A81B` | doar umpleri: bandă, ștampilă, insignă. Text pe aur = cerneală |
| Cerneală-estompată | `#44506A` | text secundar (contrast ≥ 4,5:1 pe hârtie) |
| Linie | `rgba(16,29,52,.14)` | borduri fine |
| Stări | verde `#1F6B4A`, roșu `#A3202E`, chihlimbar `#8A5A00` | doar pentru stări reale, ca text + cuvânt, nu cutii pastelate |

Mod întunecat (dashboard): fundal `#0D1526`, suprafață `#141E33`, text `#EDE7D8`, accent `#8DB4F0` (albastru deschis cu contrast ≥ 4,5:1), aur neschimbat.

## Tipografie
- **Titluri / display:** *Newsreader* (serif cu dimensiune optică), greutate 500–700, cu majuscule doar unde e o etichetă mică. Titlurile mari au 3 la 6 cuvinte; detaliile merg într-un subtitlu.
- **Interfață / corp:** *Hanken Grotesk* 400–700, cifre tabulare (`font-variant-numeric: tabular-nums`) în tabele și sume.
- **Adnotări de mână (marginalia):** *Caveat*, doar pentru note scurte lângă o fotografie sau un afiș, maximum una pe ecran, niciodată în formulare sau tabele.
- Se elimină din încărcare: Inter, Satoshi, Playfair Display, Space Grotesk, Great Vibes, Cormorant Garamond, Manrope, Plus Jakarta Sans, Google Sans (inclusiv sursa lentă `fonts.cdnfonts.com`). Rămân trei familii.
- Scară: 12 / 14 / 16 / 20 / 28 / 40 / 64 (raport ≥ 1,25 între pași).

## Forme și adâncime
- Rază de colț: 4 px pentru controale, 6 px pentru carduri-hârtie. Fără 24 px și fără pastile, cu excepția unei bare de filtre.
- Umbre strânse (`0 1px 0` + `0 6px 14px -8px`), niciodată mai mari decât elementul. Fără umbră colorată.
- Colțurile interioare = colț exterior − padding.

## Elemente de decor (în `public/ornaments.css`)
Clase gata de folosit, doar CSS (fără imagini noi):
`.o-paper` (foaie), `.o-polaroid` (fotografie cu bandă și legendă), `.o-tape` (bandă adezivă), `.o-staple` (capsă), `.o-stamp` (ștampilă de cauciuc), `.o-pin` (piuneză), `.o-torn` (margine ruptă), `.o-ledger` (rânduri de caiet), `.o-hand` (adnotare de mână). Fiecare are variantă pentru modul întunecat și se oprește sub `prefers-reduced-motion` (nu animă oricum).
Reguli de folosire: maximum 2 tipuri de decor pe ecran; rotiri de cel mult ±3°; nu pe tabele, formulare sau modale cu date.

## 3D și mișcare
- Afișele proiectelor: înclinare 3D ușoară la hover/cursor (≤ 6°) doar pe dispozitive cu `hover: hover`; pe touch rămân statice.
- Intrări: apariție 160–240 ms cu `ease-out`; totul se oprește la `prefers-reduced-motion`.

## Compatibilitate
Se testează la 375 / 768 / 1280 px, mod luminos și întunecat, contrast WCAG AA (rulează `node scripts/check-contrast.mjs`). Ținte de atingere ≥ 40 px. Nicio schimbare de comportament, de date sau de logică: doar aspect și text.
