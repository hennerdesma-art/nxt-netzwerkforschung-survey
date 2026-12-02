# NXT | Netzwerkforschung - Interviewplattform

Responsive GitHub Pages website for centrally collecting up to 44 interviews about the
relationship between spatial proximity and professional exchange at NXT, Reutlingen.
The university/NXT logo is provided in `assets/nxt-logo.png`.

## Features

- NXT-themed login and responsive dashboard (desktop / iPad / mobile)
- Person directory, manual creation, Excel/CSV import
- Interview overview with instant case-insensitive name and person-ID search (local filter, no extra database requests)
- Interview steps A (person group), B (directed professional edges), C (locations), D (review)
- C2 rooms: checked = used; unselected = no; repeatable building/floor entries with office-building default and individual override
- C7 campus places: checked = yes, unchecked = no; two 'Sonstiger Ort' rows retain their free-text fields when selected
- Central Postgres database with Supabase Auth and strict RLS membership checks
- Atomic interview save and optimistic-lock version to prevent concurrent overwriting
- Cross-device status sync with realtime listener (if publication enabled) and 30s polling
- Automatic draft save after 12 seconds without edits, plus manual save and completion
- Interview start/completion timestamps and duration in minutes for pilot timing checks
- Excel export with additional normalized `C2_Standorte` sheet for all room/building/floor combinations (legacy C2 columns preserved)
- Gephi-compatible Node/Edge sheet headers (Id, Label, Source, Target)

The interview instrument now matches **Fragebogen_Netzwerkforschung_NXT_final.pdf**
(18 November 2026): A1–A6.1, B1–B7, C1–C13, seven B2 topic combinations,
two optional C7 places, and separate five-level scales for C9–C13.
The existing consent and privacy notice remain part of the app and must be
checked against the project's approved data-protection documents.
Historical V7 answers are retained under their original keys (e.g. old C9_1…C9_5);
new PDF answers use C9…C13 and B7_Wichtigkeit to avoid mixing unlike measures.
The five new people P40–P44 are stored in protected Supabase only;
**no real participant list is committed to this public repository**.

**C12 and C13 (18 November 2026):** Both dropdowns now use `Sehr wenig / Wenig / Neutral / Viel / Sehr viel` (coded 1–5). Existing Supabase responses retain their original labels; the interface and coded Excel export map them by their prior ordinal positions. No historic answers are rewritten.

### C2 room-usage entries

The five C2 room categories use a checkbox (selected = yes, unselected = no). A room type
can have multiple locations using `+ Standort hinzufügen`. Each location records its
building (defaulting to the office building selected in C1, or the existing profile until C1
is answered) and an optional floor/corridor label (UG, EG, OG 1, OG 2, etc.).
Rows are kept in JSONB `C2_<category>_Standorte` in the existing `answers` table.
Older `C2_<category> = "ja"/"nein"` and `C2_<category>_Etage` are read without
losing their values, and the first floor is kept in the legacy field for compatibility.
The Excel codebook contains the new C2 fields, while the extra `C2_Standorte` worksheet
has one row per location. No Supabase schema or existing RLS rules were modified.

## Setup 1: dedicated Supabase project

1. Create an independent Supabase project, preferably in a vetted EU region
   selected by your university's data protection officer.
2. Open `SQL Editor` and run `sql/001_initial_schema.sql` once.
3. In `Authentication > Users`, create an email/password user with a real
   organization-controlled email address. Set **the temporary password agreed separately in the private team conversation**
   as requested. Confirm the email within the Supabase dashboard or follow its
   normal verification flow.
4. Copy the user's real UUID from Supabase Auth and execute:

   ```sql
   insert into public.survey_members (user_id, display_name, role)
   values ('ACTUAL_AUTH_USER_UUID', 'NXT Interview-Team', 'admin');
   ```

5. Configure `js/config.js` with your `SUPABASE_URL`, public
   `SUPABASE_PUBLISHABLE_KEY` (begins `sb_publishable_`), and `AUTH_EMAIL`.
   **NEVER** use a secret key, service_role key, or database password in the site.
6. In Supabase > Database > Publications, add `persons`, `interviews`, and
   `edges` to `supabase_realtime` if you want immediate updates. Otherwise
   the website checks the shared data every 30 seconds.
7. In Authentication, restrict self-registration and configure Auth rate
   limiting as appropriate. Do not enable anonymous sign-in.
8. Validate from two browsers: sign in, create a test person, start an
   interview, record an edge, save, observe sync, export Excel, sign out.
9. Change `the temporary team password (shared separately)` to a strong, unique password through Supabase Auth
   before collecting real data; communicate changes via an approved channel.

A shared login is convenient but does not give strong person-level auditability.
`interviewer_name` records who completed the interview but is self-reported.
For a production study, unique individual Auth accounts with dedicated access
policies are preferred.

## Setup 2: GitHub Pages

1. Add all repository files to the `main` branch.
2. In GitHub repo Settings > Pages, choose **GitHub Actions** as the source.
3. The workflow `.github/workflows/pages.yml` will upload **only**
   `index.html`, `css/`, `js/`, `assets/`, and `.nojekyll` to GitHub Pages.
4. Open the Pages URL ending in `/YOUR-REPO/`. Relative paths support this URL.

The page is publicly fetchable, but all survey content is gated through
Supabase Auth + RLS. Public source code and the publishable key are not secrets.

## Data model

- `survey_members`: allowlisted authentication accounts and roles
- `persons`: registered people / network nodes
- `interviews`: one interview per person, version, status, timestamp, interviewer
- `answers`: JSON interview answers (question_key, answer)
- `edges`: directed source -> target, frequency, topics, exchange form
- `locations`: repeated spatial activity locations per person

The SQL RPC `save_interview_snapshot` saves data in one transaction. If two
interviewers edit the same interview, the second save is rejected instead of
silently overwriting the first. Different interviews can be edited in parallel.

## Security and research-data handling

- GitHub Pages does NOT host any interview results or passwords.
- `the temporary team password (shared separately)` is intentionally NOT coded into the website. It must be set as
  the temporary password of the actual Supabase Auth user.
- SQL enables RLS on all sensitive tables. Anonymous users receive no data rights.
- Membership is allowlisted by auth user ID. Users not in `survey_members`
  cannot retrieve or change research data.
- The export button is hidden/disabled for the `interviewer` UI role.
  NOTE: Active survey members may currently query shared tables via the API.
  Use stricter per-user RLS and assignments if introducing individual accounts.
- Never commit real CSV/XLSX exports, source lists, or credentials to GitHub.
- The app is not a substitute for research ethics/privacy review, university
  approval, documented legal basis, retention periods, and a valid DPA/AVV.
- Avoid third-party fonts, analytics, advertising, or user-tracking scripts.
- Supabase JS 2.119.0 and SheetJS 0.20.3 load from pinned CDNs. For a formal
  production deployment, vendor and integrity-check third-party dependencies.
- Create backups regularly using approved, encrypted storage.

## Known limits / TODO

- Pilot-test the final PDF questionnaire, confirm consent documentation and review existing V7 draft interviews before using them in final analysis.
- Add individual Auth accounts and per-interviewer assignments if requested.
- Add automated retention/deletion policy after research approval.
- Confirm university branding usage and privacy review.
- Multi-visit spatial route frequency and distance matrix can be added after
  the research team finalizes locations and distance measurements.

## Local preview

```sh
python3 -m http.server 8080
```

Open `http://localhost:8080`. Without a Supabase configuration the page shows
an installation guide (it does NOT expose an unprotected demo survey).

## Source of questionnaire content

`Fragen zum Fragenkatalog: 10.11.2026` (feedback notes, supplied by the user):
The final PDF dated 18 November 2026 supersedes V7 for wording and coding.
A1 contains four personnel groups; A2 includes Sonstiges; A6.1 asks since when;
B2 allows F, L, SV and every nonempty combination; B7 is an importance scale;
C9–C13 use distinct rating scales. The export records B2_Inhalt (e.g. F+L+SV)
and separate B2_F/B2_L/B2_SV indicators. The Supabase schema already stores
B2 topics as an array, so no table changes were required. Existing answers,
interviews and network edges were preserved.

## Netzwerkmonitor: interaktive Analysen (November 2026)

Im geschützten Netzwerkbereich gibt es jetzt eine drehbare 3D-Netzwerkansicht
(Canvas mit 3D-Koordinaten und perspektivischer Kamera), einen 2D-Kreismodus
und ein Gebäude-Cluster-Layout. Drag mit Maus oder Touch dreht die 3D-Ansicht,
Mausrad zoomt; Pfeiltasten und +/- sind Alternativen. Klick auf einen Knoten
markiert seine eingehenden und ausgehenden Beziehungen. Die Positionen sind
rechnerische Visualisierungskoordinaten **und keine Gebäudedistanzen**.

Ein Stift-Button öffnet die Darstellungseinstellungen, darunter Knotenanzahl,
Sortierung, Größe, Beschriftung, Gebäudeansicht, B2-Austauschbereich und
Isoliertenfilter. Der Vollbild-Button nutzt die Browser-Fullscreen-API,
mit einem vollflächigen Dialog als Fallback. Alle Einstellungen wirken nur
auf die Darstellung; globale KPI-Kacheln beziehen sich weiterhin auf alle
vorhandenen gerichteten Kanten.

Der Monitor berechnet gerichtete Dichte, gegenseitige Nennung, isolierte
Knoten, schwach verbundene Komponenten, Ein-/Ausgangsgrad, normalisierte
Betweenness (Brandes, gerichtete ungewichtete kürzeste Pfade),
Gebäudeverbindungen und B2-Austauschbereiche. Diese Kennzahlen sind **nur
explorativ**, solange noch Interviews fehlen. Fehlende Nennungen unbefragter
Personen dürfen nicht als Nullkanten interpretiert werden. Unbekannte Gebäude
werden gesondert ausgewiesen, nicht als gleiche Gebäude gezählt.

Technik: `js/network-viz.js` ist ein eigenes, lokal eingebundenes Modul ohne
zusätzlichen externen Grafikdienst. Die Visualisierung wird erst nach der
Supabase-Anmeldung und dem Laden der berechtigten Daten erzeugt.

Regressionstests (synthetische Daten, keine Verbindung zur echten Datenbank):
`python tests/network_analysis_smoke.py` und
`python tests/questionnaire_v7_smoke.py`.

## Netzwerk-Analyse-Studio (11.11.2026)

Der neue Bereich **Netzwerk** ist an typische Social-Network-Analysis-Dashboards angelehnt, bleibt aber auf die NXT-Interviewdaten zugeschnitten:

- **Network Graphs:** Alle Knoten statt einer begrenzten 16-Personen-Vorschau, interaktives 3D/2D-Canvas (Drehen, Zoomen, Antippen), Vollbild, ID-Auswahl und Kategorienauswahl.
- **Graph-Filter:** Labels, gerichtete Pfeile, Mehrfachkanten, Schleifen (für importierte GraphML-Dateien), Isolierte, nur interviewte Personen, Themenbereich, Kategorie nach Gebäude/Mitarbeitergruppe, schwache oder starke Komponenten und Mindestgröße.
- **Darstellung:** 3D-Kraftlayout, 2D-Kraftlayout, Gebäudecluster und Kreis; Streuung, Tiefe, Größe nach In-/Out-/Gesamtgrad oder Betweenness, Multiplikator und Diagrammhöhe.
- **Network Metrics:** Gerichtete Dichte, schwache/starke Komponenten, Erreichbarkeit, In-/Out-Degree, Betweenness und Closeness.
- **Textanalyse:** Häufigkeiten der B2-Austauschbereiche und aggregierte Worthäufigkeiten aus optionalen Kanten-Notizen (mindestens zwei Vorkommen, einfache Stopwortfilterung). Das ersetzt keine wissenschaftliche qualitative Inhaltsanalyse.
- **Assortativität:** gerichtete Mischungsmatrix und Newman-r nach Gebäude oder Mitarbeitergruppe; unbekannte Kategorien werden aus der Berechnung ausgeschlossen.
- **Lokale GraphML-Import-Vorschau** (keine Datenbankschreiboperation), rein synthetische Demodaten, GraphML-Export, interaktive eigenständige HTML-Datei und PNG-Ausgabe. Exporte realer Forschungsdaten sind Administratoren vorbehalten.

**Methodischer Hinweis:** 3D-Layouträume sind keine echten Gebäudekoordinaten. Wegen noch offener Interviews sind Dichte, Reziprozität, Zentralität und Isolierung stets vorläufig und explorativ. Die GraphML-Importvorschau wird im Browser gehalten und nicht mit Supabase synchronisiert.

## Einstellungen – Interview einzeln zurücksetzen

Der neue Navigationsreiter **Einstellungen** bietet Administratoren eine Personenliste mit Suche. Der Reset eines vorhandenen Interviews erfordert:

1. Person auswählen und die Personen-ID im Bestätigungsdialog erneut eintippen.
2. Die Warnung zum irreversiblen Löschen bestätigen.
3. Eine **serverseitige** RPC `public.reset_interview(uuid,bigint,text)` mit Rollenprüfung, Versionsprüfung und atomarem Reset ausführen.

Gelöscht werden **nur die Antworten dieses Interviews, dessen ausgehende Kanten und die zugeordneten Ortsdaten**; das Interview selbst bleibt mit Status `planned` erhalten, damit es erneut begonnen werden kann. Person und deren Stammdaten bleiben bestehen, ebenso alle anderen Interviews. Ein Audit-Log hält Zeitpunkt, Admin-ID, Ziel-ID, vorherigen Status und die Anzahl der entfernten Datensätze fest. Bei gleichzeitiger Bearbeitung wird ein Versionskonflikt statt einer stillen Löschung erzeugt.

Die produktive Datenbank verwendet dafür `sql/004_admin_reset_interview.sql` **gefolgt von** `sql/005_harden_reset_rpc.sql`. Die privilegierte Implementierung liegt im privaten Schema `nxt_private`; öffentlich erreichbar ist nur ein `SECURITY INVOKER`-Wrapper. Die Oberfläche allein schützt keine Löschoperation – die Autorisierung erfolgt in der Datenbank. **Es wurde bei der Einrichtung kein echtes Interview zurückgesetzt.**

Testläufe mit synthetischen Daten:

```bash
python tests/network_studio_reset_smoke.py
python tests/verify_standalone_html.py
python tests/questionnaire_v7_smoke.py
```

## Geografische Ebene (2,5D, konzeptionelles Campusmodell)

Unter **Netzwerk** kann zwischen **Soziale Ebene** und **Geografische Ebene** gewechselt werden. Die neue Ansicht zeigt die grafische Campusbasis, Personen/Bürogebäude, B1-Kanten als gerichtete Gebäudeaggregation, Themen-/Statusfilter, Matrix, Campusorte und Datenqualität. Die Bürostandortzählung ist **keine Anwesenheitsmessung**. C2/C7/C8-Werte werden ausschließlich als aggregierte Antwortnennungen und nicht als punktgenaue Bewegungen angezeigt. Die Karte bleibt auch beim Zoomen durch das Bild-Koordinatensystem (`NXT-IMG-1000`) konsistent.

Die künstlerische 2,5D-Grafik hat **keinen gültigen Metermaßstab**. Die fünf Gebäudehöhen sind vorläufig mit ca. zwei oberirdischen Geschossen bzw. 7 m angenommen. Der Originalplan ist über den Karten-Button abrufbar. Positionen der im Fragebogen markierten sozialen Orte und Anreisepunkte sind auf dem 2,5D-Bild näherungsweise übertragen. Methodik, Kontrollpunkte und ausstehende Validierung: [`CAMPUS_KOORDINATEN.md`](CAMPUS_KOORDINATEN.md).

**Datenquellen:** `persons` (Hauptgebäude, Raum, Rolle), `interviews` (Status), `edges` (gerichtete fachliche Nennungen) und nach Anmeldung `answers` (C2/C7/C8). Es gibt **keine** Änderung des Supabase-Schemas, der bestehenden Fragebögen oder ihrer Antworten. Das Browsermodul wird erst nach erfolgreicher Team-Anmeldung mit Forschungsdaten befüllt. Test: `python tests/campus_smoke.py` (nur synthetische Daten).

## Team & Zugänge: persönliche Konten

Unter **Einstellungen → Team & Zugänge** können aktive Administratoren eigenständige Logins anlegen. Für ein neues Mitglied werden **Name**, **E-Mail** und **Rolle** (Interviewer/Administrator) angegeben. Standardmäßig ist **Interviewer** eingestellt. Der Server erstellt über Supabase Auth einen einmaligen Einladungstoken und trägt das Konto in `survey_members` ein. Der **Einladungslink** wird nur dem angemeldeten Administrator in der Website angezeigt und muss sicher (z. B. über Microsoft Teams) an genau die eingeladene Person weitergegeben werden. Es ist **kein gemeinsames Team-Passwort** erforderlich.

Die eingeladene Person öffnet den Link, die Browser-App überprüft den Auth-Token mit `verifyOtp({ type: 'invite' })` und fordert ein **eigenes Passwort von mindestens 12 Zeichen** an. Danach erfolgt jede Anmeldung mit eigener E-Mail + Passwort. Der Link nutzt ein URL-Fragment (`#nxt_invite=...`), nicht einen URL-Queryparameter; damit überträgt GitHub Pages den Einmal-Token nicht in HTTP-Zugriffspfaden. In der Oberfläche kann ein Administrator die Teamliste einsehen, Rollen ändern, Zugänge deaktivieren und die Verwaltungsaktionen nachverfolgen. Das eigene Administrator-Konto kann nicht über diese Ansicht herabgestuft oder deaktiviert werden.

**Serverseitige Sicherheit:** Die Edge Function `team-access` validiert den individuellen Supabase-Access-Token über GoTrue und prüft die aktive Administratorrolle in `survey_members`. Erst dann wird die privilegierte Auth Admin API verwendet. Geheim-/Service-Schlüssel sind ausschließlich in der Edge Function-Umgebung verfügbar und werden **niemals** an GitHub Pages ausgeliefert. Das Audit ist per RLS ausschließlich für aktive Administratoren lesbar. `verify_jwt=false` beim Deployment ist beabsichtigt, da die JWT-Prüfung **im Handler selbst** stattfindet (auch für aktuelle Publishable Keys).

**Supabase-Projekt `trqhbzzwpamcyxzxaxmk`:** Die Funktion `supabase/functions/team-access/index.ts` und das Schema `sql/007_team_access_audit.sql` wurden bereitgestellt. Zum erneuten Deployment den Code in der Supabase-Edge-Function `team-access` verwenden und die Runtime-Umgebungsvariablen `SUPABASE_URL`, `SUPABASE_SECRET_KEYS` sowie `SUPABASE_PUBLISHABLE_KEYS` verfügbar halten (werden von Supabase gehostet automatisch bereitgestellt). Für die Link-Variante wird **kein SMTP-Server** benötigt. Wer spätere Auth-Einladungen **automatisch per E-Mail versenden** möchte, muss bei Supabase eigenes SMTP bzw. einen Send-Email-Hook konfigurieren.

Die derzeitigen vorhandenen Benutzer, Interviews, Netzwerkbeziehungen und Standorte wurden bei der Umstellung **nicht verändert**.

Tests mit synthetischen Daten:
- `node tests/team_access_edge_smoke.cjs`
- `python tests/team_access_frontend_smoke.py`

### Teamzugang endgültig löschen und erneut einladen

Administratoren finden unter **Einstellungen → Team & Zugänge** neben jedem fremden Teamkonto die Aktion **Löschen**. Nach Eingabe der vollständigen E-Mail zur Bestätigung ruft die Oberfläche die serverseitige Edge-Function-Aktion `delete_user` auf. Diese prüft den Admin-JWT, die aktive Administratorrolle, die Zielperson, die unveränderliche Benutzer-ID, den vollständigen E-Mail-Abgleich sowie den Schutz vor Selbstlöschung und Löschen des letzten aktiven Administrators. Sie ruft `auth.admin.deleteUser(userId, false)` (Hard Delete) auf. Die per Fremdschlüssel verknüpfte `survey_members`-Zuordnung wird automatisch mitgelöscht, anschließend ist **dieselbe E-Mail erneut einladbar**. Vorhandene Interviewdaten, Netzwerkbeziehungen und die 39 Forschungspersonen sind davon unabhängig und bleiben bestehen. Bestehende Zugriffs-JWTs können bis zum Ablauf gültig sein, haben nach dem Entfernen der Mitgliedschaft aber keine Datenberechtigung mehr. Ein Admin-only-Audit speichert den Vorgang mit der E-Mail (keine Wiederherstellung des gelöschten Auth-Kontos). Die Migration `sql/008_team_account_hard_delete.sql` erweitert nur die möglichen Audit-Aktionen; es werden durch die Migration **keine Konten gelöscht**.

## Vollständige Löschung von Forschungspersonen

Im Administratorbereich **Einstellungen → Interviews zurücksetzen** gibt es neben dem Interviewreset jetzt die Aktion **Person vollständig löschen**. Sie ist ausschließlich für Forschungspersonen in `persons` bestimmt – NICHT für Team-Logins in Supabase Auth (deren Löschung ist separat unter Team & Zugänge möglich).

Der Browser ruft zuerst `preview_person_purge` für eine serverseitige Mengenprüfung ab. Die Löschung verlangt die genaue Personen-ID, den vollständigen Namen und eine ausdrückliche Bestätigung. Die Transaktion `purge_person_record` überprüft serverseitig die aktive Administratorrolle, entfernt den Stammsatz samt eigenem Interview, eigenen Antworten/Orten und ALLE eingehenden sowie ausgehenden Kanten auch aus Interviews Dritter. Zusätzlich werden Antwortfelder mit exakten Namens-/Code-/UUID-Nennungen der Person in fremden JSON-Antworten entfernt, Freitextfelder mit entsprechenden Nennungen bereinigt und frühere personenbezogene Interview-Reset-Protokolle dieser Person gelöscht. Andere Interviews bleiben erhalten. Das Audit enthält nur Zeitpunkt, durchführende Admin-ID und anonymisierte Datensatz-Zähler; keine Identität der gelöschten Person. Die Datenbankmigration ist in `sql/009_full_person_purge.sql` dokumentiert.

**Grenze der automatischen Löschung:** Bereits exportierte Excel-Dateien, fremde Dateikopien, Provider-Backups und in freien Texten abweichend geschriebene Namen lassen sich durch diese Funktion nicht vollständig erkennen oder entfernen. Diese Datenbestände müssen bei Löschersuchen getrennt berücksichtigt werden.

## Änderung der C12/C13-Skala (20.11.2026)

Die Dropdown-Antworten für C12 und C13 lauten nun **Sehr schlecht | Schlecht | Neutral | Gut | Sehr gut** (1–5), statt **Sehr wenig | Wenig | Neutral | Viel | Sehr viel**. Die Antwortschlüssel bleiben `C12` und `C13`, der Excel-Export und das Codebuch benutzen die neue Skala. Historische Mengenangaben wurden in der DB mit einer **ordinalen** Abbildung (1→1, …, 5→5) in die neuen Antwortlabels umkodiert, sodass vorhandene Interviews und Exporte weiter funktionieren. Die alten Werte und der Zeitpunkt sind in der privaten Tabelle `nxt_private.c12_c13_scale_recoding_audit` für die wissenschaftliche Nachvollziehbarkeit erhalten (keine API-Berechtigung für Team/anon). Bereits geöffnete ältere Interview-Entwürfe werden im Frontend ebenfalls korrekt angezeigt. **Forschungshinweis:** Eine Einschätzung der Menge ist sachlich nicht gleichbedeutend mit einer Bewertung der Qualität. Historische und neue Antworten sollten in einer wissenschaftlichen Auswertung als unterschiedlich erhobene Fragestellungen gekennzeichnet und ggf. getrennt analysiert werden.


## Deutsch / English – geschützte Benutzeroberfläche (23.11.2026)

Neben dem Verbindungsstatus `Zentral verbunden` befindet sich jetzt eine kompakte Sprachauswahl **Deutsch | English**. Auch auf der Login-Seite und beim erstmaligen Festlegen des persönlichen Passworts ist der Wechsel möglich. Ohne gespeicherte Einstellung startet die App **immer in Deutsch**. Die Wahl wird nur lokal im Browser gespeichert (localStorage-Key `nxt.networkforschung.language.v1`), kann jederzeit geändert werden und gilt für dynamische Oberflächen einschließlich Fragebogen, Netzwerkgraph, Campuskarte, Export und Administration.

**Methodik / Datenschutz:** Die Sprachumschaltung ist eine **reine Anzeigeübersetzung** über `js/i18n.js` und das gepflegte englische Wörterbuch in `js/i18n-en.js`. Die deutschen Originalfragen und Antwortwerte in `js/questionnaire.js` bleiben erhalten; `option.value`, `input.value`, Datenbank-Keys, API-Aufrufe, Excel-Rohdaten und ältere Antworten werden **nicht umgeschrieben**. Auch individuelle Personennamen und nicht erkannte Freitexte werden nicht automatisch verändert und es ist kein externer Übersetzungsdienst beteiligt. Einzelne fest in künstlerischen Kartenbildern enthaltene Texte können nicht dynamisch übersetzt werden. `document.documentElement.lang` passt sich der UI-Sprache an.

Tests: `node tests/i18n_smoke.cjs`. Die deutsche Sprache, die gespeicherten Daten sowie die bisherigen Erfassungs-/Exportfunktionen bleiben unverändert.

## Einzelinterview als PDF (02.12.2026)

Unter **Interviews** erscheint bei Status **Durchgeführt** für Administratoren die Aktion **PDF herunterladen**. Die Funktion lädt den gespeicherten einzelnen Datensatz mit Einwilligung, Interviewmetadaten, A1–A6.1, B1–B7 (positive Nennungen mit B2–B6), C1–C13 und vorhandenen weiteren Angaben. Nicht erfasste Werte werden gekennzeichnet; Altwerte werden nicht verändert. Das Protokoll verwendet die deutschen Fragebogentexte und die gespeicherten Antworten, unabhängig von der UI-Sprache. Es enthält keine vollständige Shortlist fremder Personen, sondern nur die im Interview genannten Austauschpartner. Das A4-PDF mit NXT-Logo, Seitenzahlen und Vertraulichkeitshinweis entsteht lokal im Browser; keine zusätzlichen Bibliotheken, PDF-Dienste, Datenbanktabellen oder Schreibzugriffe. Der Dateiname enthält nur die Personen-ID. Aktive Admin-Rolle und unveränderter Interviewstatus/Version werden bei der Abfrage geprüft. Diese App-Beschränkung ersetzt keine serverseitige Zugriffstrennung der ohnehin lesbaren Rohdaten. Lokale PDF-Kopien sind nicht durch die spätere Löschung in der App erfasst und müssen geschützt aufbewahrt und ggf. separat gelöscht werden. Tests: `node tests/interview_pdf_smoke.cjs`.
