// Countries for country fields (supplier, company details in the portal, import). ISO 3166-1 alpha-2 with the
// Dutch and English name. The Dutch name is what we store, like every other form answer: existing free-text
// values stay readable, and countryCode() recognises what people typed before (Holland, NL, Germany, Deutschland).

export type Country = { code: string; nl: string; en: string };

const LIST: [string, string, string][] = [
  ["AF", "Afghanistan", "Afghanistan"],
  ["AL", "Albanië", "Albania"],
  ["DZ", "Algerije", "Algeria"],
  ["AS", "Amerikaans-Samoa", "American Samoa"],
  ["VI", "Amerikaanse Maagdeneilanden", "U.S. Virgin Islands"],
  ["AD", "Andorra", "Andorra"],
  ["AO", "Angola", "Angola"],
  ["AI", "Anguilla", "Anguilla"],
  ["AG", "Antigua en Barbuda", "Antigua & Barbuda"],
  ["AR", "Argentinië", "Argentina"],
  ["AM", "Armenië", "Armenia"],
  ["AW", "Aruba", "Aruba"],
  ["AU", "Australië", "Australia"],
  ["AZ", "Azerbeidzjan", "Azerbaijan"],
  ["BS", "Bahama’s", "Bahamas"],
  ["BH", "Bahrein", "Bahrain"],
  ["BD", "Bangladesh", "Bangladesh"],
  ["BB", "Barbados", "Barbados"],
  ["BY", "Belarus", "Belarus"],
  ["BE", "België", "Belgium"],
  ["BZ", "Belize", "Belize"],
  ["BJ", "Benin", "Benin"],
  ["BM", "Bermuda", "Bermuda"],
  ["BT", "Bhutan", "Bhutan"],
  ["BO", "Bolivia", "Bolivia"],
  ["BA", "Bosnië en Herzegovina", "Bosnia & Herzegovina"],
  ["BW", "Botswana", "Botswana"],
  ["BR", "Brazilië", "Brazil"],
  ["VG", "Britse Maagdeneilanden", "British Virgin Islands"],
  ["BN", "Brunei", "Brunei"],
  ["BG", "Bulgarije", "Bulgaria"],
  ["BF", "Burkina Faso", "Burkina Faso"],
  ["BI", "Burundi", "Burundi"],
  ["KH", "Cambodja", "Cambodia"],
  ["CA", "Canada", "Canada"],
  ["CF", "Centraal-Afrikaanse Republiek", "Central African Republic"],
  ["CL", "Chili", "Chile"],
  ["CN", "China", "China"],
  ["CO", "Colombia", "Colombia"],
  ["KM", "Comoren", "Comoros"],
  ["CG", "Congo-Brazzaville", "Congo - Brazzaville"],
  ["CD", "Congo-Kinshasa", "Congo - Kinshasa"],
  ["CR", "Costa Rica", "Costa Rica"],
  ["CU", "Cuba", "Cuba"],
  ["CW", "Curaçao", "Curaçao"],
  ["CY", "Cyprus", "Cyprus"],
  ["DK", "Denemarken", "Denmark"],
  ["DJ", "Djibouti", "Djibouti"],
  ["DM", "Dominica", "Dominica"],
  ["DO", "Dominicaanse Republiek", "Dominican Republic"],
  ["DE", "Duitsland", "Germany"],
  ["EC", "Ecuador", "Ecuador"],
  ["EG", "Egypte", "Egypt"],
  ["SV", "El Salvador", "El Salvador"],
  ["GQ", "Equatoriaal-Guinea", "Equatorial Guinea"],
  ["ER", "Eritrea", "Eritrea"],
  ["EE", "Estland", "Estonia"],
  ["SZ", "Eswatini", "Eswatini"],
  ["ET", "Ethiopië", "Ethiopia"],
  ["FO", "Faeröer", "Faroe Islands"],
  ["FJ", "Fiji", "Fiji"],
  ["PH", "Filipijnen", "Philippines"],
  ["FI", "Finland", "Finland"],
  ["FR", "Frankrijk", "France"],
  ["GF", "Frans-Guyana", "French Guiana"],
  ["PF", "Frans-Polynesië", "French Polynesia"],
  ["GA", "Gabon", "Gabon"],
  ["GM", "Gambia", "Gambia"],
  ["GE", "Georgië", "Georgia"],
  ["GH", "Ghana", "Ghana"],
  ["GI", "Gibraltar", "Gibraltar"],
  ["GD", "Grenada", "Grenada"],
  ["GR", "Griekenland", "Greece"],
  ["GL", "Groenland", "Greenland"],
  ["GP", "Guadeloupe", "Guadeloupe"],
  ["GU", "Guam", "Guam"],
  ["GT", "Guatemala", "Guatemala"],
  ["GG", "Guernsey", "Guernsey"],
  ["GN", "Guinee", "Guinea"],
  ["GW", "Guinee-Bissau", "Guinea-Bissau"],
  ["GY", "Guyana", "Guyana"],
  ["HT", "Haïti", "Haiti"],
  ["HN", "Honduras", "Honduras"],
  ["HU", "Hongarije", "Hungary"],
  ["HK", "Hongkong", "Hong Kong"],
  ["IE", "Ierland", "Ireland"],
  ["IS", "IJsland", "Iceland"],
  ["IN", "India", "India"],
  ["ID", "Indonesië", "Indonesia"],
  ["IQ", "Irak", "Iraq"],
  ["IR", "Iran", "Iran"],
  ["IM", "Isle of Man", "Isle of Man"],
  ["IL", "Israël", "Israel"],
  ["IT", "Italië", "Italy"],
  ["CI", "Ivoorkust", "Côte d’Ivoire"],
  ["JM", "Jamaica", "Jamaica"],
  ["JP", "Japan", "Japan"],
  ["YE", "Jemen", "Yemen"],
  ["JE", "Jersey", "Jersey"],
  ["JO", "Jordanië", "Jordan"],
  ["KY", "Kaaimaneilanden", "Cayman Islands"],
  ["CV", "Kaapverdië", "Cape Verde"],
  ["CM", "Kameroen", "Cameroon"],
  ["KZ", "Kazachstan", "Kazakhstan"],
  ["KE", "Kenia", "Kenya"],
  ["KG", "Kirgizië", "Kyrgyzstan"],
  ["KI", "Kiribati", "Kiribati"],
  ["KW", "Koeweit", "Kuwait"],
  ["XK", "Kosovo", "Kosovo"],
  ["HR", "Kroatië", "Croatia"],
  ["LA", "Laos", "Laos"],
  ["LS", "Lesotho", "Lesotho"],
  ["LV", "Letland", "Latvia"],
  ["LB", "Libanon", "Lebanon"],
  ["LR", "Liberia", "Liberia"],
  ["LY", "Libië", "Libya"],
  ["LI", "Liechtenstein", "Liechtenstein"],
  ["LT", "Litouwen", "Lithuania"],
  ["LU", "Luxemburg", "Luxembourg"],
  ["MO", "Macau", "Macao"],
  ["MG", "Madagaskar", "Madagascar"],
  ["MW", "Malawi", "Malawi"],
  ["MV", "Maldiven", "Maldives"],
  ["MY", "Maleisië", "Malaysia"],
  ["ML", "Mali", "Mali"],
  ["MT", "Malta", "Malta"],
  ["MA", "Marokko", "Morocco"],
  ["MH", "Marshalleilanden", "Marshall Islands"],
  ["MQ", "Martinique", "Martinique"],
  ["MR", "Mauritanië", "Mauritania"],
  ["MU", "Mauritius", "Mauritius"],
  ["YT", "Mayotte", "Mayotte"],
  ["MX", "Mexico", "Mexico"],
  ["FM", "Micronesia", "Micronesia"],
  ["MD", "Moldavië", "Moldova"],
  ["MC", "Monaco", "Monaco"],
  ["MN", "Mongolië", "Mongolia"],
  ["ME", "Montenegro", "Montenegro"],
  ["MS", "Montserrat", "Montserrat"],
  ["MZ", "Mozambique", "Mozambique"],
  ["MM", "Myanmar (Birma)", "Myanmar (Burma)"],
  ["NA", "Namibië", "Namibia"],
  ["NR", "Nauru", "Nauru"],
  ["NL", "Nederland", "Netherlands"],
  ["NP", "Nepal", "Nepal"],
  ["NI", "Nicaragua", "Nicaragua"],
  ["NC", "Nieuw-Caledonië", "New Caledonia"],
  ["NZ", "Nieuw-Zeeland", "New Zealand"],
  ["NE", "Niger", "Niger"],
  ["NG", "Nigeria", "Nigeria"],
  ["KP", "Noord-Korea", "North Korea"],
  ["MK", "Noord-Macedonië", "North Macedonia"],
  ["MP", "Noordelijke Marianen", "Northern Mariana Islands"],
  ["NO", "Noorwegen", "Norway"],
  ["UG", "Oeganda", "Uganda"],
  ["UA", "Oekraïne", "Ukraine"],
  ["UZ", "Oezbekistan", "Uzbekistan"],
  ["OM", "Oman", "Oman"],
  ["TL", "Oost-Timor", "Timor-Leste"],
  ["AT", "Oostenrijk", "Austria"],
  ["PK", "Pakistan", "Pakistan"],
  ["PW", "Palau", "Palau"],
  ["PS", "Palestijnse gebieden", "Palestinian Territories"],
  ["PA", "Panama", "Panama"],
  ["PG", "Papoea-Nieuw-Guinea", "Papua New Guinea"],
  ["PY", "Paraguay", "Paraguay"],
  ["PE", "Peru", "Peru"],
  ["PL", "Polen", "Poland"],
  ["PT", "Portugal", "Portugal"],
  ["PR", "Puerto Rico", "Puerto Rico"],
  ["QA", "Qatar", "Qatar"],
  ["RE", "Réunion", "Réunion"],
  ["RO", "Roemenië", "Romania"],
  ["RU", "Rusland", "Russia"],
  ["RW", "Rwanda", "Rwanda"],
  ["KN", "Saint Kitts en Nevis", "St. Kitts & Nevis"],
  ["LC", "Saint Lucia", "St. Lucia"],
  ["VC", "Saint Vincent en de Grenadines", "St. Vincent & Grenadines"],
  ["SB", "Salomonseilanden", "Solomon Islands"],
  ["WS", "Samoa", "Samoa"],
  ["SM", "San Marino", "San Marino"],
  ["ST", "Sao Tomé en Principe", "São Tomé & Príncipe"],
  ["SA", "Saoedi-Arabië", "Saudi Arabia"],
  ["SN", "Senegal", "Senegal"],
  ["RS", "Servië", "Serbia"],
  ["SC", "Seychellen", "Seychelles"],
  ["SL", "Sierra Leone", "Sierra Leone"],
  ["SG", "Singapore", "Singapore"],
  ["SX", "Sint-Maarten", "Sint Maarten"],
  ["SI", "Slovenië", "Slovenia"],
  ["SK", "Slowakije", "Slovakia"],
  ["SD", "Soedan", "Sudan"],
  ["SO", "Somalië", "Somalia"],
  ["ES", "Spanje", "Spain"],
  ["LK", "Sri Lanka", "Sri Lanka"],
  ["SR", "Suriname", "Suriname"],
  ["SY", "Syrië", "Syria"],
  ["TJ", "Tadzjikistan", "Tajikistan"],
  ["TW", "Taiwan", "Taiwan"],
  ["TZ", "Tanzania", "Tanzania"],
  ["TH", "Thailand", "Thailand"],
  ["TG", "Togo", "Togo"],
  ["TO", "Tonga", "Tonga"],
  ["TT", "Trinidad en Tobago", "Trinidad & Tobago"],
  ["TD", "Tsjaad", "Chad"],
  ["CZ", "Tsjechië", "Czechia"],
  ["TN", "Tunesië", "Tunisia"],
  ["TR", "Turkije", "Türkiye"],
  ["TM", "Turkmenistan", "Turkmenistan"],
  ["TC", "Turks- en Caicoseilanden", "Turks & Caicos Islands"],
  ["TV", "Tuvalu", "Tuvalu"],
  ["UY", "Uruguay", "Uruguay"],
  ["VU", "Vanuatu", "Vanuatu"],
  ["VA", "Vaticaanstad", "Vatican City"],
  ["VE", "Venezuela", "Venezuela"],
  ["GB", "Verenigd Koninkrijk", "United Kingdom"],
  ["AE", "Verenigde Arabische Emiraten", "United Arab Emirates"],
  ["US", "Verenigde Staten", "United States"],
  ["VN", "Vietnam", "Vietnam"],
  ["ZM", "Zambia", "Zambia"],
  ["ZW", "Zimbabwe", "Zimbabwe"],
  ["ZA", "Zuid-Afrika", "South Africa"],
  ["KR", "Zuid-Korea", "South Korea"],
  ["SS", "Zuid-Soedan", "South Sudan"],
  ["SE", "Zweden", "Sweden"],
  ["CH", "Zwitserland", "Switzerland"],
];

export const COUNTRIES: Country[] = LIST.map(([code, nl, en]) => ({ code, nl, en }));

/** Shown first in every country list: where most suppliers of Dutch food companies are. */
export const COMMON_COUNTRIES = ["NL", "BE", "DE", "FR", "GB", "ES", "IT", "PL", "DK"];

const BY_CODE = new Map(COUNTRIES.map((c) => [c.code, c]));

const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z]/g, "");

/** Other names people use, in their own language or as a short form. */
const ALIASES: Record<string, string> = {
  holland: "NL",
  thenetherlands: "NL",
  nederlanden: "NL",
  nld: "NL",
  belgique: "BE",
  belgien: "BE",
  bel: "BE",
  deutschland: "DE",
  deu: "DE",
  bondsrepubliekduitsland: "DE",
  fra: "FR",
  espana: "ES",
  italia: "IT",
  polska: "PL",
  danmark: "DK",
  osterreich: "AT",
  schweiz: "CH",
  suisse: "CH",
  uk: "GB",
  england: "GB",
  engeland: "GB",
  greatbritain: "GB",
  grootbrittannie: "GB",
  scotland: "GB",
  schotland: "GB",
  wales: "GB",
  unitedstatesofamerica: "US",
  usa: "US",
  amerika: "US",
  vs: "US",
  turkiye: "TR",
  turkije: "TR",
  prc: "CN",
};

const LOOKUP = new Map<string, string>();
for (const c of COUNTRIES) {
  LOOKUP.set(fold(c.code), c.code);
  LOOKUP.set(fold(c.nl), c.code);
  LOOKUP.set(fold(c.en), c.code);
}
for (const [k, v] of Object.entries(ALIASES)) LOOKUP.set(k, v);

/** The ISO code for what someone typed or chose (a name in Dutch or English, a code, a common alias), or null. */
export function countryCode(text: string | null | undefined): string | null {
  if (!text) return null;
  return LOOKUP.get(fold(text)) ?? null;
}

/** The value to store: the Dutch name when we recognise the country, otherwise the text as typed (trimmed). */
export function normalizeCountry(text: string | null | undefined): string | null {
  const t = text?.trim();
  if (!t) return null;
  const code = countryCode(t);
  return code ? BY_CODE.get(code)!.nl : t;
}

/** A stored country in the reader's language; unknown text is shown as it was typed. */
export function countryLabel(value: string | null | undefined, locale: string): string {
  if (!value) return "";
  const code = countryCode(value);
  if (!code) return value;
  const c = BY_CODE.get(code)!;
  return locale === "nl" ? c.nl : c.en;
}

export type CountryOption = { value: string; label: string };

/** Options for a country list in this language: common countries first, then all, alphabetically. */
export function countryOptions(locale: string): { common: CountryOption[]; all: CountryOption[] } {
  const name = (c: Country) => (locale === "nl" ? c.nl : c.en);
  const all = [...COUNTRIES].sort((a, b) => name(a).localeCompare(name(b), locale));
  return {
    common: COMMON_COUNTRIES.map((code) => BY_CODE.get(code)!).map((c) => ({ value: c.nl, label: name(c) })),
    all: all.map((c) => ({ value: c.nl, label: name(c) })),
  };
}
