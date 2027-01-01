# NXT V3 – Wissenschaftliche Validierung

**Modellabhängige Ortsdatenprüfung:** M01 und M03 ohne M07/M08 verwenden dieselbe freigegebene B3-Modellpopulation, aber keine V1-Ortsmatrix. Die Vollständigkeitsprüfung des Forschungsstands und die Admin-Berechtigung bleiben verpflichtend. M02, M04–M06 und M07/M08 erfordern die jeweilige Jaccard-Matrix. Fehlt diese, werden betroffene Varianten als „Nicht verfügbar“ dokumentiert; andere Modelle können weiterlaufen. Es werden keine Ortswerte durch Nullen ersetzt. Für bereits exportierte M01/M03-Checkpoints mit vollständiger Ortsmatrix bleibt die frühere Eingabe bei entsprechendem Hash prüfbar.


**Status:** Implementierung auf Entwicklungsbranch. Nicht wissenschaftlich oder produktiv freigegeben.
Versionsstand: NXT-B3-1.6.2 / NXT-VALIDATION-1.0.0 / NXT-ERGM-DIAGNOSTICS-1.0.0.

## Bedienung
1. Als berechtigtes Administratorkonto in V3 → Statistical Models → Wissenschaftliche Validierung öffnen.
2. M05 (oder das gewählte Einzelmodell), M05/M06 oder alle M01–M06 auswählen; M07/M08 sind optional, standardmäßig eingeschlossen. Die Teilprüfung ist ausdrücklich verkürzt.
3. Prüfplan anzeigen oder Vollprüfung starten. Die feste Folge beginnt mit der Referenz, dann Seed-/Warmstart- und Sensitivitätsvarianten. Vor jedem Versuch und nach jeder Antwort wird Berechtigung und Datenstand erneut geprüft. Bei einem Konflikt endet die Serie; Ergebnisse verschiedener Datenstände werden nicht gemischt.
4. Eine Variante gleichzeitig. Das Zeitlimit von 10 Minuten je ERGM-Versuch ist keine Prognose. Pause wartet auf den laufenden Versuch; Abbrechen beendet die isolierte R-Sitzung. Fehler/Timeout/Teilresultate können bewusst wiederholt werden. Identische Daten/Formel/Seed/Startprofile werden verknüpft statt erneut geschätzt.
5. Checkpoint JSON auch während der Serie speichern. Nach erneutem Einloggen lässt sich der Checkpoint nur mit exakt passendem Datensatz, Manifest und Generator laden. Fortsetzen verarbeitet offene, Wiederholen auch fehlgeschlagene oder unvollständige Versuche. Eine neue Prüfplanung ersetzt den bisherigen Validierungszustand; Standardläufe bleiben unverändert.
6. Excel enthält Referenzen, alle Varianten/Status, Koeffizienten mit Wald-KI, OR, Differenzen zur Referenz, Diagnostik, GOF, volle Kovarianz, MCMC/ACF-Verlauf, Kontraste, M07/M08 und Laufprotokoll. JSON enthält auch die vollständigen verfügbaren GOF-Simulationsstatistiken. Importierte Resultate sind nicht attestiert; sie bleiben als Import gekennzeichnet.

## Wissenschaftliche Definitionen
- Referenz: B1-ODER, ungerundetes B3-Mittel ≥3, 0 bei keiner Nennung, NA bei einer genannten Beziehung ohne B3. UND als alternative gegenseitige Nennung; ungemessene Häufigkeit bleibt auch dort NA. Minimum/Maximum verwenden eine vorhandene gültige Einzelangabe. Explizite Extremvarianten ergänzen NA als 0 bzw. 1.
- Jaccard B lässt angenommene C6/C7-Etagen unbekannt und behält unabhängig belegte Orte. Team-Etagenmodell ist davon verschieden. Nicht definierte oder fehlende Felder blockieren nur die entsprechende Variante. Gleiches Büro und Gebäude 16/17 geprüft aus der geschützten Paar-/Personenprojektion. Interaktionen JF und JB werden stets neu berechnet.
- Maximal 105 ERGM-Varianten insgesamt (8/10/20/21/23/23), keine Kreuzkombination. Die vier strukturellen Modelle haben drei Seeds und einen alternativen Struktur-Warmstart +0,1. Sechs Decay-Varianten behalten beide Strukturterme. Kein Modell wird anhand von p-Werten ausgesucht.
- Dyadischer Rang und Variation werden vorab geprüft; erfolgreicher Rechenlauf bedeutet keine nachgewiesene Identifizierbarkeit oder Konvergenz. ESS, SD, Verlauf, ACF und ggf. sample.obs müssen fachlich beurteilt werden.
- GOF nutzt dieselben 100 simulierten Netzwerke, projiziert auf dieselbe variantenbezogene Beobachtungsmaske. Die 2,5-/97,5%-Quantile sind Simulationsbereiche. Isolate und Pfade beziehen sich auf die projizierte Struktur; fehlende Dyaden wurden nicht als beobachtete Nullwerte geschätzt. Nahezu leere/volle Vollnetzsimulationen (≤2%/≥98%) separat gekennzeichnet.
- Subjekt der Kontraste sind alle zulässigen Dyaden mit J≤0,90, in M06 zusätzlich getrennt F=0/1; fehlende übrige Kanten in zwei Extrem-Szenarien. Für die fokale Kante werden exakte Änderungsstatistiken berechnet, andere Kanten bleiben bedingt konstant. Der Gradient der mittleren Differenz nutzt die gesamte benannte vcov-Matrix. Wald-Intervalle sind approximativ, keine marginalen oder kausalen Effekte. M07 liefert Ränge/t und explorative Residualpermutationen, kein inferenzielles p. M08 bleibt deskriptiv; „Beides“ zählt in beiden Sammelgruppen; kleine Gruppenmittel sind unterdrückt.
- Ein Fit und seine Diagnostik laufen im selben R-Aufruf. Bei einem harten Timeout während der Diagnostik kann der Fit nicht separat gerettet werden; stattdessen wird genau diese Variante als Timeout protokolliert. Die übrigen abgeschlossenen Jobs bleiben erhalten.

## Privater nativer R-Fallback
Direkt in V3 "R-Stapel privat" herunterladen oder "R-Eingabe JSON privat" herunterladen und im privaten Verzeichnis mit dem Repository-CLI arbeiten:
```sh
node analysis/ergm-validate.cjs /private/input.json /private/NXT_Validation_Batch.R
cd /private
Rscript NXT_Validation_Batch.R
```
Erfordert R mit ergm, network, coda und jsonlite. Optionales drittes CLI-Argument: konkrete Job-ID. CLI baut und validiert das Manifest erneut; es führt keinen importierten R-Text aus. Native R führt nur ERGM-Jobs aus; M07/M08 können browserseitig ergänzt werden. Native R hat keinen automatischen Browser-Timeout. Die Datei NXT_Validation_Checkpoint.json wird nach jedem Versuch aktualisiert; bei Abbruch bleibt der letzte abgeschlossene Job erhalten. Native Versionen werden beim Import transparent angezeigt. Bitte R- und Paketversionen festhalten. Keine Übernahme eines fremden Datensatzes über Import.

## Schutz und Veröffentlichungsgrenzen
Keine Supabase-Schreiboperation, keine automatische Speicherung im Browser, keine Personencodes in R-Skripten oder Checkpoints. Die numerische R-Eingabe kann dennoch vertrauliche Beziehungen enthalten. Sämtliche Exporte in private Forschungsablage; nicht in GitHub, E-Mail oder öffentliche Ordner. GitHub-Tests nutzen ausschließlich synthetische Fixtures.

## Test- und Freigabe-Gates
- Node: tests/ergm-validation.cjs (36/630/622/8/159; alle 105 Varianten, Matrixregeln, R-Code-Allowlist, Rang, Retry, Timeout, Pause, Autorisierung, Checkpoint, Excel).
- Browser: tests/analytics-v2-browser.cjs mit NXT_ANALYTICS_VERSION=3 und bestehende V2-Regression, simuliertes R. Tastatur und mobiler Viewport eingeschlossen.
- Native R: tests/ergm-validation-native.cjs → Rscript; unabhängige statnet-summary-Verification der Änderungsstatistiken, Referenzgleichheit, Kovarianz, GOF-Vollständigkeit und unabhängige M02-Delta-Methode.
- Echtes WebR: tests/ergm-validation-webr.cjs mit synthetischen 36 Knoten und 8 unbekannten Dyaden, isolierter Frame.
- Nach bestandenen technischen Gates: reale Eingabefelder und Laufzeit nur intern autorisiert prüfen; alle Modellwarnungen/Diagnostiken wissenschaftlich bewerten. Kein automatischer Merge oder Rollout. Eine statistische Rechenbarkeit aller Varianten ist nicht garantiert; nicht identifizierbare Varianten sind ein wissenschaftliches Ergebnis, keine versteckten Ersatzmodelle.
