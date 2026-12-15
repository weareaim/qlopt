// Standard positions: decisions QA takes along the way about supplier assurance, from Jan Posthumus' app
// (seed.ts standpoints), without his customer's answers: every position starts open with its question.
// Texts are English source texts shown through tr(); an organisation's own wording is kept as typed.
export const STANDARD_POSITIONS: { key: string; title: string; question: string; sort: number }[] = [
  {
    key: "new_supplier",
    title: "Admitting a new supplier",
    question: "How is a new supplier admitted before the first delivery?",
    sort: 10,
  },
  {
    key: "audit_validity",
    title: "Validity of an approved audit",
    question: "How long is an approved supplier audit valid?",
    sort: 20,
  },
  {
    key: "trade_products",
    title: "Trade products after an approved audit",
    question: "Is further verification needed for trade products after an approved audit?",
    sort: 30,
  },
  {
    key: "product_type_source",
    title: "Source of the product type",
    question: "Where does the product type (private label, trade, further processing) come from?",
    sort: 40,
  },
  {
    key: "analysis_frequency",
    title: "Analysis frequency for private label and further processing",
    question:
      "Which analysis frequency applies by default, and what does it depend on (hazard, product group, supplier)?",
    sort: 50,
  },
  {
    key: "listeria_source",
    title: "Source of the data for the Listeria decision tree",
    question:
      "Which product information (shelf life, pH, aw) comes from the ERP, and what must the supplier provide?",
    sort: 60,
  },
  {
    key: "deviating_result",
    title: "Deviating analysis result",
    question: "What happens after a deviating result (block, extra analyses, new audit)?",
    sort: 70,
  },
  {
    key: "occasional_suppliers",
    title: "Occasional suppliers",
    question:
      "How are suppliers that deliver only now and then assured (verify every batch, or a certificate)?",
    sort: 80,
  },
];

export const positionTexts = () => STANDARD_POSITIONS.flatMap((p) => [p.title, p.question]);
