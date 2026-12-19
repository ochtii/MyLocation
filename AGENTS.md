# MyLocation

Für jede neue APK, die du dem Nutzer auslieferst, gilt Folgendes.

1. Erhöhe vor dem Build versionName und versionCode in build.gradle. Aktualisiere die sichtbare Version in src/main/assets/index.html und ergänze CHANGELOG.md.
2. Prüfe Paketname, Version und Signatur der fertigen APK. Verwende für Updates denselben Signaturschlüssel. Halte Schlüssel und Zugangsdaten außerhalb des Repositorys.
3. Kopiere die signierte Datei als MyLocation-<versionName>.apk in den bestehenden Ordner mylocation im Stammverzeichnis von „Meine Ablage“ des Nutzers. Verwende die Google-Drive-Verbindung oder das konfigurierte Upload-Skript. Vorhandene Versionen behalten. Bei gleichem Namen und identischer Prüfsumme ist kein neuer Upload nötig. Bei abweichendem Inhalt eine neue Version bauen.
4. Vergleiche die Prüfsumme der Drive-Datei mit dem Original und gib den Drive-Link zurück. Melde fehlende Berechtigungen oder gescheiterte Uploads ausdrücklich.
