'use strict';
/* =====================================================================
 * Schaltwerk – Beispielschaltungen
 * Format je Element: [typ, x1, y1, (x2, y2,) {parameter}]
 * ===================================================================== */

const EX_MCU_TASTER = `// Taster an D2 schaltet die LED an D9.
// Die eingebaute LED (D13) blinkt ohne delay() mit millis().
const int TASTER = 2;
const int LED = 9;
unsigned long letzteZeit = 0;
bool blinkZustand = false;

void setup() {
  pinMode(TASTER, INPUT_PULLUP);
  pinMode(LED, OUTPUT);
  pinMode(LED_BUILTIN, OUTPUT);
  Serial.begin(9600);
  Serial.println("Hallo vom Schaltwerk-MCU!");
}

void loop() {
  bool gedrueckt = digitalRead(TASTER) == LOW;
  digitalWrite(LED, gedrueckt ? HIGH : LOW);

  if (millis() - letzteZeit >= 500) {
    letzteZeit = millis();
    blinkZustand = !blinkZustand;
    digitalWrite(LED_BUILTIN, blinkZustand);
  }
}
`;

const EX_MCU_LAUFLICHT = `// Lauflicht an D2…D7 – Geschwindigkeit mit dem Poti an A0
int leds[] = {2, 3, 4, 5, 6, 7};

void setup() {
  for (int i = 0; i < 6; i++) {
    pinMode(leds[i], OUTPUT);
  }
}

void loop() {
  for (int i = 0; i < 6; i++) {
    int pause = map(analogRead(A0), 0, 1023, 30, 400);
    digitalWrite(leds[i], HIGH);
    delay(pause);
    digitalWrite(leds[i], LOW);
  }
}
`;

const EX_MCU_DIMMER = `// PWM-Dimmer: Poti an A0 steuert die Helligkeit der LED an D9
// (PWM wird als Mittelwert simuliert)
unsigned long t = 0;

void setup() {
  pinMode(9, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  int wert = analogRead(A0);
  int pwm = map(wert, 0, 1023, 0, 255);
  analogWrite(9, pwm);
  if (millis() - t > 250) {
    t = millis();
    Serial.print("A0 = ");
    Serial.print(wert);
    Serial.print("   PWM = ");
    Serial.println(pwm);
  }
  delay(10);
}
`;

const EX_MCU_RELAIS = `// MCU schaltet über einen Transistor ein 5-V-Relais,
// dessen Kontakt eine 24-V-Lampe schaltet.
const int RELAIS = 8;

void setup() {
  pinMode(RELAIS, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  digitalWrite(RELAIS, HIGH);
  Serial.println("Relais EIN");
  delay(1500);
  digitalWrite(RELAIS, LOW);
  Serial.println("Relais AUS");
  delay(1500);
}
`;

const EX_PLC_AMPEL = `(* Verkehrsampel als Schrittkette mit Timer *)
VAR
  Ein     AT %I0.0 : BOOL;
  Rot     AT %Q0.0 : BOOL;
  Gelb    AT %Q0.1 : BOOL;
  Gruen   AT %Q0.2 : BOOL;
  Schritt : INT := 0;
  Zeit    : TIME := T#3s;
  Takt    : TON;
END_VAR

IF NOT Ein THEN
  Schritt := 0;
END_IF;

CASE Schritt OF
  0: Zeit := T#3s;      (* Rot      *)
  1: Zeit := T#1s;      (* Rot-Gelb *)
  2: Zeit := T#4s;      (* Grün     *)
  3: Zeit := T#1500ms;  (* Gelb     *)
END_CASE;

Takt(IN := Ein, PT := Zeit);
IF Takt.Q THEN
  Schritt := Schritt + 1;
  IF Schritt > 3 THEN
    Schritt := 0;
  END_IF;
  Takt(IN := FALSE);    (* Timer neu starten *)
END_IF;

Rot   := Ein AND (Schritt = 0 OR Schritt = 1);
Gelb  := Ein AND (Schritt = 1 OR Schritt = 3);
Gruen := Ein AND Schritt = 2;
`;

const EX_PLC_ZAEHLER = `(* Stückzähler: Sensor an %I0.0 zählt, Reset an %I0.1
   Nach 5 Teilen leuchtet %Q0.0 ("Kiste voll").
   Analogwert %IW0 (0…27648 = 0…10 V) > 50 % schaltet %Q0.1 *)
VAR
  Sensor AT %I0.0 : BOOL;
  Reset  AT %I0.1 : BOOL;
  Voll   AT %Q0.0 : BOOL;
  Grenze AT %Q0.1 : BOOL;
  Zaehler : CTU;
  Prozent : REAL;
END_VAR

Zaehler(CU := Sensor, R := Reset, PV := 5);
Voll := Zaehler.Q;

Prozent := INT_TO_REAL(%IW0) / 27648.0 * 100.0;
Grenze := Prozent > 50.0;
`;

const EXAMPLES = [
  {
    cat: 'Grundlagen', name: 'Willkommen: LED mit Vorwiderstand', s: { dt: 5e-6, speed: 0.001 },
    e: [
      ['text', 48, 24, { text: 'LED mit Vorwiderstand – tippe/klicke auf den Schalter!', size: 15 }],
      ['dcsrc', 96, 320, 96, 96, { V: 9 }],
      ['switch', 96, 96, 224, 96, { on: true, name: 'S1' }],
      ['resistor', 224, 96, 352, 96, { R: 470 }],
      ['led', 352, 96, 352, 224, {}],
      ['wire', 352, 224, 352, 320],
      ['wire', 352, 320, 96, 320],
      ['ground', 96, 320, 96, 352],
    ],
  },
  {
    cat: 'Grundlagen', name: 'Spannungsteiler mit Potentiometer', s: { dt: 5e-6, speed: 0.001 },
    e: [
      ['text', 64, 80, { text: 'Schleifer verstellen: Bauteil antippen → Schieberegler', size: 14 }],
      ['rail', 160, 192, 128, 192, { V: 10 }],
      ['pot', 192, 192, { R: 10000, pos: 0.3 }],
      ['ground', 224, 192, 224, 224],
      ['voltmeter', 192, 160, 304, 160],
      ['ground', 304, 160, 304, 192],
    ],
  },
  {
    cat: 'Grundlagen', name: 'Reihen- und Parallelschaltung (Ersatzwiderstand)', s: { dt: 5e-6, speed: 0.001 }, select: 'resistor',
    e: [
      ['text', 64, 16, { text: 'Alle Widerstände sind ausgewählt → Infofeld zeigt R_ges. „📐 Rechenweg“ oder Taste G für alle Schritte.', size: 14 }],
      ['dcsrc', 96, 352, 96, 96, { V: 12 }],
      ['resistor', 96, 96, 256, 96, { R: 470, name: 'R1' }],
      ['resistor', 256, 96, 384, 96, { R: 1000, name: 'R2' }],
      ['wire', 256, 96, 256, 192],
      ['resistor', 256, 192, 384, 192, { R: 1500, name: 'R3' }],
      ['wire', 384, 192, 384, 96],
      ['wire', 384, 96, 512, 96],
      ['resistor', 512, 96, 512, 352, { R: 330, name: 'R4' }],
      ['wire', 512, 352, 96, 352],
      ['ground', 96, 352, 96, 384],
    ],
  },
  {
    cat: 'Grundlagen', name: 'Brückenschaltung (Gauß-Verfahren)', s: { dt: 5e-6, speed: 0.001 }, gauss: true,
    e: [
      ['text', 64, 16, { text: 'Brückenschaltung: keine reine Reihen-/Parallelschaltung → Simulation → 🧮 Gauß-Verfahren (Shift+G)', size: 14 }],
      ['dcsrc', 96, 320, 96, 96, { V: 10 }],
      ['wire', 96, 96, 160, 96],
      ['resistor', 160, 96, 320, 96, { R: 1000, name: 'R1' }],
      ['wire', 160, 96, 160, 256],
      ['resistor', 160, 256, 320, 256, { R: 2200, name: 'R2' }],
      ['resistor', 320, 96, 480, 96, { R: 3300, name: 'R3' }],
      ['resistor', 320, 256, 480, 256, { R: 1000, name: 'R4' }],
      ['resistor', 320, 96, 320, 256, { R: 4700, name: 'R5' }],
      ['wire', 480, 96, 480, 256], ['wire', 480, 256, 480, 320], ['wire', 480, 320, 96, 320],
      ['ground', 96, 320, 96, 352],
    ],
  },
  {
    cat: 'Grundlagen', name: 'RC-Glied (Laden und Entladen)', s: { dt: 1e-5, speed: 0.02 }, scope: [[1, 'v'], [3, 'v']],
    e: [
      ['text', 64, 40, { text: 'RC-Glied: τ = R·C = 2,2 ms – siehe Oszilloskop', size: 14 }],
      ['acsrc', 96, 320, 96, 96, { wf: 'pulse', V: 5, f: 50 }],
      ['resistor', 96, 96, 256, 96, { R: 1000 }],
      ['capacitor', 256, 96, 256, 320, { C: 2.2e-6 }],
      ['wire', 256, 320, 96, 320],
      ['ground', 96, 320, 96, 352],
    ],
  },
  {
    cat: 'Grundlagen', name: 'LC-Schwingkreis', s: { dt: 5e-6, speed: 0.004 }, scope: [[3, 'v'], [7, 'i']],
    e: [
      ['text', 48, 56, { text: 'Kondensator laden, dann Wechselschalter umlegen → Schwingung', size: 14 }],
      ['spdt', 160, 160, { pos: 0, name: 'S1' }],
      ['resistor', 192, 144, 288, 144, { R: 10 }],
      ['capacitor', 128, 160, 128, 320, { C: 1e-5 }],
      ['dcsrc', 288, 320, 288, 144, { V: 5 }],
      ['wire', 192, 176, 224, 176],
      ['wire', 128, 320, 224, 320],
      ['inductor', 224, 176, 224, 320, { L: 0.01 }],
      ['wire', 224, 320, 288, 320],
      ['ground', 128, 320, 128, 352],
    ],
  },
  {
    cat: 'Messtechnik', name: 'Messtechnik: Wattmeter, Multimeter, Tastköpfe', s: { dt: 1e-5, speed: 0.02 },
    e: [
      ['text', 32, 0, { text: 'RC-Last an 12 V~ / 50 Hz: Wattmeter zeigt P, S und cos φ – Maus über Bauteile halten', size: 14 }],
      ['acsrc', 96, 320, 96, 96, { wf: 'sine', V: 16.97, f: 50 }],
      ['wire', 96, 96, 112, 96],
      ['wattmeter', 160, 96, { name: 'P1' }],
      ['resistor', 208, 96, 336, 96, { R: 100 }],
      ['capacitor', 336, 96, 336, 320, { C: 22e-6 }],
      ['wire', 336, 320, 160, 320], ['wire', 160, 320, 96, 320], ['wire', 160, 144, 160, 320],
      ['ground', 96, 320, 96, 352],
      ['wire', 336, 96, 432, 96],
      ['multimeter', 432, 96, 432, 320, { mode: 'vac', name: 'U_C' }],
      ['wire', 432, 320, 336, 320],
      ['freqcounter', 96, 96, 96, 48, {}],
      ['probe', 96, 96, 48, 64, { ch: 1 }],
      ['probe', 336, 96, 368, 48, { ch: 2 }],
    ],
  },
  {
    cat: 'Halbleiter', name: 'Transistor als Schalter', s: { dt: 5e-6, speed: 0.001 },
    e: [
      ['text', 48, 16, { text: 'NPN-Transistor schaltet eine LED – Schalter S1 betätigen', size: 14 }],
      ['rail', 112, 80, 112, 48, { V: 9 }],
      ['wire', 112, 80, 256, 80],
      ['switch', 112, 80, 112, 240, { on: false, name: 'S1' }],
      ['resistor', 112, 240, 208, 240, { R: 10000 }],
      ['resistor', 112, 240, 112, 304, { R: 100000 }],
      ['ground', 112, 304, 112, 336],
      ['npn', 240, 240, {}],
      ['ground', 256, 272, 256, 304],
      ['resistor', 256, 80, 256, 144, { R: 470 }],
      ['led', 256, 144, 256, 208, { color: '#34c759' }],
    ],
  },
  {
    cat: 'Halbleiter', name: 'OPV: invertierender Verstärker (V = −10)', s: { dt: 1e-5, speed: 0.02 }, scope: [[1, 'v'], [3, 'v']],
    e: [
      ['text', 48, 48, { text: 'Invertierender Verstärker: Rf / Rin = 10 kΩ / 1 kΩ', size: 14 }],
      ['acsrc', 96, 304, 96, 176, { wf: 'sine', V: 1, f: 50 }],
      ['resistor', 96, 176, 224, 176, { R: 1000 }],
      ['opamp', 256, 192, {}],
      ['ground', 224, 208, 224, 240],
      ['wire', 224, 176, 224, 112],
      ['resistor', 224, 112, 304, 112, { R: 10000 }],
      ['wire', 304, 112, 304, 192],
      ['ground', 96, 304, 96, 336],
    ],
  },
  {
    cat: 'Digitaltechnik', name: 'Halbaddierer', s: { dt: 1e-5, speed: 0.001 },
    e: [
      ['text', 48, 40, { text: 'Halbaddierer: Eingänge A und B antippen', size: 14 }],
      ['logicin', 112, 112, 80, 112, { name: 'A' }],
      ['logicin', 128, 144, 80, 144, { name: 'B' }],
      ['wire', 112, 112, 160, 112], ['wire', 112, 112, 112, 208], ['wire', 112, 208, 160, 208],
      ['wire', 128, 144, 160, 144], ['wire', 128, 144, 128, 240], ['wire', 128, 240, 160, 240],
      ['xor', 192, 128, {}], ['and', 192, 224, {}],
      ['logicout', 240, 128, 288, 128, { name: 'S' }], ['logicout', 240, 224, 288, 224, { name: 'C' }],
    ],
  },
  {
    cat: 'Mikrocontroller', name: 'MCU: Taster, LED und Blinken mit millis()', s: { dt: 1e-3, speed: 1 },
    e: [
      ['text', 96, 48, { text: 'Taster S1 gedrückt halten → LED an D9 leuchtet. Konsole zeigt Serial.println()', size: 14 }],
      ['mcu', 320, 224, { code: EX_MCU_TASTER }],
      ['ground', 384, 336, 384, 368],
      ['resistor', 256, 336, 160, 336, { R: 220 }],
      ['led', 160, 336, 160, 400, { color: '#34c759' }],
      ['ground', 160, 400, 160, 432],
      ['pushno', 256, 112, 160, 112, { name: 'S1' }],
      ['ground', 160, 112, 160, 144],
    ],
  },
  {
    cat: 'Mikrocontroller', name: 'MCU: Lauflicht mit Poti', s: { dt: 1e-3, speed: 1 },
    e: [
      ['text', 96, 48, { text: 'Lauflicht: Poti an A0 verändert die Geschwindigkeit', size: 14 }],
      ['mcu', 320, 224, { code: EX_MCU_LAUFLICHT }],
      ['ground', 384, 336, 384, 368],
      ...[0, 1, 2, 3, 4, 5].flatMap(i => [
        ['resistor', 256, 112 + i * 32, 176, 112 + i * 32, { R: 220 }],
        ['led', 176, 112 + i * 32, 112, 112 + i * 32, { color: ['#ff3b30', '#ff9500', '#ffcc00', '#34c759', '#0a84ff', '#ffffff'][i] }],
      ]),
      ...[0, 1, 2, 3, 4].map(i => ['wire', 112, 112 + i * 32, 112, 144 + i * 32]),
      ['ground', 112, 272, 112, 304],
      ['pot', 480, 272, { R: 10000, pos: 0.5 }],
      ['wire', 384, 240, 480, 240],
      ['wire', 384, 304, 448, 304], ['wire', 448, 304, 448, 272],
      ['ground', 512, 272, 512, 304],
    ],
  },
  {
    cat: 'Mikrocontroller', name: 'MCU: PWM-Dimmer mit seriellem Monitor', s: { dt: 1e-3, speed: 1 }, console: true,
    e: [
      ['text', 96, 48, { text: 'Poti verstellen → Helligkeit und Ausgabe in der Konsole', size: 14 }],
      ['mcu', 320, 224, { code: EX_MCU_DIMMER }],
      ['ground', 384, 336, 384, 368],
      ['resistor', 256, 336, 160, 336, { R: 220 }],
      ['led', 160, 336, 160, 400, { color: '#0a84ff' }],
      ['ground', 160, 400, 160, 432],
      ['pot', 480, 272, { R: 10000, pos: 0.25 }],
      ['wire', 384, 240, 480, 240],
      ['wire', 384, 304, 448, 304], ['wire', 448, 304, 448, 272],
      ['ground', 512, 272, 512, 304],
    ],
  },
  {
    cat: 'Mikrocontroller', name: 'MCU schaltet Relais (5 V → 24 V)', s: { dt: 1e-3, speed: 1 },
    e: [
      ['text', 32, 48, { text: 'MCU → Transistor → Relaisspule K1 → Kontakt schaltet 24-V-Lampe', size: 14 }],
      ['mcu', 320, 224, { code: EX_MCU_RELAIS }],
      ['ground', 384, 336, 384, 368],
      ['resistor', 256, 304, 192, 304, { R: 1000 }],
      ['npn', 160, 304, { rot: 2, flip: true }],
      ['ground', 144, 336, 144, 368],
      ['coil', 144, 160, 144, 272, { name: 'K1', Un: 5, Rc: 100 }],
      ['rail', 144, 160, 144, 128, { V: 5 }],
      ['wire', 144, 160, 96, 160], ['diode', 96, 272, 96, 160, {}], ['wire', 96, 272, 144, 272],
      ['rail', 512, 112, 512, 80, { V: 24 }],
      ['contactno', 512, 112, 512, 208, { ref: 'K1', num: '13/14' }],
      ['lamp', 512, 208, 512, 304, { Vn: 24, Pn: 5, name: 'H1' }],
      ['ground', 512, 304, 512, 336],
    ],
  },
  {
    cat: 'SPS', name: 'SPS: Motor-Selbsthaltung mit Blinklicht', s: { dt: 1e-3, speed: 1 },
    e: [
      ['text', 48, 0, { text: 'SPS-Programm per Doppelklick/Bearbeiten ansehen. S1 = Start, S0 = Stopp (Öffner)', size: 14 }],
      ['plc', 400, 240, {}],
      ['rail', 224, 64, 224, 32, { V: 24 }],
      ['wire', 224, 64, 256, 64], ['wire', 256, 64, 320, 64], ['wire', 320, 64, 432, 64],
      ['wire', 256, 64, 256, 176],
      ['ground', 288, 176, 288, 144],
      ['pushno', 320, 64, 320, 144, { name: 'S1' }], ['wire', 320, 144, 320, 176],
      ['pushnc', 432, 64, 432, 144, { name: 'S0' }], ['wire', 432, 144, 352, 144], ['wire', 352, 144, 352, 176],
      ['motor', 256, 304, 256, 432, { R: 24, In: 1, name: 'M1' }],
      ['ground', 256, 432, 256, 464],
      ['wire', 288, 304, 288, 336], ['wire', 288, 336, 384, 336],
      ['lamp', 384, 336, 384, 432, { Vn: 24, Pn: 2, color: '#ffb300', name: 'H1' }],
      ['ground', 384, 432, 384, 464],
    ],
  },
  {
    cat: 'SPS', name: 'SPS: Ampel als Schrittkette', s: { dt: 1e-3, speed: 1 },
    e: [
      ['text', 48, 0, { text: 'Schalter S1 = Ampel ein. Programm: CASE-Schrittkette mit TON-Timer', size: 14 }],
      ['plc', 400, 240, { code: EX_PLC_AMPEL }],
      ['rail', 224, 64, 224, 32, { V: 24 }],
      ['wire', 224, 64, 256, 64], ['wire', 256, 64, 320, 64],
      ['wire', 256, 64, 256, 176],
      ['ground', 288, 176, 288, 144],
      ['switch', 320, 64, 320, 144, { on: true, name: 'S1' }], ['wire', 320, 144, 320, 176],
      ['wire', 256, 304, 256, 320], ['wire', 256, 320, 160, 320],
      ['lamp', 160, 320, 160, 416, { Vn: 24, Pn: 2, color: '#ff3b30', name: 'Rot' }],
      ['ground', 160, 416, 160, 448],
      ['lamp', 288, 304, 288, 416, { Vn: 24, Pn: 2, color: '#ffcc00', name: 'Gelb' }],
      ['ground', 288, 416, 288, 448],
      ['wire', 320, 304, 320, 320], ['wire', 320, 320, 416, 320],
      ['lamp', 416, 320, 416, 416, { Vn: 24, Pn: 2, color: '#34c759', name: 'Grün' }],
      ['ground', 416, 416, 416, 448],
    ],
  },
  {
    cat: 'SPS', name: 'SPS: Zähler (CTU) und Analogeingang', s: { dt: 1e-3, speed: 1 },
    e: [
      ['text', 48, 0, { text: 'S1 = Sensor (zählt), S2 = Reset. Poti an AI0: > 5 V schaltet H2', size: 14 }],
      ['plc', 400, 240, { code: EX_PLC_ZAEHLER }],
      ['rail', 224, 64, 224, 32, { V: 24 }],
      ['wire', 224, 64, 256, 64], ['wire', 256, 64, 320, 64], ['wire', 320, 64, 432, 64],
      ['wire', 256, 64, 256, 176],
      ['ground', 288, 176, 288, 144],
      ['pushno', 320, 64, 320, 144, { name: 'S1' }], ['wire', 320, 144, 320, 176],
      ['pushno', 432, 64, 432, 144, { name: 'S2' }], ['wire', 432, 144, 352, 144], ['wire', 352, 144, 352, 176],
      ['lamp', 256, 304, 256, 416, { Vn: 24, Pn: 2, color: '#ff3b30', name: 'H1' }],
      ['ground', 256, 416, 256, 448],
      ['wire', 288, 304, 288, 336], ['wire', 288, 336, 384, 336],
      ['lamp', 384, 336, 384, 416, { Vn: 24, Pn: 2, color: '#34c759', name: 'H2' }],
      ['ground', 384, 416, 384, 448],
      ['wire', 512, 304, 512, 336], ['wire', 512, 336, 608, 336], ['wire', 608, 336, 608, 368],
      ['pot', 608, 400, { R: 10000, pos: 0.7 }],
      ['rail', 576, 400, 544, 400, { V: 10 }],
      ['ground', 640, 400, 640, 432],
    ],
  },
  {
    cat: 'VPS / Schütztechnik', name: 'VPS: Schütz-Selbsthaltung', s: { dt: 1e-3, speed: 1 },
    e: [
      ['text', 40, 0, { text: 'Selbsthaltung (aufgelöste Darstellung): S1 = Ein, S0 = Aus', size: 14 }],
      ['rail', 64, 64, 64, 32, { V: 24 }],
      ['wire', 64, 64, 160, 64], ['wire', 160, 64, 320, 64], ['wire', 320, 64, 448, 64], ['wire', 448, 64, 576, 64],
      ['pushnc', 160, 64, 160, 144, { name: 'S0' }],
      ['pushno', 160, 144, 160, 240, { name: 'S1' }],
      ['coil', 160, 240, 160, 336, { name: 'K1' }],
      ['ground', 160, 336, 160, 368],
      ['wire', 160, 144, 224, 144],
      ['contactno', 224, 144, 224, 240, { ref: 'K1', num: '13/14' }],
      ['wire', 224, 240, 160, 240],
      ['contactno', 320, 64, 320, 192, { ref: 'K1', num: '23/24' }],
      ['lamp', 320, 192, 320, 336, { Vn: 24, Pn: 2, color: '#34c759', name: 'H1' }],
      ['ground', 320, 336, 320, 368],
      ['contactno', 448, 64, 448, 192, { ref: 'K1', num: '33/34' }],
      ['motor', 448, 192, 448, 336, { R: 24, In: 1, name: 'M1' }],
      ['ground', 448, 336, 448, 368],
      ['contactnc', 576, 64, 576, 192, { ref: 'K1', num: '21/22' }],
      ['lamp', 576, 192, 576, 336, { Vn: 24, Pn: 2, color: '#ff3b30', name: 'H2' }],
      ['ground', 576, 336, 576, 368],
    ],
  },
  {
    cat: 'VPS / Schütztechnik', name: 'VPS: Treppenhauslicht (Zeitrelais)', s: { dt: 1e-3, speed: 1 },
    e: [
      ['text', 40, 0, { text: 'Kurz auf S1 tippen: Licht bleibt 5 s an (abfallverzögertes Zeitrelais KT1)', size: 14 }],
      ['rail', 64, 64, 64, 32, { V: 24 }],
      ['wire', 64, 64, 160, 64], ['wire', 160, 64, 320, 64],
      ['pushno', 160, 64, 160, 192, { name: 'S1' }],
      ['coil', 160, 192, 160, 320, { name: 'KT1', mode: 'tof', T: 5 }],
      ['ground', 160, 320, 160, 352],
      ['contactno', 320, 64, 320, 192, { ref: 'KT1', num: '17/18' }],
      ['lamp', 320, 192, 320, 320, { Vn: 24, Pn: 5, name: 'E1' }],
      ['ground', 320, 320, 320, 352],
    ],
  },
  {
    cat: 'VPS / Schütztechnik', name: 'VPS: Wendeschützschaltung mit Verriegelung', s: { dt: 1e-3, speed: 1 },
    e: [
      ['text', 40, 0, { text: 'Wendeschaltung: S1 = Rechtslauf, S2 = Linkslauf, S0 = Stopp. Öffner verriegeln gegenseitig.', size: 14 }],
      ['rail', 64, 64, 64, 32, { V: 24 }],
      ['wire', 64, 64, 160, 64], ['wire', 160, 64, 512, 64], ['wire', 512, 64, 640, 64],
      ['pushnc', 160, 64, 160, 128, { name: 'S0' }],
      ['pushno', 160, 128, 160, 224, { name: 'S1' }],
      ['contactnc', 160, 224, 160, 304, { ref: 'K2', num: '21/22' }],
      ['coil', 160, 304, 160, 400, { name: 'K1' }],
      ['ground', 160, 400, 160, 432],
      ['wire', 160, 128, 224, 128],
      ['contactno', 224, 128, 224, 224, { ref: 'K1', num: '13/14' }],
      ['wire', 224, 224, 160, 224],
      ['wire', 224, 128, 320, 128],
      ['pushno', 320, 128, 320, 224, { name: 'S2' }],
      ['contactnc', 320, 224, 320, 304, { ref: 'K1', num: '21/22' }],
      ['coil', 320, 304, 320, 400, { name: 'K2' }],
      ['ground', 320, 400, 320, 432],
      ['wire', 320, 128, 384, 128],
      ['contactno', 384, 128, 384, 224, { ref: 'K2', num: '13/14' }],
      ['wire', 384, 224, 320, 224],
      ['contactno', 512, 64, 512, 160, { ref: 'K1', num: '1/2' }],
      ['contactno', 640, 64, 640, 160, { ref: 'K2', num: '1/2' }],
      ['wire', 512, 160, 512, 224], ['wire', 640, 160, 640, 224],
      ['motor', 512, 224, 640, 224, { R: 24, In: 1, name: 'M1' }],
      ['contactno', 512, 224, 512, 320, { ref: 'K2', num: '3/4' }],
      ['contactno', 640, 224, 640, 320, { ref: 'K1', num: '3/4' }],
      ['ground', 512, 320, 512, 352], ['ground', 640, 320, 640, 352],
    ],
  },
];
