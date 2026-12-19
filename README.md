# MyLocation

MyLocation zeigt dir auf Android, in welchem politischen Bezirk Österreichs du gerade bist. Auf der Karte kannst du auch einen anderen Ort antippen. Der Marker zeigt dann den gewählten Punkt.

## Bedienung

1. Tippe auf **Standort ermitteln** und erlaube den Standortzugriff. Für eine möglichst genaue Adresse wähle den genauen Standort. Während der Suche pulsiert ein Punkt auf der Karte und im Button dreht sich ein Ladekreis. Sobald die Position vorliegt, zoomt die Karte zum Marker. Bei aktivierter Bewegungsreduktion wechselt die Ansicht direkt.
2. Lies Straße, Hausnummer, PLZ, Ort, Bezirk und Bundesland unter der Karte ab. In Wien erscheint zusätzlich der Gemeindebezirk.
3. Mit **Aktualisieren** setzt du den Marker auf deinen aktuellen Standort.

## Kopieren und Teilen

Das Kopiersymbol neben der Adresse übernimmt Straße, Hausnummer, PLZ und Ort. Das Symbol neben den Koordinaten kopiert nur Breiten- und Längengrad. Ein Häkchen bestätigt das Kopieren. Wenn genug Platz ist, wechselt die Beschriftung kurz von „Kopieren“ zu „Kopiert“.

**Teilen** öffnet die Android-App-Auswahl für den angezeigten Marker. Der Text enthält Adresse, Bezirk, Bundesland, Koordinaten und einen OpenStreetMap-Link. Bei einer manuellen Auswahl teilst du diesen Kartenpunkt. Wenn die Adresssuche kein Ergebnis liefert, bleiben Bezirk, Bundesland und Koordinaten soweit verfügbar sowie der Kartenlink im Text.

## Vollbildkarte

Ziehe den Griff am oberen Rand des Infofelds nach unten. Die Karte füllt dann den Bildschirm. Ziehe den Griff unten wieder nach oben oder tippe ihn an. Marker, Zoom und Bezirkseinstellungen bleiben beim Umschalten erhalten.

## Bezirke auf der Karte

Oben links lassen sich **Grenzen** und **Farben** getrennt ein- und ausschalten. Beide sind beim ersten Start aktiv. Die App merkt sich die Auswahl auf dem Gerät. In Wien zeigt die Karte alle 23 Gemeindebezirke. Die Flächen sind halbtransparent und benachbarte Bezirke haben unterschiedliche Farben.

Bei Änderungen der Bezirksdaten erzeugt `python3 scripts/colors.py` die Farbzuordnung neu.

## Genauigkeit und Datenschutz

Die App fragt den Standort einmal pro Tastendruck ab und speichert keinen Standortverlauf. Der Kreis um den Marker zeigt die geschätzte Genauigkeit. Die Bezirksberechnung läuft lokal mit vereinfachten Grenzen von 2021. An Bezirksgrenzen und nach Gebietsänderungen kann das Ergebnis abweichen.

Die Karte benötigt Internet. OpenStreetMap erhält den Kartenausschnitt und die IP-Adresse. Der Android-Geocoder kann die Koordinaten online verarbeiten. Je nach Gerät und Empfang kann eine Adresse fehlen oder zum nächstgelegenen Gebäude gehören.

## Android-Build

Das Projekt verwendet Java, eine lokale WebView und Leaflet. Mindestversion ist Android 8 (API 26). Zum Bauen brauchst du JDK 17, Android SDK 35 und Gradle 8.9. Öffne das Projekt in Android Studio oder führe im Projektordner folgenden Befehl aus.

```sh
gradle assembleDebug
```

Die Test-APK liegt unter `build/outputs/apk/debug/`. Ein lokaler Debug-Schlüssel kann von der Signatur der ausgelieferten APK abweichen. Für ein direktes Update muss derselbe Schlüssel verwendet werden.

## Versionen und Google Drive

Die [Versionshistorie](CHANGELOG.md) enthält die Prüfsummen der Testversionen. Für jede Auslieferung steigen `versionName` und `versionCode` in `build.gradle`. Die Versionsanzeige steht in `src/main/assets/index.html`.

Jede ausgelieferte APK erhält im privaten Drive-Ordner `mylocation` einen eigenen Dateinamen wie `MyLocation-1.0.apk`. Für einen lokalen Upload mit eingerichtetem Google-Drive-Zugang in rclone (Remote `gdrive`) und Android Build Tools im PATH genügt folgender Aufruf.

```sh
bash scripts/upload-apk.sh /pfad/zur/signierten.apk
```

Das Skript prüft Signatur und Versionsangaben, schützt vorhandene Dateien vor Überschreiben und vergleicht nach dem Upload die SHA-256-Prüfsummen. Der Zielpfad lässt sich über `MYLOCATION_REMOTE` setzen. Ein Git-Push allein startet keinen Upload.

## Quellen

- Bezirksgrenzen © Statistik Austria und [Flooh Perlot](https://github.com/ginseng666/GeoJSON-TopoJSON-Austria), 2021, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Die App verwendet gerundete Koordinaten, angepasste Namen und einzelne Wiener Bezirke.
- Kartendaten © [OpenStreetMap-Mitwirkende](https://www.openstreetmap.org/copyright).
- [Leaflet](https://leafletjs.com/) mit [Lizenzhinweisen](src/main/assets/LICENSE.txt).
