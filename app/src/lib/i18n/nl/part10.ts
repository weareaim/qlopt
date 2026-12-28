// Dutch texts for supplier management (types, documents, dossier). The standard set follows
// Jan Posthumus' wording in his supplier app (seed.ts), without customer-specific references.
export const NL10: Record<string, string> = {
  // Standard set: supplier types
  "Raw materials": "Grondstoffen",
  "Additives and processing aids": "Hulpstoffen",
  "Trade goods": "Handelsgoederen",
  "Primary packaging": "Onmiddellijke verpakkingen",
  "Packaging in direct contact with the product.": "Verpakking in direct contact met het product.",
  "Other packaging": "Verpakkingen",
  "Outer and transport packaging, not in direct contact with the product.":
    "Verzamel- en transportverpakking, niet in direct contact met het product.",
  "Materials in contact with the product": "Materialen in contact met product",
  "Conveyor belts, crates, gloves, aprons, skewers, clips, strings.":
    "Transportbanden, bakken, handschoenen, schorten, prikkers, clips, touwtjes.",
  "Lubricants (possibly) in contact with the product": "Smeermiddelen (mogelijk) in contact met product",
  "Cleaning and disinfection agents": "Reinigings- en desinfectiemiddelen",
  "Service: outsourced production": "Dienst: uitbestede productie",
  "Service: pest control": "Dienst: ongediertebestrijding",
  "Service: maintenance and repairs": "Dienst: onderhoud en reparaties",
  "Service: outsourced transport": "Dienst: uitbesteed transport",
  "Service: outsourced storage": "Dienst: uitbestede opslag",
  "Service: hired staff and freelancers": "Dienst: ingehuurde krachten / zzp",
  "Service: laboratory": "Dienst: laboratorium",
  "Service: food safety training": "Dienst: trainingen voedselveiligheid",
  "Service: external consultancy": "Dienst: extern adviesbureau",
  "Service: employment agency": "Dienst: uitzendbureau",
  "Waste disposal: animal by-products": "Afvalverwijderaar categoriemateriaal",
  "Waste disposal: residual waste": "Afvalverwijderaar restafval",
  "Service: IT, software and automation": "Dienst: IT, software en automatisering",
  "Cloud, labelling, ERP, WMS, LIMS, weighing and measuring systems, process automation.":
    "Cloud, etikettering, ERP, WMS, LIMS, weeg- en meetsystemen, procesautomatisering.",
  "Service provider (other)": "Dienstverlener (overig)",

  // Standard set: document types
  "Food safety assurance": "Borging voedselveiligheid",
  "PPWR (packaging regulation)": "PPWR (Verpakkingsverordening)",
  "Food contact (primary packaging)": "Voedselcontact (onmiddellijke verpakking)",
  "Food grade": "Food grade",
  "Supplier code of conduct (signed)": "Code of Conduct Suppliers (ondertekend)",
  "Supplier specification": "Leveranciersspecificatie",
  "Company type, quality system, control of the relevant hazards (Informatieblad 64) and allergens. Can be filled in online. Reassess every 3 years.":
    "Bedrijfstype, kwaliteitssysteem, borging relevante gevaren (Informatieblad 64) en allergenen. Online in te vullen. Elke 3 jaar herbeoordelen.",
  "GFSI certificate (BRCGS, IFS, FSSC 22000; for transport and storage also BRCGS S&D)":
    "Certificaat GFSI-standaard (BRC, IFS, FSSC 22000; bij transport/opslag ook BRC S&D)",
  "The scope covers the purchased product. QA fills in the expiry date of the certificate when approving.":
    "De scope omvat het ingekochte product. QA vult bij goedkeuren de vervaldatum van het certificaat in.",
  "Supplier audit (report)": "Leveranciersaudit (rapport)",
  "Audit by a demonstrably competent auditor: product safety, traceability, HACCP, food defence, food fraud and GMP. For outsourced production: audit or inspection against IFS or BRCGS.":
    "Audit door een aantoonbaar competente auditor: productveiligheid, traceerbaarheid, HACCP, food defence, voedselfraude en GMP. Bij uitbestede productie: audit of inspectie tegen IFS of BRC.",
  "Self-assessment food defence and food fraud": "Zelfbeoordeling food defense en food fraud",
  "Only for suppliers without GFSI certificate assessed as low risk. Both forms (one PDF is fine). Verify traceability at the start and periodically.":
    "Alleen voor niet-GFSI-gecertificeerde leveranciers die als low risk zijn beoordeeld. Beide formulieren (één PDF mag). Traceerbaarheid dan bij aanvang en periodiek verifiëren.",
  "Transport agreement": "Transportovereenkomst",
  "Storage agreement": "Opslagovereenkomst",
  "GFSI audit report (complete)": "GFSI-auditrapport (volledig)",
  "Required when the supplier controls the relevant hazards through its GFSI certificate with audit report. The report must show that those hazards are controlled.":
    "Verplicht als de leverancier voor de borging van de relevante gevaren kiest voor het GFSI-certificaat met auditrapport. Uit het rapport moet blijken dat die gevaren beheerst zijn.",
  "Animal welfare certificate (with product list)": "Dierenwelzijnscertificaat (met overzicht producten)",
  "Verify at least every six months in the scheme's database.":
    "Minimaal halfjaarlijks verifiëren in de databank van het keurmerk.",
  "Specification and declarations directly from the producer":
    "Specificatie en verklaringen rechtstreeks van de producent",
  "When buying through a trader not certified for BRCGS Agents and Brokers.":
    "Bij inkoop via een handelaar die niet gecertificeerd is voor BRC Global Standard Agents and Brokers.",
  "Agreement on outsourced production": "Overeenkomst uitbestede productieprocessen",
  "Allergen information (line and whole site)": "Allergeneninformatie (lijn en gehele bedrijf)",
  "Pest management certificate (IPM)": "Certificaat IPM (plaagdiermanagement)",
  "Legal requirement. Check it in the public register.":
    "Wettelijke eis. Controleer het in het openbare register.",
  "Risk assessment by the pest controller": "Risico-inventarisatie ongediertebestrijder",
  "Qualifications of the inspectors": "Vakbekwaamheidsdiploma's inspecteurs",
  "Safety data sheets of the products used (with authorisation number)":
    "Veiligheidsinformatiebladen gebruikte middelen (met toelatingsnummer)",
  "Maintenance agreement or confirmation of our requirements":
    "Onderhoudsovereenkomst / bevestiging eisen afnemer",
  "When the contractor brings its own lubricants: a specification per product showing it is food grade.":
    "Neemt de contractant zelf smeermiddelen mee: per product een specificatie waaruit food grade blijkt.",
  "Agreement with requirements for the services or tasks": "Overeenkomst met eisen aan diensten / taken",
  "ISO 17025 accreditation": "Accreditatie ISO 17025",
  "For analyses under Regulation (EC) 2073/2005.": "Voor analyses onder Verordening 2073/2005/EG.",
  "Content of the training": "Inhoud van de training",
  "Quality mark of the employment agency": "Keurmerk uitzendbureau",
  "Approval for animal by-products": "EG-erkenning (categoriemateriaal)",
  "Government approval for waste processing": "Overheidserkenning afvalverwerking",
  "Agreement or SLA with cybersecurity terms": "Overeenkomst / SLA met cybersecurity-afspraken",
  "Access control, confidentiality, back-ups, change management, incident reporting (at once when food safety is affected), recovery and security of product, recipe, specification, label and traceability data.":
    "Toegangsbeheer, vertrouwelijkheid, back-ups, wijzigingsbeheer, incidentmelding (direct bij invloed op voedselveiligheid), herstel en beveiliging van product-, receptuur-, specificatie-, etiket- en traceerbaarheidsgegevens.",
  "Product specification": "Productspecificatie",
  "At least: ingredients, mandatory food information (Regulation 1169/2011), packaging, shelf life, microbiological criteria. Lubricant: food grade (NSF H1) and allergen status.":
    "Minimaal: ingrediënten, verplichte voedselinformatie (1169/2011), verpakking, houdbaarheid, microbiologische criteria. Smeermiddel: food grade (NSF-H1) en allergenenstatus.",
  "Allergen declaration": "Allergenenverklaring",
  "Can be filled in online, or upload the completed questionnaire.":
    "Online in te vullen, of de ingevulde vragenlijst uploaden.",
  "Non-GMO declaration": "Non-GMO-verklaring",
  "Packaging product specification": "Productspecificatie verpakking",
  "Specification showing that the packaging is suitable for the products it is meant for.":
    "Productspecificatie waaruit blijkt dat de verpakking geschikt is om de bedoelde producten in te verpakken.",
  "Food grade declaration (DoC)": "Food grade-verklaring (DoC)",
  "With migration test data and conditions, and the declaration that the packaging meets Regulations (EC) 1935/2004, (EC) 2023/2006 and (EU) 10/2011.":
    "Met gegevens van migratietesten en -omstandigheden, en de verklaring dat de verpakking voldoet aan Verordening 1935/2004/EG, 2023/2006/EG en 10/2011/EG.",
  "Requirements for primary packaging (signed)": "Eisen onmiddellijke verpakkingen (ondertekend)",
  "Can be filled in online, or upload the signed form. Instead of the food grade declaration.":
    "Online in te vullen, of het ondertekende formulier uploaden. In plaats van de food grade-verklaring.",
  "PPWR declaration of conformity (Regulation (EU) 2025/40)":
    "Conformiteitsverklaring PPWR (Vo. (EU) 2025/40)",
  "Can be filled in online, or upload the manufacturer's EU declaration of conformity. The packaging regulation applies from 12 August 2026: heavy metals (lead, cadmium, mercury and hexavalent chromium together at most 100 mg/kg), PFAS in food packaging, recyclability and recycled content.":
    "Online in te vullen, of de EU-conformiteitsverklaring van de fabrikant uploaden. De Verpakkingsverordening (PPWR) geldt sinds 12 augustus 2026: zware metalen (lood, cadmium, kwik en zeswaardig chroom samen max. 100 mg/kg), PFAS in verpakkingen voor levensmiddelen, recyclebaarheid en gerecycled gehalte.",
  "Declaration of conformity (1935/2004; plastics also 10/2011)":
    "Conformiteitsverklaring (1935/2004; kunststof ook 10/2011)",
  "Stainless steel: grade 304 or higher.": "RVS: 304 of hoger.",
  "Design drawing": "Ontwerptekening",
  "Substances of concern": "Risicostoffen",
  "PFAS test results": "PFAS-testresultaten",
  "Not required yet; expected to become required. Kept when the supplier has them.":
    "Nog niet verplicht; de verwachting is dat dit verplicht wordt. Als de leverancier ze heeft, worden ze alvast bewaard.",
  "Safety data sheet (SDS, 16 sections)": "Veiligheidsinformatieblad (VIB / MSDS, 16 punten)",
  "Product information sheet (disinfectant with authorisation number)":
    "Productinformatieblad (bij desinfectiemiddel met toelatingsnummer)",

  // Dossier
  "Approved suppliers, their documents and how they perform.":
    "Goedgekeurde leveranciers, hun documenten en hoe ze presteren.",
  "Supplier type": "Leverancierstype",
  "Decides which documents are asked.": "Bepaalt welke documenten worden gevraagd.",
  "Supplier number (ERP)": "Leveranciersnummer (ERP)",
  "Choose the supplier type first": "Kies eerst het leverancierstype",
  "The type decides which documents are asked of this supplier.":
    "Het type bepaalt welke documenten van deze leverancier worden gevraagd.",
  "No documents are asked of this type of supplier.":
    "Van dit type leverancier worden geen documenten gevraagd.",
  "{n} to do": "{n} te doen",
  "{n} to review": "{n} te beoordelen",
  Complete: "Compleet",
  "To review": "Ter beoordeling",
  Covered: "Afgedekt",
  "Hide optional and covered documents": "Optionele en afgedekte documenten verbergen",
  "{n} optional or covered document": "{n} optioneel of afgedekt document",
  "{n} optional or covered documents": "{n} optionele of afgedekte documenten",
  "Covered by: {name}": "Afgedekt door: {name}",
  Optional: "Optioneel",
  "valid until {date}": "geldig tot {date}",
  "no expiry date": "zonder vervaldatum",
  "rejected: {reason}": "afgekeurd: {reason}",
  "One of: {group}": "Eén van: {group}",
  "Not uploaded yet": "Nog niet aangeleverd",
  Upload: "Uploaden",
  Assess: "Beoordelen",
  "{n} version": "{n} versie",
  "{n} versions": "{n} versies",
  "Without file": "Zonder bestand",
  "reviewed by {name}": "beoordeeld door {name}",
  Articles: "Artikelen",
  "Add article": "Artikel toevoegen",
  "Edit article": "Artikel bewerken",
  "Article added": "Artikel toegevoegd",
  "No articles yet. Documents per article (specification, allergens) are asked per article.":
    "Nog geen artikelen. Documenten per artikel (specificatie, allergenen) worden per artikel gevraagd.",
  "No longer delivered:": "Niet meer geleverd:",
  "No longer delivered": "Niet meer geleverd",
  "Their documents stay in the archive.": "Hun documenten blijven in het archief.",
  "Article number": "Artikelnummer",
  "Fill in the article number and the name.": "Vul het artikelnummer en de naam in.",
  "This article number is already in use.": "Dit artikelnummer is al in gebruik.",
  "Product type": "Producttype",
  "Trade product": "Handelsproduct",
  "Private label": "Private label",
  "For further processing": "Verdere bewerking",
  "Chilled or frozen": "Gekoeld / bevroren",
  "Ambient (dry)": "Ambient (droog)",
  "Cleaning agent": "Schoonmaakmiddel",
  "Shelf life (days)": "Houdbaarheid (dagen)",
  "Product groups": "Productgroepen",
  "From the hazard analysis of raw materials": "Uit de gevarenanalyse grondstoffen",
  "No product groups linked. They decide which hazards this supplier must control.":
    "Geen productgroepen gekoppeld. Die bepalen welke gevaren deze leverancier moet beheersen.",
  "To control through the supplier: {list}": "Te beheersen via de leverancier: {list}",
  "No hazards to control through the supplier": "Geen gevaren te beheersen via de leverancier",
  "Link a product group": "Productgroep koppelen",
  Link: "Koppelen",
  "May deliver": "Mag leveren",
  "Supplier is inactive": "Leverancier is inactief",
  "Supplier is blocked": "Leverancier is geblokkeerd",
  "Approved under conditions without a recorded reason":
    "Voorwaardelijk goedgekeurd zonder vastgelegde reden",
  "Required documents missing, expired or rejected":
    "Verplichte documenten ontbreken, zijn verlopen of afgekeurd",
  "{n} document to do": "{n} document te doen",
  "{n} documents to do": "{n} documenten te doen",
  "{n} document to review": "{n} document te beoordelen",
  "{n} documents to review": "{n} documenten te beoordelen",
  "{n} document to do: {first}": "{n} document te doen: {first}",
  "{n} documents to do, first: {first}": "{n} documenten te doen, eerst: {first}",
  "Type: {type}": "Type: {type}",
  "Allowed provisionally: {reason}.": "Voorlopig toegelaten: {reason}.",
  "Prescribed by the customer": "Voorgeschreven door de klant",
  "Bought through an agent": "Ingekocht via een agent",
  "Quality, price or scarcity": "Kwaliteit, prijs of schaarste",
  "Allowed provisionally because": "Voorlopig toegelaten omdat",
  "Without a reason this supplier may not deliver until it is approved.":
    "Zonder reden mag deze leverancier pas leveren als hij is goedgekeurd.",
  "Not allowed to deliver yet": "Mag nog niet leveren",

  // Upload and review
  "Choose the document": "Kies het document",
  "PDF, Word or a photo; at most 25 MB": "PDF, Word of een foto; maximaal 25 MB",
  "Reading the document…": "Het document wordt gelezen…",
  "Read as: {kind}. Check the values below.": "Gelezen als: {kind}. Kijk of alles hieronder qlopt.",
  "Check the values below.": "Kijk of alles hieronder qlopt.",
  "Expiry date": "Vervaldatum",
  "Empty: valid for {n} months after approval.": "Leeg: {n} maanden geldig na goedkeuren.",
  "For example BRCGS Food Safety 9": "Bijvoorbeeld BRCGS Food Safety 9",
  "Certification body": "Certificerende instelling",
  "Choose the file first.": "Kies eerst het bestand.",
  "Upload for review": "Uploaden ter beoordeling",
  "Version {n} uploaded; it waits for review.": "Versie {n} geüpload; die wacht op beoordeling.",
  Approve: "Goedkeuren",
  "Give the reason for the rejection.": "Geef de reden voor het afkeuren.",
  "Fill in the expiry date of the certificate.": "Vul de vervaldatum van het certificaat in.",
  "Document approved": "Document goedgekeurd",
  "Document rejected": "Document afgekeurd",
  "Review note": "Opmerking bij beoordeling",
  "Required when rejecting; the supplier sees it later.":
    "Verplicht bij afkeuren; de leverancier ziet dit later.",
  "Reviewed by": "Beoordeeld door",

  // Goods in
  "Supplier allowed provisionally": "Leverancier voorlopig toegelaten",
  "No certificate needed: covered by {name}": "Geen certificaat nodig: afgedekt door {name}",
  "No certificate asked of this type of supplier": "Van dit type leverancier wordt geen certificaat gevraagd",
  "Documents missing or expired: {list}": "Documenten ontbreken of verlopen: {list}",
  "Supplier documents complete on the delivery date": "Leveranciersdocumenten compleet op de leverdatum",

  // Agent
  "Supplier documents": "Leveranciersdocumenten",
  "Checks each supplier's dossier for missing, expired, expiring or rejected documents and plans the request.":
    "Controleert het dossier van elke leverancier op ontbrekende, verlopen, bijna verlopen of afgekeurde documenten en plant het opvragen.",
  "{name}: {n} documents to request": "{name}: {n} documenten op te vragen",
  "Required documents are missing, expired or rejected. Request them from the supplier.":
    "Verplichte documenten ontbreken, zijn verlopen of afgekeurd. Vraag ze op bij de leverancier.",
  "Documents expire within three months. Request the new versions in time.":
    "Documenten verlopen binnen drie maanden. Vraag de nieuwe versies op tijd op.",
  missing: "ontbreekt",
  rejected: "afgekeurd",
  "expires {date}": "verloopt {date}",
  "Request documents from {name}: {list}": "Documenten opvragen bij {name}: {list}",
  "This does not look like a certificate of a chain assurance system. Check the file, or fill in the scope and expiry date yourself.":
    "Dit lijkt geen certificaat van een ketengarantiesysteem. Controleer het bestand, of vul de scope en de vervaldatum zelf in.",
  "Read from the certificate ({from}). Check the scope and expiry date below.":
    "Gelezen uit het certificaat ({from}). Controleer hieronder de scope en de vervaldatum.",
  "Not everything is on the certificate ({from}). Fill in what is still empty below.":
    "Niet alles staat op het certificaat ({from}). Vul hieronder aan wat nog leeg is.",
  "The file is saved. Fill in the scope and expiry date yourself.":
    "Het bestand is bewaard. Vul de scope en de vervaldatum zelf in.",
  "First check by AI": "Eerste beoordeling door AI",
  "A proposal: check it against the report. You decide.":
    "Een voorstel: controleer het aan de hand van het rapport. Jij beslist.",
  "Start check": "Beoordeling starten",
  "Check again": "Opnieuw beoordelen",
  "The report is being read. This can take a few minutes.":
    "Het rapport wordt gelezen. Dit kan een paar minuten duren.",
  "This report has not been checked yet.": "Dit rapport is nog niet door AI beoordeeld.",
  "This does not look like a GFSI audit report.": "Dit lijkt geen GFSI-auditrapport.",
  "This does not look like the complete audit report.": "Dit lijkt niet het volledige auditrapport.",
  "{a} found, {b} unclear, {c} not found": "{a} gevonden, {b} onduidelijk, {c} niet gevonden",
  "Raw material: {name}": "Grondstof: {name}",
  "Checked {time}": "Beoordeeld {time}",
  "page {n}": "pagina {n}",
  Found: "Gevonden",
  Unclear: "Onduidelijk",
  "The product groups of this supplier are not known yet. Link them, or wait for the specification.":
    "De productgroepen van deze leverancier zijn nog niet bekend. Koppel ze, of wacht op de specificatie.",
  "Chain assurance: {name}": "Ketengarantiesysteem: {name}",
  "Certificate valid until {date}": "Certificaat geldig tot {date}",
  "Open certificate": "Certificaat openen",
  "Taken from the chain certificate: a new version is asked when it expires.":
    "Overgenomen van het ketencertificaat: als dat verloopt, wordt een nieuwe versie gevraagd.",
};
