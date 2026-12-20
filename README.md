# geoGURU

![geoGURU](docs/geoguru-logo.jpg)

geoGURU (früher MyLocation) zeigt dir auf Android, in welchem politischen Bezirk Österreichs du gerade bist. Auf der Karte kannst du auch einen anderen Ort antippen. Der Marker zeigt dann den gewählten Punkt.

## Funktionen auf einen Blick (Stand 1.64)

**Offline-Karten** (neu in 1.64): Werkzeuge → Karte → Offline-Karten. Auf der ausgezoomten Karte den Bereich mit zwei Eckpunkten markieren, Zoomstufe (14 bis 17) und optional Luftbild wählen, die App zeigt Fläche, Kacheln und geschätzte Größe. Gespeichert werden die basemap.at-Kacheln und die Orte für „In der Nähe“ (Trinkbrunnen, WC, Defi, Bankomat, Sitzbank, Parkgarage) zum Zeitpunkt des Downloads. Gespeicherte Bereiche sind in der Auswahl grün, auf der Karte steht das Download-Datum als Wasserzeichen. Die Liste zeigt Datum, Größe und belegten Speicher und löscht Bereiche (gemeinsame Kacheln bleiben). Nur in Österreich: OpenStreetMap untersagt das Vorausladen seiner Kacheln.

**Ausland** (neu in 1.62): In Deutschland, Tschechien, der Slowakei, Ungarn, Slowenien, Italien, der Schweiz, Liechtenstein, Belgien, den Niederlanden, Schweden und Norwegen zeigt die Karte Gemeinde, Bezirk (Kreis, Okres, Járás, Provinz, Arrondissement, Bezirk) und Region (Bundesland, Kraj, Komitat, Kanton, Provinz, Län, Fylke) samt Adresse. Die Ortsdetails zeigen Einwohner 2024, Fläche und Dichte jeder Ebene und die Nachbargemeinden. Die Daten (Eurostat GISCO 2024, Bezirke in CZ/SK/HU/CH aus OpenStreetMap) sind in der App enthalten (`src/main/assets/abroad/`, erzeugt mit `scripts/geo/abroad.py`) und funktionieren offline. Die Auslandsfunktionen sind von den österreichischen getrennt (`abroad.js`).

**Kartenmenü und Legende** (1.51): Das Filter-Symbol unter dem Kompass bündelt Kartenstil, Orte auf der Karte, Grenzen & Farben und Kartenebenen. Das Info-Symbol darunter zeigt die Legende für alles, was gerade aktiv ist.

**Route & Navigation** (neu in 1.49): Unter **In der Nähe** hat jeder Treffer auf der Karte im Popup den Knopf **Route hierher**. Der Routenplaner rechnet vom aktuellen Standort zu Fuß, mit dem Rad oder mit dem Auto (OSRM-Server der FOSSGIS mit OpenStreetMap-Daten). Er zeigt Strecke, Dauer, Ankunftszeit und eine Übersichtskarte der ganzen Route, wahlweise schnellste oder kürzeste Strecke. Schließen des Planers entfernt die Route wieder. **3D-Ansicht** fliegt die Route über das Geländemodell. **Navigation starten** zeigt oben die Abbiegekarte mit „Dann …“, unten Restzeit, Kilometer und Ankunft, die Position als blauen Pfeil (zu Fuß als blauen Punkt mit Blickkegel, Route gepunktet, näherer Zoom bis 21) und folgt der Route, standardmäßig in 3D (umschaltbar im Kartenmenü unter „Navigation“). Dazu kommen deutsche Sprachansagen (abschaltbar) und eine automatische Neuberechnung, wenn du von der Route abkommst. Der Bildschirm bleibt während der Navigation an. Start, Ziel und Profil gehen an routing.openstreetmap.de.

**Touren** (1.46, 1.48): Die Aufzeichnung läuft nativ in einem Vordergrunddienst. Im Modus **Automatisch** startet eine Tour ab 150 m Fortbewegung oder 50 Schritten am Stück. Sie endet nach 15 Minuten im Umkreis von 150 m ohne Gehen, das Ende wird auf die Ankunft gesetzt, und sie wird selbst gespeichert. **Auto-Stopp sperren** hält eine Tour offen. Pausen zählen ab einer einstellbaren Stillstandszeit oder per Pause-Knopf. Im manuellen Modus läuft eine Tour nur bei offenem Tour-Bildschirm und wird nach **Tour beenden** gespeichert oder verworfen. Die Timeline zeigt Höhe, Tempo, Pausen und Highlights (Top-Speed, Beschleunigung, Bremsung, Querkraft). Das Tour-Archiv bietet Anzeigen, GPX-Export, 3D-Replay und Löschen. Benötigt Standort „Immer zulassen“, Benachrichtigungen, „Körperliche Aktivität“ und keine Akku-Optimierung.

**3D-Replay und Tunnel-Navigation** (1.36, 1.50): Touren, GPX-Dateien und Routen fliegen über ein Geländemodell mit Straßenkarte oder Satellitenbild von basemap.at (außerhalb Österreichs OpenStreetMap-Karte), mit Verfolgerkamera oder drehbarer Übersicht. Fällt GPS während der Fahrt aus, schätzt die App die Position mit Gyroskop und Beschleunigungssensor weiter.

**Grundstücksbericht** (1.33 bis 1.45): Für einen Punkt das Grundstück aus dem BEV-Kataster mit Grenze und Fläche, Katastralgemeinde, Verwaltung, Flächenwidmung als Klartext in allen Bundesländern (Länderdienste, Kärnten ungeprüft), Hochwasserflächen HQ30/HQ100/HQ300 und Gefahrenzonen der WLV mit „liegt in der Fläche“, „Nein“ mit Entfernung oder „nicht untersucht“, Baugrundpreis von Gemeinde und Bezirk samt grobem Grundwert, Geländehöhe, Hangneigung und Luftbild. Alles auch als PDF.

**Zwangsversteigerungen** (1.40, 1.47): Alle kommenden Versteigerungen aus der Ediktsdatei der Justiz, filterbar nach Art und Umkreis, als Liste oder auf der Karte. Die Detailansicht zeigt Preise, Termine, Flächen, Beschreibung, Gutachten, Pläne und Fotos und führt zum Grundstücksbericht.

**Suche** (1.32, 1.34, 1.51): Gemeinden, Bezirke und PLZ werden schon beim Tippen gefunden, tolerant bei Umlauten, „St.“ und Tippfehlern. Straßen mit Ort oder PLZ davor oder dahinter, auch abgekürzt („7536 berg“, „güttenbach bergstraße“), kommen aus OpenStreetMap. **Suchen** ergänzt Ortschaften aus OpenStreetMap, den Android-Adressdienst und BEV-Adressen. Grundstücke lassen sich über KG-Nummer oder -Name und Grundstücksnummer suchen.

**Ortsdetails** (1.31, 1.42): Abschnitte für Adresse, Verwaltung, Steckbrief, Kataster, Wetter & Sonne, Grenzen & Nachbarn und Koordinaten. Der Steckbrief zeigt Einwohner, Entwicklung seit 2016, Fläche und Dichte für Bundesland, Bezirk und Gemeinde sowie die Katastralgemeinde am Punkt. Außerhalb Wiens stehen alle angrenzenden Gemeinden mit Entfernung und ihren Katastralgemeinden.

**Messen mit Sensoren** (1.29, 1.30, 1.38): Raum-Scanner mit der AR-Kamera (Grundriss, Raumhöhe, Wohnung mit Wohnfläche, Farbbedarf und PDF), Höhenmesser mit Stockwerk, geeicht auf die Laserscan-Geländehöhe, und Fahrdynamik mit G-Kraft-Kreis und 0–100-Zeit in der Tour.

**Teilen an MyLocation und Material You** (1.37): Google-Maps-, WhatsApp-, geo:- und OSM-Links, Koordinaten oder Adressen aus anderen Apps öffnen den Ort samt Grundstücksbericht. Auf Android 12 und neuer übernimmt die App die Systemfarben und den Dunkelmodus.

**Werkzeuge** sind als Kacheln gruppiert (Suche, Umgebung, Ortsdetails, Karte, Messen, Teilen & Tour). **In der Nähe** hat einen Umkreisregler von 100 m bis 5 km und zeigt alle Treffer auf der Karte. Gemeindegrenzen haben den Stand 1.1.2026.

## Kartenebenen

Die Ebenen im **Kartenmenü** (Filter-Symbol unter dem Kompass, auch Werkzeuge → Karte & Ebenen) sind beim Start aus. Die Zahl neben der Ebene gibt den Mindestzoom an. Mehrere Ebenen lassen sich kombinieren, das Info-Symbol zeigt die Legende.

| Ebene | Ab Zoom | Hinweise |
| --- | --- | --- |
| Staatsgrenze und Gemeinden | 5 bzw. 10 | Lokal berechnete Linien. In den Ortsdetails stehen Gerichtsbezirk und ungefähre Luftlinien zur nächsten anderen österreichischen Gemeinde und zum nächsten Nachbarstaat. |
| Kataster | 16 | Grundstücke und Katastralgemeinden mit Kennzahl, ab 18 auch Grundstücks- und Hausnummern aus den BEV-Beschriftungspunkten. Für Luftbilder ohne doppelte Beschriftungen „Satellit / Luftbild“ wählen. |
| Höhenlinien | 11 | Aus Mapzen Terrarium abgeleitet, je nach Zoom in 100, 25 oder 10 m Abstand. Der Laserscan für das Profil ist eine eigene Datenquelle. |
| Gebäudehöhen | 17 | Farbig sind Gebäude mit einer erfassten Höhe in Metern in OpenStreetMap. Tippen fragt in Österreich die Differenz von Oberfläche und Gelände ab. Auch Bäume können in diesem Wert enthalten sein. |
| Wiener Bebauungsplan und Flächenwidmung | 14 bzw. 16 | Bei aktiver Ebene auf einen Punkt tippen, um verfügbare Widmung und Bauklasse abzurufen. Besondere Bestimmungen im [Auskunftssystem der Stadt Wien](https://www.wien.gv.at/stadtplanung/flaechenwidmung-auskunftssystem) nachlesen. Für alle anderen Bundesländer zeigt der Grundstücksbericht die Widmung. |

Die Linien und Zuordnungen dienen der Orientierung. Die Gemeindegrenzen stammen von [Statistik Austria](https://data.statistik.gv.at/web/meta.jsp?dataset=OGDEXT_GEM_1), Stand 1.1.2026, CC BY 4.0, auf etwa 25 m vereinfacht (`scripts/geo/towns.py`). Wien zählt dabei als eine Gemeinde. Gerichtsbezirke und Staatsumriss stammen von [Statistik Austria](https://data.statistik.gv.at/web/meta.jsp?dataset=OGDEXT_GBEZ_1), Stand 1.1.2026, CC BY 4.0, vereinfacht und umgerechnet. Die Namen der Nachbarstaaten werden über [Natural Earth](https://www.naturalearthdata.com/) zugeordnet. Die Zuordnung kann bei Dreiländerecken abweichen. Das Erzeugungsskript steht unter `scripts/geo/jurisdictions.py`.

**Orts- und Adresssuche** findet Gemeinden und Bezirke lokal. Erst nach **Suchen** gehen die Eingabe an Overpass (OpenStreetMap), den Android-Adressdienst und das österreichische [BEV](https://kataster.bev.gv.at/). **In der Nähe** sucht ab Kartenmitte nach Trinkbrunnen, WCs, Defibrillatoren, Bankomaten, Sitzbänken und Parkgaragen. Die Liste zeigt bis zu 40 Treffer nach Luftlinie im eingestellten Umkreis. Auswahl öffnet einen Marker mit **Route hierher**, „Treffer ausblenden“ räumt die Karte auf. Die Daten können unvollständig oder veraltet sein.

Je nach gewählter Ebene gehen Kartenausschnitte an BEV, [Stadt Wien](https://data.wien.gv.at/), [AWS Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) oder Overpass bei OpenStreetMap France. Die Umgebungssuche sendet die gerundete Kartenmitte an Overpass. Gebäude und Umgebung © [OpenStreetMap-Mitwirkende](https://www.openstreetmap.org/copyright), ODbL. Der Laserscan-Dienst geoland.at erhält die gewählten Messpunkte.

## Dienste

Ganz unten in **Werkzeuge → Info & Datenschutz → Dienste** startet eine Prüfung mit festen Beispielorten für die externen Karten- und Datenabfragen (auch Widmungsdienste der Länder und Ediktsdatei) sowie die Android-Adressauflösung. Dazu kommen lokale Statusangaben für Standortanbieter, Sensoren, Kamera und ARCore. Die Übersicht zeigt die Uhrzeit und lässt sich erneut prüfen. Eine erfolgreiche Stichprobe garantiert weder Daten am gewählten Punkt noch eine GPS-Position. Ein fehlgeschlagener Test kann auch durch Netzprobleme oder Anfragelimits entstehen.

## Kartenansicht

Unter **Werkzeuge → Karte** bleibt die ausgewählte Ansicht auf dem Gerät gespeichert. Standard ist OpenStreetMap. Satellit und Hybrid zeigen bis Zoomstufe 8 das NASA-Mosaik Blue Marble, ab Stufe 9 in Österreich ein Luftbild von basemap.at. Hybrid ergänzt Straßennamen und Hausnummern. Gelände zeigt ein schattiertes Relief mit Straßen. Daneben stehen die österreichische Straßenkarte und eine graue Ansicht zur Wahl. Außerhalb Österreichs fällt die Detailansicht auf OpenStreetMap zurück. Die Bilder sind keine Live-Aufnahmen.

## Luftbilder vergleichen

Unter **Werkzeuge → Luftbilder vergleichen** zeigt der Regler links ein historisches Orthofoto und rechts das aktuelle Mosaik von basemap.at. Beide Kartenteile bewegen sich zusammen. Archive gibt es für Wien (1938 bis 2021), Salzburg (1945 bis 2019), die Steiermark (1994 bis 2018) und Vorarlberg (1930er bis 2012), jeweils aus den freien Diensten der Länder. Die anderen Bundesländer bieten keinen frei nutzbaren historischen Luftbilddienst an. Beim Jahreswechsel bleibt der Ausschnitt, wo er ist. Der Standort-Knopf unter + / − springt zur eigenen Position und markiert sie in beiden Bildern. Die Bilder können lagebedingt leicht versetzt sein.

## GPS-Fläche abgehen

**Werkzeuge → GPS-Fläche abgehen** benötigt den genauen Standort und GPS im Vordergrund. An jeder Ecke **+ GPS-Punkt** drücken. Es gibt keine feste Obergrenze für die Punktzahl. Die App akzeptiert nur frische GPS-Positionen und zeigt die gemeldete horizontale Genauigkeit an. Der blaue Punkt bewegt sich mit dir. Die Vorschau schließt die Fläche über deine aktuelle Position, die orange Linie verbindet die bestätigten Punkte. Der Pfeil nimmt die letzte Ecke zurück. Bei gekreuzten Seiten den Verlauf korrigieren. Die App speichert diese Messung nicht dauerhaft. Bei schlechtem Empfang oder kurzen Seiten können große Flächenfehler entstehen.

## Höhenunterschied in Österreich

In **Werkzeuge → Höhenunterschied & Profil** die Bodenpunkte A und B antippen oder mit **+ Mitte** unter dem Fadenkreuz setzen. Bis Zoom 22 ist eine vergrößerte Ansicht möglich. Der Höhenservice von geoland.at (voibos) erhält beide Koordinaten und interpoliert die Geländehöhen aus dem Laserscan-Modell. Die Anzeige nennt Meter über Adria und das Flugjahr, soweit verfügbar. Die Nachkommastelle beschreibt die Ausgabeauflösung. Punktwahl, Erfassungsjahr, Hangneigung und Modellfehler beeinflussen die Genauigkeit. Gemessen wird das Gelände unter Gebäuden oder Vegetation. Bei fehlenden Werten ist eine Wiederholung möglich.

Nach erfolgreicher Messung zeigt **Profil / PDF → Geländeprofil A–B** einen vertikal überhöhten Schnitt entlang der Luftlinie. Die beiden Endpunkte werden dafür an den Profildienst von geoland.at übermittelt.

## Messprotokoll

Über **Details / PDF → Messprotokoll als PDF** vor **Fertig** speichern. Strecken, Flächen, GPS-Flächen und Höhenvergleiche enthalten eine nordorientierte Skizze, WGS-84-Koordinaten und Seitenlängen. GPS-Protokolle enthalten nur bestätigte Punkte und deren Messzeiten und Genauigkeiten. Für die Karte werden in Österreich Luftbildkacheln von basemap.at angefordert. Bei fehlender Verbindung bleibt die Skizze erhalten. Der Android-Dateidialog kann eine parallele Live-Tour beenden.

## Entfernung mit Kamera

Unter **Werkzeuge → Entfernung mit Kamera** kannst du mit **Zum Ziel** den Kameraabstand oder mit **Zwei Punkte** eine direkte räumliche Strecke messen. Eine laufende Live-Tour zuvor beenden. Google Play-Dienste für AR, ein Gerät mit ARCore Depth und Kamerazugriff sind erforderlich. Die Kartenfunktionen bleiben ohne Kamera nutzbar.

1. Bei gutem Licht einen strukturierten Gegenstand in 0,5 bis 5 m Entfernung anvisieren. Das Gerät zunächst langsam seitlich bewegen.
2. Fadenkreuz ruhig auf die Oberfläche richten. Die App prüft die mittleren 5 × 5 Tiefenpixel und fünf aufeinanderfolgende Messungen. Fehlende, springende und außerhalb des Bereichs liegende Werte werden ausgeblendet.
3. Im Modus **Zum Ziel** hältst du mit **Wert halten** den aktuellen Wert fest. **Weiter** misst erneut. **Zurück** beendet die Kameraansicht.
4. Wähle **Zwei Punkte** und bestätige den Start mit **A setzen**. Visiere dann B an. Die App zeigt die direkte Entfernung von A zum aktuellen Ziel. **B setzen** fixiert das Ergebnis. **Neu** verwirft den Startpunkt, **Neu messen** beginnt eine neue Strecke. Beide Ziele sollten beim jeweiligen Setzen 0,5 bis 5 m von der Kamera entfernt sein.

Der Modus **Zwei Punkte** nutzt einen gemeinsamen AR-Anker und die Kameraposition im Raum. Bei unsicherer Orientierung pausiert die Live-Anzeige. Die fertige Länge bleibt sichtbar, auch wenn die Punkte aus dem Bild wandern.


Der Wert kann auch bei stabiler Anzeige falsch sein, insbesondere bei Glas, Spiegeln oder Flächen ohne Struktur. Vor dem Einsatz mit bekannten Abständen prüfen. Die Kameramessung speichert keine Fotos. Hinweise zu [ARCore und Datenschutz](https://developers.google.com/ar/develop/privacy-requirements) und [unterstützten Geräten](https://developers.google.com/ar/devices).

## Bedienung

1. Tippe auf **Standort ermitteln** und erlaube den Standortzugriff. Für eine möglichst genaue Adresse wähle den genauen Standort. Während der Suche pulsiert ein Punkt auf der Karte und im Button dreht sich ein Ladekreis. Sobald die Position vorliegt, zoomt die Karte zum Marker. Bei aktivierter Bewegungsreduktion wechselt die Ansicht direkt.
2. Lies Straße, Hausnummer, PLZ, Ort, Bezirk und Bundesland unter der Karte ab. In Wien erscheint zusätzlich der Gemeindebezirk.
3. Mit **Aktualisieren** setzt du den Marker auf deinen aktuellen Standort.

## Werkzeuge und Ortsdetails

Das Menü oben rechts öffnet die Werkzeuge. Nach der Standortabfrage oder dem Antippen der Karte erscheint außerdem **Details** im Infofeld.

Das Kompasssymbol auf der Karte öffnet eine eigene Kompassrose. Die feste Spitze oben zeigt in Blickrichtung. Gradzahl und Himmelsrichtung folgen der Drehung des Geräts. Halte das Handy flach. Die Kartenansicht und eine laufende Messung bleiben erhalten.

Die Karte dreht sich nicht mit dem Handy. Mit zwei Fingern lässt sie sich frei drehen, die Kompassnadel zeigt dann, wo Norden ist. Ein Tipp auf den Kompass richtet die Karte wieder nach Norden aus, ein weiterer Tipp öffnet die Kompassrose. In der Navigation schaltet der Knopf **Route** zwischen Route oben und Norden oben um.

| Funktion | Bedienung |
| --- | --- |
| Adresse | Die Ortsdetails zeigen oben Straße, Hausnummer, PLZ und Ort, soweit der Android-Adressdienst sie liefert. **Kopieren** übernimmt die Adresse in die Zwischenablage. |
| Grenzabstand | **Details** zeigt je direkt angrenzendem Bezirk die geschätzte kürzeste Luftlinie zur gemeinsamen Grenze in Metern, aufsteigend sortiert. In Wien zählt die Gemeindebezirksgrenze. |
| Grenze auf der Karte | Tippe in den Ortsdetails einen Nachbarbezirk an. Die gestrichelte Luftlinie führt zum nächsten Punkt der gemeinsamen Grenze. **Bezirke** öffnet die Auswahl erneut, **Fertig** schließt die Ansicht. Im Live-Modus wird die Entfernung bei neuen Positionen aktualisiert. Beim Bezirkswechsel endet die Anzeige. |
| Bundeslandgrenzen | Die dickeren violetten Linien lassen sich im Menü unabhängig von den Bezirkslinien umschalten. |
| Strecke messen | Tippe nacheinander Punkte an. Gestrichelte Linien zeigen die Teilstrecken, unten steht die Gesamtlänge. **Details / PDF** listet alle Abschnitte in der gesetzten Reihenfolge auf. |
| Fläche messen | Setze die Eckpunkte der Reihe nach am Rand entlang. Ab drei Punkten schließt sich die Fläche automatisch. Jeder weitere Punkt aktualisiert Fläche und Umfang. Die letzte Teilstrecke führt zum Start zurück. Kreuzende Kanten lösen einen Hinweis aus. |
| Kennzahlen | **Details** nennt Gemeinde, Bezirk, Kennzahlen und Kfz-Kürzel. Lokale Daten sind vereinfacht. Gemeinden haben den Stand 1.1.2026, Bezirksgrenzen den Stand 2021, Katastralgemeinden und Flächen den BEV-Stand 1.10.2026. |
| Koordinaten | Dezimalgrad, Grad/Minuten/Sekunden und UTM nach WGS 84 lassen sich einzeln kopieren. |
| Sonne und Wetter | Auf- und Untergang werden lokal für den aktuellen Tag in der Zeitzone des Handys berechnet. Beim Öffnen der Ortsdetails werden die Koordinaten auf drei Dezimalstellen gerundet und automatisch an Open-Meteo gesendet. Bei einem Fehler kannst du die Abfrage im Wetterabschnitt wiederholen. |
| Kataster | Beim Öffnen der Ortsdetails für einen österreichischen Bezirk lädt die App automatisch die zugehörige BEV-Kachel. Bei einem Fehler kannst du die Abfrage im Katasterabschnitt wiederholen. Grundstück, Katastralgemeinde und die amtliche Gemeindekennzahl dienen zur Orientierung. GPS-Abweichungen können zum Nachbargrundstück führen. |
| QR und Foto | Der QR-Code enthält einen OpenStreetMap-Link. Beim Standortfoto wird der ausgewählte Punkt vor der Aufnahme festgehalten. Android 10 und neuer speichern das Bild nach Möglichkeit unter Pictures/MyLocation. Alternativ über die Teilen-Auswahl sichern. |
| Widget | Startbildschirm lange drücken, **Widgets → MyLocation** wählen. Das Widget zeigt den letzten am Gerät gemessenen Bezirk mit Zeitpunkt. Antippen öffnet die App zur Aktualisierung. Manuell gesetzte Kartenpunkte ändern es nicht. |
| Anzeige | Dunkler Modus, Blickrichtung und Wachhalten im Live-Modus sind im Menü einstellbar. Der Kompass nutzt den Rotationssensor. Das Handy möglichst flach halten. Luftdruck ist der lokale Sensorwert in hPa. |

## Tour und GPX

**Werkzeuge → Tour & Export** öffnet den Tour-Bildschirm mit Schalter **Automatisch**, Start, Pause und Beenden, Timeline, Höhenprofil und Tour-Archiv (siehe oben). Der Live-Modus zeichnet seit 1.46 keine eigene Tour mehr auf. **Satellitenradar & GPS-Daten** zeigt die gemeldeten Winkel am Himmel. Norden ist oben und der Zenit in der Mitte.

Nur GPS-Messungen mit höchstens 50 m Ungenauigkeit werden übernommen. Die Strecke wird aus Positionsänderungen ermittelt, G-Kräfte in der Timeline aus GPS-Tempo und Kursänderung, unabhängig davon, wie das Handy liegt. Die Werte sind Näherungen. Höhen können je nach Gerät unterschiedliche Bezugssysteme verwenden.

Gespeicherte Touren liegen im App-Speicher und lassen sich als GPX exportieren. **GPX laden** zeigt Tracks und Routen orange auf der Karte. Importgrenzen sind 5 MB und 50.000 Punkte, für reine Wegpunktdateien 2.000 Punkte.

**Präzise messen** – Verschiebe die Karte unter dem Fadenkreuz und tippe auf **+ Mitte**. Der gebogene Pfeil nimmt den letzten Punkt zurück. **Fertig** beendet und löscht die Messung. Bei engen Abständen hilft Hineinzoomen. Alle Längen stehen auch unter **Details / PDF**. Die Werte beruhen auf einem Kugelmodell der Erde ohne Geländehöhen und sind Näherungen.

## Live-Modus

Tippe oben auf **Live starten** und erlaube den genauen Standort. Die App fordert ungefähr einmal pro Sekunde eine Position an. Das tatsächliche Intervall hängt vom Gerät und Empfang ab. Die Leiste zeigt Tempo, Höhe und horizontale Genauigkeit auch im Vollbild. Verschiebe die Karte, um die automatische Zentrierung auszusetzen. **Wieder folgen** stellt sie wieder her. Für die manuelle Punktwahl beende den Modus mit **Stopp**.

Tippe auf **GPS-Details**, um die Messwerte zu öffnen.

- Koordinaten, Messzeit, Alter der Messung, Quelle, simulierte Position und Zeitunsicherheit
- Höhe über dem WGS-84-Ellipsoid und über dem Meeresspiegel, horizontale und vertikale Genauigkeit
- Geschwindigkeit in km/h und m/s sowie Bewegungskurs mit Genauigkeiten. Der Kurs beschreibt die Bewegung und kann im Stand fehlen.
- Zeit bis zur ersten GPS-Position, genutzte und sichtbare Satelliten, System, Kennung, Signalstärke, Höhenwinkel, Azimut, Trägerfrequenz, Basisband, Almanach und Ephemeriden
- Aus NMEA-Nachrichten gegebenenfalls Fix-Typ, Geoidabstand und Satellitengeometrie (PDOP, HDOP, VDOP)

Die Positionsquelle steht in den GPS-Details. Eine frische GPS-Position hat zehn Sekunden lang Vorrang vor kombinierten und Netzwerkpositionen. Satellitendaten und Standortmessungen treffen unabhängig voneinander ein. Bei fehlenden Werten ergänzt die App Meereshöhe, Geoidabstand, Tempo und Kurs aus gültigen NMEA-Nachrichten für bis zu fünf Sekunden. Aus Meereshöhe und Geoidabstand kann sie die WGS-84-Höhe berechnen.

Die Leiste bevorzugt die Meereshöhe, sonst die WGS-84-Höhe. Ein Strich steht für fehlende Daten. Bei einer mehr als zehn Sekunden alten Position erscheint ein Hinweis. Satellitendaten erfordern Geräteunterstützung und guten Empfang. Android kann auch eine kombinierte Position oder eine Netzwerkposition liefern.

Bezirk und Bundesland werden mit jeder Position lokal ermittelt. Die Adressabfrage erfolgt bei Bewegung in größeren Abständen, damit der Adressdienst nicht bei jeder Messung aufgerufen wird. Die Adresse kann daher zeitweise fehlen. **Teilen** übergibt eine Momentaufnahme. Der Live-Modus läuft seit 1.30 im Hintergrund weiter, auch bei gesperrtem Bildschirm. Eine Benachrichtigung zeigt Strecke, Zeit, Tempo und Bezirk und kann ihn beenden.

## Kopieren und Teilen

Das Kopiersymbol neben der Adresse übernimmt Straße, Hausnummer, PLZ und Ort. Das Symbol neben den Koordinaten kopiert nur Breiten- und Längengrad. Ein Häkchen bestätigt das Kopieren. Wenn genug Platz ist, wechselt die Beschriftung kurz von „Kopieren“ zu „Kopiert“.

**Teilen** öffnet die Android-App-Auswahl für den angezeigten Marker. Der Text enthält Adresse, Bezirk, Bundesland, Koordinaten und einen OpenStreetMap-Link. Bei einer manuellen Auswahl teilst du diesen Kartenpunkt. Wenn die Adresssuche kein Ergebnis liefert, bleiben Bezirk, Bundesland und Koordinaten soweit verfügbar sowie der Kartenlink im Text.

## Vollbildkarte

Ziehe den Griff am oberen Rand des Infofelds nach unten. Die Karte füllt dann den Bildschirm. Ziehe den Griff unten wieder nach oben oder tippe ihn an. Marker, Zoom und Bezirkseinstellungen bleiben beim Umschalten erhalten.

## Bezirke auf der Karte

Unter **Werkzeuge → Anzeige** lassen sich **Bezirksgrenzen** und **Bezirksfarben** getrennt ein- und ausschalten. Beide sind beim ersten Start aktiv. Die App merkt sich die Auswahl auf dem Gerät. In Wien zeigt die Karte alle 23 Gemeindebezirke. Die Flächen sind halbtransparent und benachbarte Bezirke haben unterschiedliche Farben.

Ab Zoomstufe 13 zeigt die Karte an gemeinsamen Bezirksgrenzen auf jeder Seite den zugehörigen Namen. In Wien erscheinen Nummer und Name des Gemeindebezirks. Wenn beide Namen zu wenig Platz haben, hilft weiteres Hineinzoomen oder Verschieben der Karte. Der Schalter **Bezirksgrenzen** blendet die Beschriftung mit den Linien aus.

Bei Änderungen der Bezirksdaten erzeugt `python3 scripts/colors.py` die Farbzuordnung neu.

## Genauigkeit und Datenschutz

Die App fragt den Standort auf Wunsch einmalig oder im Live-Modus fortlaufend ab. Im automatischen Tour-Modus nutzt sie im Hintergrund Funknetz-Ortung, Bewegungs- und Schrittsensor und schaltet GPS erst bei Bewegung zu. Touren bleiben nur auf dem Gerät gespeichert, bis du sie löschst. Ein eingerichtetes Widget speichert den letzten Bezirk samt Messzeit. Fotos, GPX-Dateien und QR-Codes enthalten Standortdaten. Temporäre Bilddateien im App-Cache werden bei einem App-Start nach 24 Stunden entfernt. Der Kreis um den Marker zeigt die geschätzte Genauigkeit. Die Bezirksberechnung läuft lokal mit vereinfachten Grenzen von 2021. An Bezirksgrenzen und nach Gebietsänderungen kann das Ergebnis abweichen.

Die Karte benötigt Internet. Je nach Ansicht erhält OpenStreetMap, NASA GIBS oder basemap.at den Kartenausschnitt und die IP-Adresse. Der Android-Geocoder kann die Koordinaten online verarbeiten. Je nach Gerät und Empfang kann eine Adresse fehlen oder zum nächstgelegenen Gebäude gehören.

## Android-Build

Das Projekt verwendet Java, eine lokale WebView und Leaflet. Mindestversion ist Android 8 (API 26), Ziel ist API 34. Zum Bauen brauchst du JDK 17, Android SDK 35 und Gradle 8.9. GitHub Actions baut bei jedem Push auf einen `claude/`-Zweig eine unsignierte APK. Öffne das Projekt in Android Studio oder führe im Projektordner folgenden Befehl aus.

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

## Daten und Bibliotheken

Die gebündelten Dateien sind im Repository enthalten. Für die App ist kein npm-Schritt nötig. Zum Neubauen des JS-Pakets im Ordner `scripts/geo` die Befehle `npm install` und `npm run build` ausführen. `scripts/geo/data.py` beschreibt die Erzeugung der lokalen Tabellen. Die Zuordnung der Kennzeichen bezieht sich auf den enthaltenen Bezirksstand. Bei einem Datenwechsel die Zuordnung vor der Freigabe prüfen.

## Quellen

- Land Salzburg (SAGIS), Land Steiermark (GIS-Steiermark, CC BY 4.0) und Land Vorarlberg (VoGIS) für historische Orthofotos.
- [Stadt Wien – data.wien.gv.at](https://www.wien.gv.at/stadtplanung/geodatenviewer-produktinformation) für historische Luftbilder und [NASA GIBS](https://www.earthdata.nasa.gov/) für Landsat WELD.
- [Höhenservice geoland.at / voibos](https://cdn.basemap.at/voibos_handbuch_user.pdf) für interpolierte Geländehöhen.

- [basemap.at](https://basemap.at/) für österreichische Luftbilder, Straßen, Relief und Beschriftung, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- [NASA GIBS](https://www.earthdata.nasa.gov/) für Blue Marble Next Generation.
- [Google ARCore Depth](https://developers.google.com/ar/develop/java/depth/developer-guide) für die optionale Messung.

- [BEV – Katasterservice](https://www.bev.gv.at/Services/Geoinformationsdienste/Services/Katasterservice.html) für Grundstücke und Katastralgemeinden. Beim Öffnen der Ortsdetails in Österreich geht die Kachelnummer an das BEV.
- [Open-Meteo](https://open-meteo.com/) für Wetterdaten, CC BY 4.0. Beim Abruf werden auf drei Dezimalstellen gerundete Koordinaten übertragen.
- [Kfz-Kürzel in Österreich](https://www.oesterreich.gv.at/de/themen/mobilitaet/kfz/5/1.html).
- [Bibliothekslizenzen](src/main/assets/NOTICE.txt) für die lokal eingebundenen Komponenten.


- Bezirksgrenzen © Statistik Austria und [Flooh Perlot](https://github.com/ginseng666/GeoJSON-TopoJSON-Austria), 2021, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Die App verwendet gerundete Koordinaten, angepasste Namen und einzelne Wiener Bezirke.
- Kartendaten © [OpenStreetMap-Mitwirkende](https://www.openstreetmap.org/copyright).
- Routing: [OSRM](https://project-osrm.org/) auf den Servern der [FOSSGIS](https://routing.openstreetmap.de/), Daten © OpenStreetMap-Mitwirkende.
- Flächenwidmung über die Geodienste der Bundesländer, Hochwasser über [INSPIRE / BML](https://inspire.lfrz.gv.at/), Versteigerungen aus der [Ediktsdatei](https://edikte.justiz.gv.at/), Baugrundpreise und Einwohner von [Statistik Austria](https://www.statistik.at/), Verwaltungsgrenzen vom [BEV](https://www.bev.gv.at/).
- Gelände für 3D-Replay und Route: [Mapzen Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) auf AWS.
- [Leaflet](https://leafletjs.com/) mit [Lizenzhinweisen](src/main/assets/LICENSE.txt).
