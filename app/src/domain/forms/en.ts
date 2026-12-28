// English texts of the standard forms. The forms are written in Dutch (src/domain/forms/standard.ts);
// a contact whose language is English sees these. Stored answers stay in Dutch (option values and keys),
// so QA reads the same values whatever language the supplier used. Keys: the Dutch text.
export const FORM_EN: Record<string, string> = {
  // Shared
  Ja: "Yes",
  Nee: "No",
  "N.v.t.": "N/A",
  Anders: "Other",
  Toelichting: "Explanation",
  Opmerking: "Comment",
  Naam: "Name",
  Functie: "Position",
  Functietitel: "Job title",
  Bedrijfsnaam: "Company name",
  Telefoonnummer: "Phone number",
  "E-mailadres": "Email address",
  Datum: "Date",
  Productnaam: "Product name",
  Artikelnummer: "Article number",
  dagen: "days",
  "°C": "°C",
  mm: "mm",
  "%": "%",
  "mg/kg": "mg/kg",
  A: "A",
  B: "B",
  C: "C",
  "FSSC 22000": "FSSC 22000",
  BRC: "BRC",
  IFS: "IFS",
  "ISO 9001": "ISO 9001",
  "ISO 22000": "ISO 22000",
  BLK: "BLK",
  "BRC Food": "BRC Food",
  "IFS Food": "IFS Food",
  "BRCGS Packaging Materials": "BRCGS Packaging Materials",
  SML: "SML",
  "Ik verklaar dat deze informatie juist en volledig is":
    "I declare that this information is correct and complete",
  "Met het aanvinken van de verklaring ondertekent u deze vragenlijst digitaal. Naam, datum en tijdstip worden vastgelegd.":
    "By ticking the declaration you sign this questionnaire digitally. Name, date and time are recorded.",
  "Met het aanvinken van de verklaring ondertekent u digitaal. Naam, datum en tijdstip worden vastgelegd.":
    "By ticking the declaration you sign digitally. Name, date and time are recorded.",
  "Na indienen beoordeelt {org} de verklaring; wijzigen kan daarna via een nieuwe versie.":
    "After you submit, {org} reviews the declaration; changes can then be made with a new version.",
  "Productnaam bij de leverancier": "Product name at the supplier",
  "Artikel- of materiaalnummer bij de leverancier": "Article or material number at the supplier",
  "KvK-nummer": "Chamber of Commerce number",

  // Company and contact details
  "Bedrijfs- en contactgegevens": "Company and contact details",
  Bezoekadres: "Visiting address",
  Postadres: "Postal address",
  "Alleen invullen als dit afwijkt van het bezoekadres.": "Only if it differs from the visiting address.",
  "Postcode en plaats": "Postcode and town",
  Land: "Country",
  "Algemeen e-mailadres": "General email address",
  "Of het nummer in het handelsregister van uw land.": "Or the number in the trade register of your country.",
  Website: "Website",
  "Contactpersoon QA": "QA contact person",
  "Telefoon contactpersoon QA": "Phone of the QA contact person",
  "Contactpersoon bij calamiteiten is gelijk aan de contactpersoon QA":
    "The contact person in an emergency is the QA contact person",
  "Contactpersoon bij calamiteiten": "Contact person in an emergency",
  "Mobiel nummer bij calamiteiten": "Mobile number in an emergency",
  "Ook buiten kantoortijden bereikbaar.": "Also reachable outside office hours.",

  // Supplier specification
  Leveranciersspecificatie: "Supplier specification",
  "Na indienen beoordeelt {org} de specificatie; wijzigen kan daarna via een nieuwe versie.":
    "After you submit, {org} reviews the specification; changes can then be made with a new version.",
  "Bedrijfstype en herkomst": "Type of company and origin",
  "Uw adres en contactpersonen vult u één keer in bij Bedrijfs- en contactgegevens, bovenaan in het portaal.":
    "You fill in your address and contact persons once, under Company and contact details at the top of the portal.",
  "Levert u producten van dierlijke oorsprong (bijvoorbeeld vlees, ei of zuivel)?":
    "Do you supply products of animal origin (for example meat, egg or dairy)?",
  "EG-erkenningsnummer": "EC approval number",
  Bedrijfstype: "Type of company",
  Producent: "Producer",
  Handelaar: "Trader",
  "Naam producent": "Name of the producer",
  "Adres producent": "Address of the producer",
  "Postcode en plaats producent": "Postcode and town of the producer",
  "Certificering producent": "Certification of the producer",
  "Andere certificering, namelijk": "Other certification, namely",
  "Is uw bedrijf gecertificeerd voor BRC Global Standard Agents and Brokers?":
    "Is your company certified for BRC Global Standard Agents and Brokers?",
  "Zo nee, dan vragen wij specificaties en verklaringen rechtstreeks van de producent.":
    "If not, we ask for specifications and declarations directly from the producer.",
  "Levert u producten met een dierenwelzijnskeurmerk?": "Do you supply products with an animal welfare mark?",
  "Dierenwelzijnskeurmerk: naam, diersoort en niveau": "Animal welfare mark: name, animal species and level",
  Productgroepen: "Product groups",
  "Welke productgroepen levert u aan {org}? Bij Borging vragen we per productgroep hoe u de gevaren beheerst.":
    "Which product groups do you supply to {org}? Under Assurance we ask per product group how you control the hazards.",
  "Overige productgroep(en)": "Other product group(s)",
  "Levert u iets dat hierboven niet staat? Omschrijf het hier.":
    "Do you supply something not listed above? Describe it here.",
  "Aanlevering, houdbaarheid en traceerbaarheid": "Delivery, shelf life and traceability",
  "Voorwaarden bij aanlevering": "Conditions of delivery",
  "Vrachtbrief met naam en adres leverancier, productnaam, aantal pallets of colli en inhoud per colli.":
    "Consignment note with name and address of the supplier, product name, number of pallets or packages and contents per package.",
  "Elk product verpakt of afgedekt, verpakking schoon en onbeschadigd, etiket volgens het Warenwetbesluit Etikettering.":
    "Every product packed or covered, packaging clean and undamaged, label according to the Dutch labelling decree (Warenwetbesluit Etikettering).",
  "Onmiddellijke verpakking geschikt voor levensmiddelen (Vo. 1935/2004, 2023/2006, 10/2011, 1169/2011).":
    "Primary packaging suitable for food (Reg. 1935/2004, 2023/2006, 10/2011, 1169/2011).",
  "Schoon vervoermiddel; verpakking niet direct op de vloer; chauffeur en laders in schone bedrijfskleding.":
    "Clean vehicle; packaging not directly on the floor; driver and loaders in clean work clothes.",
  "Gekoelde producten zijn niet eerder ingevroren geweest; de temperatuur bij aanlevering past bij het product.":
    "Chilled products have not been frozen before; the temperature on delivery suits the product.",
  "Wij leveren volgens deze voorwaarden": "We deliver according to these conditions",
  "Opmerking of afwijking": "Comment or deviation",
  "Houdbaarheid en bewaarconditie per verpakkingswijze":
    "Shelf life and storage condition per type of packing",
  "Vink aan hoe u levert en vul daarvoor de houdbaarheid en bewaartemperatuur in.":
    "Tick how you deliver and fill in the shelf life and storage temperature for it.",
  "Krat met kratzak": "Crate with crate liner",
  "Vacuüm verpakt": "Vacuum packed",
  "Beschermende atmosfeer": "Protective atmosphere",
  Houdbaarheid: "Shelf life",
  Bewaarconditie: "Storage condition",
  "Aanlevering minimaal … dagen voor het verstrijken van de houdbaarheid":
    "Delivery at least … days before the end of the shelf life",
  "Productiecode / partij-identificatie": "Production code / batch identification",
  "Bijvoorbeeld BN 1234.": "For example BN 1234.",
  "Betekenis van de code": "Meaning of the code",
  "Bijvoorbeeld: BN = batchnummer, 1234 = opvolgende code.":
    "For example: BN = batch number, 1234 = sequential code.",
  "Kunt u bij een recall aangeven welke producten met welke identificatie (productiecode, THT) teruggehaald worden?":
    "In a recall, can you state which products with which identification (production code, best before) are recalled?",
  "Kunt u aangeven op welke datum(s) het betreffende product bij ons is aangeleverd?":
    "Can you state on which date(s) the product concerned was delivered to us?",
  "Welke gegevens geeft u op bij een recall?": "Which details do you give in a recall?",
  Productiecode: "Production code",
  "THT-datum": "Best before date",
  "Andere gegevens bij een recall": "Other details in a recall",
  Kwaliteitssysteem: "Quality system",
  "Geef aan voor welke normen u gecertificeerd bent en voeg per norm een kopie van het certificaat toe.":
    "State the standards you are certified for and add a copy of the certificate for each.",
  Certificering: "Certification",
  Gecertificeerd: "Certified",
  "Door (certificerende instelling)": "By (certification body)",
  "Geldig tot": "Valid until",
  Certificaat: "Certificate",
  "Andere norm, namelijk": "Other standard, namely",
  "Kwaliteitssysteemeisen (4.1)": "Quality system requirements (4.1)",
  "Alleen invullen als u niet gecertificeerd bent voor FSSC 22000, BRC of IFS.":
    "Only if you are not certified for FSSC 22000, BRC or IFS.",
  "HACCP-systeem": "HACCP system",
  "Een HACCP-plan volgens de Codex Alimentarius-principes, geïmplementeerd en onderhouden.":
    "A HACCP plan according to the Codex Alimentarius principles, implemented and maintained.",
  "Processchema's en CCP's": "Process flow charts and CCPs",
  "Een overzicht van alle processen (flowcharts) met de vastgestelde CCP's.":
    "An overview of all processes (flow charts) with the CCPs set.",
  Organisatiestructuur: "Organisation structure",
  "Taken, verantwoordelijkheden en bevoegdheden zijn vastgelegd.":
    "Tasks, responsibilities and authorities are recorded.",
  "Training personeel": "Staff training",
  "Personeel is getraind en aantoonbaar bekwaam voor het werk.":
    "Staff are trained and demonstrably competent for the work.",
  "Schoonmaak en hygiëne": "Cleaning and hygiene",
  "Een reinigingssysteem dat de hygiënestandaard borgt.":
    "A cleaning system that assures the hygiene standard.",
  "Persoonlijke hygiëne": "Personal hygiene",
  "Schriftelijke hygiëneregels voor personeel en bezoekers.": "Written hygiene rules for staff and visitors.",
  "Beschermende kleding": "Protective clothing",
  "Bedrijfskleding wordt gedragen in productieruimten.": "Work clothes are worn in production areas.",
  Inkoop: "Purchasing",
  "Inkoopprocedures borgen dat ingekochte producten aan de eisen voldoen.":
    "Purchasing procedures assure that purchased products meet the requirements.",
  Afval: "Waste",
  "Inzameling, scheiding en afvoer van afval zijn geregeld.":
    "Collection, separation and disposal of waste are arranged.",
  Ongediertebeheersing: "Pest control",
  "Eigen deskundig personeel of een contract met een gespecialiseerd bedrijf.":
    "Own qualified staff or a contract with a specialised company.",
  Transport: "Transport",
  "Transportmiddelen zijn geschikt, onderhouden en hygiënisch.":
    "Vehicles are suitable, maintained and hygienic.",
  "Externe partijen": "External parties",
  "Eisen aan transport zijn opgenomen in contracten met externe partijen.":
    "Transport requirements are included in contracts with external parties.",
  "Detectie metaal en vreemde delen": "Detection of metal and foreign bodies",
  "Maatregelen tegen contaminatie door metaal en andere vreemde delen.":
    "Measures that prevent contamination by metal and other foreign bodies.",
  Productverpakking: "Product packaging",
  "Verpakking is geschikt; opslag beperkt contaminatie en kwaliteitsverlies.":
    "Packaging is suitable; storage limits contamination and loss of quality.",
  Voorraadbeheer: "Stock control",
  "Gebruik in de juiste volgorde, binnen de houdbaarheid.": "Use in the right order, within the shelf life.",
  "Afwijkende producten": "Non-conforming products",
  "Producten die niet aan de specificatie voldoen worden geïdentificeerd en geïsoleerd.":
    "Products that do not meet the specification are identified and isolated.",
  "Corrigerende maatregelen": "Corrective actions",
  "Oorzaken van afwijkingen worden onderzocht en opgelost.":
    "Causes of deviations are investigated and resolved.",
  Traceerbaarheid: "Traceability",
  "Grondstoffen en primaire verpakking zijn traceerbaar van bron tot klant.":
    "Raw materials and primary packaging are traceable from source to customer.",
  "Incidenten en terugroepen": "Incidents and recalls",
  "Procedures voor incidenten, intrekken en terugroepen van producten.":
    "Procedures for incidents, withdrawal and recall of products.",
  Klachtenafhandeling: "Complaint handling",
  "Een systeem voor de afhandeling van productklachten.": "A system for handling product complaints.",
  "Kalibratie meetmiddelen": "Calibration of measuring equipment",
  "Meetapparatuur voor CCP's wordt geijkt volgens een erkende standaard.":
    "Measuring equipment for CCPs is calibrated to a recognised standard.",
  Voldoet: "Complies",
  "Borging volgens NVWA Informatieblad 64": "Assurance according to NVWA Information sheet 64",
  "De NVWA verwacht dat wij de inkoop van grondstoffen borgen volgens Informatieblad 64. Kies hoe u dat doet.":
    "The Dutch food authority (NVWA) expects us to assure the purchase of raw materials according to Information sheet 64. Choose how you do that.",
  "Gekozen borging": "Chosen assurance",
  "Deelname aan een ketengarantiesysteem voor het product":
    "Participation in a chain assurance system for the product",
  "Upload hier het volledige auditrapport, niet alleen het certificaat. Uit het rapport moet blijken dat de grondstoffen die u levert en de relevante gevaren zijn opgenomen. Het bestand wordt direct opgeslagen.":
    "Upload the complete audit report here, not only the certificate. The report must show that the raw materials you supply and the relevant hazards are included. The file is saved immediately.",
  "Welke?": "Which one?",
  Riskplaza: "Riskplaza",
  "Anders, namelijk": "Other, namely",
  "Certificaat van het ketengarantiesysteem": "Certificate of the chain assurance system",
  "Upload het certificaat als PDF of foto. De scope en de vervaldatum worden eruit gelezen; controleer ze hieronder.":
    "Upload the certificate as a PDF or photo. The scope and expiry date are read from it; check them below.",
  "Scope van het certificaat": "Scope of the certificate",
  "Voor welke producten, activiteiten en locatie het certificaat geldt, zoals het op het certificaat staat.":
    "The products, activities and site the certificate covers, as stated on the certificate.",
  "Certificaat geldig tot": "Certificate valid until",
  "GFSI-certificaat met volledig auditrapport waaruit blijkt dat de relevante gevaren beheerst zijn":
    "GFSI certificate with the complete audit report, showing that the relevant hazards are controlled",
  "Specifiek analyseresultaat per partij (minimaal wortel van het aantal leveringen)":
    "A specific analysis result per batch (at least the square root of the number of deliveries)",
  "{org} laat steekproefsgewijs onderzoeken (voor rekening van de leverancier)":
    "{org} has random samples tested (at the supplier's expense)",
  "{org} voert 1x per 3 jaar een (online) documentatieaudit uit":
    "{org} carries out an (online) documentation audit once every 3 years",
  "Gevaren- en risicoanalyse grondstoffen": "Hazard and risk analysis of raw materials",
  "Uit de documenten moet blijken of de gevaren hieronder zijn opgenomen.":
    "The documents must show whether the hazards below are included.",
  "Gevaren- en risicoanalyse processen": "Hazard and risk analysis of processes",
  "Wat wij per gevaar verwachten": "What we expect per hazard",
  "Reëel risico: lever een recente analyse-uitslag aan (maximaal 6 maanden oud).":
    "Real risk: provide a recent analysis result (at most 6 months old).",
  "Geen reëel risico: onderbouw waarom het gevaar niet van toepassing is.":
    "No real risk: explain why the hazard does not apply.",
  "Onderbouwing gevaar per productgroep": "Substantiation per hazard and product group",
  "Vindt omgevingsbemonstering op Listeria monocytogenes plaats?":
    "Do you sample the environment for Listeria monocytogenes?",
  Dagelijks: "Daily",
  Wekelijks: "Weekly",
  Maandelijks: "Monthly",
  Jaarlijks: "Yearly",
  "Andere frequentie, namelijk": "Other frequency, namely",
  "Verontreinigingen, GGO en doorstraling": "Contaminants, GMO and irradiation",
  "Het product is vrij van verontreinigingen zoals vereist in Verordening (EU) 2023/915":
    "The product is free of contaminants as required by Regulation (EU) 2023/915",
  "Het product is vrij van verboden kleurstoffen, zoals Sudan rood":
    "The product is free of banned colourings, such as Sudan red",
  "Het product is vrij van productvreemde delen zoals glas, hout, steen en metaal":
    "The product is free of foreign bodies such as glass, wood, stone and metal",
  "Vindt er metaaldetectie in het proces plaats?": "Is there metal detection in the process?",
  "Waar in het proces?": "Where in the process?",
  "Norm Fe": "Standard Fe",
  "Norm non-Fe": "Standard non-Fe",
  "Norm RVS": "Standard stainless steel",
  "Wij garanderen namens de directie dat in de geleverde producten geen ingrediënten, additieven of aroma's afkomstig van ggo's worden gebruikt":
    "On behalf of the management we guarantee that no ingredients, additives or flavourings from GMOs are used in the products supplied",
  "Ook niet als ze geen aantoonbaar DNA of eiwit meer bevatten (bijv. soja-olie, sojalecithine), en inclusief gg-bacteriën en -schimmels.":
    "Also not when they no longer contain detectable DNA or protein (for example soya oil, soya lecithin), and including GM bacteria and moulds.",
  "Wij garanderen namens de directie dat geen ingrediënten of hulpstoffen worden gebruikt die aan doorstraling zijn onderworpen":
    "On behalf of the management we guarantee that no ingredients or processing aids are used that have been irradiated",
  "Wij leveren op verzoek actuele productspecificaties aan":
    "On request we provide current product specifications",
  "Minimaal: productnaam, ingrediëntendeclaratie met allergenen (1169/2011), chemische, fysische en microbiologische kenmerken, verpakking, houdbaarheid en opslag, bedoeld gebruik en bekend oneigenlijk gebruik.":
    "At least: product name, ingredient list with allergens (1169/2011), chemical, physical and microbiological characteristics, packaging, shelf life and storage, intended use and known misuse.",
  Allergenen: "Allergens",
  "Welke allergenen worden binnen uw bedrijf verwerkt?": "Which allergens are processed in your company?",
  "Allergenen in uw bedrijf": "Allergens in your company",
  "Glutenbevattende granen (tarwe, rogge, gerst, haver, spelt, kamut)":
    "Cereals containing gluten (wheat, rye, barley, oats, spelt, kamut)",
  Schaaldieren: "Crustaceans",
  Eieren: "Eggs",
  Vis: "Fish",
  "Aardnoten (pinda's)": "Peanuts",
  Soja: "Soybeans",
  "Melk (inclusief lactose)": "Milk (including lactose)",
  "Schaalvruchten (noten)": "Tree nuts",
  Selderij: "Celery",
  Mosterd: "Mustard",
  Sesamzaad: "Sesame seeds",
  "Zwaveldioxide en sulfieten (> 10 mg/kg of mg/l)": "Sulphur dioxide and sulphites (> 10 mg/kg or mg/l)",
  Lupine: "Lupin",
  Weekdieren: "Molluscs",
  Aanwezig: "Present",
  "Nadere specificatie": "Further details",
  "Hoe voorkomt u kruisbesmetting in de opslag?": "How do you prevent cross-contamination in storage?",
  "Hoe voorkomt u kruisbesmetting in het productieproces?":
    "How do you prevent cross-contamination in production?",
  "Wet- en regelgeving en ondertekening": "Legislation and signature",
  "Hoe blijft u op de hoogte van de geldende wet- en regelgeving?":
    "How do you keep up to date with legislation?",
  Afspraken: "Agreements",
  "Levert de leverancier producten die niet aan de schriftelijke afspraken voldoen, dan mag {org} deze weigeren of retour zenden en de betaling achterwege laten.":
    "When the supplier delivers products that do not meet the written agreements, {org} may refuse or return them and withhold payment.",
  "{org} kan, indien gewenst, inzicht krijgen in het kwaliteitssysteem en in de resultaten van bacteriologisch onderzoek.":
    "{org} may, if it wishes, inspect the quality system and the results of bacteriological testing.",
  "Naam ondertekenaar": "Name of the signatory",
  "Ik verklaar dat alle gegeven informatie juist en volledig is en geldt voor alle toekomstige leveringen, tenzij wij een wijziging schriftelijk aan {org} melden":
    "I declare that all information given is correct and complete and applies to all future deliveries, unless we report a change to {org} in writing",

  // Allergen questionnaire
  Allergenenvragenlijst: "Allergen questionnaire",
  "Na indienen beoordeelt {org} de vragenlijst; wijzigen kan daarna via een nieuwe versie.":
    "After you submit, {org} reviews the questionnaire; changes can then be made with a new version.",
  Product: "Product",
  "Vul één vragenlijst in per artikel. Het artikelnummer van {org} en de productnaam staan al vast.":
    "Fill in one questionnaire per article. The article number of {org} and the product name are already set.",
  Leverancier: "Supplier",
  "Productielocatie / producent (naam en adres)": "Production site / producer (name and address)",
  "Recept / productformule = opzettelijk toegevoegd. Kruisbesmetting = kan bevatten (onbedoeld aanwezig via apparatuur, grondstoffen of de keten). Extra vragen verschijnen alleen bij Ja.":
    "Recipe / product formula = added on purpose. Cross-contamination = may contain (unintentionally present through equipment, raw materials or the chain). Extra questions appear only with Yes.",
  "Tarwe, spelt, khorasan": "Wheat, spelt, khorasan",
  "Glutenbevattende granen": "Cereals containing gluten",
  Rogge: "Rye",
  Gerst: "Barley",
  Haver: "Oats",
  "Pinda's (aardnoten)": "Peanuts",
  Amandel: "Almond",
  Noten: "Nuts",
  Hazelnoot: "Hazelnut",
  Walnoot: "Walnut",
  Cashewnoot: "Cashew",
  Pecannoot: "Pecan",
  Paranoot: "Brazil nut",
  Pistachenoot: "Pistachio",
  Macadamianoot: "Macadamia",
  "Zwaveldioxide en sulfieten": "Sulphur dioxide and sulphites",
  "Uitgedrukt als SO2; grens 10 mg/kg": "Expressed as SO2; limit 10 mg/kg",
  "Gebruikt als ingrediënt?": "Used as an ingredient?",
  "Eiwit %": "Protein %",
  "Gebruikt op dezelfde apparaten?": "Used on the same equipment?",
  "Kruisbesmetting mogelijk?": "Cross-contamination possible?",
  "Homogeen: ppm eiwit": "Homogeneous: ppm protein",
  "Poeder, vloeistof, pasta": "Powder, liquid, paste",
  "Puntbesmetting: gram, eiwit %": "Particulate: grams, protein %",
  "Zaden, noten, bonen, vlokken, pitten": "Seeds, nuts, beans, flakes, kernels",
  "(PAL) Opmerkingen etikettering": "(PAL) Labelling remarks",
  "Bij samengestelde ingrediënten: geef het % eiwit van de allergene bron en het % van het allergene ingrediënt in het product.":
    "For compound ingredients: give the % protein of the allergenic source and the % of the allergenic ingredient in the product.",
  "Hoeveelheid kruiscontact is nodig voor een kwantitatieve risicobeoordeling (QRA): ppm eiwit bij homogene vormen (poeder, vloeistof, pasta), gram per deeltje en % eiwit bij deeltjes (zaden, noten, stukjes).":
    "The amount of cross-contact is needed for a quantitative risk assessment (QRA): ppm protein for homogeneous forms (powder, liquid, paste), grams per particle and % protein for particles (seeds, nuts, pieces).",
  "Sulfieten: geef het totale gehalte in mg SO2 per kg product (onder of boven 10 mg/kg).":
    "Sulphites: give the total content in mg SO2 per kg product (below or above 10 mg/kg).",
  "Aanvullende waarschuwingen en claims": "Additional warnings and claims",
  "Aanvullende allergenenwaarschuwing (Novel Foods, Uitvoeringsverordening (EU) 2017/2470)":
    "Additional allergen warning (Novel Foods, Implementing Regulation (EU) 2017/2470)",
  "Raapzaad-/canola-eiwit": "Rapeseed / canola protein",
  "Niet voor canola-olie; alleen (gedeeltelijk) ontvette poeders en eiwitten":
    "Not for canola oil; only (partly) defatted powders and proteins",
  "Insecten (meelworm, huiskrekel, sprinkhaan)": "Insects (mealworm, house cricket, locust)",
  "Waarschuwing: schaaldieren, weekdieren en huisstofmijt": "Warning: crustaceans, molluscs and dust mites",
  "Wortelextract van 3 kruiden": "Root extract of 3 herbs",
  "Waarschuwing: selderij": "Warning: celery",
  "Gedroogde kenarinoten": "Dried canarium nuts",
  "Waarschuwing: hazelnoot, cashew en pistache": "Warning: hazelnut, cashew and pistachio",
  "Gedroogde pilinoten": "Dried pili nuts",
  "Waarschuwing: cashew en walnoot": "Warning: cashew and walnut",
  "Bambara-aardnoten": "Bambara groundnuts",
  "Waarschuwing: pinda en soja": "Warning: peanut and soy",
  "Van welk ingrediënt?": "From which ingredient?",
  "Allergenenvrij-claims": "Allergen-free claims",
  Glutenvrij: "Gluten-free",
  Lactosevrij: "Lactose-free",
  "Anders (bijv. melk- of sojavrij)": "Other (for example milk-free or soy-free)",
  "Claim?": "Claim?",
  "Lijst van de claims / drempelwaarde": "List of the claims / threshold",
  "Handtekening en autorisatie": "Signature and authorisation",
  "Wij gaan akkoord met de wijzigingsprocedure": "We agree to the change procedure",
  "Wijzigingen in het geleverde product (recept, proces, herkomst van grondstoffen, hulpstoffen, productportfolio in de fabriek met risico op kruiscontact) melden wij vooraf schriftelijk; ze gelden pas na schriftelijke goedkeuring.":
    "We report changes to the product supplied (recipe, process, origin of raw materials, processing aids, products in the factory with a risk of cross-contact) in writing beforehand; they apply only after written approval.",

  // PPWR
  "PPWR-verklaring verpakking": "PPWR declaration for packaging",
  Verpakking: "Packaging",
  "Vul één verklaring in per verpakkingsartikel. Het artikelnummer van {org} en de productnaam staan al vast. Heeft u al een eigen EU-conformiteitsverklaring? Upload die dan bij dit document in plaats van dit formulier in te vullen. Ontwerptekening en risicostoffen uploadt u bij stap 4.":
    "Fill in one declaration per packaging article. The article number of {org} and the product name are already set. Do you already have your own EU declaration of conformity? Then upload it at this document instead of filling in this form. You upload the design drawing and substances of concern in step 4.",
  "Heeft u PFAS-testresultaten? Upload ze hier voor dit artikel. Elk bestand wordt direct opgeslagen.":
    "Do you have PFAS test results? Upload them here for this article. Each file is saved at once.",
  "Upload hier uw ontwerptekening en de lijst met risicostoffen voor dit artikel. Elk bestand wordt direct opgeslagen.":
    "Upload your design drawing and the list of substances of concern for this article here. Each file is saved at once.",
  "U bent": "You are",
  "Fabrikant van de verpakking": "Manufacturer of the packaging",
  "Leverancier / handelaar": "Supplier / trader",
  "Naam en adres van de fabrikant": "Name and address of the manufacturer",
  "Soort verpakking": "Type of packaging",
  "Verkoopverpakking (direct om het product)": "Sales packaging (directly around the product)",
  Verzamelverpakking: "Grouped packaging",
  Transportverpakking: "Transport packaging",
  Materiaal: "Material",
  Kunststof: "Plastic",
  "Papier of karton": "Paper or cardboard",
  Glas: "Glass",
  Aluminium: "Aluminium",
  "Staal / blik": "Steel / tin",
  Hout: "Wood",
  "Composiet of meerlagig": "Composite or multilayer",
  "Ander materiaal, namelijk": "Other material, namely",
  "Komt de verpakking in contact met levensmiddelen?": "Does the packaging come into contact with food?",
  "Stoffen in de verpakking": "Substances in the packaging",
  "Is het totaal aan lood, cadmium, kwik en zeswaardig chroom samen maximaal 100 mg/kg?":
    "Is the total of lead, cadmium, mercury and hexavalent chromium together at most 100 mg/kg?",
  "Voldoet de verpakking aan de PFAS-grenswaarden voor verpakkingen in contact met levensmiddelen?":
    "Does the packaging meet the PFAS limits for packaging in contact with food?",
  "Sinds 12 augustus 2026 gelden grenswaarden voor PFAS in verpakkingen die met levensmiddelen in contact komen.":
    "Since 12 August 2026 limits apply to PFAS in packaging that comes into contact with food.",
  "Heeft u PFAS-testresultaten van deze verpakking beschikbaar?":
    "Do you have PFAS test results for this packaging?",
  "Nog niet verplicht, maar de verwachting is dat dit verplicht wordt. Heeft u ze al, upload ze dan hieronder; dan bewaren wij ze alvast.":
    "Not required yet, but expected to become required. If you have them, upload them below; we keep them already.",
  "Welke grenswaarde wordt overschreden en welke maatregelen neemt u?":
    "Which limit is exceeded and which measures do you take?",
  "Recycling en hergebruik": "Recycling and reuse",
  "Is de verpakking ontworpen voor recycling?": "Is the packaging designed for recycling?",
  "Nog niet vastgesteld": "Not yet determined",
  Recyclebaarheidsklasse: "Recyclability class",
  "De klassen A, B en C zijn verplicht vanaf 2030. Weet u het nog niet, kies dan Nog niet vastgesteld.":
    "Classes A, B and C are required from 2030. If you do not know yet, choose Not yet determined.",
  "Aandeel gerecycled kunststof": "Share of recycled plastic",
  "Vul 0 in als er geen gerecycled kunststof in zit.": "Fill in 0 when it contains no recycled plastic.",
  "Is de verpakking herbruikbaar?": "Is the packaging reusable?",
  "Gewicht en volume van de verpakking zijn zo klein mogelijk gehouden, met behoud van de functie":
    "The weight and volume of the packaging are kept as small as possible while keeping its function",
  Documentatie: "Documentation",
  "Heeft u een EU-conformiteitsverklaring volgens de PPWR opgesteld?":
    "Have you drawn up an EU declaration of conformity under the PPWR?",
  "U bent niet verplicht deze zelf op te stellen. Ja: upload de verklaring bij dit document in het overzicht. Nee: dan stellen wij de verklaring op met uw gegevens.":
    "You are not required to draw it up yourself. Yes: upload the declaration at this document in the overview. No: we draw up the declaration with your details.",
  "Nog niet": "Not yet",
  "Wanneer verwacht u de verklaring?": "When do you expect the declaration?",
  "Wij beschikken over de technische documentatie (onder meer ontwerptekening en gegevens over stoffen) en kunnen deze direct aanleveren":
    "We have the technical documentation (including design drawing and data on substances) and can provide it at once",
  Ondertekening: "Signature",
  "Wijzigingen in materiaal, samenstelling of fabrikant melden wij vooraf schriftelijk aan {org}":
    "We report changes in material, composition or manufacturer to {org} in writing beforehand",

  // Requirements for primary packaging
  "Eisen onmiddellijke verpakkingen": "Requirements for primary packaging",
  "Traceerbaarheid en certificering": "Traceability and certification",
  "Deze eisen gelden voor onmiddellijke (primaire) verpakkingen die aan {org} worden geleverd. Vul één verklaring in per verpakkingsartikel; het artikelnummer en de productnaam staan al vast.":
    "These requirements apply to primary packaging supplied to {org}. Fill in one declaration per packaging article; the article number and product name are already set.",
  "Onmiddellijke verpakkingen zijn traceerbaar van grondstof tot eindproduct.":
    "Primary packaging is traceable from raw material to end product.",
  "Hoe is de lotcode opgebouwd?": "How is the lot code built up?",
  "Hoe is de traceerbaarheid van grondstof tot eindproduct geborgd?":
    "How is traceability from raw material to end product assured?",
  "Volgens welke kwaliteitsnormen of -systemen bent u gecertificeerd?":
    "Which quality standards or systems are you certified for?",
  "Geen certificering": "No certification",
  Productspecificatie: "Product specification",
  "Voor alle geleverde materialen is een productspecificatie nodig, met grenswaarden voor de eigenschappen die de kwaliteit of veiligheid van het levensmiddel kunnen beïnvloeden.":
    "All materials supplied need a product specification, with limits for the properties that can affect the quality or safety of the food.",
  "Waar relevant: technische tekening of afmetingen, gewicht, materiaalsamenstelling, opslag- en transportcondities, gebruiksomstandigheden, houdbaarheid na productie en een duidelijke identificatie van het materiaal.":
    "Where relevant: technical drawing or dimensions, weight, material composition, storage and transport conditions, conditions of use, shelf life after production and a clear identification of the material.",
  "Wij leveren voor dit materiaal een productspecificatie met deze informatie":
    "We provide a product specification with this information for this material",
  Conformiteitsverklaring: "Declaration of conformity",
  "Naam en adres van de fabrikant of importeur": "Name and address of the manufacturer or importer",
  "Producten waarvoor deze verklaring geldt": "Products this declaration applies to",
  "Dit product voldoet aan": "This product complies with",
  "Vink aan wat van toepassing is. Voldoet het product ergens niet aan, licht dat toe.":
    "Tick what applies. When the product does not comply with something, explain it.",
  "De geldende nationale wetgeving, waaronder de Warenwetregeling verpakkingen en gebruiksartikelen, voor zover van toepassing":
    "The national legislation in force, including the Dutch regulation on packaging and consumer articles, where applicable",
  "Verordening (EG) 1935/2004": "Regulation (EC) 1935/2004",
  "Verordening (EU) 10/2011": "Regulation (EU) 10/2011",
  "Verordening (EG) 2023/2006": "Regulation (EC) 2023/2006",
  "Verpakkingsverordening (PPWR)": "Packaging regulation (PPWR)",
  "De eisen uit de Verpakkingsverordening (EU) 2025/40, zoals PFAS, zware metalen, recyclebaarheid en zo min mogelijk verpakking, vult u apart in bij de PPWR-verklaring van dit artikel.":
    "You fill in the requirements of the Packaging Regulation (EU) 2025/40, such as PFAS, heavy metals, recyclability and minimal packaging, separately in the PPWR declaration of this article.",
  Migratie: "Migration",
  "De totale migratie is lager dan 10 mg/dm² onder de standaardtestomstandigheden uit Verordening (EU) 10/2011. Aanvullende informatie is op verzoek beschikbaar.":
    "Overall migration is below 10 mg/dm² under the standard test conditions of Regulation (EU) 10/2011. More information is available on request.",
  "Welke simulanten en migratieomstandigheden zijn gebruikt, en waarom passen die bij het beoogde gebruik?":
    "Which simulants and migration conditions were used, and why do they suit the intended use?",
  "Afzonderlijke stoffen met een specifieke migratielimiet (SML)":
    "Individual substances with a specific migration limit (SML)",
  "Alleen invullen als dit van toepassing is.": "Only if this applies.",
  "Stof 1": "Substance 1",
  "Stof 2": "Substance 2",
  "Stof 3": "Substance 3",
  Stof: "Substance",
  "Testresultaat of berekende migratie": "Test result or calculated migration",
  "De SML-waarden worden niet overschreden bij een contactverhouding lager dan 6 dm²/kg":
    "The SML values are not exceeded at a contact ratio below 6 dm²/kg",
  "Er zijn geen stoffen waarvoor zuiverheidscriteria gelden":
    "There are no substances subject to purity criteria",
  "Er zijn geen stoffen met beperkingen, behalve de SML's":
    "There are no substances with restrictions, apart from the SMLs",
  "Bij de productie zijn geen additieven gebruikt die ook als levensmiddelenadditief zijn toegelaten (dual-use-additieven)":
    "No additives that are also authorised as food additives (dual-use additives) were used in production",
  "Het materiaal verandert geur, smaak, kleur of samenstelling van het levensmiddel niet op een onaanvaardbare manier":
    "The material does not change the smell, taste, colour or composition of the food in an unacceptable way",
  "Bijvoorbeeld als een van de verklaringen hierboven niet van toepassing is.":
    "For example when one of the declarations above does not apply.",
  "Frequentie van de migratietesten": "Frequency of migration tests",
  "Is het laatste migratietestrapport beschikbaar?": "Is the latest migration test report available?",
  "Datum van de laatste migratietest": "Date of the latest migration test",
  Gebruiksvoorwaarden: "Conditions of use",
  "Mag de verpakking in contact komen met alle soorten levensmiddelen?":
    "May the packaging come into contact with all kinds of food?",
  "Voor welke levensmiddelen is de verpakking bedoeld?": "Which foods is the packaging meant for?",
  "Waterig (simulant A)": "Aqueous (simulant A)",
  "Zuur (simulant B)": "Acidic (simulant B)",
  "Alcoholhoudend (simulant C)": "Alcoholic (simulant C)",
  "Vet (simulant D1 + D2)": "Fatty (simulant D1 + D2)",
  "Droog (simulant E)": "Dry (simulant E)",
  "De conformiteitstest is uitgevoerd onder de omstandigheden uit Verordening (EU) 10/2011, met een contactverhouding (s/v) van 6 dm²/kg":
    "The conformity test was carried out under the conditions of Regulation (EU) 10/2011, with a contact ratio (s/v) of 6 dm²/kg",
  "Tijd, temperatuur en opslag tijdens contact met levensmiddelen":
    "Time, temperature and storage during contact with food",
  "Temperatuurbereik waarvoor de verpakking geschikt is": "Temperature range the packaging is suitable for",
  "Is BPA gebruikt of aanwezig?": "Is BPA used or present?",
  "Zijn er allergene stoffen aanwezig die relevant zijn voor contact met levensmiddelen?":
    "Are allergenic substances present that matter for contact with food?",
  "Kan de verpakking met het levensmiddel worden verwarmd?": "Can the packaging be heated with the food?",
  "Is de verpakking geschikt voor de magnetron?": "Is the packaging suitable for the microwave?",
  "Functionele barrière": "Functional barrier",
  "Er is geen functionele barrière aanwezig": "There is no functional barrier",
  "Er is een functionele barrière aanwezig": "There is a functional barrier",
  "Informatie over de functionele barrière": "Information about the functional barrier",
  Akkoordverklaring: "Declaration of agreement",
  "Leverancier (bedrijfsnaam)": "Supplier (company name)",
  "Wijzigingen die invloed hebben op de geldigheid van deze verklaring melden wij schriftelijk aan {org}":
    "We report changes that affect the validity of this declaration to {org} in writing",

  // Hazards (control, frequency and the questions per hazard)
  "Uitvoeren analyses": "Carrying out analyses",
  "Opvragen analyses": "Requesting analyses",
  "Eliminatie door eigen proces": "Elimination by own process",
  "Reëel risico?": "Real risk?",
  Onderbouwing: "Substantiation",
  Beheersing: "Control",
  "Andere beheersing": "Other control",
  "Frequentie analyses": "Frequency of analyses",
  Gevaar: "Hazard",
  "reëel risico?": "real risk?",
  onderbouwing: "substantiation",
  beheersing: "control",
  frequentie: "frequency",
  "analyse-uitslag": "analysis result",
  "datum analyse ontbreekt of ouder dan 6 maanden": "analysis date missing or older than 6 months",
  "Analyse-uitslagen": "Analysis results",
  "Upload een uitslag één keer en vink bij elk gevaar aan welke uitslag erbij hoort. Een uitslag geldt voor de gevaren van één productgroep en mag niet ouder zijn dan 6 maanden.":
    "Upload a result once and tick for each hazard which result belongs to it. A result applies to the hazards of one product group and may be at most 6 months old.",
  "Uitslag toevoegen": "Add result",
  "Datum analyse": "Date of analysis",
  "Geldt voor productgroep": "Applies to product group",
  "Analyse-uitslag": "Analysis result",
  "Nog geen uitslag voor deze productgroep; voeg die hierboven toe.":
    "No result for this product group yet; add it above.",
  // Company details and checks on typed answers
  "Straat en huisnummer": "Street and number",
  "www.uwbedrijf.nl": "www.yourcompany.com",
  "Met landnummer, bijvoorbeeld +31 24 123 45 67.": "With country code, for example +44 20 7946 0958.",
  "E-mailadres contactpersoon QA": "Email address of the QA contact",
  "Hier stuurt {org} vragen over kwaliteit en documenten naartoe.":
    "{org} sends questions about quality and documents to this address.",
  "naam@bedrijf.nl": "name@company.com",
  "Vul een e-mailadres in zoals naam@bedrijf.nl": "Enter an email address like name@company.com",
  "geen geldig e-mailadres": "not a valid email address",
  "geen geldige datum": "not a valid date",
  "deze datum is verstreken": "this date has passed",
  "geen getal": "not a number",
  "Bijvoorbeeld 0 tot 4": "For example 0 to 4",
  Monsternameplan: "Sampling plan",
  "Hoe vaak bemonstert u de omgeving op Listeria?": "How often do you sample the environment for Listeria?",
  "Waarom bemonstert u de omgeving niet op Listeria?": "Why do you not sample the environment for Listeria?",
  namelijk: "namely",
  Overige: "Other",
};

/** A form text in the contact's language ({org} stays in place). */
export function formText(s: string | undefined, locale: string): string {
  if (!s) return "";
  return locale === "en" ? (FORM_EN[s] ?? s) : s;
}
