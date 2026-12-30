# NXT – räumliche Operationalisierung (1.6.0)

## Analysegrundlage

- Untersuchungseinheit ist die teilnehmende Person. Für Beziehungsauswertungen werden ungeordnete Personenpaare verwendet. Die OR-Regel und die Schwelle B3-Mittel ≥ 3 für regelmäßigen fachlichen Austausch bleiben bestehen. Nominierte Beziehungen ohne Häufigkeitsangabe werden als unbekannt behandelt.
- Jaccard A verwendet die binäre Personen-Orte-Matrix mit Büro (C1), Infrastrukturstandorten (C2), Ankunftsorten (C5), NXT-Räumen (C6) und weiteren Campusorten (C7). Mehrere Nennungen derselben Gebäudeetage zählen einmal. Gesprächsorte aus C8 bleiben eine eigenständige Erhebung.
- Räumliche Überschneidung bedeutet gemeinsam genutzte Orte. Eine gleichzeitige Anwesenheit oder ein Kausalzusammenhang kann daraus nicht abgeleitet werden.

## Zuordnungsregeln

| Angabe | Analytische Behandlung |
| --- | --- |
| Fakultätsraum/Stufenhörsaal, Dekanat, Sekretariat Gebäude 16 | OG1 |
| Seminarraum Gebäude 21 | OG1 |
| Shopfloor Gebäude 21 | EG |
| Eindeutige Raumangaben | Zugeordnete Gebäudeetage |
| Gebäudenennung C6 ohne Etagenangabe, Gebäude 16/21 | EG und OG1 (Annahme) |
| Gebäudenennung C6 ohne Etagenangabe, Gebäude 5 | UG (vorhandener standardisierter Schlüssel) |
| Küche/Sanitär ohne konkrete Etage | Bestehende Hausregel; bei Gebäude 16 zusätzlich eindeutige unabhängig belegte Aufenthaltsetage |
| Gebäude 20, Raum 20-115 | OG1 |
| Gemeindehaus/Gemeindezentrum Hohbuch | Einheitliche Ortskategorie |
| Mehrdeutige oder laut Review irrelevante, nicht zuordenbare Zusatzangaben | Dokumentiert ausgenommen |
| Bloße Gebäudenennungen C7 für 16/17/21 | Ausgenommen; konkrete Standorte bleiben |
| Zu Fuß, Gebäudeumfeld 16 | Kein zusätzlicher Ankunftsort |
| Widerspruch zwischen Code 14 und Bushaltestelle Süd | Code 14 / Ost |
| D, 16 UG, 21 OG2 | Bestehende kanonische Schlüssel D UG1, 16 UG1, 21 OG1 |

Originalinterviews bleiben unverändert. Die additive, mit `security_invoker` definierte Supabase-Ansicht liefert ausschließlich aktiven Administratorkonten die erforderliche Standortprojektion. Die lokale Normalisierung wird gemeinsam in V1 und V3 verwendet. Der Exportsatz enthält einen Quellennachweis, Prüfbedarf sowie die bewusst ausgenommenen Angaben.

## Robustheit und Freigabe

In der Sensitivitätsvariante werden ausschließlich die pauschalen C6-Etagen als unbekannt behandelt. Explizit belegte positive Orte bleiben erhalten. Jaccard wird dann auf den beidseitig bekannten Kategorien bestimmt. Die Excel-Ausgabe enthält auch diese Jaccard-Matrix. Ein einfaches Logit-Modell ohne Strukturterme vergleicht die Varianten; seine Koeffizienten dienen der Sensitivitätsdiagnostik und ersetzen kein ERGM.

Der Versions- und Daten-Fingerabdruck ändert sich. Ältere Modellprotokolle dürfen daher nicht als aktuelle Ergebnisse verwendet werden. M01–M06 sind mit der aktualisierten Datenmatrix und bei Strukturmodellen mit zwei Seeds zu schätzen. Schätzfehler, konstante Ketten, unzureichende effektive Stichprobengröße, unplausible simulierte Netzwerkkennzahlen oder instabile Wiederholungsläufe sind zu dokumentieren. M07 ist wegen festgehaltenen beobachteten Paaren und ungeklärter Austauschbarkeit eine ergänzende Rangdiagnostik, M08 ein explorativer deskriptiver Vergleich. Statistische Aussagen unterliegen einer gesonderten wissenschaftlichen Prüfung.

Keine personenbezogenen Daten oder Modellresultate werden im Repository gespeichert.

## Laufzeit

Je R-Modell stehen einschließlich Laden bis zu zehn Minuten zur Verfügung. Ein Modellzeitlimit beendet nur den betroffenen Lauf, sofern die R-Umgebung bereits geladen war. Die übrigen Modelle der Serie werden weiter geprüft. Die Anzeige bleibt abbrechbar.


## Nachtrag 30.12.2026 (1.6.1)

Gleichstellungs-/Diversity-Stelle: Gebäude 6, UG (Aula), für Jaccard als bestehende eigenständige Kategorie Aula genau einmal je Person. Verwaltung: Gebäude 3, EG. Die Originalinterviews bleiben unverändert. V1-Export, Ortsbelege, Haupt- und konservative Jaccard-Matrix werden aus dieser Zuordnung erzeugt. Frühere Schätzungen müssen mit dem aktualisierten Datenstand neu gerechnet werden.

## Nachtrag 30.12.2026 (1.6.2)

Vollständiger Abgleich von C7 (36 abgeschlossene Interviews; 48 aktive Angaben, darunter 13 Freitextfelder). Die ehemalige Ausschlussregel für reine Gebäudenennungen wird ersetzt. Reine Nennungen von Gebäude 16, 17 und 21 werden als EG und OG1, Gebäude 5 als UG zugeordnet; die Etagen sind Annahmen und als solche im Quellennachweis sichtbar. Bei anderen Gebäuden ohne Etagenregel bleibt das Gebäude erhalten und die Etage offen. In der konservativen Variante sind pauschale C6- und C7-Etagen unbekannt; unabhängige positive Belege bleiben erhalten. Mehrere Angaben zum selben Ort werden in der binären Matrix einmal gezählt. C8 bleibt eine separate Erhebung der Gesprächsorte und fließt nicht in Jaccard A ein. Die Originalinterviews bleiben unverändert. V1 und V3 berechnen den aktualisierten Index aus derselben Ortsmatrix; Jaccard-abhängige Ergebnisse älterer Datenstände sind neu zu berechnen.
