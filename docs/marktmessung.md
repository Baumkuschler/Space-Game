# Messwerte aus dem Spielvideo vom 08.12.2026 (0.6.1-alpha)

Quelle: Alex' Bildschirmaufnahme (7 min), Schiff GX3, System tau Ceti. Alle Zahlen vom Bildschirm abgelesen.

## Markt: Station Mistral, „Kesslers Laden“ (Handelsstation, tau Ceti)

**Preise bei normalem Lager:** Kaufen = Grundpreis × 1,15, Verkaufen = Grundpreis × 0,85 (auf ±1 Cr bei allen
20 geprüften Waren, z. B. Emitter 3.968 / 2.932, Sprungantrieb I 200.000 / 147.826). Verkaufen ÷ Kaufen ist immer 0,739.
Kauf- und Verkaufspreis bewegen sich gemeinsam.

**Preis hängt nur vom Lagerbestand ab.** Jedes verkaufte Stück erhöht den Bestand um 1. Alle Messpunkte
(5 Waren, 59 Einzelpreise, 15 Gesamtsummen der Verkaufsvorschau) passen auf ±1 Cr zu

    Verkaufspreis(Bestand) = 0,85 × Grundpreis × √((Normalbestand + 3) ÷ (Bestand + 3))

(Gesamtsummen auf ±0,3 %). Der Exponent 0,5 und der Versatz 3 sind gefittet, nicht offiziell.

| Ware | Normalbestand | Höchstbestand (Markt nimmt nicht mehr) | Messpunkte Bestand → Verkaufspreis |
|---|---|---|---|
| Kabelbaum S I | 5 | 30 | 5→935, 6→881, 9→763, 11→706; 25 Stück = 15.652 Cr |
| Leiterkabel | 60 | 400 | 60→314, 70→292, 85→266; 340 Stück = 60.531 Cr |
| Schaltkreise | 40 | 300 | 40→675, 55→581, 72→511; 260 Stück = 96.509 Cr |
| Spulen | 40 | ≥ 262 | 40→722, 45→683; 222 Stück = 92.226 Cr |
| Läufe | 30 | 200 | 30→1.258, 40→1.102, 50→992, 60→910; 170 Stück = 123.197 Cr |

Weitere Normalbestände aus der Tabelle: Strukturplatten 60, Träger/Präzisionslinse/Harte Fokuslinse/Emitter/
Speicherzellen/Photozellen 40, Düsen 30, Antrieb I 5, Antrieb II 2 (nur Ankauf), Sprungantrieb I 1.

**Erholung:** Das Lager springt in Schritten zurück, nicht gleitend. Beobachtet zweimal im Abstand von ~60 s:
Läufe 48 → 30 und 50 → 30, Spulen 45 → 40 im selben Moment; einmal Läufe 60 → 40. Schritt höchstens ~20 Stück
(bei Läufe = 10 % des Höchstbestands). Zwischen den Sprüngen bleibt der Preis exakt gleich. Nur eine Station
und wenige Minuten beobachtet, daher Intervall und Schrittgröße unsicher.

## Schiff GX3 (Antrieb I, Kabelbaum S I)
- Dynamo 120 kW bei Vollschub, also Faktor 1 (bestätigt). Bei 10 % Schub +12 kW, Treibstoff 0,002 E/s.
- Warp 1,5 E + 3,0 E je AU, Socket −2,0 % − 1,5 % je AU (wie Antrieb I im Weasel). Reichweite 131,5 AU bei 395,9 E.
- Fracht 3.000 m³ → 7.500 m³ mit 3 × Frachtraumerweiterung II: die drei +50 % addieren sich voll.
- CPU 46/95, Netz 41/150, Grundlast 18 kW, Kabelbaum-Verlust 8 %: alles wie im Rechner.
- Solar an Fabrik Amboss: 2 Zellen +223 / 240 kW (Anzeige „1 AU“), also 111,5 kW je Zelle.

## tau Ceti: Orte und Abstände (von Fabrik Amboss aus)
Raffinerie Vulkan 0,35 AU · Weltraumlift tau Ceti h 0,57 AU · Station Mistral (Handelsstation) 0,76 AU ·
Werft tau Ceti 1,00 AU · Sternentor CET-S01 4,61 AU.

Sternenkarte: Verbindungen tau Ceti–40 Eridani B, tau Ceti–Procyon, 40 Eridani B–Procyon, 40 Eridani B–epsilon Eridani
(PvP-Gebiet). Abstände zwischen den Systemen zeigt die Karte nicht.

## Warp (Fabrik Amboss → Station Mistral, 0,76 AU)
Route berechnen ~9 s, dann ~38 s Warp: Tempo steigt etwa ×2,7 je Sekunde (114 m/s → ~0,3 AU/s),
bremst dann ab (Tempo ≈ Restweg je Sekunde). Gesamt ~47 s. Warp-Treibstoff 3,8 E (= 1,5 + 3 × 0,76).

## Raffinerie Vulkan
Eisen-Nickel-Erz schmelzen: 40 Erz → 25 Eisen + 7 Nickel, 40 s je Durchgang, Ausbeute 90 %, Gebühr 722 Cr
(stimmt mit den Rezeptdaten überein).

## Im Rechner (seit 08.12.2026)
Mengenabschlag rechnet mit der Wurzelkurve oben (`sellRev`, `depth`, `nstock` in js/core.js); Normalbestand gemessen
(Tabelle `NSTOCK`), sonst 40 Stück oder eigener Eintrag im Tab „Preise“. Der Markt nimmt bis zum Wiki-Mindestpreis.
Tab „Verkaufswert“ zeigt Portionsgröße je Ware für eine wählbare Verlust-Grenze (`sellBatch`, `batchPlan`).

## Station Levante (40 Eridani B, Markt „Eleonores Laden“), 09.12.2026

Screenshots von Alex, alle Waren der Liste. Ergebnis:

- Bei normalem Lager sind Kauf- und Verkaufspreis genau wie in tau Ceti: Kauf = Grundpreis × 1,15, Verkauf = Grundpreis × 0,85.
  Es gibt keinen Aufschlag je System. Handel zwischen Systemen lohnt sich nur, wenn ein Markt deutlich voller oder leerer ist als normal.
- Wo der Preis genau 85 % beträgt, ist der angezeigte Bestand der Normalbestand. So abgelesen: Silikatgestein 16.000, Eisen-Nickel-Erz 8.000,
  Kohlenstoff-Chondrit 8.000, Kometeneis 1.000, Silizium 300, Sauerstoff 400, Kohlenstoff 300, Eisen 1.800, Nickel 600, Wasser 300,
  Aluminium 200, Schwefel 200, Deuterium 200, Fokuslinse 30, Antriebskern/Steuereinheit/Energieblock/Rumpfsegment 20, Treibstoff 400,
  Sprungtank 60, Geschosse und Falke 1.000, Strukturpaste 40, Module 1 bis 5.
- Läufe standen bei 55 statt 30 Stück und kosteten 948 Cr: genau die Formel 1.258 × √(33 ÷ 58) = 949 Cr.
- Aus dem Preis zurückgerechnet (Bestand nicht normal): Helium-3-Eis ≈ 540, Helium-3 ≈ 55, Schlacke ≈ 450, Naniten-Paste ≈ 5.400.
