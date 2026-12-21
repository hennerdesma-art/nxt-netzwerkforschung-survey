# NXT | Jaccard A und WebR · 1.2.0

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

Die Modellreihe behält die ursprünglichen Formeln und festen Decays (GWDegree 3, GWESP 1,5). Für Strukturmodelle startet die MCMLE-Schätzung jetzt aus der exakten Schätzung des dyadenunabhängigen Kontrollmodells mit initialen Strukturkoeffizienten 0. Die Schrittweitenmarge wurde konservativer gewählt (0,15); beide R-LP-Solver sind explizit auf lpSolveAPI gesetzt. Vor der Berechnung werden Rang und Konditionszahl des dyadischen Designs geprüft. Kein reduziertes Modell und keine MPLE werden automatisch als Ersatz für ein fehlgeschlagenes Vollmodell ausgegeben.

Die getrennte **Stufenprüfung** in M03–M06 verwendet die folgenden vorab festgelegten Formeln, jeweils mit demselben Kontrollvariablensatz:

| Stufe | GWDegree | GWESP |
|---|---:|---:|
| Kontrollen | – | – |
| Grad niedrig | 0,5 | – |
| Grad mittel | 1,5 | – |
| Gemeinsame Partner niedrig | – | 0,25 |
| Gemeinsame Partner mittel | – | 0,75 |
| Beide niedrig | 0,5 | 0,25 |
| Beide mittel | 1,5 | 0,75 |
| Referenz | 3 | 1,5 |

Die drei kombinierten Modelle werden mit den Seeds 20261219 und 20261221 wiederholt. Protokoll und Stufentabelle sind separat von den normalen Modellschätzungen. Ein Fehler stoppt den betroffenen Lauf, nicht die gesamte Reihe, sofern der R-Runtime- und Datenzugriff weiter funktioniert. Es werden keine Hypothesen automatisch beurteilt und keine Formeln anhand von p-Werten gewählt. Erst nach fachlicher Prüfung kann eine alternative Formel in die Bibliothek übernommen werden. Beobachtete und simulierte Kanten, Gradstreuung und Dreiecke, effektive Stichprobe, Streuung und Spannweite der MCMC-Statistiken, Warnungen und Designrang werden ausgegeben; die Prüfung auf Degenerierung, Kettenverlauf, Robustheit über Seeds sowie weitere GOF-Verteilungen bleiben wissenschaftliche Freigabekriterien. Die räumliche Überschneidung misst keine zeitgleichen Begegnungen.

**Freigabe:** Die neue Version benötigt erfolgreiche technische und native R-Tests mit synthetischen Eingaben sowie einen gesonderten R-Lauf mit der vollständigen, autorisierten Forschungsstichprobe. Keine Forschungsdaten in CI oder dem Repository ablegen. Ein erfolgreiches synthetisches Modell ist keine Bestätigung der realen Schätzbarkeit. Die R-Code- und JSON-Downloads bleiben vertraulich. H02 behält die Erwartung eines stärkeren Zusammenhangs bei unterschiedlichen Fachrichtungen ohne vorausgesetzten positiven Haupteffekt; der Interaktionsterm misst den Unterschied auf der Log-Odds-Skala. Eine Aussage über absolute Effektstärken oder Wahrscheinlichkeitsdifferenzen benötigt eine explizite Kontrastdefinition.

## Datenschutz und Betrieb

Der Zugriff auf die korrigierte V1-Ortsmatrix erfordert ein aktives Administratorkonto. Die Abfrage für Jaccard lässt Raumnummern aus. Der lokale WebR-Prozess in einem isolierten Frame erhält ausschließlich numerische Matrizen ohne IDs. Die Formel wird aus zulässigen Termen neu aufgebaut. Es gibt keine automatische Übermittlung von Analysedaten an einen R-Server. Netzwerke bleiben potenziell reidentifizierbar. R-Downloads enthalten die Eingabematrizen und gehören ausschließlich in die geschützte Forschungsablage. Protokolle müssen aktiv heruntergeladen werden.

Keine neuen Datenbankobjekte. V2 und die bisherigen Modelle bleiben unverändert. Die visuelle Grundlage steht in design-system/network-analytics-v3/MASTER.md und css/styles.css.

## Tests

- node tests/ergm-smoke.cjs
- node tests/binary-location-matrix-smoke.cjs
- NXT_ANALYTICS_VERSION=3 node tests/analytics-v2-browser.cjs

Der native R-Test `node tests/ergm-fit.cjs > synthetic.R && Rscript synthetic.R` verwendet 36 künstliche Personen. Der Browser-Test verwendet synthetische Eingaben und eine simulierte R-Antwort. Er prüft Zugang, Modellwahl, Formeleditor, Fehlerbehandlung, Ergebnisansichten und Downloads. Eine erfolgreiche technische Prüfung ersetzt die separate statistische Beurteilung nicht.

### Lokale Reproduktion (nur geschützte Forschungsablage)

Nach „Daten prüfen“ kann der R-Entwurf mit Matrizen auch ohne erfolgreiche Schätzung heruntergeladen werden. Mit Node und R sowie ergm/network/coda/jsonlite lokal die vollständigen sechs Referenzen und eine Stufenprüfung generieren: `node analysis/ergm-calibrate.cjs <V3-Export.R> <private-batch.R> M05`, dann `Rscript <private-batch.R> <neues-protokoll.json>`. `all` testet zusätzlich alle vier Stufenpläne; das dauert entsprechend länger. Das Hilfsskript akzeptiert nur sechs validierte 36×36-Matrizen aus der exportierten Datei und übernimmt die dortige Datenstandkennung, nicht ausführbaren R-Code. Beide Ausgaben außerhalb des Repositories halten. Der lokale R-Lauf und eine fachliche Prüfung sind Voraussetzung für den produktiven Wechsel der Modellmethodik.
