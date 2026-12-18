/**
 * Customer-facing text for the public feedback page.
 *
 * English is the source. The Pidgin, Yoruba, Igbo and Hausa strings were
 * drafted without a native-speaker review: they are kept short and simple on
 * purpose, and SHOULD be checked by a fluent speaker before wide use.
 * The customer's own words are never translated or changed: they are stored
 * exactly as typed, together with the language they picked.
 */
import type { LanguageCode } from "@/types/db";
import { DEFAULT_QUESTIONS } from "@/lib/constants";

export const LANGUAGES: { code: LanguageCode; label: string; english: string }[] = [
  { code: "en", label: "English", english: "English" },
  { code: "pcm", label: "Pidgin", english: "Nigerian Pidgin" },
  { code: "yo", label: "Yorùbá", english: "Yoruba" },
  { code: "ig", label: "Igbo", english: "Igbo" },
  { code: "ha", label: "Hausa", english: "Hausa" },
];

export function parseLanguage(v: unknown): LanguageCode {
  return LANGUAGES.some((l) => l.code === v) ? (v as LanguageCode) : "en";
}

export function languageName(code: LanguageCode | undefined | null) {
  return LANGUAGES.find((l) => l.code === code)?.english ?? "English";
}

export interface PublicDict {
  ratingPrompt: string;
  ratingWords: [string, string, string, string, string];
  ratingError: string;
  chat: string;
  quickForm: string;
  howAnswer: string;
  optional: string;
  required: string;
  yes: string;
  no: string;
  yourName: string;
  nameHint: string;
  share: (business: string) => string;
  shareHint: string;
  contact: (business: string) => string;
  contactHint: string;
  phone: string;
  phoneError: string;
  submit: string;
  sending: string;
  thanks: string;
  thanksDefault: string;
  googleTitle: string;
  googleBody: string;
  googleButton: string;
  typing: string;
  firstMessage: string;
  nextMessage: string;
  doneMessage: string;
  aiNote: string;
  aiDown: string;
  switchToForm: string;
  finished: string;
  offline: string;
  genericError: string;
  voiceTitle: string;
  voiceStart: string;
  voiceStop: string;
  voiceRedo: string;
  voiceUse: string;
  voiceWorking: string;
  voiceDone: string;
  voiceDenied: string;
  voiceFailed: string;
  voiceLimit: string;
  footer: (business: string) => string;
  notAccepting: string;
  limitReached: (business: string) => string;
  light: string;
  full: string;
  /** Link to the Privacy Policy. */
  privacy: string;
  language: string;
  opener: (business: string) => string;
  questions: Record<string, string>;
  draftRestored: string;
}

const en: PublicDict = {
  ratingPrompt: "How would you rate your experience?",
  ratingWords: ["Very poor", "Poor", "Okay", "Good", "Excellent"],
  ratingError: "Please choose a rating.",
  chat: "Chat",
  quickForm: "Quick form",
  howAnswer: "How would you like to answer?",
  optional: "(optional)",
  required: "This question is required.",
  yes: "Yes",
  no: "No",
  yourName: "Your name",
  nameHint: "Leave blank to stay anonymous",
  share: (b) => `${b} may share my feedback publicly, for example on social media.`,
  shareHint: "Only your first name is shown, or no name. Optional.",
  contact: (b) => `I'd like ${b} to contact me about this.`,
  contactHint: "Optional. Only the business owner sees your number.",
  phone: "Phone or WhatsApp number",
  phoneError: "Please enter a valid phone number, e.g. 0803 123 4567.",
  submit: "Submit feedback",
  sending: "Sending…",
  thanks: "Thank you!",
  thanksDefault: "Your feedback has been sent. It really helps us improve.",
  googleTitle: "Also leave us a Google review",
  googleBody: "If you have a minute, you can also post a review on Google. It's completely optional.",
  googleButton: "Write a Google review",
  typing: "typing…",
  firstMessage: "Tell us about your experience…",
  nextMessage: "Type your answer…",
  doneMessage: "Anything else? (optional)",
  aiNote: "An AI assistant may ask up to 2 short follow-up questions. You can submit at any time.",
  aiDown: "The assistant isn't available right now. You can keep typing and submit, or",
  switchToForm: "switch to the quick form",
  finished: "Finished? You can submit now.",
  offline: "You seem to be offline. Your answers are saved on this phone. Please try again when you're connected.",
  genericError: "We couldn't save your feedback. Please try again.",
  voiceTitle: "Prefer to talk? Record a voice note (up to 60 seconds).",
  voiceStart: "Record",
  voiceStop: "Stop",
  voiceRedo: "Record again",
  voiceUse: "Turn into text",
  voiceWorking: "Turning your voice note into text…",
  voiceDone: "Done. Please check the text below and correct anything we got wrong.",
  voiceDenied: "We couldn't use your microphone. You can type instead.",
  voiceFailed: "We couldn't turn this recording into text. Please type instead.",
  voiceLimit: "Recording stopped at 60 seconds.",
  footer: (b) => `Your feedback goes privately to ${b}. It's only shared publicly if you tick the box above.`,
  notAccepting: "This feedback page isn't accepting responses right now. Thank you for your interest.",
  limitReached: (b) => `${b} isn't accepting more feedback this month. Please try again next month.`,
  light: "Use light version (less data)",
  full: "Use full version",
  privacy: "Privacy",
  language: "Language",
  opener: (b) => `Thanks for taking a moment to share your experience with ${b}. How did it go?`,
  questions: {},
  draftRestored: "We restored what you typed earlier.",
};

const pcm: PublicDict = {
  ...en,
  ratingPrompt: "How you go rate wetin you experience?",
  ratingWords: ["E bad well well", "E no good", "E dey okay", "E good", "E sweet well well"],
  ratingError: "Abeg choose star.",
  quickForm: "Quick form",
  howAnswer: "How you wan answer?",
  optional: "(no be by force)",
  required: "You must answer this one.",
  yourName: "Your name",
  nameHint: "Leave am empty if you no want make dem know na you",
  share: (b) => `${b} fit share wetin you talk for public, like for social media.`,
  shareHint: "Na only your first name go show, or no name at all. No be by force.",
  contact: (b) => `I want make ${b} call or message me about this matter.`,
  contactHint: "No be by force. Na only the owner go see your number.",
  phone: "Phone or WhatsApp number",
  phoneError: "Abeg put correct phone number, like 0803 123 4567.",
  submit: "Send am",
  sending: "E dey send…",
  thanks: "Thank you!",
  thanksDefault: "We don receive your feedback. E go help us do better.",
  googleTitle: "Abeg drop review for Google too",
  googleBody: "If you get small time, you fit write review for Google too. No be by force at all.",
  googleButton: "Write Google review",
  typing: "e dey type…",
  firstMessage: "Tell us how e take go…",
  nextMessage: "Type your answer…",
  doneMessage: "Anything else? (no be by force)",
  aiNote: "AI assistant fit ask you like 2 short questions. You fit send am anytime.",
  aiDown: "The assistant no dey work now. You fit continue to type and send am, or",
  switchToForm: "use the quick form",
  finished: "You don finish? You fit send am now.",
  offline: "E be like say network no dey. Wetin you type still dey this phone. Try again when network come back.",
  genericError: "We no fit save your feedback. Abeg try again.",
  voiceTitle: "You prefer to talk? Record voice note (no pass 60 seconds).",
  voiceStart: "Record",
  voiceStop: "Stop",
  voiceRedo: "Record again",
  voiceUse: "Change am to text",
  voiceWorking: "We dey change your voice note to text…",
  voiceDone: "E don finish. Abeg check the text for down and correct anything wey no correct.",
  voiceDenied: "We no fit use your microphone. You fit type instead.",
  voiceFailed: "We no fit change this recording to text. Abeg type am instead.",
  voiceLimit: "Recording stop for 60 seconds.",
  footer: (b) => `Na only ${b} go see your feedback. Dem go share am for public only if you tick the box for up.`,
  notAccepting: "This feedback page no dey collect answers now. Thank you.",
  limitReached: (b) => `${b} no dey collect more feedback this month. Abeg try again next month.`,
  light: "Use light version (e no go use plenty data)",
  full: "Use full version",
  privacy: "Privacy",
  language: "Language",
  opener: (b) => `Thank you say you wan tell us how ${b} take treat you. How e take go?`,
  questions: {
    [DEFAULT_QUESTIONS[0].prompt]: "Wetin you like pass for our service?",
    [DEFAULT_QUESTIONS[1].prompt]: "Anything dey wey we for do better?",
    [DEFAULT_QUESTIONS[2].prompt]: "You go tell another person make dem patronise us?",
    [DEFAULT_QUESTIONS[3].prompt]: "Anything else wey you want make we know?",
  },
  draftRestored: "We don bring back wetin you type before.",
};

const yo: PublicDict = {
  ...en,
  ratingPrompt: "Ìràwọ̀ mélòó ni o máa fún iṣẹ́ wa?",
  ratingWords: ["Kò dára rárá", "Kò dára", "Ó dára díẹ̀", "Ó dára", "Ó dára gan-an"],
  ratingError: "Jọ̀wọ́ yan ìràwọ̀.",
  chat: "Ìjíròrò",
  quickForm: "Fọ́ọ̀mù kúkúrú",
  howAnswer: "Báwo ni o ṣe fẹ́ dáhùn?",
  optional: "(kò pọndandan)",
  required: "Ìbéèrè yìí pọndandan.",
  yes: "Bẹ́ẹ̀ ni",
  no: "Rárá",
  yourName: "Orúkọ rẹ",
  nameHint: "Fi sílẹ̀ tí o kò bá fẹ́ kí wọ́n mọ̀ ọ́",
  share: (b) => `${b} lè pín èsì mi ní gbangba, bí àpẹẹrẹ lórí ìkànnì àjọlò.`,
  shareHint: "Orúkọ àkọ́kọ́ rẹ nìkan ni yóò hàn, tàbí kò sí orúkọ rárá. Kò pọndandan.",
  contact: (b) => `Mo fẹ́ kí ${b} kàn sí mi nípa èyí.`,
  contactHint: "Kò pọndandan. Olùdásílẹ̀ iṣẹ́ nìkan ló máa rí nọ́mbà rẹ.",
  phone: "Nọ́mbà fóònù tàbí WhatsApp",
  phoneError: "Jọ̀wọ́ kọ nọ́mbà fóònù tó tọ́, bí 0803 123 4567.",
  submit: "Fi ránṣẹ́",
  sending: "Ó ń lọ…",
  thanks: "Ẹ ṣé o!",
  thanksDefault: "A ti gba èsì rẹ. Yóò ràn wá lọ́wọ́ láti ṣe dáadáa sí i.",
  googleTitle: "Jọ̀wọ́ kọ àyẹ̀wò sórí Google pẹ̀lú",
  googleBody: "Tí o bá ní àsìkò díẹ̀, o tún lè kọ àyẹ̀wò sórí Google. Kò pọndandan rárá.",
  googleButton: "Kọ àyẹ̀wò Google",
  typing: "ó ń kọ…",
  firstMessage: "Sọ fún wa bí ó ṣe lọ…",
  nextMessage: "Kọ ìdáhùn rẹ…",
  doneMessage: "Ṣé nǹkan mìíràn wà? (kò pọndandan)",
  aiNote: "Olùrànlọ́wọ́ AI lè bi ọ́ ní ìbéèrè kúkúrú méjì. O lè fi ránṣẹ́ nígbàkigbà.",
  aiDown: "Olùrànlọ́wọ́ kò ṣiṣẹ́ báyìí. O lè máa kọ kí o sì fi ránṣẹ́, tàbí",
  switchToForm: "lo fọ́ọ̀mù kúkúrú",
  finished: "Ṣé o ti parí? O lè fi ránṣẹ́ báyìí.",
  offline: "Ó dàbí pé kò sí ìkànnì. Ohun tí o kọ ṣì wà lórí fóònù yìí. Gbìyànjú lẹ́ẹ̀kan sí i.",
  genericError: "A kò lè fi èsì rẹ pamọ́. Jọ̀wọ́ gbìyànjú lẹ́ẹ̀kan sí i.",
  voiceTitle: "Ṣé o fẹ́ sọ̀rọ̀? Gba ohùn sílẹ̀ (kò ju ìṣẹ́jú-àáyá 60 lọ).",
  voiceStart: "Gba ohùn sílẹ̀",
  voiceStop: "Dúró",
  voiceRedo: "Tún gbà sílẹ̀",
  voiceUse: "Yí i padà sí ọ̀rọ̀ kíkọ",
  voiceWorking: "À ń yí ohùn rẹ padà sí ọ̀rọ̀ kíkọ…",
  voiceDone: "Ó ti parí. Jọ̀wọ́ ka ọ̀rọ̀ tó wà nísàlẹ̀ kí o sì ṣàtúnṣe ohun tí kò tọ́.",
  voiceDenied: "A kò lè lo makirofóònù rẹ. O lè kọ̀wé dípò.",
  voiceFailed: "A kò lè yí ohùn yìí padà sí ọ̀rọ̀ kíkọ. Jọ̀wọ́ kọ̀wé dípò.",
  voiceLimit: "Ìgbàsílẹ̀ dúró ní ìṣẹ́jú-àáyá 60.",
  footer: (b) => `${b} nìkan ló máa rí èsì rẹ. A ó pín in ní gbangba tí o bá fi àmì sí àpótí lókè nìkan.`,
  notAccepting: "Ojú-ìwé yìí kò gba èsì báyìí. Ẹ ṣé o.",
  limitReached: (b) => `${b} kò gba èsì mọ́ ní oṣù yìí. Jọ̀wọ́ gbìyànjú ní oṣù tó ń bọ̀.`,
  light: "Lo ẹ̀yà fífúyẹ́ (dátà díẹ̀)",
  full: "Lo ẹ̀yà kíkún",
  privacy: "Ìpamọ́",
  language: "Èdè",
  opener: (b) => `Ẹ ṣé tí ẹ fẹ́ sọ fún wa nípa ìrírí yín pẹ̀lú ${b}. Báwo ló ṣe lọ?`,
  questions: {
    [DEFAULT_QUESTIONS[0].prompt]: "Kí ni o fẹ́ràn jù nínú iṣẹ́ wa?",
    [DEFAULT_QUESTIONS[1].prompt]: "Ṣé nǹkan kan wà tí a lè ti ṣe dáadáa jù?",
    [DEFAULT_QUESTIONS[2].prompt]: "Ṣé o máa gba ẹlòmíràn níyànjú láti wá sọ́dọ̀ wa?",
    [DEFAULT_QUESTIONS[3].prompt]: "Ṣé nǹkan mìíràn wà tí o fẹ́ kí a mọ̀?",
  },
  draftRestored: "A ti dá ohun tí o kọ tẹ́lẹ̀ padà.",
};

const ig: PublicDict = {
  ...en,
  ratingPrompt: "Kpakpando ole ka ị ga-enye ọrụ anyị?",
  ratingWords: ["Ọ dịghị mma ma ọlị", "Ọ dịghị mma", "Ọ dị ntakịrị mma", "Ọ dị mma", "Ọ dị ezigbo mma"],
  ratingError: "Biko họrọ kpakpando.",
  chat: "Mkparịta ụka",
  quickForm: "Fọm dị mkpirikpi",
  howAnswer: "Kedu ka ị chọrọ isi zaa?",
  optional: "(ọ bụghị iwu)",
  required: "Ị ga-aza ajụjụ a.",
  yes: "Ee",
  no: "Mba",
  yourName: "Aha gị",
  nameHint: "Hapụ ya ma ọ bụrụ na ịchọghị ka a mara gị",
  share: (b) => `${b} nwere ike ikesa nzaghachi m n'ihu ọha, dịka na soshal midia.`,
  shareHint: "Naanị aha mbụ gị ga-apụta, ma ọ bụ enweghị aha. Ọ bụghị iwu.",
  contact: (b) => `Achọrọ m ka ${b} kpọtụrụ m maka nke a.`,
  contactHint: "Ọ bụghị iwu. Naanị onye nwe azụmahịa ga-ahụ nọmba gị.",
  phone: "Nọmba ekwentị ma ọ bụ WhatsApp",
  phoneError: "Biko tinye nọmba ekwentị ziri ezi, dịka 0803 123 4567.",
  submit: "Zipu",
  sending: "Ọ na-eziga…",
  thanks: "Daalụ!",
  thanksDefault: "Anyị anatala nzaghachi gị. Ọ ga-enyere anyị aka ime nke ọma karịa.",
  googleTitle: "Biko dekwa nyocha na Google",
  googleBody: "Ọ bụrụ na i nwere obere oge, ị nwekwara ike ide nyocha na Google. Ọ bụghị iwu ma ọlị.",
  googleButton: "Dee nyocha Google",
  typing: "ọ na-ede…",
  firstMessage: "Gwa anyị otu o si gaa…",
  nextMessage: "Dee azịza gị…",
  doneMessage: "Ọ nwere ihe ọzọ? (ọ bụghị iwu)",
  aiNote: "Onye enyemaka AI nwere ike ịjụ gị ihe ruru ajụjụ mkpirikpi abụọ. Ị nwere ike iziga ya mgbe ọ bụla.",
  aiDown: "Onye enyemaka anaghị arụ ọrụ ugbu a. Ị nwere ike ịga n'ihu na-ede ma ziga ya, ma ọ bụ",
  switchToForm: "jiri fọm dị mkpirikpi",
  finished: "Ị mechaala? Ị nwere ike iziga ya ugbu a.",
  offline: "Ọ dị ka ịntanetị adịghị. Ihe i dere ka dị na ekwentị a. Biko nwaa ọzọ.",
  genericError: "Anyị enweghị ike ichekwa nzaghachi gị. Biko nwaa ọzọ.",
  voiceTitle: "Ị chọrọ ikwu okwu? Dekọọ olu gị (ọ karịghị sekọnd 60).",
  voiceStart: "Dekọọ",
  voiceStop: "Kwụsị",
  voiceRedo: "Dekọọ ọzọ",
  voiceUse: "Gbanwee ya ka ọ bụrụ ederede",
  voiceWorking: "Anyị na-agbanwe olu gị ka ọ bụrụ ederede…",
  voiceDone: "Emechaala. Biko lelee ederede dị n'okpuru ma dozie ihe ọ bụla na-ezighi ezi.",
  voiceDenied: "Anyị enweghị ike iji igwe okwu gị. Ị nwere ike ide kama.",
  voiceFailed: "Anyị enweghị ike ịgbanwe ndekọ a ka ọ bụrụ ederede. Biko dee kama.",
  voiceLimit: "Ndekọ kwụsịrị na sekọnd 60.",
  footer: (b) => `Naanị ${b} ga-ahụ nzaghachi gị. A ga-ekesa ya n'ihu ọha naanị ma ọ bụrụ na i tinye akara n'igbe dị n'elu.`,
  notAccepting: "Ibe a anaghị anabata nzaghachi ugbu a. Daalụ.",
  limitReached: (b) => `${b} anaghị anabata nzaghachi ọzọ n'ọnwa a. Biko nwaa n'ọnwa ọzọ.`,
  light: "Jiri ụdị dị mfe (data pere mpe)",
  full: "Jiri ụdị zuru ezu",
  privacy: "Nzuzo",
  language: "Asụsụ",
  opener: (b) => `Daalụ maka ịgwa anyị gbasara ahụmịhe gị na ${b}. Kedu ka o si gaa?`,
  questions: {
    [DEFAULT_QUESTIONS[0].prompt]: "Gịnị ka ị kacha nwee mmasị na ọrụ anyị?",
    [DEFAULT_QUESTIONS[1].prompt]: "Ọ nwere ihe anyị gaara eme nke ọma karịa?",
    [DEFAULT_QUESTIONS[2].prompt]: "Ị ga-atụ aro ka onye ọzọ bịakwute anyị?",
    [DEFAULT_QUESTIONS[3].prompt]: "Ọ nwere ihe ọzọ ị chọrọ ka anyị mara?",
  },
  draftRestored: "Anyị eweghachila ihe i dere na mbụ.",
};

const ha: PublicDict = {
  ...en,
  ratingPrompt: "Taurari nawa za ka ba aikinmu?",
  ratingWords: ["Ba kyau ko kaɗan", "Ba kyau", "Ba laifi", "Mai kyau", "Mai kyau sosai"],
  ratingError: "Don Allah zaɓi tauraro.",
  chat: "Hira",
  quickForm: "Fom gajere",
  howAnswer: "Ta yaya kake so ka amsa?",
  optional: "(ba dole ba)",
  required: "Dole ne a amsa wannan tambaya.",
  yes: "Ee",
  no: "A'a",
  yourName: "Sunanka",
  nameHint: "Bar shi babu komai idan ba ka so a san ka ba",
  share: (b) => `${b} na iya raba ra'ayina a bainar jama'a, misali a kafafen sada zumunta.`,
  shareHint: "Sunanka na farko kaɗai za a nuna, ko babu suna. Ba dole ba.",
  contact: (b) => `Ina so ${b} ya tuntuɓe ni game da wannan.`,
  contactHint: "Ba dole ba. Mai kasuwancin kaɗai zai ga lambarka.",
  phone: "Lambar waya ko WhatsApp",
  phoneError: "Don Allah sa lambar waya daidai, misali 0803 123 4567.",
  submit: "Aika",
  sending: "Ana aikawa…",
  thanks: "Na gode!",
  thanksDefault: "Mun karɓi ra'ayinka. Zai taimaka mana mu inganta.",
  googleTitle: "Don Allah ka rubuta bita a Google ma",
  googleBody: "Idan kana da ɗan lokaci, za ka iya rubuta bita a Google. Ba dole ba ko kaɗan.",
  googleButton: "Rubuta bita a Google",
  typing: "yana rubutu…",
  firstMessage: "Faɗa mana yadda abin ya kasance…",
  nextMessage: "Rubuta amsarka…",
  doneMessage: "Akwai wani abu kuma? (ba dole ba)",
  aiNote: "Mataimakin AI na iya yin maka gajerun tambayoyi har biyu. Za ka iya aikawa a kowane lokaci.",
  aiDown: "Mataimakin ba ya aiki yanzu. Za ka iya ci gaba da rubutu ka aika, ko",
  switchToForm: "yi amfani da fom gajere",
  finished: "Ka gama? Za ka iya aikawa yanzu.",
  offline: "Kamar babu intanet. Abin da ka rubuta yana nan a wannan wayar. Ka sake gwadawa.",
  genericError: "Ba mu iya ajiye ra'ayinka ba. Don Allah ka sake gwadawa.",
  voiceTitle: "Kana so ka yi magana? Naɗi saƙon murya (bai wuce daƙiƙa 60 ba).",
  voiceStart: "Naɗa",
  voiceStop: "Tsaya",
  voiceRedo: "Sake naɗawa",
  voiceUse: "Mayar da shi rubutu",
  voiceWorking: "Muna mayar da saƙon muryarka zuwa rubutu…",
  voiceDone: "An gama. Don Allah duba rubutun da ke ƙasa ka gyara duk abin da ba daidai ba.",
  voiceDenied: "Ba mu iya amfani da makirufonka ba. Za ka iya rubutawa maimakon haka.",
  voiceFailed: "Ba mu iya mayar da wannan naɗin zuwa rubutu ba. Don Allah ka rubuta.",
  voiceLimit: "Naɗin ya tsaya a daƙiƙa 60.",
  footer: (b) => `${b} kaɗai zai ga ra'ayinka. Za a raba shi a bainar jama'a ne kawai idan ka sa alama a akwatin da ke sama.`,
  notAccepting: "Wannan shafi ba ya karɓar ra'ayoyi yanzu. Na gode.",
  limitReached: (b) => `${b} ba ya karɓar ƙarin ra'ayoyi a wannan wata. Don Allah ka gwada wata mai zuwa.`,
  light: "Yi amfani da sigar mai sauƙi (ƙaramin data)",
  full: "Yi amfani da cikakkiyar siga",
  privacy: "Sirri",
  language: "Harshe",
  opener: (b) => `Na gode da kake so ka faɗa mana yadda ka ji game da ${b}. Yaya abin ya kasance?`,
  questions: {
    [DEFAULT_QUESTIONS[0].prompt]: "Me ka fi so game da aikinmu?",
    [DEFAULT_QUESTIONS[1].prompt]: "Akwai abin da za mu iya yi fiye da haka?",
    [DEFAULT_QUESTIONS[2].prompt]: "Za ka ba wani shawara ya zo wurinmu?",
    [DEFAULT_QUESTIONS[3].prompt]: "Akwai wani abu da kake so mu sani?",
  },
  draftRestored: "Mun dawo da abin da ka rubuta a baya.",
};

const DICTS: Record<LanguageCode, PublicDict> = { en, pcm, yo, ig, ha };

export function publicDict(code: LanguageCode): PublicDict {
  return DICTS[code] ?? en;
}

/** Default questions are translated; questions the owner wrote are shown as written. */
export function translateQuestion(dict: PublicDict, prompt: string) {
  return dict.questions[prompt] ?? prompt;
}

/** Printed QR materials. Same review caveat as above for non-English text. */
export const POSTER_TEXT: Record<LanguageCode, { heading: string; sub: string; privacy: (b: string) => string; scan: string }> = {
  en: {
    heading: "How did we do?",
    sub: "Scan with your phone camera to share your feedback. It takes less than a minute.",
    privacy: (b) => `Your feedback goes privately to ${b}.`,
    scan: "Scan to give feedback",
  },
  pcm: {
    heading: "How we take do?",
    sub: "Use your phone camera scan am, tell us wetin you think. E no go pass one minute.",
    privacy: (b) => `Na only ${b} go see wetin you talk.`,
    scan: "Scan am give feedback",
  },
  yo: {
    heading: "Báwo la ṣe ṣe?",
    sub: "Fi kámẹ́rà fóònù rẹ yẹ̀ ẹ́ wò láti sọ èrò rẹ. Kò ju ìṣẹ́jú kan lọ.",
    privacy: (b) => `${b} nìkan ló máa rí èsì rẹ.`,
    scan: "Yẹ̀ ẹ́ wò láti sọ èrò rẹ",
  },
  ig: {
    heading: "Kedu ka anyị si mee?",
    sub: "Jiri igwefoto ekwentị gị nyochaa ya ka i kwuo uche gị. Ọ gaghị ewe karịa otu nkeji.",
    privacy: (b) => `Naanị ${b} ga-ahụ nzaghachi gị.`,
    scan: "Nyochaa ka i kwuo uche gị",
  },
  ha: {
    heading: "Yaya muka yi?",
    sub: "Yi amfani da kyamarar wayarka ka duba shi don ka faɗa mana ra'ayinka. Bai wuce minti ɗaya ba.",
    privacy: (b) => `${b} kaɗai zai ga ra'ayinka.`,
    scan: "Duba don ba da ra'ayi",
  },
};
