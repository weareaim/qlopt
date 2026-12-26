// Dutch texts for machine validation. The checklist texts are Jan Posthumus' own wording
// from the prototype "Machine Vrijgave & Validatie" (machine-validation-hub, lib/dossier.ts).
export const NL8: Record<string, string> = {
  // Template: fields
  Project: "Project",
  Machine: "Machine",
  Use: "Toepassing",
  "Project or change number": "Project-/wijzigingsnummer",
  "Start date": "Datum start",
  "Requested by": "Aangevraagd door",
  "Department or line": "Afdeling / lijn",
  "Serial number or year of manufacture": "Serienummer / bouwjaar",
  "Type of change": "Type wijziging",
  "Product status": "Productstatus",
  "Reason for the change": "Reden wijziging",
  "Intended use": "Beoogd gebruik",
  "Product(s)": "Product(en)",
  "Cleaning method": "Reinigingsmethode",
  "Dry, wet, CIP, COP, dismantling...": "Droog, nat, CIP, COP, demontage...",
  "Process conditions and particulars": "Procescondities / bijzonderheden",
  "Temperature, moisture, condensation, dust, oil or grease, allergens, compressed air, cutting blades...":
    "Temperatuur, vocht, condens, stof, olie/vet, allergenen, perslucht, snijmessen...",
  Replacement: "Vervanging",
  Modification: "Wijziging",
  Relocation: "Verplaatsing",
  "Unpackaged product": "Naakt product",
  "Packaged product": "Verpakt product",
  "Sealed packaging": "Gesloten verpakking",
  "No product": "Geen product",

  // Template: decision questions
  "Is the machine part of a CCP, OPRP or legally critical control measure?":
    "Is de machine onderdeel van een CCP, OPRP of wettelijk kritische beheersmaatregel?",
  "Does the machine affect killing, heating, cooling, freezing, detection, dosing of additives, labelling or allergens, or release criteria?":
    "Beïnvloedt de machine doding, verhitting, koeling, bevriezing, detectie, dosering van additieven, etikettering/allergenen of vrijgavecriteria?",
  "Does the machine come into direct or indirect contact with unpackaged product, product contact surfaces, compressed air or process water?":
    "Komt de machine direct of indirect in contact met naakt product, productcontactoppervlakken, perslucht of proceswater?",
  "Does the change affect cleaning, maintenance, breakage risk, lubricants, condensation, product build-up or hygienic design?":
    "Heeft de wijziging invloed op reiniging, onderhoud, breukrisico, smeermiddelen, condens, productophoping of hygiënisch ontwerp?",
  "Is it only a replacement by a demonstrably equivalent machine without food safety impact?":
    "Betreft het alleen vervanging door een aantoonbaar gelijkwaardige machine zonder voedselveiligheidsimpact?",
  "Based on the previous steps, has no increased risk to food safety, quality or legal compliance been found?":
    "Is op basis van de voorgaande stappen geen verhoogd risico voor voedselveiligheid, kwaliteit of wettelijke naleving vastgesteld?",

  // Template: classes
  "Class A": "Klasse A",
  "Class B": "Klasse B",
  "Class C": "Klasse C",
  "full validation": "volledige validatie",
  "shortened validation": "verkorte validatie",
  "verification and release": "verificatie en vrijgave",
  "The machine is (part of) a critical control measure or directly determines a food safety or release criterion. Failure can lead to unsafe product or a legal breach.":
    "De machine is (onderdeel van) een kritische beheersmaatregel of bepaalt direct een voedselveiligheids- of vrijgavecriterium. Falen kan leiden tot onveilig product of een wettelijke overtreding.",
  "The machine has product contact or the change affects cleaning, maintenance or hygienic design. There is a real risk of contamination, but no direct CCP or OPRP function.":
    "De machine heeft productcontact of de wijziging raakt reiniging, onderhoud of hygiënisch ontwerp. Er is een reëel contaminatierisico, maar geen directe CCP/OPRP-functie.",
  "Equivalent replacement or no increased risk found. Verification of the installation and release is enough.":
    "Gelijkwaardige vervanging of geen verhoogd risico vastgesteld. Verificatie van installatie en vrijgave volstaat.",
  "Validation before regular production or demonstrable positive release; at least visual and additionally ATP, protein, allergens or microbiology depending on the risk.":
    "Validatie vóór reguliere productie of aantoonbare positieve vrijgave; minimaal visueel en aanvullend ATP/eiwit/allergenen/microbiologie afhankelijk van risico.",
  "Hygiene verification at the first cleaning and inclusion in the cleaning programme; ATP or swab with product contact or microbial risk.":
    "Hygiëneverificatie bij eerste reiniging en opname in schoonmaakprogramma; ATP of swab bij productcontact of microbieel risico.",
  "Visual release only, and inclusion in the cleaning and inspection round where relevant.":
    "Alleen visuele vrijgave en opname in schoonmaak-/inspectieronde indien relevant.",

  // Template: groups and checks
  "Basic release for all classes": "Basisvrijgave voor alle klassen",
  "The machine is uniquely identifiable and included in the asset or machine register.":
    "Machine is uniek identificeerbaar en opgenomen in asset-/machineoverzicht.",
  "User manual, maintenance instruction and relevant technical documentation are available.":
    "Gebruikershandleiding, onderhoudsinstructie en relevante technische documentatie zijn aanwezig.",
  "CE marking, declaration of conformity or relevant commissioning documents have been reviewed by the technical department or HSE.":
    "CE-markering / conformiteitsverklaring of relevante ingebruiknamedocumenten zijn beoordeeld door TD/HSE.",
  "The machine is installed according to its intended use, placed stably and accessible for inspection, cleaning and maintenance.":
    "Machine is conform beoogd gebruik geïnstalleerd, stabiel geplaatst en bereikbaar voor inspectie, reiniging en onderhoud.",
  "Special legal obligations have been assessed, for example X-ray (ANVS), pressure equipment, ATEX, refrigerants or gas installations.":
    "Bijzondere wettelijke verplichtingen zijn beoordeeld, bijvoorbeeld röntgen/ANVS, drukapparatuur, ATEX, koelmiddelen of gasinstallaties.",
  "Parts with a risk of glass or brittle material are included in the glass and hard plastics check or are demonstrably not relevant.":
    "Onderdelen met risico op glas/breekbaar materiaal zijn opgenomen in de glas- en hardplasticcontrole of aantoonbaar niet relevant.",
  "The machine is included in the maintenance system, including critical wear parts and preventive maintenance frequency.":
    "Machine is opgenomen in onderhoudssysteem, inclusief kritische slijtagedelen en preventieve onderhoudsfrequentie.",
  "Measuring equipment and sensors critical to food safety, quality or legal requirements are included in the calibration or verification programme.":
    "Meetmiddelen/sensoren die kritisch zijn voor voedselveiligheid, kwaliteit of wettelijke eisen zijn opgenomen in kalibratie/verificatieprogramma.",
  "Lubricants, hydraulic oil and technical auxiliaries are food grade where incidental contact is reasonably possible.":
    "Smeermiddelen, hydraulische olie en technische hulpstoffen zijn food grade waar incidenteel contact redelijkerwijs mogelijk is.",
  "Release after installation is only allowed after review of open actions and residual risk.":
    "Vrijgave na installatie is pas toegestaan na beoordeling van openstaande acties en restrisico.",

  "Food contact materials and GMP": "Food contact materials en GMP",
  "For class A and B, or when materials can touch the product.":
    "Voor klasse A en B, of wanneer materialen product kunnen raken.",
  "Product contact surfaces and indirect contact materials have been identified.":
    "Productcontactoppervlakken en indirecte contactmaterialen zijn geïdentificeerd.",
  "For plastics, rubbers, hoses, gaskets, conveyor belts or coatings a declaration of compliance or suitability is available.":
    "Voor kunststoffen, rubbers, slangen, pakkingen, transportbanden of coatings is een verklaring van overeenstemming of geschiktheidsverklaring aanwezig.",
  "The declaration covers the intended use: type of food, contact time, temperature, cleaning and disinfection, and any fat, oil, acid or salt.":
    "De verklaring dekt beoogd gebruik: type levensmiddel, contacttijd, temperatuur, reiniging/desinfectie en eventueel vet/olie/zuur/zout.",
  "Stainless steel or metal is suitable for the intended environment, including the risk of corrosion from salt, marinade, cleaning agents or condensation.":
    "RVS of metaal is geschikt voor beoogde omgeving, inclusief corrosierisico door zout, marinade, reinigingsmiddel of condens.",
  "Adhesives, sealants, coatings and printed parts cannot migrate, crumble or end up in the product during normal use.":
    "Lijmen, kitten, coatings en geprinte delen kunnen niet migreren, afbrokkelen of in product terechtkomen bij normaal gebruik.",
  "There is no wood, porous or damaged material in the product or hygiene zone, unless allowed with a justification.":
    "Er is geen hout, poreus materiaal of beschadigd materiaal aanwezig in product- of hygiënezone, tenzij gemotiveerd toegestaan.",
  "The supplier has confirmed that the materials meet the relevant EU food contact legislation or an equivalent justification.":
    "Leverancier heeft bevestigd dat materialen voldoen aan relevante EU-food-contact wetgeving of gelijkwaardige onderbouwing.",

  "EHEDG hygienic design and cleanability": "EHEDG hygiënisch ontwerp en reinigbaarheid",
  "Add photos, declarations or inspection evidence per check.":
    "Voeg per controlepunt foto's, verklaringen of inspectiebewijs toe.",
  "The machine can be cleaned and inspected without unreasonable dismantling or unsafe handling.":
    "Machine is te reinigen en te inspecteren zonder onredelijke demontage of onveilige handelingen.",
  "No dead corners, crevices, open box sections, product build-up or poorly accessible zones are visible.":
    "Geen dode hoeken, spleten, open kokerprofielen, productophoping of slecht bereikbare zones zichtbaar.",
  "Product contact surfaces are smooth, intact, well finished and free of damage, rust or flaking.":
    "Productcontactoppervlakken zijn glad, intact, goed afgewerkt en vrij van beschadiging, roest of afbladderen.",
  "Welds and joints are smoothly finished and do not form hiding places for dirt or microorganisms.":
    "Lasnaden en verbindingen zijn glad afgewerkt en vormen geen vuil- of microbiologische schuilplaatsen.",
  "The machine prevents or limits condensation above unpackaged product or product contact surfaces.":
    "Machine voorkomt of beperkt condensvorming boven naakt product of productcontactoppervlakken.",
  "Covers or shielding prevent contamination from overhead parts, cable trays, bearings, motors or structural parts.":
    "Afdekking of afscherming voorkomt contaminatie vanuit bovenliggende delen, kabelgoten, lagers, motoren of constructiedelen.",
  "Fasteners cannot come loose into the product or open product carriers; they are secured where needed.":
    "Bevestigingsmiddelen kunnen niet losraken in product of open productdragers; borging is aanwezig waar nodig.",
  "Cleaning leaves no risk of remaining water, chemicals or product residues.":
    "Reiniging veroorzaakt geen risico op achterblijvend water, chemicaliën of productresten.",
  "Cleaning and disinfection agents are suitable for the materials and the intended cleaning.":
    "Schoonmaakmiddelen en desinfectiemiddelen zijn geschikt voor materialen en beoogde reiniging.",
  "After maintenance or dismantling, hygienic release can be carried out repeatably.":
    "Na onderhoud of demontage kan hygiënische vrijgave herhaalbaar worden uitgevoerd.",

  "Cleaning validation and hygiene verification": "Reinigingsvalidatie / hygiëneverificatie",
  "A cleaning instruction has been written, or the existing instruction has demonstrably been updated.":
    "Reinigingsinstructie is opgesteld of bestaande instructie is aantoonbaar aangepast.",
  "Frequency, method, agents, concentration, contact time and responsible person are recorded.":
    "Frequentie, methode, middelen, concentratie, contacttijd en verantwoordelijke zijn vastgelegd.",
  "Critical inspection points are named, including hard-to-reach places.":
    "Kritische inspectiepunten zijn benoemd, inclusief moeilijk bereikbare plaatsen.",
  "The first cleaning has been carried out according to the instruction.":
    "Eerste reiniging is uitgevoerd volgens instructie.",
  "The results of the first cleaning are acceptable according to the set criteria.":
    "Resultaten eerste reiniging zijn akkoord volgens gestelde criteria.",
  "If results deviated, corrective actions have been carried out and a re-check was found acceptable.":
    "Bij afwijkende resultaten zijn corrigerende acties uitgevoerd en hercontrole akkoord bevonden.",

  "Functional validation": "Functionele validatie",
  "Record the acceptance criteria before testing and test under representative or worst-case conditions.":
    "Leg acceptatiecriteria vóór uitvoering vast en test representatief of worst-case.",
  "Acceptance criteria were recorded in advance.": "Acceptatiecriteria zijn vooraf vastgelegd.",
  "The test was carried out under representative or worst-case conditions.":
    "Test is uitgevoerd onder representatieve of worst-case omstandigheden.",
  "Operator, technical department and QA were involved where relevant.":
    "Operator/TD/QA is betrokken waar relevant.",
  "Deviations have been assessed for food safety, quality and legal compliance.":
    "Afwijkingen zijn beoordeeld op voedselveiligheid, kwaliteit en wettelijke naleving.",
  "A repeat test was carried out if the first result was not acceptable.":
    "Herhaaltest is uitgevoerd indien eerste resultaat niet akkoord was.",
  "The results show that the machine is suitable for its intended use.":
    "Resultaten tonen aan dat de machine geschikt is voor beoogd gebruik.",

  "HACCP and documentation review": "HACCP- en documentatiereview",
  "The process flow diagram has been reviewed and updated where needed.":
    "Processchema is beoordeeld en zo nodig aangepast.",
  "The HACCP hazard and risk analysis has been reviewed for new or changed hazards.":
    "HACCP-gevaren- en risicoanalyse is beoordeeld op nieuwe of gewijzigde gevaren.",
  "The CCP/OPRP overview and control measures have been reviewed and updated where needed.":
    "CCP/OPRP-overzicht en beheersmaatregelen zijn beoordeeld en zo nodig aangepast.",
  "Prerequisite programmes have been reviewed, such as cleaning, maintenance, calibration, glass and brittle material, allergens, pest control and foreign bodies.":
    "Basisvoorwaardenprogramma's zijn beoordeeld, zoals reiniging, onderhoud, kalibratie, glas/breekbaar materiaal, allergenen, ongediertepreventie en productvreemde delen.",
  "Product specifications, labels or customer agreements have been reviewed when the process or product characteristics change.":
    "Productspecificaties, etiketten of klantafspraken zijn beoordeeld wanneer proces of productkenmerken wijzigen.",
  "Notification to the inspection service (EKS/NVWA), approval or customer has been assessed where applicable.":
    "EKS/NVWA/erkenning of klantmelding is beoordeeld indien van toepassing.",
  "Employees have been instructed or trained before release where operation, cleaning, CCP/OPRP or safety changes.":
    "Medewerkers zijn geïnstrueerd of getraind vóór vrijgave indien bediening, reiniging, CCP/OPRP of veiligheid verandert.",

  // Template: sign-offs
  QA: "QA",
  "Technical department": "Technische dienst",
  "Cleaning and hygiene": "Schoonmaak / hygiëne",
  "Health and safety": "HSE / ARBO",
  Management: "Directie",

  // Screens
  "Machine validation": "Machinevalidatie",
  "Release of new and changed machines": "Vrijgave van nieuwe en gewijzigde machines",
  "New validation": "Nieuwe validatie",
  "New machine validation": "Nieuwe machinevalidatie",
  "In progress": "In behandeling",
  "Released for production": "Vrijgegeven voor productie",
  "Released under conditions": "Vrijgegeven onder voorwaarden",
  "Not released": "Niet vrijgegeven",
  "No machine validations in progress.": "Geen machinevalidaties in behandeling.",
  "No machine validations here.": "Hier staan geen machinevalidaties.",
  "Start a validation before a new, replaced, changed or moved machine goes into production.":
    "Start een validatie voordat een nieuwe, vervangen, gewijzigde of verplaatste machine in productie gaat.",
  "Class not determined": "Klasse nog niet bepaald",
  "What is being validated": "Wat wordt gevalideerd",
  "For example: new slicer line 2": "Bijvoorbeeld: nieuwe snijmachine lijn 2",
  "New machine (add to equipment)": "Nieuwe machine (toevoegen aan apparatuur)",
  "Name of the new machine": "Naam van de nieuwe machine",
  "Only for a new machine. It gets a code in Equipment.":
    "Alleen bij een nieuwe machine. Die krijgt een code in Apparatuur.",
  "The number is given automatically, for example 2026-MV-001.":
    "Het nummer wordt automatisch toegekend, bijvoorbeeld 2026-MV-001.",
  "Start validation": "Validatie starten",
  "Fill in the name of the new machine.": "Vul de naam van de nieuwe machine in.",
  "Choose a machine": "Kies een machine",
  Attachments: "Bijlagen",
  "Quotation, manual, CE declaration, drawings": "Offerte, handleiding, CE-verklaring, tekeningen",
  "Risk class": "Risicoklasse",
  "Answer the questions from the top. The first yes sets the risk class; later questions are then not needed.":
    "Beantwoord de vragen van boven naar beneden. Het eerste ja bepaalt de risicoklasse; de vragen daarna zijn dan niet meer nodig.",
  "Sets class {cls}": "Bepaalt klasse {cls}",
  "Not needed": "Niet nodig",
  "Yes gives class {cls}": "Ja geeft klasse {cls}",
  "No class yet. Answer at least one question with yes.":
    "Nog geen klasse. Beantwoord minstens één vraag met ja.",
  "Required parts": "Vereiste onderdelen",
  Cleaning: "Reiniging",
  "Determine the risk class first: it decides which checks are needed.":
    "Bepaal eerst de risicoklasse: die bepaalt welke controlepunten nodig zijn.",
  "Calibration of {code}: next due {date}.": "Kalibratie van {code}: volgende keer {date}.",
  "{code} has no calibration date in Equipment.": "{code} heeft geen kalibratiedatum in Apparatuur.",
  "N/A": "NVT",
  "What is wrong?": "Wat is er mis?",
  "Evidence or remark": "Bewijs of opmerking",
  Remark: "Opmerking",
  "Not required for {cls}: {groups}.": "Niet vereist voor {cls}: {groups}.",
  "Open actions block a plain release. Release under conditions is possible with open actions.":
    "Open acties blokkeren een gewone vrijgave. Vrijgave onder voorwaarden kan met open acties.",
  "No actions for this validation.": "Geen acties bij deze validatie.",
  "Determine the risk class.": "Bepaal de risicoklasse.",
  "Write the QA conclusion.": "Schrijf de onderbouwing van QA.",
  "{n} check is not answered yet.": "{n} controlepunt is nog niet beantwoord.",
  "{n} checks are not answered yet.": "{n} controlepunten zijn nog niet beantwoord.",
  "{n} check is NOK.": "{n} controlepunt is NOK.",
  "{n} checks are NOK.": "{n} controlepunten zijn NOK.",
  "{n} action is still open.": "{n} actie staat nog open.",
  "{n} actions are still open.": "{n} acties staan nog open.",
  "Still to sign: {list}.": "Nog af te tekenen: {list}.",
  "Describe the conditions.": "Beschrijf de voorwaarden.",
  "Decided by {name} on {date}.": "Besloten door {name} op {date}.",
  "Date in use": "Datum ingebruikname",
  "QA conclusion": "Onderbouwing QA",
  Conditions: "Voorwaarden",
  "Valid for products or lines": "Geldig voor producten/lijnen",
  "What must be done, by when, before the conditions are lifted":
    "Wat moet er gebeuren, en wanneer, voordat de voorwaarden vervallen",
  "Not possible yet": "Nog niet mogelijk",
  'Record "{decision}"? The dossier is closed after this and cannot be changed.':
    'Besluit "{decision}" vastleggen? Het dossier wordt daarna gesloten en kan niet meer worden gewijzigd.',
  Confirm: "Bevestigen",
  "Record decision": "Besluit vastleggen",
  "Only people allowed to release machines can record the decision.":
    "Alleen wie machines mag vrijgeven, kan het besluit vastleggen.",
  "Machine released": "Machine vrijgegeven",
  "Decision recorded": "Besluit vastgelegd",
  Discard: "Verwerpen",
  "Checks answered": "Controles beantwoord",
  "Sign-offs missing": "Ontbrekende aftekeningen",
  "not determined": "niet bepaald",
  "Not in use": "Niet in gebruik",
  "No machine linked.": "Geen machine gekoppeld.",
  "Sign-offs": "Aftekeningen",
  optional: "optioneel",
  "Not signed": "Niet afgetekend",
  Withdraw: "Intrekken",
  "Sign-off withdrawn": "Aftekening ingetrokken",
  Sign: "Aftekenen",
  Signed: "Afgetekend",
  "You sign in your own name. Only you can withdraw your sign-off.":
    "Je tekent op eigen naam. Alleen jij kunt je aftekening intrekken.",
  "No validation for this machine yet.": "Nog geen validatie voor deze machine.",
  "Release machines for production": "Machines vrijgeven voor productie",

  // PDF
  Answer: "Antwoord",
  Question: "Vraag",
  Result: "Resultaat",
  Discipline: "Discipline",
  "Signed by": "Afgetekend door",
  "Decided by": "Besloten door",
  "Printed on {date}": "Afgedrukt op {date}",

  // Agent
  "Machine validation without decision": "Machinevalidatie zonder besluit",
  "Signals machine validations that stay open without a release decision.":
    "Signaleert machinevalidaties die openblijven zonder vrijgavebesluit.",
  "Signal after this many days without a decision": "Signaleer na zoveel dagen zonder besluit",
  "{number} {title}: open for {days} days without a decision":
    "{number} {title}: {days} dagen open zonder besluit",
  "A machine in use without a release decision is not demonstrably safe. Finish the checks and sign-offs, or record that it is not released.":
    "Een machine in gebruik zonder vrijgavebesluit is niet aantoonbaar veilig. Rond de controlepunten en aftekeningen af, of leg vast dat de machine niet wordt vrijgegeven.",

  // Own password
  "Current password": "Huidig wachtwoord",
  "Enter your current password.": "Vul je huidige wachtwoord in.",
  "Your current password is not correct.": "Je huidige wachtwoord qlopt niet.",
  "Choose a password that differs from your current one.": "Kies een ander wachtwoord dan je huidige.",
};
