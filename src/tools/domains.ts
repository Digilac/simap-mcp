/**
 * Lines of business, each with the official codes that buyers use for it.
 *
 * simap has no such filter: it only knows nomenclature codes. The choice of
 * codes is ours, checked against real calls for tenders. What it relies on:
 *
 * - A code also matches every code below it (BKP `24` matches `244`).
 * - CPV and BKP codes add up: a tender needs one of them, not one of each.
 *   Buyers of construction work often give the broad CPV `45000000` and put the
 *   trade in the BKP code, so construction trades need both.
 * - BKP has the building services twice: in group 2 for the building itself, in
 *   group 3 for the equipment of its users (`24` and `34` for heating).
 * - simap ignores a code that does not exist. `tests/live/` checks each one.
 *
 * To keep a domain narrow, give it the codes of its trade and not those of the
 * whole division: CPV `45110000`, for instance, would bring gardening into
 * demolition.
 */

import type { Language } from "../types/index.js";

export interface Domain {
  /** Name and common trade words, in each language. */
  names: Record<Language, string>;
  cpvCodes: readonly string[];
  bkpCodes: readonly string[];
}

function domain(
  names: Domain["names"],
  cpvCodes: readonly string[],
  bkpCodes: readonly string[] = []
): Domain {
  return { names, cpvCodes, bkpCodes };
}

export const DOMAINS = {
  // Construction trades
  demolition_excavation: domain(
    {
      de: "Abbruch, Rückbau, Aushub",
      fr: "Démolition, terrassement, excavation",
      it: "Demolizione, scavo, sterro",
      en: "Demolition, excavation, earthworks",
    },
    ["45111000", "45112400", "45112500"],
    ["11", "20"]
  ),
  special_foundations: domain(
    {
      de: "Spezialtiefbau, Pfähle, Baugrubensicherung",
      fr: "Travaux spéciaux, pieux, enceintes de fouilles",
      it: "Fondazioni speciali, pali, opere di sostegno",
      en: "Special foundations, piling, shoring",
    },
    ["45262200"],
    ["17"]
  ),
  masonry_concrete: domain(
    {
      de: "Baumeister, Maurer- und Betonarbeiten, Gerüste",
      fr: "Maçonnerie, béton armé, gros œuvre, échafaudages",
      it: "Impresario costruttore, muratura, calcestruzzo, ponteggi",
      en: "Masonry, concrete, structural works, scaffolding",
    },
    ["45223220", "45223500", "45262100", "45262300", "45262500"],
    ["211", "212"]
  ),
  timber_construction: domain(
    {
      de: "Holzbau, Zimmerei",
      fr: "Construction en bois, charpente",
      it: "Costruzione in legno, carpenteria in legno",
      en: "Timber construction, carpentry",
    },
    ["45261100", "45422000"],
    ["214"]
  ),
  metal_construction: domain(
    {
      de: "Stahlbau, Metallbau, Schlosserarbeiten",
      fr: "Charpente métallique, serrurerie, ouvrages métalliques",
      it: "Costruzione in acciaio, opere da fabbro, metalcostruzione",
      en: "Steel construction, metalwork, ironwork",
    },
    ["45223100", "45223210", "45262400", "45262670", "45421160"],
    ["213", "272"]
  ),
  roofing: domain(
    {
      de: "Bedachung, Spenglerei, Flachdach",
      fr: "Couverture, ferblanterie, toiture plate",
      it: "Copertura di tetti, lattoneria, tetti piani",
      en: "Roofing, tinsmith work, flat roofs",
    },
    ["45261200", "45261300", "45261400", "45261900"],
    ["222", "224"]
  ),
  facades: domain(
    {
      de: "Fassadenbau, Fassadenputz, Aussenwärmedämmung",
      fr: "Façades, crépissage, isolation périphérique",
      it: "Facciate, intonaco esterno, cappotto termico",
      en: "Facades, external render, external insulation",
    },
    ["45262650", "45443000"],
    ["215", "226"]
  ),
  insulation_waterproofing: domain(
    {
      de: "Dämmungen, Abdichtungen, Brandschutzverkleidungen",
      fr: "Isolation, étanchéité, protection incendie passive",
      it: "Isolamento, impermeabilizzazione, protezione antincendio passiva",
      en: "Insulation, waterproofing, passive fire protection",
    },
    ["45261420", "45320000", "45343100"],
    ["225"]
  ),
  windows_doors: domain(
    {
      de: "Fenster, Aussentüren, Tore, Storen",
      fr: "Fenêtres, portes extérieures, portails, stores",
      it: "Finestre, porte esterne, portoni, tende da sole",
      en: "Windows, external doors, gates, blinds",
    },
    ["45421110", "45421130", "45421142", "45421143", "45421144", "45421145", "45421148"],
    ["221", "228"]
  ),
  joinery: domain(
    {
      de: "Schreinerei, Innentüren, Innenausbau in Holz",
      fr: "Menuiserie intérieure, ébénisterie, agencements",
      it: "Falegnameria, porte interne, arredi su misura",
      en: "Joinery, interior doors, fitted furniture",
    },
    ["45421150"],
    ["273"]
  ),
  painting_plastering: domain(
    {
      de: "Malerei, Gipserei, Putzarbeiten",
      fr: "Peinture, plâtrerie",
      it: "Pittura, gessatura, intonaco interno",
      en: "Painting, plastering",
    },
    ["45410000", "45442000"],
    ["227", "271", "285"]
  ),
  flooring_tiling: domain(
    {
      de: "Bodenbeläge, Unterlagsböden, Plattenarbeiten",
      fr: "Revêtements de sols et de parois, chapes, carrelage",
      it: "Pavimenti, betoncini, piastrelle, rivestimenti",
      en: "Flooring, screeds, tiling, wall coverings",
    },
    ["45262320", "45430000"],
    ["281", "282"]
  ),
  electrical: domain(
    {
      de: "Elektroanlagen, Beleuchtung, Photovoltaik",
      fr: "Installations électriques, éclairage, photovoltaïque",
      it: "Impianti elettrici, illuminazione, fotovoltaico",
      en: "Electrical installations, lighting, photovoltaics",
    },
    ["45310000"],
    ["23", "33"]
  ),
  hvac: domain(
    {
      de: "Heizung, Lüftung, Klima, Kälte (HLK), Gebäudeautomation",
      fr: "Chauffage, ventilation, climatisation (CVC), automatismes du bâtiment",
      it: "Riscaldamento, ventilazione, climatizzazione (RVC), automazione degli edifici",
      en: "Heating, ventilation, air conditioning (HVAC), building automation",
    },
    ["45331000"],
    ["24", "34", "237", "337"]
  ),
  plumbing: domain(
    {
      de: "Sanitäranlagen, Sanitärleitungen, Küchen",
      fr: "Installations sanitaires, conduites, cuisines",
      it: "Impianti sanitari, condotte, cucine",
      en: "Plumbing, sanitary installations, kitchens",
    },
    ["45332000"],
    ["25", "35"]
  ),
  elevators: domain(
    {
      de: "Aufzüge, Lifte, Rolltreppen",
      fr: "Ascenseurs, monte-charges, escaliers mécaniques",
      it: "Ascensori, montacarichi, scale mobili",
      en: "Elevators, goods lifts, escalators",
    },
    ["42416000", "45313000", "50750000"],
    ["261", "262", "361", "362"]
  ),
  landscaping: domain(
    {
      de: "Garten- und Landschaftsbau, Grünpflege, Sportplätze",
      fr: "Aménagements extérieurs, paysagisme, entretien des espaces verts",
      it: "Giardinaggio, sistemazione esterna, manutenzione del verde",
      en: "Landscaping, gardening, maintenance of green spaces",
    },
    ["45112700", "77300000"],
    ["42"]
  ),
  civil_engineering: domain(
    {
      de: "Tiefbau, Strassenbau, Werkleitungen, Wasserbau, Brücken",
      fr: "Génie civil, routes, conduites, aménagement de cours d'eau, ponts",
      it: "Genio civile, strade, condotte, opere idrauliche, ponti",
      en: "Civil engineering, roads, pipelines, hydraulic works, bridges",
    },
    ["45220000", "45230000", "45240000"],
    ["46", "47", "48"]
  ),
  water_wastewater: domain(
    {
      de: "Wasserversorgung, Abwasser, Kanalisation, ARA",
      fr: "Eau potable, eaux usées, canalisations, STEP",
      it: "Acqua potabile, acque reflue, canalizzazioni, IDA",
      en: "Drinking water, wastewater, sewers, treatment plants",
    },
    ["45231300", "45232150", "45232400", "45252100", "45252200", "90400000"]
  ),
  railway: domain(
    {
      de: "Bahnbau, Gleise, Rollmaterial, Bahntechnik",
      fr: "Voies ferrées, matériel roulant, technique ferroviaire",
      it: "Binari, materiale rotabile, tecnica ferroviaria",
      en: "Railway construction, track, rolling stock, railway systems",
    },
    ["34600000", "34940000", "45234100"]
  ),
  // Planning
  architecture: domain(
    {
      de: "Architektur, Generalplanung",
      fr: "Architecture, planification générale",
      it: "Architettura, progettazione generale",
      en: "Architecture, general planning",
    },
    ["71200000"],
    ["291"]
  ),
  engineering: domain(
    {
      de: "Ingenieurleistungen: Bau, Elektro, HLK, Sanitär, Verkehr",
      fr: "Ingénierie : civil, électricité, CVC, sanitaire, transports",
      it: "Ingegneria: civile, elettrica, RVC, sanitaria, trasporti",
      en: "Engineering: civil, electrical, HVAC, sanitary, transport",
    },
    ["71300000"],
    ["292", "293", "294", "295"]
  ),
  surveying_geology: domain(
    {
      de: "Vermessung, Geologie, Geotechnik, Geodaten",
      fr: "Géomètre, géologie, géotechnique, géodonnées",
      it: "Misurazioni, geologia, geotecnica, geodati",
      en: "Surveying, geology, geotechnics, geodata",
    },
    ["71332000", "71351000", "71352000", "71353000", "71354000", "71355000"],
    ["297.0", "297.1"]
  ),
  urban_landscape_planning: domain(
    {
      de: "Raumplanung, Städtebau, Landschaftsarchitektur",
      fr: "Aménagement du territoire, urbanisme, architecture paysagère",
      it: "Pianificazione del territorio, urbanistica, architettura del paesaggio",
      en: "Spatial planning, urban planning, landscape architecture",
    },
    ["71400000"],
    ["296"]
  ),
  construction_management: domain(
    {
      de: "Bauherrenunterstützung, Bauleitung, Bauherrenvertretung",
      fr: "Assistance au maître d'ouvrage (BAMO), direction des travaux",
      it: "Supporto al committente, direzione lavori",
      en: "Client's representative, construction management and supervision",
    },
    ["71500000"]
  ),
  // Technology
  it: domain(
    {
      de: "Informatik, Software, Cloud, Computer",
      fr: "Informatique, logiciels, cloud, ordinateurs",
      it: "Informatica, software, cloud, computer",
      en: "IT services, software, cloud, computers",
    },
    ["30200000", "48000000", "72000000"]
  ),
  telecom_audiovisual: domain(
    {
      de: "Telekommunikation, Netzwerke, Audio und Video",
      fr: "Télécommunications, réseaux, audiovisuel",
      it: "Telecomunicazioni, reti, audiovisivi",
      en: "Telecommunications, networks, audio and video",
    },
    ["32000000", "64200000"]
  ),
  laboratory_measuring: domain(
    {
      de: "Laborgeräte, Messgeräte, Zähler",
      fr: "Équipements de laboratoire, instruments de mesure, compteurs",
      it: "Apparecchi di laboratorio, strumenti di misura, contatori",
      en: "Laboratory equipment, measuring instruments, meters",
    },
    ["38000000"]
  ),
  medical_supplies: domain(
    {
      de: "Medizintechnik, Arzneimittel, Hygienematerial",
      fr: "Matériel médical, médicaments, produits d'hygiène",
      it: "Tecnica medica, medicamenti, materiale igienico",
      en: "Medical equipment, medicines, hygiene products",
    },
    ["33000000"]
  ),
  energy_fuel: domain(
    {
      de: "Strom, Treibstoff, Holzpellets, Fernwärme, Solarmodule",
      fr: "Électricité, carburants, pellets, chauffage à distance, panneaux solaires",
      it: "Elettricità, carburanti, pellet, teleriscaldamento, pannelli solari",
      en: "Electricity, fuel, wood pellets, district heating, solar panels",
    },
    ["09000000"]
  ),
  // Services
  cleaning: domain(
    {
      de: "Reinigung, Baureinigung, Hygienedienste",
      fr: "Nettoyage, nettoyage de chantier, services d'hygiène",
      it: "Pulizia, pulizia di cantiere, servizi d'igiene",
      en: "Cleaning, construction cleaning, hygiene services",
    },
    ["45452000", "90900000"],
    ["287"]
  ),
  waste: domain(
    {
      de: "Abfallentsorgung, Kehrichtabfuhr, Recycling",
      fr: "Collecte et élimination des déchets, recyclage",
      it: "Raccolta e smaltimento dei rifiuti, riciclaggio",
      en: "Waste collection and disposal, recycling",
    },
    ["90500000"]
  ),
  environment: domain(
    {
      de: "Umweltschutz, Altlasten, Umweltberatung",
      fr: "Protection de l'environnement, sites contaminés, conseil environnemental",
      it: "Protezione dell'ambiente, siti contaminati, consulenza ambientale",
      en: "Environmental protection, contaminated sites, environmental advice",
    },
    ["90700000"],
    ["113"]
  ),
  forestry: domain(
    {
      de: "Forstwirtschaft, Waldpflege, Holzernte",
      fr: "Sylviculture, entretien des forêts, bûcheronnage",
      it: "Selvicoltura, cura del bosco, taglio del legname",
      en: "Forestry, woodland management, logging",
    },
    ["77200000"]
  ),
  security_services: domain(
    {
      de: "Sicherheitsdienst, Bewachung",
      fr: "Services de sécurité, surveillance",
      it: "Servizi di sicurezza, sorveglianza",
      en: "Security services, guarding",
    },
    ["79700000"]
  ),
  transport: domain(
    {
      de: "Personentransport, Schülertransport, Gütertransport",
      fr: "Transport de personnes, transports scolaires, marchandises",
      it: "Trasporto di persone, trasporto scolastico, merci",
      en: "Passenger transport, school transport, freight",
    },
    ["60000000"]
  ),
  food_catering: domain(
    {
      de: "Lebensmittel, Verpflegung, Catering, Kantine",
      fr: "Denrées alimentaires, restauration collective, traiteur",
      it: "Alimentari, ristorazione collettiva, mensa",
      en: "Food, catering, canteens",
    },
    ["15000000", "55300000", "55400000", "55500000"]
  ),
  management_consulting: domain(
    {
      de: "Unternehmensberatung, Projektmanagement, Organisation",
      fr: "Conseil en gestion, gestion de projet, organisation",
      it: "Consulenza aziendale, gestione di progetti, organizzazione",
      en: "Management consulting, project management, organization",
    },
    ["79400000"]
  ),
  legal_finance_insurance: domain(
    {
      de: "Recht, Revision, Buchhaltung, Finanzen, Versicherungen",
      fr: "Droit, révision, comptabilité, finances, assurances",
      it: "Diritto, revisione, contabilità, finanze, assicurazioni",
      en: "Legal services, audit, accounting, finance, insurance",
    },
    ["66000000", "79100000", "79200000"]
  ),
  communication_printing: domain(
    {
      de: "Werbung, Marketing, Kampagnen, Druck",
      fr: "Publicité, marketing, campagnes, impression",
      it: "Pubblicità, marketing, campagne, stampa",
      en: "Advertising, marketing, campaigns, printing",
    },
    ["22000000", "79340000", "79800000"]
  ),
  staffing: domain(
    {
      de: "Personalverleih, Personalvermittlung",
      fr: "Location de services, mise à disposition et recrutement de personnel",
      it: "Fornitura di personale a prestito, reclutamento",
      en: "Staff leasing, recruitment",
    },
    ["79600000"]
  ),
  training: domain(
    {
      de: "Aus- und Weiterbildung, Kurse",
      fr: "Formation, cours",
      it: "Formazione, corsi",
      en: "Training, courses",
    },
    ["80000000"]
  ),
  health_social: domain(
    {
      de: "Gesundheits- und Sozialdienste, Betreuung",
      fr: "Services de santé et services sociaux, prise en charge",
      it: "Servizi sanitari e sociali, assistenza",
      en: "Health and social services, care",
    },
    ["85000000"]
  ),
  // Supplies
  vehicles: domain(
    {
      de: "Fahrzeuge, Lastwagen, Busse, Feuerwehrfahrzeuge",
      fr: "Véhicules, camions, bus, véhicules du feu",
      it: "Veicoli, autocarri, autobus, veicoli dei pompieri",
      en: "Vehicles, trucks, buses, fire engines",
    },
    ["34100000"]
  ),
  furniture: domain(
    {
      de: "Möbel, Büromobiliar, Schulmobiliar",
      fr: "Meubles, mobilier de bureau, mobilier scolaire",
      it: "Mobili, mobili per ufficio, mobili scolastici",
      en: "Furniture, office furniture, school furniture",
    },
    ["39100000"],
    ["90"]
  ),
  safety_equipment: domain(
    {
      de: "Ausrüstung für Feuerwehr, Polizei und Sicherheit",
      fr: "Équipement de sécurité, de police et de lutte contre l'incendie",
      it: "Equipaggiamento di sicurezza, polizia e pompieri",
      en: "Safety, police and firefighting equipment",
    },
    ["35100000", "35200000", "35810000"]
  ),
  clothing: domain(
    {
      de: "Kleidung, Uniformen, Schutzkleidung",
      fr: "Vêtements, uniformes, vêtements de protection",
      it: "Abbigliamento, uniformi, indumenti protettivi",
      en: "Clothing, uniforms, protective clothing",
    },
    ["18000000"]
  ),
} satisfies Record<string, Domain>;

export type DomainId = keyof typeof DOMAINS;

/** Every domain identifier, in the order of the table. */
export const DOMAIN_IDS = Object.keys(DOMAINS) as [DomainId, ...DomainId[]];

/** The CPV and BKP codes of several domains, without duplicates. */
export function domainCodes(ids: readonly DomainId[]): {
  cpvCodes: string[];
  bkpCodes: string[];
} {
  const domains: Domain[] = ids.map((id) => DOMAINS[id]);
  return {
    cpvCodes: [...new Set(domains.flatMap((d) => d.cpvCodes))],
    bkpCodes: [...new Set(domains.flatMap((d) => d.bkpCodes))],
  };
}

/**
 * Says which codes a search used for its domains, or an empty string when it
 * had none: the grouping is ours, and simap's API terms ask to tell it apart.
 */
export function formatDomains(ids: readonly DomainId[] = []): string {
  if (ids.length === 0) return "";
  const parts = [...new Set(ids)].map((id) => {
    const { cpvCodes, bkpCodes } = domainCodes([id]);
    const bkp = bkpCodes.length > 0 ? `, BKP ${bkpCodes.join(" ")}` : "";
    return `${id} = CPV ${cpvCodes.join(" ")}${bkp}`;
  });
  return `*Domains, as grouped by simap-mcp: ${parts.join("; ")}.*\n\n`;
}
