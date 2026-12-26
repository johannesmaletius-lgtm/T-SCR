# Skin-Bilder für den Shop

Bild hier ablegen und neu bauen, dann erscheint es im Shop statt des gezeichneten Trikots.

- Dateiname = Skin-ID: `zitrone`, `minze`, `flieder`, `blutorange`, `kirsche`, `limette`, `kaugummi`, `nachtschicht`, `polar`, `gold` (dazu `heim`)
- WebP oder PNG, 512 × 448, transparenter Hintergrund, unter 60 KB
- Nur das Trikot, keine Person, kein Gesicht, keine echten Logos oder Sponsoren

Die Farben auf dem Eis und neue Skins stehen in `src/career/skins.ts`. Muster direkt auf der 3D-Figur gehen noch nicht: Das Modell hat dafür keine Texturkoordinaten (UVs).
