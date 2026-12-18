# Smart #1 / #3 / #5

Elektroautos Smart #1, #3, #5: Batterie, Reichweite und Ladestatus

## Installation

1. Öffne in Gladys **Integrationen** und dann den Store für externe Integrationen.
2. Suche **Smart #1 / #3 / #5** und klicke auf **Installieren**.
3. Warte, bis der Container gestartet ist: Die Integration erscheint in der Liste.

## Konfiguration

Öffne den Tab **Konfiguration** und gib E-Mail und Passwort deines **Hello-Smart**-Kontos (Europa) ein. Speichere und nutze dann **Verbindung testen**: Die Integration listet die Fahrzeuge des Kontos auf.

- **Aktualisierungsintervall**: wie oft ein Fahrzeug gelesen wird (mindestens 5 Minuten, die Smart-Cloud begrenzt häufige Anfragen).
- **Schwelle für niedrigen Akku**: Ladestand (%), unter dem der Auslöser _Akku niedrig_ ausgelöst wird.

Die Zugangsdaten gehen nur an die Smart-Cloud und werden nie in die Logs geschrieben.

## Verwendung

Starte eine Gerätesuche: Jedes Fahrzeug des Kontos erscheint als Gerät (identifiziert durch seine FIN/VIN) mit **Akkustand**, **Reichweite**, den Zuständen **lädt** und **angesteckt** sowie der **Ladeleistung**. Die Werte stammen aus der Smart-Cloud: Das Auto wird nicht direkt erreicht, die Integration braucht also Internet. Sie lassen sich in Dashboards, Szenen und Verlaufsdiagrammen nutzen.

### Szenen und Dashboards

**Auslöser**: _Laden gestartet_, _Laden beendet_ und _Akku niedrig_, mit den Variablen Fahrzeugname, Akkustand und Reichweite.

**Aktion**: _Fahrzeug aktualisieren_ liest das Auto jetzt und liefert Akkustand, Reichweite und Ladestatus.

**Widget**: _Fahrzeugstatus_ zeigt Akku, Reichweite und Ladestatus des in den Einstellungen gewählten Fahrzeugs, mit einer Aktualisieren-Taste.

## Grenzen

Diese erste Version ist nur lesend: Sie sendet keine Befehle an das Auto (Klimatisierung, Verriegelung, Ladestart). Sie nutzt die inoffizielle Cloud-API von Smart, die auch die Home-Assistant-Integration [SmartHashtag](https://github.com/DasBasti/SmartHashtag) verwendet und die sich ohne Vorwarnung ändern kann. Ein falsches Passwort wird nicht automatisch erneut versucht, damit dein Konto nicht gesperrt wird.

## Hilfe

Eine Frage oder ein Problem? Frage im [Gladys-Community-Forum](https://community.gladysassistant.com) oder eröffne ein Issue im [GitHub-Repository](https://github.com/gboulvin/gladys-smart-1-3-5/issues).
