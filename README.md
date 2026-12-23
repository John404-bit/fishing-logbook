# Angel-Logbuch

Fänge direkt am Wasser festhalten: Art, Länge, Foto, Köder, Position und Wetter. Läuft als installierte App auf dem Handy, auch ohne Netz. Alle Daten bleiben auf dem Gerät.

## Technik

PWA mit JavaScript, HTML und CSS, ohne Framework, Build-Schritt oder Backend.

| Datei | Aufgabe |
|---|---|
| `js/app.js` | Navigation zwischen den Ansichten, Start |
| `js/screens.js`, `js/form.js`, `js/map.js`, `js/ruler.js` | Ansichten |
| `js/db.js` | Einziger Zugriff auf den Speicher (IndexedDB) |
| `js/logic.js` | Prüfung, Statistik, Backup-Erinnerung (ohne DOM, getestet) |
| `js/weather.js`, `js/sync.js` | Wetter von Open-Meteo, wird offline später nachgeladen |
| `js/backup.js`, `js/photo.js` | Export und Import, Fotos verkleinern |
| `sw.js` | Speichert die App-Dateien für den Offline-Start |

Für ein späteres Backend müssen nur die Funktionen in `js/db.js` ausgetauscht werden.

## Entwickeln

Node.js 22 oder neuer.

    npm start    # http://localhost:8000
    npm test

Auf localhost ist der Offline-Modus aus, damit Änderungen sofort sichtbar sind. Zum Testen: `http://localhost:8000/?sw`

**Bei jeder Veröffentlichung `VERSION` in `sw.js` erhöhen**, sonst behalten installierte Apps den alten Stand. Neue Dateien dort in `FILES` eintragen.

## Veröffentlichen

GitHub: Settings → Pages → Deploy from a branch → `main`, `/ (root)`.

Keine Backup-Dateien ins Repo legen, sie enthalten die genauen Angelstellen.

## Quellen

Wetter: [Open-Meteo.com](https://open-meteo.com/) (CC BY 4.0). Karte: [OpenStreetMap](https://www.openstreetmap.org/copyright) und [Leaflet](https://leafletjs.com/). Schrift: Barlow (OFL).
