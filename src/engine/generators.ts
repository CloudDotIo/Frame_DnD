import { cryptoRandomInt } from './diceEngine';

function pick<T>(arr: readonly T[]): T {
  return arr[cryptoRandomInt(0, arr.length - 1)];
}

export interface GeneratedNpc {
  name: string;
  species: string;
  role: string;
  trait: string;
  voice: string;
  secret: string;
}

const FIRST_NAMES = [
  'Alaric', 'Brynja', 'Cassian', 'Dorian', 'Elowen', 'Fenris', 'Garrick', 'Helena',
  'Ivor', 'Jorunn', 'Kaelen', 'Lysandra', 'Maren', 'Nyx', 'Orin', 'Petra', 'Quentin',
  'Rowan', 'Seraphina', 'Torben', 'Ulrike', 'Vesper', 'Willem', 'Yara',
];

const LAST_NAMES = [
  'Eisenbruch', 'Silberweide', 'Krähenfuß', 'Bernstein', 'Sturmklinge', 'Aschenfeld',
  'Dornenkrone', 'Nachtwacht', 'Kupferkessel', 'Sternenlicht', 'Nebeltal', 'Fuchsauge',
  'Goldhammer', 'Moosbach', 'Schattenfels', 'Falkenhorst',
];

const SPECIES = ['Mensch', 'Hoch-Elf', 'Gebirgszwerg', 'Halbling', 'Tiefling', 'Gnom', 'Drachenblütiger', 'Halb-Ork'];
const ROLES = [
  'Kartografin', 'Schmied', 'Kräuterkundige', 'Wachhauptmann', 'Archivar', 'Schmuggler',
  'Alchemistin', 'Hafenmeister', 'Barde im Ruhestand', 'Laternenanzünder', 'Reliquienhändler',
];
const TRAITS = [
  'Poliert nervös einen alten Messingkompass',
  'Notiert sich fast jedes gesprochene Wort in einem kleinen Buch',
  'Hat eine silberne Narbe über der linken Braue',
  'Riecht nach Zimt, Ozongeruch und altem Pergament',
  'Lacht stets zwei Sekunden zu spät',
  'Trägt drei verschiedene Schlüsselringe, von denen keiner passt',
];
const VOICES = [
  'Rau und flüsternd, als stünde jemand hinter der Tür',
  'Warm, singend mit leichtem Hafen-Akzent',
  'Präzise, schnell und leicht ungeduldig',
  'Tief, bedächtig, macht lange Pausen vor jedem Verb',
  'Übertrieben höflich, doch mit eisigem Unterton',
];
const SECRETS = [
  'Schuldet der Diebesgilde 400 Goldmünzen und will heute Nacht fliehen.',
  'Ist in Wahrheit ein Spion eines rivalisierenden Fürstenhauses.',
  'Besitzt eine versiegelte Sternenkarte, die den Eingang zu einer versunkenen Gruft zeigt.',
  'Hat versehentlich einen Pakt mit einem niederen Fey-Wesen geschlossen.',
  'Versteckt ein gestohlenes magisches Amulett im doppelten Boden eines Weinfasses.',
];

export function generateNpc(): GeneratedNpc {
  return {
    name: `${pick(FIRST_NAMES)} ${pick(LAST_NAMES)}`,
    species: pick(SPECIES),
    role: pick(ROLES),
    trait: pick(TRAITS),
    voice: pick(VOICES),
    secret: pick(SECRETS),
  };
}

export interface GeneratedTavern {
  name: string;
  keeper: string;
  atmosphere: string;
  specialty: string;
  rumor: string;
}

const TAVERN_ADJ = ['Zum Rostigen', 'Zur Goldenen', 'Zum Blinden', 'Zur Schiefen', 'Zum Flüsternden', 'Zum Eisernen', 'Zur Mondbeschienenen'];
const TAVERN_NOUN = ['Anker', 'Laterne', 'Greif', 'Sanduhr', 'Krähe', 'Fass', 'Kompass', 'Kelch', 'Eule'];
const ATMOSPHERES = [
  'Dichter Pfeifenrauch, knisternder Kamin und leises Würfelklappern in den Nischen.',
  'Überfüllt mit Söldnern; ein einäugiger Lautenspieler singt Balladen über alte Kriege.',
  'Erstaunlich sauber, gedämpfte Gespräche — hier werden diskrete Geschäfte gemacht.',
  'Regen trommelt gegen bleiverglaste Fenster, während ein Kessel Wildragout duftet.',
];
const SPECIALTIES = [
  'Gewürzter Honigmet (4 SM) & geräucherter Hirschrücken (1 GM)',
  'Zwergisches Schwarzbier „Amboss-Trank“ (5 SM) & Zwiebelsuppe im Brotlaib (6 SM)',
  'Elfischer Silberwein (2 GM) & gebackene Feigen mit Ziegenkäse (8 SM)',
  'Feuriger Hafen-Rum (3 SM) & gesalzener Kabeljau mit Knoblauchbrot (5 SM)',
];
const RUMORS = [
  'Seit drei Nächten schweben smaragdgrüne Lichter über dem alten Observatorium im Norden.',
  'Eine Karawane der Messing-Gilde verschwand spurlos — nur die Zugochsen kehrten unverletzt zurück.',
  'Im Brunnen des Marktplatzes hört man bei Neumond leises Glockengeläut aus der Tiefe.',
  'Der neue Hauptmann der Stadtwache bezahlt Söldner in antiken Münzen eines gefallenen Reichs.',
  'Ein Wanderhändler verkauft Spiegel, in denen man angeblich seinen größten Feind sieht.',
];

export function generateTavern(): GeneratedTavern {
  return {
    name: `${pick(TAVERN_ADJ)} ${pick(TAVERN_NOUN)}`,
    keeper: `${pick(FIRST_NAMES)} ${pick(LAST_NAMES)} (${pick(SPECIES)})`,
    atmosphere: pick(ATMOSPHERES),
    specialty: pick(SPECIALTIES),
    rumor: pick(RUMORS),
  };
}

export function generateWeather(): { weather: string; travelEffect: string } {
  const options = [
    { weather: 'Klarer Sternenhimmel & kühle Brise', travelEffect: 'Normale Sicht & Reisetempo' },
    { weather: 'Dichter Bodennebel', travelEffect: 'Sichtweite stark eingeschränkt (>60 ft leicht verschleiert)' },
    { weather: 'Peitschender Herbstregen', travelEffect: 'Nachteil auf Wahrnehmung (Hören/Sehen), offene Flammen gefährdet' },
    { weather: 'Aufziehendes Gewitter mit Fernblitzen', travelEffect: 'Schwieriges Gelände auf unbefestigten Wegen' },
    { weather: 'Schneegestöber & beißender Nordwind', travelEffect: 'Erschöpfungs-Save (KON SG 10) ohne Winterkleidung' },
    { weather: 'Drückende Sommerhitze', travelEffect: 'Doppelter Wasserverbrauch pro Reisetag' },
  ];
  return pick(options);
}

export function generateRumor(): string {
  return pick(RUMORS);
}

export interface GeneratedLoot {
  tierLabel: string;
  coins: { cp: number; sp: number; gp: number; pp: number };
  valuables: string[];
  magicItems: string[];
}

const ART_OBJECTS = [
  'Silberner Siegelring mit Onyx-Einlage (25 GM)',
  'Elfenbein-Würfelset in Samtetui (50 GM)',
  'Vergoldetes Astrolabium im Taschenformat (100 GM)',
  'Karmesinroter Rubin in Messingfassung (250 GM)',
  'Antike Sternenkarte auf Pergament in Bronzeröhre (150 GM)',
  'Obsidian-Statuette einer Eule mit Smaragdaugen (400 GM)',
];

const SRD_MAGIC_LOOT_BY_TIER: Record<number, string[]> = {
  1: [
    'Heiltrank (2d4+2 TP)',
    'Schriftrolle: Magisches Geschoss (Grad 1)',
    'Schriftrolle: Schild (Grad 1)',
    'Nimmervoller Beutel (Bag of Holding)',
    'Driftkugel (Driftglobe)',
    'Stiefel der Elfenart',
  ],
  2: [
    'Großer Heiltrank (4d4+4 TP)',
    'Waffe +1 (Langschwert oder Kurzbogen)',
    'Umhang des Schutzes (+1 RK & Rettungswürfe)',
    'Schild +1',
    'Zauberstab der Magischen Geschosse (7 Ladungen)',
    'Amulett der Gesundheit (KON → 19)',
  ],
  3: [
    'Überlegener Heiltrank (8d4+8 TP)',
    'Waffe +2',
    'Ring des Schutzes (+1 RK & Rettungswürfe)',
    'Flammenzunge-Langschwert (+2d6 Feuer)',
    'Stab der Macht (Staff of Power)',
  ],
  4: [
    'Höchster Heiltrank (10d4+20 TP)',
    'Waffe +3',
    'Plattenrüstung +2',
    'Umhang der Unsichtbarkeit',
    'Glücksklinge (Luck Blade)',
  ],
};

export function generateLoot(crTier: 1 | 2 | 3 | 4): GeneratedLoot {
  const tierNames = {
    1: 'CR 0–4 (Niedriger Hort)',
    2: 'CR 5–10 (Mittlerer Hort)',
    3: 'CR 11–16 (Mächtiger Hort)',
    4: 'CR 17+ (Legendärer Hort)',
  };

  const mult = crTier === 1 ? 1 : crTier === 2 ? 6 : crTier === 3 ? 25 : 90;
  const coins = {
    cp: cryptoRandomInt(20, 120) * mult,
    sp: cryptoRandomInt(15, 90) * mult,
    gp: cryptoRandomInt(10, 65) * mult,
    pp: crTier >= 2 ? cryptoRandomInt(2, 18) * (crTier - 1) : 0,
  };

  const valuableCount = cryptoRandomInt(1, Math.min(3, crTier + 1));
  const valuables = Array.from({ length: valuableCount }, () => pick(ART_OBJECTS));
  const magicPool = SRD_MAGIC_LOOT_BY_TIER[crTier];
  const magicCount = crTier === 1 ? 1 : cryptoRandomInt(1, 2);
  const magicItems = Array.from({ length: magicCount }, () => pick(magicPool));

  return {
    tierLabel: tierNames[crTier],
    coins,
    valuables,
    magicItems,
  };
}
