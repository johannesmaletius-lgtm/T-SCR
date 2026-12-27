# Grafikaufträge für James (Issue #4)

Regeln: keine erkennbaren Gesichter, keine echten Logos oder Sponsorzeichen, keine Schrift im Bild, eigene Arbeit. Icon und die 21 Skins bleiben.

Für alle Bilder: WebP, 1672 × 941 px (wie `opening-locker.webp` und `arena-bench.webp`), höchstens 200 KB, ohne Metadaten. Links ein Drittel ruhig und dunkel (dort steht Text), das Motiv rechts der Mitte: auf dem Handy wird der rechte Teil gezeigt. Look wie die beiden vorhandenen Bilder: Nachtblau, ein warmes Licht, leichte Körnung.

Bis ein Bild da ist, nimmt das Spiel das vorläufige Bild aus der letzten Spalte. Nichts davon hält die Abnahme von P0 auf.

## P0 · Karriere über mehrere Saisons

| # | Datei | Wo im Spiel | Motiv | Vorläufig |
|---|-------|-------------|-------|-----------|
| 1 | `design/assets/career/summer-road.webp` | Sommer, Angebote | Leerer Parkplatz vor einer Eishalle im Sommer, Ausrüstungstasche und zwei Schläger am Kofferraum, Berge im Abendlicht, niemand im Bild | `arena-bench.webp` |
| 2 | `design/assets/career/contract-table.webp` | Unterschrift | Holztisch in einem kleinen Büro, leeres Blatt, Stift, Kaffeetasse, Trikot ohne Wappen über der Stuhllehne | noch keine eigene Ansicht |
| 3 | `design/assets/career/new-locker.webp` | Ausblick nach Vereinswechsel | Fremde helle Kabine, ein leerer Platz mit Haken, Tasche noch zu, Morgenlicht. Neutrale Farben, passt zu 14 Vereinen | `arena-bench.webp` |
| 4 | `design/assets/career/promotion-ice.webp` | Saisonende: Aufstieg, Titel | Eis nach dem Finale, Konfetti in den Kufenspuren, Handschuhe und Schläger liegen verstreut, Lichtkegel von oben | `arena-bench.webp` |
| 5 | `design/assets/career/relegation-hall.webp` | Saisonende: Abstieg | Dunkle Halle, nur ein Notlicht, einzelner Schläger an der Bande | `arena-bench.webp` |
| 6 | `design/assets/career/video-room.webp` | Szenen im Videoraum | Reihen leerer Stühle, Projektorstrahl im Staub, Leinwand ohne erkennbares Bild | `opening-locker.webp` |
| 7 | `design/assets/career/bus-night.webp` | Szenen auf Auswärtsfahrt | Mannschaftsbus innen bei Nacht, Sitzreihen von hinten, Schneetreiben im Fenster | `opening-locker.webp` |
| 8 | `design/assets/career/clubs/<ID>.svg` | Angebote, Tabelle | 14 einfarbige Zeichen für die erfundenen Vereine, 64 × 64, eine Fläche, ohne Buchstaben. Nichts, was einem echten Verein ähnelt. Kürzel und Farben: `src/career/data.ts` | nur Name |

Reihenfolge: 1, 3, 4, 5, dann 6 und 7, zuletzt 2 und 8.

## P2 · Manager

| # | Datei | Wo im Spiel | Motiv |
|---|-------|-------------|-------|
| 9 | `design/assets/manager/office-night.webp` | Übersicht | Kleines Büro über der Eisfläche, Taktiktafel mit Magneten ohne Schrift, Blick durchs Fenster aufs Eis |
| 10 | `design/assets/manager/transfer-desk.webp` | Verträge und Wechsel | Schreibtisch von oben: Mappen, Telefon, Stift, viel freie Fläche links |

## P3 · Halle

| # | Datei | Wo im Spiel | Motiv |
|---|-------|-------------|-------|
| 11 | `design/assets/arena/ice-wear.webp` | Textur auf dem Eis | Kufenspuren und Schneeabrieb, 2048 × 1024, kachelt nicht, Graustufen, sehr leise |
| 12 | `design/assets/arena/boards-wear.webp` | Textur auf den Banden | Puckspuren und Kratzer, 2048 × 256, waagrecht kachelbar, Graustufen |

Beide sind eingebaut (`src/render/rinkMesh.ts`). Es fehlt keine Grafik für P3.
