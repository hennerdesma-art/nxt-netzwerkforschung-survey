# NXT | Jaccard A und WebR · 1.1.0

## Verwendung

In V1 unter Export die Jaccard-Matrix A wählen. CSV liefert die vollständige Matrix. Die Excel-Datei enthält zusätzlich die gemeinsame Modellstichprobe sowie die Anzahl bekannter, gemeinsamer und mindestens einmal genannter Kategorien je Paar. NA steht für eine leere Vereinigungsmenge. Auf der Diagonalen steht bei vorhandenen Nennungen 1.

In V3 unter Statistical Models zuerst „Daten prüfen“ wählen. Modelle einzeln oder nacheinander starten. Der erste Lauf lädt WebR und die R-Pakete. Die Seite während der Ausführung geöffnet lassen. Abbrechen beendet die isolierte Sitzung. Die bisherige Distanzanalyse und der Ergebnisimport bleiben unterhalb der neuen Ansicht erhalten.

## Daten und Modellierung

| Entscheidung | Umsetzung |
|---|---|
| D01–02 | Ungerichtetes B1-Netz mit Oder-Regel. Fehlendes B3 entfernt keine Kante. |
| D03–04 | Binäre V1-Orte inklusive Büro. Je Paar nur beidseitig bekannte Kategorien. J ist die Schnittmenge geteilt durch die Vereinigungsmenge. |
| D05 | Für alle Modelle dieselben Personen mit vollständigen Kontrollvariablen. IDs sortieren und explizit verknüpfen. Fehlende Modellpaare brechen die Schätzung ab. |
| D06–08 | F = Fachunterschied, G = gleiche Mitarbeitergruppe, P = Zahl gemeinsamer Präsenztage, B = gleiches Gebäude. |
| D09–10 | Zweiseitige Wald-Tests bei 5 %, 95-%-Konfidenzintervalle. H01b in M05 ohne gerichtete Erwartung. |
| D11 | Varianten des Ortsmaßes und des Netzwerks bleiben einem gesonderten Robustheitsschritt vorbehalten. H03 liegt außerhalb des binären ERGM. |
| D12 | Seed 20261219, Simulationen 20261220. Das Laufprotokoll hält Formel, Skript, Systemeinstellungen, Paketversionen, UTC-Zeit und SHA-256 der geordneten Modelleingabe fest. |

M01 enthält nur edges, M02 ergänzt J für H01a. M03 bis M06 enthalten edges, gwdegree, gwesp, F, G und P. M03 ergänzt B, M04 ergänzt J, M05 beide Terme. M06 ergänzt zusätzlich das Produkt J × F für H02. Gleiche fachliche Schlüssel gelten als Übereinstimmung. Die bestehende Behandlung von Sonstiges bleibt erhalten.

Die Modellreihe behält die ursprünglichen festen Decays (GWDegree 3, GWESP 1,5). Das längere MCMC-Sampling und der explizite Solver sollen die Schätzung stabilisieren. Vorläufige Testvarianten sind separat wählbar: nur dyadische Kontrollen, zusätzlich GWDegree, zusätzlich GWESP und beide Strukturterme mit alternativen Decays 1,5 / 0,75. Die Testvarianten nutzen MPLE als Initialisierung; die finale Schätzung bleibt MCMLE. Es erfolgt kein automatischer Wechsel zu einer anderen Formel oder zu MPLE bei einem Fehler. Die Anpassungen müssen vor der wissenschaftlichen Freigabe mit den Forschungsdaten überprüft werden. Vollständige R-Fehlerdetails können auch bei vollständig fehlgeschlagenen Läufen exportiert werden. Ergebnisse mit fehlgeschlagener Schätzung oder erkannten Konvergenzfehlern werden verworfen. Die ersten Simulationsvergleiche umfassen Kanten, Streuung der Grade und Dreiecke. Vor der wissenschaftlichen Interpretation separat Kettenverlauf, Durchmischung, Degenerierung, weitere Gütemaße und Sensitivität prüfen. Die räumliche Überschneidung misst keine zeitgleichen Begegnungen.

## Datenschutz und Betrieb

Der Zugriff auf die korrigierte V1-Ortsmatrix erfordert ein aktives Administratorkonto. Die Abfrage für Jaccard lässt Raumnummern aus. Der lokale WebR-Prozess in einem isolierten Frame erhält ausschließlich numerische Matrizen ohne IDs. Die Formel wird aus zulässigen Termen neu aufgebaut. Es gibt keine automatische Übermittlung von Analysedaten an einen R-Server. Netzwerke bleiben potenziell reidentifizierbar. R-Downloads enthalten die Eingabematrizen und gehören ausschließlich in die geschützte Forschungsablage. Protokolle müssen aktiv heruntergeladen werden.

Keine neuen Datenbankobjekte. V2 und die bisherigen Modelle bleiben unverändert. Die visuelle Grundlage steht in design-system/network-analytics-v3/MASTER.md und css/styles.css.

## Tests

- node tests/ergm-smoke.cjs
- node tests/binary-location-matrix-smoke.cjs
- NXT_ANALYTICS_VERSION=3 node tests/analytics-v2-browser.cjs

Der Browser-Test verwendet synthetische Eingaben und eine simulierte R-Antwort. Er prüft Zugang, Modellwahl, Formeleditor, Fehlerbehandlung, Ergebnisansichten und Downloads. Eine erfolgreiche technische Prüfung ersetzt die separate statistische Beurteilung nicht.
