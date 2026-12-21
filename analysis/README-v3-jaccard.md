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

## Version 1.3.0 – Vergleichsrechnung (explorativ)

Im geschützten V3-Modellbereich startet „Analyse starten“ einen lokalen Worker mit sechs Matrizen. Die R-Referenzformeln bleiben erhalten. Die unabhängige Vergleichsrechnung liest keine Editorentwürfe. Keiner der folgenden Werte gibt die strukturellen ERGMs frei.

* AP01: Identischer Personenkreis und B1-OR, symmetrische Matrizen ohne Diagonale, Wertebereiche, Variation und Rang je Teilrechnung prüfen. M01 Konstante, M02 J, M03 F/G/P/B, M04 F/G/P/J, M05 F/G/P/B/J, M06 zusätzlich J×F. Logit über ungeordnete Paare. Modellprüfung anhand 200 unabhängiger Simulationen (Ordnungsstatistiken 5 und 196), Seed 20261222. Keine unabhängigen Standardfehler als Netzwerkinferenz.
* AP02: Tetraden-Logit nach Graham (2017), https://doi.org/10.3982/ECTA12679. Pro Vierergruppe alle drei Vergleiche disjunkter Paarungen mit zwei vorhandenen gegenüber zwei fehlenden Kanten, jede Kombination einmal. Logistische bedingte Likelihood der Differenzen ohne Konstante. Additive Personeneffekte fallen heraus. Paarungen überlappen, die Zahl der Vergleiche ist keine Stichprobengröße. Personen ohne wechselbare Kanten tragen nicht zur Identifikation bei. Keine direkte Transitivitätskontrolle. Nur explorative Punktschätzungen. Newton-Verfahren mit Schrittweitenreduktion, Abbruch bei Rangmangel, Separation oder ausbleibender Konvergenz.
* AP03: Zeitlimit je R-Aufruf einschließlich Paketstart 120 s, Gesamtbudget 360 s je Serie, Beenden des isolierten Frames bei Überschreitung. Vergleichsworker 120 s. Bei manueller Unterbrechung wird der aktuelle Versuch markiert. JSON enthält Formeln für R-Versuche, Startzeit (Unix ms), Dauer, Datenstand, Seed und Status. R-Verlauf soweit verfügbar, Blockmittelwerte der letzten MCMC-Stichprobe, ESS, Streuung, GOF und Seed-Vergleich in der Stufenprüfung. Keine automatische Konvergenzentscheidung.
* AP04: Lineares Freedman–Lane-MRQAP nach Dekker et al. (2007), https://doi.org/10.1007/s11336-007-9016-1. Je Modell nur der Zielterm J/B/J/J/JF. Residuen nach Projektion auf alle übrigen Terme inklusive Konstante simultan nach Personen permutieren, Kontrolle erneut herausprojizieren. Zweiseitiges studentisiertes t, 4999 Ziehungen mit Mulberry32 und Fisher–Yates, Seed 20261221 je Modell, Plus-eins-Korrektur. Keine Adjustierung für mehrere Tests. Bei binärem Y und möglicher fehlender Austauschbarkeit nur ergänzend interpretieren.
* Export .csv (Dezimalkomma) bzw. vollständiges JSON. Die Vergleichsrechnung läuft in js/nxt-analysis.js, das R-Skript enthält nur das gewählte ERGM. Die geschützte Eingabe kann lokal über analysis/ergm-calibrate.cjs (parse) und js/nxt-analysis.js (run) reproduziert werden. Keine Daten ins Repository übernehmen.
* Tests über tests/ergm-fit.cjs inklusive unabhängiger R-Gegenrechnung für synthetische Daten und tests/analytics-v2-browser.cjs. V3-Designvertrag design-system/network-analytics-v3/MASTER.md bleibt gültig.

## NXT-B3-1.4.0 · AP04 · aktueller Analysepfad

Die älteren Abschnitte dokumentieren ausschließlich die Vorgeschichte. V1 und der deskriptive Überblick bleiben B1. Der geschützte Modellbereich nutzt B1-ODER und das ungerundete Mittel der verfügbaren B3-Antworten ab einschließlich Stufe 3. Keine Nennung bei beobachteter B1 ergibt 0. Eine Nennung ohne Häufigkeit ergibt null in JS und symmetrisches NA in R. Der beobachtete Nenner schließt unbekannte Dyaden aus. Dichte, Grad und Dreiecke im Modellbereich beziehen sich auf beobachtete Kanten. Für Simulationen wird dieselbe Maske verwendet. Die Schätzung mit ergm behält die fehlenden Kanten als unbeobachtet. Der Ausfallmechanismus ist fachlich zu beurteilen.

Komplettlauf führt den lokalen Vergleich vor den sechs R-Standards aus. Die R-Einzelläufe verwenden die bearbeitbare Formel. M03–M06 erhalten edgecov(L) für beiderseitige Tätigkeit vor NXT. Rang, fehlende Werte und Konvergenzwarnungen prüfen. Stehen A6-Daten nicht zur Verfügung, ist vor der Schätzung eine Datenprüfung erforderlich. Die früheren B1-Ergebnisse gelten nicht für das neue Ziel. Fehlgeschlagene Läufe sind kein Ergebnis.

M07 verwendet Mittelränge der beobachteten positiven B3-Paarwerte, auch unterhalb 3. Abweichung vom Entwurf: wegen der an B1 gebundenen Beobachtungsmaske keine freie Vertauschung der Zielmatrix. Stattdessen explorative Permutation der Jaccard-Residuen aus der vollständigen Prädiktormatrix unter identischer Zeilen- und Spaltenvertauschung. Projektion auf die Kontrollen auf der festen Zielmenge erneut entfernen. 9999 Ziehungen, Seed 20261221. Nur Diagnosebereich und beobachtetes t, keine p-Wert-Freigabe. M08 gruppiert Jaccard nach B4 unter allen B1-Kanten. Zwei extreme Ausfallzuordnungen, ein Modell ohne Präsenzkontrolle sowie das Team-Etagenmodell sind ergänzende Logit-Vergleiche, keine ERGMs. Fehlende externe Etagen werden als unbekannt behandelt, nicht lokalisierbare Angaben separat gezählt. Etagenregeln D, 16 und 21 siehe js/b3-data.js.

Version und Modellpopulation sind Teil der Prüfsumme. Die Analyse läuft im Browser, Exporte bleiben interne Forschungsdaten. Nur synthetische Testdaten in der Versionsverwaltung. Native Referenztests prüfen auch die maskierte Schätzung und den beobachteten Rangkoeffizienten. Keine automatische wissenschaftliche Freigabe.
