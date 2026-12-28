// Standard set of online forms, from Jan Posthumus' supplier app (bedrijfsgegevens.ts, specificatie.ts,
// allergenen.ts, ppwr.ts, eisen-verpakkingen.ts), with conditions as data and without a customer's name
// ({org} is replaced by the customer's name). The forms are in Dutch: they are content, like a document.
// Keys of forms, steps, fields, rows and columns never change: answers of suppliers refer to them.
import {
  HAZARD_FREQ,
  JN,
  JNN,
  NO,
  ORG,
  YES,
  slug,
  type Cond,
  type FormData,
  type FormDefinition,
  type Step,
  holds,
  has,
  val,
} from "./engine";

const is = (field: string, value: string | string[]): Cond => ({ field, is: value });

// ---------------------------------------------------------------------------
// Company and contact details: once per supplier, kept on the supplier (suppliers.profile)
// ---------------------------------------------------------------------------

const ownCalamity: Cond = { field: "calamiteit_gelijk", not: YES };

export const COMPANY_FORM: FormDefinition = {
  key: "company",
  title: "Bedrijfs- en contactgegevens",
  steps: [
    {
      key: "contact",
      title: "Bedrijfs- en contactgegevens",
      fields: [
        {
          type: "text",
          key: "bezoekadres",
          label: "Bezoekadres",
          required: true,
          placeholder: "Straat en huisnummer",
        },
        { type: "text", key: "postcode_plaats", label: "Postcode en plaats", required: true },
        { type: "country", key: "land", label: "Land", required: true },
        {
          type: "text",
          key: "postadres",
          label: "Postadres",
          help: "Alleen invullen als dit afwijkt van het bezoekadres.",
        },
        {
          type: "tel",
          key: "telefoon",
          label: "Telefoonnummer",
          required: true,
          help: "Met landnummer, bijvoorbeeld +31 24 123 45 67.",
        },
        { type: "email", key: "email", label: "Algemeen e-mailadres", required: true },
        {
          type: "text",
          key: "kvk_nummer",
          label: "KvK-nummer",
          help: "Of het nummer in het handelsregister van uw land.",
        },
        { type: "text", key: "website", label: "Website", placeholder: "www.uwbedrijf.nl" },
        { type: "text", key: "qa_naam", label: "Contactpersoon QA", required: true },
        {
          type: "email",
          key: "qa_email",
          label: "E-mailadres contactpersoon QA",
          required: true,
          help: `Hier stuurt ${ORG} vragen over kwaliteit en documenten naartoe.`,
        },
        { type: "tel", key: "qa_telefoon", label: "Telefoon contactpersoon QA", required: true },
        {
          type: "check",
          key: "calamiteit_gelijk",
          label: "Contactpersoon bij calamiteiten is gelijk aan de contactpersoon QA",
        },
        {
          type: "text",
          key: "calamiteit_naam",
          label: "Contactpersoon bij calamiteiten",
          required: true,
          when: ownCalamity,
        },
        {
          type: "tel",
          key: "calamiteit_mobiel",
          label: "Mobiel nummer bij calamiteiten",
          required: true,
          help: "Ook buiten kantoortijden bereikbaar.",
          when: ownCalamity,
        },
      ],
    },
  ],
};

/** Contact person and number in a calamity, also when "same as QA" was ticked. */
export function calamityContact(d: FormData) {
  return val(d, "calamiteit_gelijk") !== YES
    ? { naam: val(d, "calamiteit_naam"), mobiel: val(d, "calamiteit_mobiel") }
    : { naam: val(d, "qa_naam"), mobiel: val(d, "qa_telefoon") };
}

// ---------------------------------------------------------------------------
// Supplier specification
// ---------------------------------------------------------------------------

const GFSI = ["FSSC 22000", "BRC", "IFS"];
const NORMEN = ["FSSC 22000", "BRC", "IFS", "ISO 9001", "ISO 22000", "Anders"];

const KWALITEITSEISEN = [
  [
    "HACCP-systeem",
    "Een HACCP-plan volgens de Codex Alimentarius-principes, geïmplementeerd en onderhouden.",
  ],
  ["Processchema's en CCP's", "Een overzicht van alle processen (flowcharts) met de vastgestelde CCP's."],
  ["Organisatiestructuur", "Taken, verantwoordelijkheden en bevoegdheden zijn vastgelegd."],
  ["Training personeel", "Personeel is getraind en aantoonbaar bekwaam voor het werk."],
  ["Schoonmaak en hygiëne", "Een reinigingssysteem dat de hygiënestandaard borgt."],
  ["Persoonlijke hygiëne", "Schriftelijke hygiëneregels voor personeel en bezoekers."],
  ["Beschermende kleding", "Bedrijfskleding wordt gedragen in productieruimten."],
  ["Inkoop", "Inkoopprocedures borgen dat ingekochte producten aan de eisen voldoen."],
  ["Afval", "Inzameling, scheiding en afvoer van afval zijn geregeld."],
  ["Ongediertebeheersing", "Eigen deskundig personeel of een contract met een gespecialiseerd bedrijf."],
  ["Transport", "Transportmiddelen zijn geschikt, onderhouden en hygiënisch."],
  ["Externe partijen", "Eisen aan transport zijn opgenomen in contracten met externe partijen."],
  ["Detectie metaal en vreemde delen", "Maatregelen tegen contaminatie door metaal en andere vreemde delen."],
  ["Productverpakking", "Verpakking is geschikt; opslag beperkt contaminatie en kwaliteitsverlies."],
  ["Voorraadbeheer", "Gebruik in de juiste volgorde, binnen de houdbaarheid."],
  [
    "Afwijkende producten",
    "Producten die niet aan de specificatie voldoen worden geïdentificeerd en geïsoleerd.",
  ],
  ["Corrigerende maatregelen", "Oorzaken van afwijkingen worden onderzocht en opgelost."],
  ["Traceerbaarheid", "Grondstoffen en primaire verpakking zijn traceerbaar van bron tot klant."],
  ["Incidenten en terugroepen", "Procedures voor incidenten, intrekken en terugroepen van producten."],
  ["Klachtenafhandeling", "Een systeem voor de afhandeling van productklachten."],
  ["Kalibratie meetmiddelen", "Meetapparatuur voor CCP's wordt geijkt volgens een erkende standaard."],
].map(([label, help]) => ({ key: slug(label), label, help }));

const BEDRIJFSALLERGENEN = [
  "Glutenbevattende granen (tarwe, rogge, gerst, haver, spelt, kamut)",
  "Schaaldieren",
  "Eieren",
  "Vis",
  "Aardnoten (pinda's)",
  "Soja",
  "Melk (inclusief lactose)",
  "Schaalvruchten (noten)",
  "Selderij",
  "Mosterd",
  "Sesamzaad",
  "Zwaveldioxide en sulfieten (> 10 mg/kg of mg/l)",
  "Lupine",
  "Weekdieren",
].map((label) => ({ key: slug(label).slice(0, 30), label }));

export const IB64_OPTIES = [
  "Deelname aan een ketengarantiesysteem voor het product",
  "GFSI-certificaat met volledig auditrapport waaruit blijkt dat de relevante gevaren beheerst zijn",
  "Specifiek analyseresultaat per partij (minimaal wortel van het aantal leveringen)",
  `${ORG} laat steekproefsgewijs onderzoeken (voor rekening van de leverancier)`,
  `${ORG} voert 1x per 3 jaar een (online) documentatieaudit uit`,
];

/** The chain assurance system behind the first option: which one, its certificate, and what that covers. */
export const CHAIN = {
  system: "ib64_keten_systeem",
  other: "ib64_keten_anders",
  file: "ib64_keten_certificaat",
  scope: "ib64_keten_scope",
  until: "ib64_keten_geldig_tot",
};
export const RISKPLAZA = "Riskplaza";
export const CHAIN_OTHER = "Anders";

const keten: Cond = { field: "ib64_opties", has: IB64_OPTIES[0] };
const gfsiRapport: Cond = { field: "ib64_opties", has: IB64_OPTIES[1] };
const handelaar = is("bedrijfstype", "Handelaar");
const dierlijk = is("dierlijk", YES);
const docAudit: Cond = { field: "ib64_opties", has: IB64_OPTIES[4] };
const metaal = is("metaaldetectie", YES);
const certified = is("$row.gecertificeerd", YES);
const packed = is("$row.vt", [YES, "V.t."]);
const GR_INFO = "Uit de documenten moet blijken of de gevaren hieronder zijn opgenomen.";

/** Not certified for FSSC 22000, BRC or IFS: then the quality system requirements (4.1) are asked. */
export const needsQualityRequirements: Cond = {
  all: GFSI.map((n) => ({ field: `normen.${slug(n)}.gecertificeerd`, not: YES })),
};

const SPEC_STEPS: Step[] = [
  {
    key: "bedrijf",
    title: "Bedrijfstype en herkomst",
    intro:
      "Uw adres en contactpersonen vult u één keer in bij Bedrijfs- en contactgegevens, bovenaan in het portaal.",
    fields: [
      {
        type: "radio",
        key: "dierlijk",
        label: "Levert u producten van dierlijke oorsprong (bijvoorbeeld vlees, ei of zuivel)?",
        options: JN,
        required: true,
      },
      { type: "text", key: "eg_nummer", label: "EG-erkenningsnummer", required: true, when: dierlijk },
      {
        type: "radio",
        key: "bedrijfstype",
        label: "Bedrijfstype",
        options: ["Producent", "Handelaar"],
        required: true,
      },
      { type: "text", key: "producent_naam", label: "Naam producent", required: true, when: handelaar },
      { type: "text", key: "producent_adres", label: "Adres producent", required: true, when: handelaar },
      { type: "text", key: "producent_plaats", label: "Postcode en plaats producent", when: handelaar },
      {
        type: "checks",
        key: "producent_certificering",
        label: "Certificering producent",
        options: ["BRC Food", "IFS Food", "FSSC 22000", "BLK", "Anders"],
        when: handelaar,
      },
      {
        type: "text",
        key: "producent_certificering_anders",
        label: "Andere certificering, namelijk",
        required: true,
        when: { all: [handelaar, { field: "producent_certificering", has: "Anders" }] },
      },
      {
        type: "radio",
        key: "agents_brokers",
        label: "Is uw bedrijf gecertificeerd voor BRC Global Standard Agents and Brokers?",
        options: JN,
        required: true,
        when: handelaar,
        help: "Zo nee, dan vragen wij specificaties en verklaringen rechtstreeks van de producent.",
      },
      {
        type: "radio",
        key: "beter_leven",
        label: "Levert u producten met een dierenwelzijnskeurmerk?",
        options: JN,
        required: true,
        when: dierlijk,
      },
      {
        type: "text",
        key: "beter_leven_sterren",
        label: "Dierenwelzijnskeurmerk: naam, diersoort en niveau",
        required: true,
        when: { all: [dierlijk, is("beter_leven", YES)] },
      },
    ],
  },
  {
    key: "productgroepen",
    title: "Productgroepen",
    intro: `Welke productgroepen levert u aan ${ORG}? Bij Borging vragen we per productgroep hoe u de gevaren beheerst.`,
    fields: [
      {
        type: "checks",
        key: "productgroepen",
        label: "Productgroepen",
        options: [],
        optionsFrom: "product_groups",
        required: true,
      },
      {
        type: "text",
        key: "overige_groep",
        label: "Overige productgroep(en)",
        help: "Levert u iets dat hierboven niet staat? Omschrijf het hier.",
      },
    ],
  },
  {
    key: "aanlevering",
    title: "Aanlevering, houdbaarheid en traceerbaarheid",
    fields: [
      {
        type: "info",
        key: "aanlevervoorwaarden",
        label: "Voorwaarden bij aanlevering",
        text: [
          "Vrachtbrief met naam en adres leverancier, productnaam, aantal pallets of colli en inhoud per colli.",
          "Elk product verpakt of afgedekt, verpakking schoon en onbeschadigd, etiket volgens het Warenwetbesluit Etikettering.",
          "Onmiddellijke verpakking geschikt voor levensmiddelen (Vo. 1935/2004, 2023/2006, 10/2011, 1169/2011).",
          "Schoon vervoermiddel; verpakking niet direct op de vloer; chauffeur en laders in schone bedrijfskleding.",
          "Gekoelde producten zijn niet eerder ingevroren geweest; de temperatuur bij aanlevering past bij het product.",
        ],
      },
      {
        type: "check",
        key: "akkoord_aanlevering",
        label: "Wij leveren volgens deze voorwaarden",
        required: true,
      },
      { type: "textarea", key: "aanlevering_opmerking", label: "Opmerking of afwijking" },
      {
        type: "matrix",
        key: "houdbaarheid",
        label: "Houdbaarheid en bewaarconditie per verpakkingswijze",
        help: "Vink aan hoe u levert en vul daarvoor de houdbaarheid en bewaartemperatuur in.",
        required: true,
        rowCheck: "vt",
        rows: [
          { key: "krat", label: "Krat met kratzak" },
          { key: "vacuum", label: "Vacuüm verpakt" },
          { key: "map", label: "Beschermende atmosfeer" },
          { key: "anders", label: "Anders", other: true },
        ],
        cols: [
          {
            type: "number",
            key: "dagen",
            label: "Houdbaarheid",
            unit: "dagen",
            required: true,
            when: packed,
          },
          {
            type: "text",
            key: "temp",
            label: "Bewaarconditie",
            unit: "°C",
            required: true,
            when: packed,
            help: "Bijvoorbeeld 0 tot 4",
          },
        ],
      },
      {
        type: "number",
        key: "versheid_dagen",
        label: "Aanlevering minimaal … dagen voor het verstrijken van de houdbaarheid",
        unit: "dagen",
        required: true,
      },
      {
        type: "text",
        key: "productiecode",
        label: "Productiecode / partij-identificatie",
        required: true,
        help: "Bijvoorbeeld BN 1234.",
      },
      {
        type: "text",
        key: "productiecode_betekenis",
        label: "Betekenis van de code",
        required: true,
        help: "Bijvoorbeeld: BN = batchnummer, 1234 = opvolgende code.",
      },
      {
        type: "radio",
        key: "recall_identificatie",
        label:
          "Kunt u bij een recall aangeven welke producten met welke identificatie (productiecode, THT) teruggehaald worden?",
        options: JN,
        required: true,
      },
      {
        type: "radio",
        key: "recall_datums",
        label: "Kunt u aangeven op welke datum(s) het betreffende product bij ons is aangeleverd?",
        options: JN,
        required: true,
      },
      {
        type: "checks",
        key: "recall_gegevens",
        label: "Welke gegevens geeft u op bij een recall?",
        options: ["Productnaam", "Artikelnummer", "Productiecode", "THT-datum"],
        required: true,
      },
      { type: "text", key: "recall_anders", label: "Andere gegevens bij een recall" },
    ],
  },
  {
    key: "kwaliteit",
    title: "Kwaliteitssysteem",
    intro:
      "Geef aan voor welke normen u gecertificeerd bent en voeg per norm een kopie van het certificaat toe.",
    fields: [
      {
        type: "matrix",
        key: "normen",
        label: "Certificering",
        rows: NORMEN.map((n) => ({ key: slug(n), label: n })),
        cols: [
          { type: "radio", key: "gecertificeerd", label: "Gecertificeerd", options: JN },
          {
            type: "text",
            key: "door",
            label: "Door (certificerende instelling)",
            required: true,
            when: certified,
          },
          { type: "date", key: "geldig_tot", label: "Geldig tot", required: true, when: certified },
          { type: "file", key: "certificaat", label: "Certificaat", when: certified },
        ],
      },
      {
        type: "text",
        key: "norm_anders",
        label: "Andere norm, namelijk",
        required: true,
        when: is("normen.anders.gecertificeerd", YES),
      },
      {
        type: "matrix",
        key: "eisen",
        label: "Kwaliteitssysteemeisen (4.1)",
        help: "Alleen invullen als u niet gecertificeerd bent voor FSSC 22000, BRC of IFS.",
        when: needsQualityRequirements,
        required: true,
        rows: KWALITEITSEISEN,
        cols: [
          { type: "radio", key: "voldoet", label: "Voldoet", options: JNN, required: true },
          { type: "text", key: "opmerking", label: "Opmerking" },
        ],
      },
    ],
  },
  {
    key: "borging",
    title: "Borging volgens NVWA Informatieblad 64",
    intro:
      "De NVWA verwacht dat wij de inkoop van grondstoffen borgen volgens Informatieblad 64. Kies hoe u dat doet.",
    uploads: {
      intro:
        "Upload hier het volledige auditrapport, niet alleen het certificaat. Uit het rapport moet blijken dat de grondstoffen die u levert en de relevante gevaren zijn opgenomen. Het bestand wordt direct opgeslagen.",
      types: ["gfsi_audit_report"],
      when: gfsiRapport,
      after: "ib64_opties",
    },
    fields: [
      { type: "radio", key: "ib64_opties", label: "Gekozen borging", options: IB64_OPTIES, required: true },
      {
        type: "radio",
        key: CHAIN.system,
        label: "Welke?",
        options: [RISKPLAZA, CHAIN_OTHER],
        required: true,
        when: keten,
      },
      {
        type: "text",
        key: CHAIN.other,
        label: "Anders, namelijk",
        required: true,
        when: { all: [keten, is(CHAIN.system, CHAIN_OTHER)] },
      },
      {
        type: "file",
        key: CHAIN.file,
        label: "Certificaat van het ketengarantiesysteem",
        help: "Upload het certificaat als PDF of foto. De scope en de vervaldatum worden eruit gelezen; controleer ze hieronder.",
        reads: "chain_certificate",
        required: true,
        when: keten,
      },
      {
        type: "textarea",
        key: CHAIN.scope,
        label: "Scope van het certificaat",
        help: "Voor welke producten, activiteiten en locatie het certificaat geldt, zoals het op het certificaat staat.",
        required: true,
        when: keten,
      },
      {
        type: "date",
        key: CHAIN.until,
        label: "Certificaat geldig tot",
        notPast: true,
        required: true,
        when: keten,
      },
      {
        type: "file",
        key: "ib64_gr_grondstoffen",
        label: "Gevaren- en risicoanalyse grondstoffen",
        info: GR_INFO,
        required: true,
        when: docAudit,
      },
      {
        type: "file",
        key: "ib64_gr_processen",
        label: "Gevaren- en risicoanalyse processen",
        info: GR_INFO,
        required: true,
        when: docAudit,
      },
      { type: "file", key: "ib64_monsternameplan", label: "Monsternameplan", when: docAudit },
      {
        type: "info",
        key: "ib64_audit_toelichting",
        label: "Wat wij per gevaar verwachten",
        text: [
          `Reëel risico: lever een recente analyse-uitslag aan (maximaal 6 maanden oud).`,
          "Geen reëel risico: onderbouw waarom het gevaar niet van toepassing is.",
        ],
        when: docAudit,
      },
      {
        type: "hazards",
        key: "hz",
        label: "Onderbouwing gevaar per productgroep",
        analysisRequired: docAudit,
      },
      {
        type: "radio",
        key: "omgeving_listeria",
        label: "Vindt omgevingsbemonstering op Listeria monocytogenes plaats?",
        options: JN,
        required: true,
      },
      {
        type: "radio",
        key: "omgeving_frequentie",
        label: "Hoe vaak bemonstert u de omgeving op Listeria?",
        options: HAZARD_FREQ,
        required: true,
        when: is("omgeving_listeria", YES),
      },
      {
        type: "text",
        key: "omgeving_frequentie_anders",
        label: "Andere frequentie, namelijk",
        required: true,
        when: { all: [is("omgeving_listeria", YES), is("omgeving_frequentie", "Anders")] },
      },
      {
        type: "text",
        key: "omgeving_reden",
        label: "Waarom bemonstert u de omgeving niet op Listeria?",
        required: true,
        when: is("omgeving_listeria", NO),
      },
    ],
  },
  {
    key: "verklaringen",
    title: "Verontreinigingen, GGO en doorstraling",
    fields: [
      {
        type: "check",
        key: "vrij_verontreinigingen",
        label: "Het product is vrij van verontreinigingen zoals vereist in Verordening (EU) 2023/915",
        required: true,
      },
      {
        type: "check",
        key: "vrij_kleurstoffen",
        label: "Het product is vrij van verboden kleurstoffen, zoals Sudan rood",
        required: true,
      },
      {
        type: "check",
        key: "vrij_vreemde_delen",
        label: "Het product is vrij van productvreemde delen zoals glas, hout, steen en metaal",
        required: true,
      },
      {
        type: "radio",
        key: "metaaldetectie",
        label: "Vindt er metaaldetectie in het proces plaats?",
        options: JN,
        required: true,
      },
      { type: "text", key: "metaal_waar", label: "Waar in het proces?", required: true, when: metaal },
      { type: "number", key: "metaal_fe", label: "Norm Fe", unit: "mm", when: metaal },
      { type: "number", key: "metaal_nonfe", label: "Norm non-Fe", unit: "mm", when: metaal },
      { type: "number", key: "metaal_rvs", label: "Norm RVS", unit: "mm", when: metaal },
      {
        type: "check",
        key: "geen_ggo",
        label:
          "Wij garanderen namens de directie dat in de geleverde producten geen ingrediënten, additieven of aroma's afkomstig van ggo's worden gebruikt",
        help: "Ook niet als ze geen aantoonbaar DNA of eiwit meer bevatten (bijv. soja-olie, sojalecithine), en inclusief gg-bacteriën en -schimmels.",
        required: true,
      },
      {
        type: "check",
        key: "geen_doorstraling",
        label:
          "Wij garanderen namens de directie dat geen ingrediënten of hulpstoffen worden gebruikt die aan doorstraling zijn onderworpen",
        required: true,
      },
      {
        type: "check",
        key: "specificaties_aanleveren",
        label: "Wij leveren op verzoek actuele productspecificaties aan",
        help: "Minimaal: productnaam, ingrediëntendeclaratie met allergenen (1169/2011), chemische, fysische en microbiologische kenmerken, verpakking, houdbaarheid en opslag, bedoeld gebruik en bekend oneigenlijk gebruik.",
        required: true,
      },
    ],
  },
  {
    key: "allergenen",
    title: "Allergenen",
    intro: "Welke allergenen worden binnen uw bedrijf verwerkt?",
    fields: [
      {
        type: "matrix",
        key: "allergenen",
        label: "Allergenen in uw bedrijf",
        required: true,
        rows: BEDRIJFSALLERGENEN,
        cols: [
          { type: "radio", key: "aanwezig", label: "Aanwezig", options: JN, required: true },
          { type: "text", key: "toelichting", label: "Nadere specificatie" },
        ],
      },
      {
        type: "textarea",
        key: "kruisbesmetting_opslag",
        label: "Hoe voorkomt u kruisbesmetting in de opslag?",
        required: true,
      },
      {
        type: "textarea",
        key: "kruisbesmetting_productie",
        label: "Hoe voorkomt u kruisbesmetting in het productieproces?",
        required: true,
      },
    ],
  },
  {
    key: "ondertekening",
    title: "Wet- en regelgeving en ondertekening",
    fields: [
      {
        type: "textarea",
        key: "wetgeving",
        label: "Hoe blijft u op de hoogte van de geldende wet- en regelgeving?",
        required: true,
      },
      {
        type: "info",
        key: "commentaar",
        label: "Afspraken",
        text: [
          `Levert de leverancier producten die niet aan de schriftelijke afspraken voldoen, dan mag ${ORG} deze weigeren of retour zenden en de betaling achterwege laten.`,
          `${ORG} kan, indien gewenst, inzicht krijgen in het kwaliteitssysteem en in de resultaten van bacteriologisch onderzoek.`,
        ],
      },
      { type: "text", key: "onderteken_naam", label: "Naam ondertekenaar", required: true },
      { type: "text", key: "onderteken_functie", label: "Functie", required: true },
      {
        type: "check",
        key: "onderteken_akkoord",
        label: `Ik verklaar dat alle gegeven informatie juist en volledig is en geldt voor alle toekomstige leveringen, tenzij wij een wijziging schriftelijk aan ${ORG} melden`,
        required: true,
      },
    ],
  },
];

export const SPECIFICATION_FORM: FormDefinition = {
  key: "supplier_specification",
  title: "Leveranciersspecificatie",
  submitNote: `Na indienen beoordeelt ${ORG} de specificatie; wijzigen kan daarna via een nieuwe versie.`,
  steps: SPEC_STEPS,
};

/**
 * Answers in the supplier specification that make extra documents required
 * (supplier_document_types.required_when).
 */
export function specConditions(d: FormData): Record<string, boolean> {
  return {
    ib64_gfsi: has(d, "ib64_opties", IB64_OPTIES[1]),
    animal_welfare: val(d, "dierlijk") === YES && val(d, "beter_leven") === YES,
    no_gfsi: holds(needsQualityRequirements, d),
    trader_without_ab: val(d, "bedrijfstype") === "Handelaar" && val(d, "agents_brokers") !== YES,
  };
}

/** The chain assurance the specification relies on, or null when another assurance was chosen. */
export function chainCertificate(d: FormData) {
  if (!holds(keten, d) || !val(d, CHAIN.system)) return null;
  const system = val(d, CHAIN.system);
  return {
    name: system === CHAIN_OTHER ? val(d, CHAIN.other) : system,
    scope: val(d, CHAIN.scope),
    validUntil: /^\d{4}-\d{2}-\d{2}$/.test(val(d, CHAIN.until)) ? val(d, CHAIN.until) : null,
    file: val(d, CHAIN.file) || null,
  };
}

/**
 * The expiry date to propose when approving a specification: its assurance falls away when the chain
 * certificate expires, so never later than that. Null: the validity of the document type decides.
 */
export function specificationValidUntil(d: FormData, validityMonths: number | null, today: string) {
  const until = chainCertificate(d)?.validUntil;
  if (!until) return null;
  if (!validityMonths) return until;
  const max = new Date(`${today}T00:00:00Z`);
  max.setUTCMonth(max.getUTCMonth() + validityMonths);
  const limit = max.toISOString().slice(0, 10);
  return until < limit ? until : limit;
}

/** What AI read from an uploaded chain certificate (/api/chain-certificate). */
export interface ChainCertificateRead {
  matches: boolean;
  reason: string;
  system: string | null;
  holder: string | null;
  scope: string | null;
  valid_until: string | null;
}

/** The answers that follow from the certificate. The system only when the supplier has not chosen one yet. */
export function chainAnswers(read: ChainCertificateRead, current: FormData): Record<string, string> {
  if (!read.matches) return {};
  const out: Record<string, string> = {};
  if (read.scope) out[CHAIN.scope] = read.scope;
  if (read.valid_until) out[CHAIN.until] = read.valid_until;
  if (read.system && !val(current, CHAIN.system)) {
    const riskplaza = /risk\s*plaza/i.test(read.system);
    out[CHAIN.system] = riskplaza ? RISKPLAZA : CHAIN_OTHER;
    if (!riskplaza) out[CHAIN.other] = read.system;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Allergen questionnaire, per article
// ---------------------------------------------------------------------------

const row = (label: string, help?: string) => ({ key: slug(label).slice(0, 30), label, help });

export const ALLERGEN_ROWS = [
  row("Tarwe, spelt, khorasan", "Glutenbevattende granen"),
  row("Rogge", "Glutenbevattende granen"),
  row("Gerst", "Glutenbevattende granen"),
  row("Haver", "Glutenbevattende granen"),
  row("Schaaldieren"),
  row("Eieren"),
  row("Vis"),
  row("Pinda's (aardnoten)"),
  row("Soja"),
  row("Melk (inclusief lactose)"),
  row("Amandel", "Noten"),
  row("Hazelnoot", "Noten"),
  row("Walnoot", "Noten"),
  row("Cashewnoot", "Noten"),
  row("Pecannoot", "Noten"),
  row("Paranoot", "Noten"),
  row("Pistachenoot", "Noten"),
  row("Macadamianoot", "Noten"),
  row("Selderij"),
  row("Mosterd"),
  row("Sesamzaad"),
  row("Zwaveldioxide en sulfieten", "Uitgedrukt als SO2; grens 10 mg/kg"),
  row("Lupine"),
  row("Weekdieren"),
];

const NOVEL_ROWS = [
  row("Raapzaad-/canola-eiwit", "Niet voor canola-olie; alleen (gedeeltelijk) ontvette poeders en eiwitten"),
  row(
    "Insecten (meelworm, huiskrekel, sprinkhaan)",
    "Waarschuwing: schaaldieren, weekdieren en huisstofmijt",
  ),
  row("Wortelextract van 3 kruiden", "Waarschuwing: selderij"),
  row("Gedroogde kenarinoten", "Waarschuwing: hazelnoot, cashew en pistache"),
  row("Gedroogde pilinoten", "Waarschuwing: cashew en walnoot"),
  row("Bambara-aardnoten", "Waarschuwing: pinda en soja"),
];

const CLAIM_ROWS = [row("Glutenvrij"), row("Lactosevrij"), row("Anders (bijv. melk- of sojavrij)")];
const ifYes = (col: string): Cond => is(`$row.${col}`, YES);

export const ALLERGEN_FORM: FormDefinition = {
  key: "allergens",
  title: "Allergenenvragenlijst",
  submitNote: `Na indienen beoordeelt ${ORG} de vragenlijst; wijzigen kan daarna via een nieuwe versie.`,
  steps: [
    {
      key: "product",
      title: "Product",
      intro: `Vul één vragenlijst in per artikel. Het artikelnummer van ${ORG} en de productnaam staan al vast.`,
      fields: [
        { type: "text", key: "leverancier", label: "Leverancier", required: true },
        {
          type: "text",
          key: "productielocatie",
          label: "Productielocatie / producent (naam en adres)",
          required: true,
        },
        {
          type: "text",
          key: "productnaam_leverancier",
          label: "Productnaam bij de leverancier",
          required: true,
        },
        { type: "text", key: "materiaalnummer", label: "Artikel- of materiaalnummer bij de leverancier" },
      ],
    },
    {
      key: "allergenen",
      title: "Allergenen",
      intro:
        "Recept / productformule = opzettelijk toegevoegd. Kruisbesmetting = kan bevatten (onbedoeld aanwezig via apparatuur, grondstoffen of de keten). Extra vragen verschijnen alleen bij Ja.",
      fields: [
        {
          type: "matrix",
          key: "al",
          label: "Allergenen",
          required: true,
          rows: ALLERGEN_ROWS,
          cols: [
            {
              type: "radio",
              key: "ingredient",
              label: "Gebruikt als ingrediënt?",
              options: JN,
              required: true,
            },
            { type: "text", key: "gehalte", label: "Eiwit %", required: true, when: ifYes("ingredient") },
            {
              type: "radio",
              key: "zelfde_lijn",
              label: "Gebruikt op dezelfde apparaten?",
              options: JN,
              required: true,
            },
            {
              type: "radio",
              key: "kruiscontact",
              label: "Kruisbesmetting mogelijk?",
              options: JN,
              required: true,
            },
            {
              type: "text",
              key: "hoeveelheid",
              label: "Homogeen: ppm eiwit",
              help: "Poeder, vloeistof, pasta",
              when: ifYes("kruiscontact"),
            },
            {
              type: "text",
              key: "punt",
              label: "Puntbesmetting: gram, eiwit %",
              help: "Zaden, noten, bonen, vlokken, pitten",
              when: ifYes("kruiscontact"),
            },
            { type: "text", key: "pal", label: "(PAL) Opmerkingen etikettering" },
          ],
        },
        {
          type: "info",
          key: "uitleg",
          label: "Toelichting",
          text: [
            "Bij samengestelde ingrediënten: geef het % eiwit van de allergene bron en het % van het allergene ingrediënt in het product.",
            "Hoeveelheid kruiscontact is nodig voor een kwantitatieve risicobeoordeling (QRA): ppm eiwit bij homogene vormen (poeder, vloeistof, pasta), gram per deeltje en % eiwit bij deeltjes (zaden, noten, stukjes).",
            "Sulfieten: geef het totale gehalte in mg SO2 per kg product (onder of boven 10 mg/kg).",
          ],
        },
      ],
    },
    {
      key: "aanvullend",
      title: "Aanvullende waarschuwingen en claims",
      fields: [
        {
          type: "matrix",
          key: "novel",
          label: "Aanvullende allergenenwaarschuwing (Novel Foods, Uitvoeringsverordening (EU) 2017/2470)",
          required: true,
          rows: NOVEL_ROWS,
          cols: [
            {
              type: "radio",
              key: "ingredient",
              label: "Gebruikt als ingrediënt?",
              options: JN,
              required: true,
            },
            {
              type: "text",
              key: "van_ingredient",
              label: "Van welk ingrediënt?",
              required: true,
              when: ifYes("ingredient"),
            },
          ],
        },
        {
          type: "matrix",
          key: "claim",
          label: "Allergenenvrij-claims",
          required: true,
          rows: CLAIM_ROWS,
          cols: [
            { type: "radio", key: "claim", label: "Claim?", options: JN, required: true },
            {
              type: "text",
              key: "toelichting",
              label: "Lijst van de claims / drempelwaarde",
              when: ifYes("claim"),
            },
          ],
        },
      ],
    },
    {
      key: "ondertekening",
      title: "Handtekening en autorisatie",
      intro:
        "Met het aanvinken van de verklaring ondertekent u deze vragenlijst digitaal. Naam, datum en tijdstip worden vastgelegd.",
      fields: [
        { type: "text", key: "naam", label: "Naam", required: true },
        { type: "text", key: "functie", label: "Functietitel", required: true },
        { type: "text", key: "bedrijfsnaam", label: "Bedrijfsnaam", required: true },
        { type: "tel", key: "telefoon", label: "Telefoonnummer", required: true },
        { type: "email", key: "email", label: "E-mailadres", required: true },
        { type: "date", key: "datum", label: "Datum", required: true },
        {
          type: "check",
          key: "wijzigingsprocedure",
          label: "Wij gaan akkoord met de wijzigingsprocedure",
          help: "Wijzigingen in het geleverde product (recept, proces, herkomst van grondstoffen, hulpstoffen, productportfolio in de fabriek met risico op kruiscontact) melden wij vooraf schriftelijk; ze gelden pas na schriftelijke goedkeuring.",
          required: true,
        },
        {
          type: "check",
          key: "verklaring",
          label: "Ik verklaar dat deze informatie juist en volledig is",
          required: true,
        },
      ],
    },
  ],
};

/** Short summary for overviews: allergens as ingredient and through cross-contact. */
export function allergenSummary(d: FormData) {
  return {
    ingredient: ALLERGEN_ROWS.filter((r) => val(d, `al.${r.key}.ingredient`) === YES).map((r) => r.label),
    crossContact: ALLERGEN_ROWS.filter((r) => val(d, `al.${r.key}.kruiscontact`) === YES).map((r) => r.label),
  };
}

// ---------------------------------------------------------------------------
// PPWR declaration, per packaging article
// ---------------------------------------------------------------------------

const MATERIALEN = [
  "Kunststof",
  "Papier of karton",
  "Glas",
  "Aluminium",
  "Staal / blik",
  "Hout",
  "Composiet of meerlagig",
  "Anders",
];
const contact = is("voedselcontact", YES);

export const PPWR_FORM: FormDefinition = {
  key: "ppwr",
  title: "PPWR-verklaring verpakking",
  submitNote: `Na indienen beoordeelt ${ORG} de verklaring; wijzigen kan daarna via een nieuwe versie.`,
  steps: [
    {
      key: "verpakking",
      title: "Verpakking",
      intro: `Vul één verklaring in per verpakkingsartikel. Het artikelnummer van ${ORG} en de productnaam staan al vast. Heeft u al een eigen EU-conformiteitsverklaring? Upload die dan bij dit document in plaats van dit formulier in te vullen. Ontwerptekening en risicostoffen uploadt u bij stap 4.`,
      fields: [
        {
          type: "text",
          key: "productnaam_leverancier",
          label: "Productnaam bij de leverancier",
          required: true,
        },
        { type: "text", key: "materiaalnummer", label: "Artikel- of materiaalnummer bij de leverancier" },
        {
          type: "radio",
          key: "rol",
          label: "U bent",
          options: ["Fabrikant van de verpakking", "Leverancier / handelaar"],
          required: true,
        },
        {
          type: "text",
          key: "fabrikant",
          label: "Naam en adres van de fabrikant",
          required: true,
          when: is("rol", "Leverancier / handelaar"),
        },
        {
          type: "radio",
          key: "soort",
          label: "Soort verpakking",
          options: ["Verkoopverpakking (direct om het product)", "Verzamelverpakking", "Transportverpakking"],
          required: true,
        },
        { type: "checks", key: "materialen", label: "Materiaal", options: MATERIALEN, required: true },
        {
          type: "text",
          key: "materiaal_anders",
          label: "Ander materiaal, namelijk",
          required: true,
          when: { field: "materialen", has: "Anders" },
        },
        {
          type: "radio",
          key: "voedselcontact",
          label: "Komt de verpakking in contact met levensmiddelen?",
          options: JN,
          required: true,
        },
      ],
    },
    {
      key: "stoffen",
      title: "Stoffen in de verpakking",
      uploads: {
        intro:
          "Heeft u PFAS-testresultaten? Upload ze hier voor dit artikel. Elk bestand wordt direct opgeslagen.",
        types: ["pfas_results"],
      },
      fields: [
        {
          type: "radio",
          key: "zware_metalen",
          label: "Is het totaal aan lood, cadmium, kwik en zeswaardig chroom samen maximaal 100 mg/kg?",
          options: JN,
          required: true,
        },
        {
          type: "radio",
          key: "pfas",
          label:
            "Voldoet de verpakking aan de PFAS-grenswaarden voor verpakkingen in contact met levensmiddelen?",
          help: "Sinds 12 augustus 2026 gelden grenswaarden voor PFAS in verpakkingen die met levensmiddelen in contact komen.",
          options: JN,
          required: true,
          when: contact,
        },
        {
          type: "radio",
          key: "pfas_testresultaten",
          label: "Heeft u PFAS-testresultaten van deze verpakking beschikbaar?",
          help: "Nog niet verplicht, maar de verwachting is dat dit verplicht wordt. Heeft u ze al, upload ze dan hieronder; dan bewaren wij ze alvast.",
          options: JN,
          required: true,
          when: contact,
        },
        {
          type: "textarea",
          key: "stoffen_toelichting",
          label: "Toelichting",
          help: "Welke grenswaarde wordt overschreden en welke maatregelen neemt u?",
          required: true,
          when: { any: [is("zware_metalen", NO), { all: [contact, is("pfas", NO)] }] },
        },
      ],
    },
    {
      key: "recycling",
      title: "Recycling en hergebruik",
      fields: [
        {
          type: "radio",
          key: "recyclebaar",
          label: "Is de verpakking ontworpen voor recycling?",
          options: [YES, NO, "Nog niet vastgesteld"],
          required: true,
        },
        {
          type: "radio",
          key: "recyclingklasse",
          label: "Recyclebaarheidsklasse",
          help: "De klassen A, B en C zijn verplicht vanaf 2030. Weet u het nog niet, kies dan Nog niet vastgesteld.",
          options: ["A", "B", "C", "Nog niet vastgesteld"],
          required: true,
          when: is("recyclebaar", YES),
        },
        {
          type: "number",
          key: "gerecycled_kunststof",
          label: "Aandeel gerecycled kunststof",
          unit: "%",
          help: "Vul 0 in als er geen gerecycled kunststof in zit.",
          required: true,
          when: { field: "materialen", has: ["Kunststof", "Composiet of meerlagig"] },
        },
        {
          type: "radio",
          key: "herbruikbaar",
          label: "Is de verpakking herbruikbaar?",
          options: JN,
          required: true,
        },
        {
          type: "check",
          key: "minimalisatie",
          label:
            "Gewicht en volume van de verpakking zijn zo klein mogelijk gehouden, met behoud van de functie",
          required: true,
        },
      ],
    },
    {
      key: "documentatie",
      title: "Documentatie",
      uploads: {
        intro:
          "Upload hier uw ontwerptekening en de lijst met risicostoffen voor dit artikel. Elk bestand wordt direct opgeslagen.",
        types: ["design_drawing", "substances_of_concern"],
      },
      fields: [
        {
          type: "radio",
          key: "eu_doc",
          label: "Heeft u een EU-conformiteitsverklaring volgens de PPWR opgesteld?",
          options: [YES, "Nog niet", NO],
          required: true,
          help: "U bent niet verplicht deze zelf op te stellen. Ja: upload de verklaring bij dit document in het overzicht. Nee: dan stellen wij de verklaring op met uw gegevens.",
        },
        {
          type: "date",
          key: "eu_doc_verwacht",
          label: "Wanneer verwacht u de verklaring?",
          required: true,
          when: is("eu_doc", "Nog niet"),
        },
        {
          type: "check",
          key: "technische_documentatie",
          label:
            "Wij beschikken over de technische documentatie (onder meer ontwerptekening en gegevens over stoffen) en kunnen deze direct aanleveren",
          required: true,
        },
      ],
    },
    {
      key: "ondertekening",
      title: "Ondertekening",
      intro:
        "Met het aanvinken van de verklaring ondertekent u digitaal. Naam, datum en tijdstip worden vastgelegd.",
      fields: [
        { type: "text", key: "naam", label: "Naam", required: true },
        { type: "text", key: "functie", label: "Functietitel", required: true },
        { type: "text", key: "bedrijfsnaam", label: "Bedrijfsnaam", required: true },
        { type: "email", key: "email", label: "E-mailadres", required: true },
        { type: "date", key: "datum", label: "Datum", required: true },
        {
          type: "check",
          key: "wijzigingsprocedure",
          label: `Wijzigingen in materiaal, samenstelling of fabrikant melden wij vooraf schriftelijk aan ${ORG}`,
          required: true,
        },
        {
          type: "check",
          key: "verklaring",
          label: "Ik verklaar dat deze informatie juist en volledig is",
          required: true,
        },
      ],
    },
  ],
};

// ---------------------------------------------------------------------------
// Requirements for primary packaging, per packaging article (instead of the food grade declaration)
// ---------------------------------------------------------------------------

const VERPAKKINGSNORMEN = [
  "BRCGS Packaging Materials",
  "FSSC 22000",
  "ISO 22000",
  "ISO 9001",
  "Anders",
  "Geen certificering",
];
const WETGEVING = [
  "De geldende nationale wetgeving, waaronder de Warenwetregeling verpakkingen en gebruiksartikelen, voor zover van toepassing",
  "Verordening (EG) 1935/2004",
  "Verordening (EU) 10/2011",
  "Verordening (EG) 2023/2006",
];
const SIMULANTEN = [
  "Waterig (simulant A)",
  "Zuur (simulant B)",
  "Alcoholhoudend (simulant C)",
  "Vet (simulant D1 + D2)",
  "Droog (simulant E)",
];
const BARRIERE = ["Er is geen functionele barrière aanwezig", "Er is een functionele barrière aanwezig"];

export const PACKAGING_FORM: FormDefinition = {
  key: "packaging_requirements",
  title: "Eisen onmiddellijke verpakkingen",
  submitNote: `Na indienen beoordeelt ${ORG} de verklaring; wijzigen kan daarna via een nieuwe versie.`,
  steps: [
    {
      key: "traceerbaarheid",
      title: "Traceerbaarheid en certificering",
      intro: `Deze eisen gelden voor onmiddellijke (primaire) verpakkingen die aan ${ORG} worden geleverd. Vul één verklaring in per verpakkingsartikel; het artikelnummer en de productnaam staan al vast.`,
      fields: [
        {
          type: "info",
          key: "uitleg_traceerbaarheid",
          label: "Traceerbaarheid",
          text: ["Onmiddellijke verpakkingen zijn traceerbaar van grondstof tot eindproduct."],
        },
        { type: "textarea", key: "lotcode", label: "Hoe is de lotcode opgebouwd?", required: true },
        {
          type: "textarea",
          key: "traceerbaarheid",
          label: "Hoe is de traceerbaarheid van grondstof tot eindproduct geborgd?",
          required: true,
        },
        {
          type: "checks",
          key: "certificering",
          label: "Volgens welke kwaliteitsnormen of -systemen bent u gecertificeerd?",
          options: VERPAKKINGSNORMEN,
          required: true,
        },
        {
          type: "text",
          key: "certificering_anders",
          label: "Andere norm, namelijk",
          required: true,
          when: { field: "certificering", has: "Anders" },
        },
        {
          type: "info",
          key: "uitleg_specificatie",
          label: "Productspecificatie",
          text: [
            "Voor alle geleverde materialen is een productspecificatie nodig, met grenswaarden voor de eigenschappen die de kwaliteit of veiligheid van het levensmiddel kunnen beïnvloeden.",
            "Waar relevant: technische tekening of afmetingen, gewicht, materiaalsamenstelling, opslag- en transportcondities, gebruiksomstandigheden, houdbaarheid na productie en een duidelijke identificatie van het materiaal.",
          ],
        },
        {
          type: "check",
          key: "specificatie_akkoord",
          label: "Wij leveren voor dit materiaal een productspecificatie met deze informatie",
          required: true,
        },
      ],
    },
    {
      key: "conformiteit",
      title: "Conformiteitsverklaring",
      fields: [
        {
          type: "textarea",
          key: "fabrikant",
          label: "Naam en adres van de fabrikant of importeur",
          required: true,
        },
        {
          type: "textarea",
          key: "producten",
          label: "Producten waarvoor deze verklaring geldt",
          required: true,
        },
        {
          type: "checks",
          key: "wetgeving",
          label: "Dit product voldoet aan",
          help: "Vink aan wat van toepassing is. Voldoet het product ergens niet aan, licht dat toe.",
          options: WETGEVING,
          required: true,
        },
        { type: "textarea", key: "wetgeving_toelichting", label: "Toelichting" },
        {
          type: "info",
          key: "uitleg_ppwr",
          label: "Verpakkingsverordening (PPWR)",
          text: [
            "De eisen uit de Verpakkingsverordening (EU) 2025/40, zoals PFAS, zware metalen, recyclebaarheid en zo min mogelijk verpakking, vult u apart in bij de PPWR-verklaring van dit artikel.",
          ],
        },
      ],
    },
    {
      key: "migratie",
      title: "Migratie",
      fields: [
        {
          type: "check",
          key: "totale_migratie",
          label:
            "De totale migratie is lager dan 10 mg/dm² onder de standaardtestomstandigheden uit Verordening (EU) 10/2011. Aanvullende informatie is op verzoek beschikbaar.",
        },
        {
          type: "textarea",
          key: "simulanten",
          label:
            "Welke simulanten en migratieomstandigheden zijn gebruikt, en waarom passen die bij het beoogde gebruik?",
          required: true,
        },
        {
          type: "matrix",
          key: "sml",
          label: "Afzonderlijke stoffen met een specifieke migratielimiet (SML)",
          help: "Alleen invullen als dit van toepassing is.",
          rows: [
            { key: "stof1", label: "Stof 1" },
            { key: "stof2", label: "Stof 2" },
            { key: "stof3", label: "Stof 3" },
          ],
          cols: [
            { type: "text", key: "naam", label: "Stof" },
            { type: "text", key: "limiet", label: "SML", unit: "mg/kg" },
            { type: "text", key: "resultaat", label: "Testresultaat of berekende migratie", unit: "mg/kg" },
          ],
        },
        {
          type: "check",
          key: "sml_contact",
          label: "De SML-waarden worden niet overschreden bij een contactverhouding lager dan 6 dm²/kg",
        },
        {
          type: "check",
          key: "geen_zuiverheid",
          label: "Er zijn geen stoffen waarvoor zuiverheidscriteria gelden",
        },
        {
          type: "check",
          key: "geen_beperkingen",
          label: "Er zijn geen stoffen met beperkingen, behalve de SML's",
        },
        {
          type: "check",
          key: "geen_dual_use",
          label:
            "Bij de productie zijn geen additieven gebruikt die ook als levensmiddelenadditief zijn toegelaten (dual-use-additieven)",
        },
        {
          type: "check",
          key: "geen_organoleptisch",
          label:
            "Het materiaal verandert geur, smaak, kleur of samenstelling van het levensmiddel niet op een onaanvaardbare manier",
        },
        {
          type: "textarea",
          key: "migratie_toelichting",
          label: "Toelichting",
          help: "Bijvoorbeeld als een van de verklaringen hierboven niet van toepassing is.",
        },
        {
          type: "text",
          key: "migratie_frequentie",
          label: "Frequentie van de migratietesten",
          required: true,
        },
        {
          type: "radio",
          key: "migratie_rapport",
          label: "Is het laatste migratietestrapport beschikbaar?",
          options: JN,
          required: true,
        },
        {
          type: "date",
          key: "migratie_datum",
          label: "Datum van de laatste migratietest",
          required: true,
          when: is("migratie_rapport", YES),
        },
      ],
    },
    {
      key: "gebruik",
      title: "Gebruiksvoorwaarden",
      fields: [
        {
          type: "radio",
          key: "alle_levensmiddelen",
          label: "Mag de verpakking in contact komen met alle soorten levensmiddelen?",
          options: JN,
          required: true,
        },
        {
          type: "checks",
          key: "soorten_levensmiddelen",
          label: "Voor welke levensmiddelen is de verpakking bedoeld?",
          options: SIMULANTEN,
          required: true,
          when: is("alle_levensmiddelen", NO),
        },
        {
          type: "check",
          key: "conformiteitstest",
          label:
            "De conformiteitstest is uitgevoerd onder de omstandigheden uit Verordening (EU) 10/2011, met een contactverhouding (s/v) van 6 dm²/kg",
        },
        {
          type: "text",
          key: "tijd_temperatuur",
          label: "Tijd, temperatuur en opslag tijdens contact met levensmiddelen",
          required: true,
        },
        {
          type: "text",
          key: "temperatuurbereik",
          label: "Temperatuurbereik waarvoor de verpakking geschikt is",
          required: true,
        },
        { type: "radio", key: "bpa", label: "Is BPA gebruikt of aanwezig?", options: JNN, required: true },
        {
          type: "radio",
          key: "allergenen",
          label: "Zijn er allergene stoffen aanwezig die relevant zijn voor contact met levensmiddelen?",
          options: JNN,
          required: true,
        },
        {
          type: "radio",
          key: "verwarmen",
          label: "Kan de verpakking met het levensmiddel worden verwarmd?",
          options: JN,
          required: true,
        },
        {
          type: "radio",
          key: "magnetron",
          label: "Is de verpakking geschikt voor de magnetron?",
          options: JNN,
          required: true,
          when: is("verwarmen", YES),
        },
        { type: "radio", key: "barriere", label: "Functionele barrière", options: BARRIERE, required: true },
        {
          type: "textarea",
          key: "barriere_info",
          label: "Informatie over de functionele barrière",
          required: true,
          when: is("barriere", BARRIERE[1]),
        },
      ],
    },
    {
      key: "ondertekening",
      title: "Akkoordverklaring",
      intro:
        "Met het aanvinken van de verklaring ondertekent u digitaal. Naam, datum en tijdstip worden vastgelegd.",
      fields: [
        { type: "text", key: "bedrijfsnaam", label: "Leverancier (bedrijfsnaam)", required: true },
        { type: "text", key: "kvk", label: "KvK-nummer", required: true },
        { type: "text", key: "naam", label: "Naam", required: true },
        { type: "text", key: "functie", label: "Functietitel", required: true },
        { type: "date", key: "datum", label: "Datum", required: true },
        {
          type: "check",
          key: "wijzigingsprocedure",
          label: `Wijzigingen die invloed hebben op de geldigheid van deze verklaring melden wij schriftelijk aan ${ORG}`,
          required: true,
        },
        {
          type: "check",
          key: "verklaring",
          label: "Ik verklaar dat deze informatie juist en volledig is",
          required: true,
        },
      ],
    },
  ],
};

/** The standard forms by key (supplier_document_types.form refers to these). */
export const STANDARD_FORMS: Record<string, FormDefinition> = Object.fromEntries(
  [SPECIFICATION_FORM, ALLERGEN_FORM, PPWR_FORM, PACKAGING_FORM].map((f) => [f.key, f]),
);

/** Which standard document type is filled in with which form. */
export const STANDARD_FORM_OF_TYPE: Record<string, string> = {
  supplier_specification: "supplier_specification",
  allergen_declaration: "allergens",
  packaging_requirements: "packaging_requirements",
  ppwr_doc: "ppwr",
};
