# ⚡ Schaltwerk – Schaltungssimulator mit MCU, SPS & VPS

Schaltwerk ist ein Schaltungssimulator, der komplett im Browser läuft. Er ist vom [Falstad Circuit Simulator](https://www.falstad.com/circuit/) inspiriert und hat zusätzlich:

- **Mikrocontroller (Arduino-ähnlich):** Programmiert wird in Arduino-C mit `setup()`/`loop()`, `digitalWrite`, `analogRead`, `delay`, `millis`, `Serial.println` usw.
- **SPS:** 8 digitale 24-V-Eingänge, 8 plusschaltende Ausgänge und 2 Analogeingänge. Programmiert wird in **Strukturiertem Text (IEC 61131-3 / SCL)** mit `TON`, `TOF`, `TP`, `CTU`, `R_TRIG` …
- **VPS (verbindungsprogrammierte Steuerung):** Schützspulen, Schließer/Öffner in aufgelöster Darstellung, Zeitrelais (anzugs- und abfallverzögert), Taster, Not-Aus, Meldeleuchten und Motoren.
- **Teilen per Link:** Die ganze Schaltung steckt komprimiert im Link, inklusive aller Programme. Es wird kein Server gebraucht.
- **Falstad-Import:** Falstad-Links (`?ctz=…`) oder Falstad-Text einfügen. Grundbauteile werden übernommen.
- **Messtechnik:** Multimeter (V⎓, V~, A⎓, A~, Ω, Durchgang), Volt- und Amperemeter, Wattmeter (P, S, cos φ), Frequenzzähler und Oszilloskop-Tastköpfe CH1–CH4, die automatisch auf dem Oszilloskop erscheinen
- **Gleichungen für Reihen- und Parallelschaltungen:** Widerstände auswählen, dann zeigt das Infofeld R_ges als Formel, z. B. R1 + (R2 ∥ R3) + R4. „📐 Rechenweg“ bzw. Taste <kbd>G</kbd> zeigt alle Schritte mit eingesetzten Werten sowie I_ges und P_ges. Brückenschaltungen werden per Knotenanalyse gelöst. Bei einzelnen Widerständen erscheint das ohmsche Gesetz mit eingesetzten Werten.
- **Gauß-Verfahren mit Tabellen:** stellt das Gleichungssystem der Schaltung nach dem Knotenpotentialverfahren auf (Knotennummern werden eingeblendet) und löst es Schritt für Schritt. Jede Elimination erscheint als Tabelle der erweiterten Koeffizientenmatrix [A | b] mit markiertem Pivotelement, danach folgen Rückwärtseinsetzen, eine Ergebnistabelle mit Vergleich zur Simulation sowie Ströme und Leistungen aller Widerstände (Simulation → 🧮 bzw. <kbd>Shift</kbd>+<kbd>G</kbd>).
- **Datenbox beim Überfahren mit der Maus:** Kennwerte, aktuelle Werte, gemittelte Messwerte (Mittelwert, Effektivwert, Spitze-Spitze, Frequenz) und die Potentiale aller Anschlüsse. Auf dem Handy erscheinen die Daten nach Antippen im Infofeld.
- **Stift** zum Zeichnen und Markieren: 9 Farben plus eigene Farbe, 3 Strichstärken, Radierer. Zeichnungen werden beim Teilen mitgespeichert.
- Oszilloskop mit 4 Kanälen, serielle Konsole, Rückgängig/Wiederholen, Kopieren/Einfügen, automatisches Zwischenspeichern
- Läuft auf **Desktop und Handy**: Touch-Bedienung, Pinch-Zoom und ein Bedienmodus zum reinen Schalten
- Schaltzeichen nach DIN/IEC (umschaltbar auf ANSI)
- **Helles und dunkles Design**: folgt automatisch der Windows- bzw. System-Einstellung, umschaltbar über ☀️/🌙 oder <kbd>Strg</kbd>+<kbd>Shift</kbd>+<kbd>L</kbd>
- **Windows-Bedienung**: Rechtsklick-Kontextmenü, Strg-Tastenkürzel, F1/F2/F5, Pfeiltasten, Tab, <kbd>Strg</kbd>+Ziehen zum Kopieren. Alle Kürzel zeigt <kbd>F1</kbd>.

**▶ Online starten: https://raketenbomber.github.io/schaltwerk/**

> Alles läuft lokal im Browser. Es werden keine Daten an einen Server geschickt.

---

## 🚀 Auf GitHub veröffentlichen (GitHub Pages)

1. Neues Repository auf GitHub anlegen, z. B. `schaltwerk`.
2. Den Inhalt dieses Ordners hochladen, entweder über **„Add file → Upload files“** oder per Git:
   ```bash
   git remote add origin https://github.com/raketenbomber/schaltwerk.git
   git push -u origin main
   ```
3. Im Repository: **Settings → Pages → Build and deployment → Source: „Deploy from a branch“**, dann Branch `main` und Ordner `/ (root)` wählen und speichern.
4. Nach ca. einer Minute ist der Simulator erreichbar unter
   **`https://raketenbomber.github.io/schaltwerk/`**

Ab dann funktionieren auch die Teilen-Links für alle.

## 💾 Herunterladen & offline nutzen

- **Eine Datei:** [`dist/schaltwerk.html`](dist/schaltwerk.html) herunterladen und doppelklicken. Alles steckt in dieser einen Datei.
- **Ganzes Projekt:** Auf GitHub **„Code → Download ZIP“** wählen, entpacken und `index.html` öffnen.

Es gibt keine Installation und keinen Build-Schritt. Nötig ist nur ein aktueller Browser (Chrome, Edge, Firefox oder Safari).

---

## 🖱️ Bedienung

| Aktion | Maus / Tastatur | Touch |
|---|---|---|
| Bauteil platzieren | In der Palette wählen und auf der Fläche aufziehen bzw. klicken | Wählen und aufziehen bzw. antippen |
| Verbinden | Enden auf denselben Rasterpunkt legen – oder auf einen Draht (wird dort automatisch geteilt) | ebenso |
| Draht | Werkzeug „Draht“ oder <kbd>W</kbd> | „Draht“ |
| Stift / Radierer | <kbd>P</kbd> / <kbd>X</kbd> | „Stift“, dann Farbe und Stärke wählen |
| Auswählen / Verschieben | Klicken / Ziehen, Rahmen ziehen = Mehrfachauswahl | Antippen / Ziehen |
| Eigenschaften / Programm | Doppelklick oder <kbd>E</kbd> | Lange drücken |
| Schalter / Taster bedienen | Klicken (Taster: gedrückt halten) | Antippen (Taster: halten) |
| Drehen / Spiegeln / Löschen | <kbd>R</kbd> / <kbd>F</kbd> / <kbd>Entf</kbd> | Werkzeugleiste |
| Rückgängig / Wiederholen | <kbd>Strg</kbd>+<kbd>Z</kbd> / <kbd>Strg</kbd>+<kbd>Y</kbd> | Werkzeugleiste |
| Zoom / Ansicht verschieben | Mausrad / rechte Maustaste ziehen | Zwei Finger / ein Finger auf freier Fläche |
| Start / Stopp | <kbd>Leertaste</kbd> / <kbd>F5</kbd> | ⏸-Knopf |
| Kontextmenü | Rechtsklick | – |
| Kopie verschieben | <kbd>Strg</kbd>+Ziehen | Duplizieren |
| Fein verschieben | Pfeiltasten (mit <kbd>Shift</kbd> 4 Raster) | – |
| Hell / Dunkel | <kbd>Strg</kbd>+<kbd>Shift</kbd>+<kbd>L</kbd> | ☀️/🌙-Knopf |
| Strompunkte schneller/langsamer | Regler ⋯ oben rechts (ganz links = stehend) | ebenso |
| Alle Tastenkürzel | <kbd>F1</kbd> | Menü → Hilfe |

Farben: **grün** = positive Spannung, **rot** = negative Spannung, **gelbe Punkte** = Stromfluss. Offene Anschlüsse werden rot umrandet.

---

## 🔌 Mikrocontroller (Arduino-C)

Pins `2…13`, `A0`, `A1`, `5V` und `GND` (Bezugspotential). Ausgänge haben 5 V über 25 Ω, `INPUT_PULLUP` hat 30 kΩ.

```cpp
const int TASTER = 2;
void setup() {
  pinMode(TASTER, INPUT_PULLUP);
  pinMode(LED_BUILTIN, OUTPUT);
  Serial.begin(9600);
}
void loop() {
  digitalWrite(LED_BUILTIN, digitalRead(TASTER) == LOW);
  Serial.println(analogRead(A0));
  delay(200);
}
```

Unterstützt werden `pinMode`, `attachInterrupt` (RISING/FALLING/CHANGE), `Serial.print(x, HEX)`, `digitalWrite/Read`, `analogRead` (0…1023), `analogWrite` (PWM als Mittelwert), `delay`, `delayMicroseconds`, `millis`, `micros`, `Serial.print/println`, `map`, `constrain`, `random`, `bitRead/bitWrite`, eigene Funktionen, Arrays, `#define` sowie `if/for/while/switch`.
Nicht unterstützt werden Zeiger, `struct`/Klassen und Bibliotheken. Das Programm wird nach JavaScript übersetzt, deshalb ergibt `5/2` den Wert `2.5`.

## 🏭 SPS (Strukturierter Text)

Die SPS braucht **24 V zwischen L+ und M**. Ein Eingang gilt ab 15 V als TRUE. Die Ausgänge schalten L+ durch.

```iecst
VAR
  Start AT %I0.0 : BOOL;
  Stopp AT %I0.1 : BOOL;   (* Öffner *)
  Motor AT %Q0.0 : BOOL;
  T1    : TON;
END_VAR

Motor := (Start OR Motor) AND Stopp;
T1(IN := Motor, PT := T#5s);
%Q0.1 := T1.Q;             (* Meldung nach 5 s *)
```

- Adressen: `%I0.0…%I0.7`, `%Q0.0…%Q0.7`, `%IW0`/`%IW1` (0…10 V → 0…27648), Merker `%M…`/`%MW…`
- Anweisungen: `IF/ELSIF/ELSE`, `CASE`, `FOR`, `WHILE`, `REPEAT`, `EXIT`
- Bausteine: `TON TOF TP CTU CTD CTUD R_TRIG F_TRIG SR RS`
- Funktionen: `ABS SQRT MIN MAX LIMIT SEL TRUNC ROUND …`, Konvertierungen wie `INT_TO_REAL`
- Fehlermeldungen mit Zeilennummer; die Zykluszeit ist einstellbar (Standard 10 ms)

## 🔧 VPS / Schütztechnik

Gezeichnet wird in **aufgelöster Darstellung**: Spule `K1` und Kontakte sind getrennte Symbole. Ein Kontakt gehört über „Gehört zu Spule = K1“ zur Spule.
Die Spule zieht bei 70 % des Nennstroms an und fällt bei 40 % ab. Die Schaltzeit ist einstellbar. Zeitrelais gibt es anzugs- und abfallverzögert.
Für MCU-Ausgänge gibt es zusätzlich kompakte Bauteile (Relais mit Wechsler, Schütz 2S+1Ö, Zeitrelais).

---

## 📚 Beispiele (Menü „Beispiele“)

LED mit Vorwiderstand · Reihen- und Parallelschaltung (Ersatzwiderstand) · Brückenschaltung (Gauß-Verfahren) · Messtechnik (Wattmeter, Multimeter, Tastköpfe) · Spannungsteiler · RC-Glied · LC-Schwingkreis · Transistor als Schalter · invertierender OPV · Halbaddierer · MCU mit Taster und millis() · Lauflicht · PWM-Dimmer mit seriellem Monitor · MCU schaltet Relais · SPS-Selbsthaltung · SPS-Ampel (Schrittkette) · SPS-Zähler mit Analogeingang · Schütz-Selbsthaltung · Treppenhauslicht · Wendeschützschaltung mit Verriegelung

## 🧮 Technik

- Modifizierte Knotenpunktanalyse (MNA) mit LU-Zerlegung. Bei linearen Schaltungen wird die Faktorisierung wiederverwendet.
- Newton-Raphson mit pn-Spannungsbegrenzung für Dioden, LEDs, Z-Dioden, Bipolartransistoren (Ebers-Moll), MOSFETs (Level 1) und OPV
- Integration nach Gear 2 (Standard), wahlweise Trapez oder Euler rückwärts
- Ideale Drähte werden zu Knoten zusammengefasst. Drahtströme werden für die Animation per Kirchhoff nachberechnet.

### Projektstruktur

```
index.html          Einstiegsseite
css/style.css       Oberfläche
js/core.js          Gleichungslöser & Simulator
js/elements.js      Bauteile (Modelle + Zeichnung)
js/mcu.js           Mikrocontroller: Arduino-C → JavaScript
js/plc.js           SPS: ST-Compiler und Funktionsbausteine
js/io.js            Speichern, Teilen-Links, Falstad-Import
js/rnet.js          Ersatzwiderstand (Reihe/Parallel, Rechenweg)
js/gauss.js         Knotenpotentialverfahren + Gauß-Verfahren
js/examples.js      Beispielschaltungen
js/ui.js            Editor, Oszilloskop, Menüs
dist/schaltwerk.html  Alles in einer Datei (erzeugt mit tools/build.py)
tools/              Build-Skript und Tests (Node.js)
```

### Entwickeln

```bash
node tools/test-examples.js   # Simulations- und Funktionstests aller Beispiele
python3 tools/build.py        # dist/schaltwerk.html neu erzeugen
```

## 📄 Lizenz

MIT, siehe [LICENSE](LICENSE). Schaltwerk ist eine eigenständige Neuentwicklung und enthält keinen Code des Falstad-Simulators. Es liest lediglich dessen Austauschformat.
