/**
 * Words the quick entry parser knows, one table per language. Everything is matched against folded
 * text: lower case, without Latin diacritics, ё as е. Values are regular expression sources.
 */

export type EntryLanguage = "ru" | "en" | "sk";
type Unit = "minute" | "hour" | "day" | "week" | "month" | "year";

/** What a relative expression such as "next week" means. */
export type RelativeDay =
  | { days: number }
  | { nextWeek: true }
  | { weekend: "this" | "next" }
  | { monthStart: 1 }
  | { monthEnd: 0 | 1 };

export interface LanguageWords {
  id: EntryLanguage;
  /** Monday first. */
  weekdays: string[];
  /** Short names that are also ordinary words, so they count only after a preposition. */
  shortWeekdays?: string[];
  /** Weekdays in the form that means "every": "по средам", "on Mondays". */
  repeatedWeekdays: string[];
  repeatedPrefix: string;
  months: string[];
  /** After the day in "20th of July", before the month. */
  dayEnding: string;
  monthBeforeDay: boolean;
  yearEnding: string;
  /** A day of the month on its own: "5 числа", "the 5th". One group with the number. */
  dayOnly: string;
  relativeDays: [string, RelativeDay][];
  next: string;
  this: string;
  /** Before a date: "в пятницу", "on Friday". */
  on: string;
  /** Before a date or time that is a deadline: "до пятницы", "by Friday". */
  deadline: string;
  /** Before the date a repeat starts on. */
  since: string;
  from: string;
  to: string;
  /** Before a clock time: "в 15", "at 3". */
  at: string;
  /** After the number of hours: "часов", "o'clock". */
  clockUnit: string;
  am: string;
  pm: string;
  /** Also listed in `am`: 11 at night is in the evening, 2 at night is not. */
  night: string;
  /** Words that make a number a count, not a time: "table for 5 people". With the words before the number. */
  counted: string;
  /** Hours written as words, 1 to 12, and what may follow them. */
  hourWords: string[];
  hourWordNeedsUnit: boolean;
  /** "half past four": the group is the hour word, `shift` minutes are added to it. */
  half: { pattern: string; hours: string[]; shift: number };
  /** Fixed times: parts of the day and noon, in minutes from midnight. */
  dayParts: [string, number][];
  numbers: [string, number][];
  units: Record<Unit, string>;
  /** "через 3 дня", "in 3 days". */
  within: string;
  /** "на 2 часа", "for 2 hours". */
  duration: string;
  halfHour: string;
  hourAndHalf: string;
  every: string;
  /** "раз в", "once a": needs a unit after it. */
  onceIn: string;
  and: string;
  adverbs: [string, "daily" | "weekly" | "monthly" | "yearly"][];
  /** Second to fourth and last, for "second Tuesday". */
  ordinals: [string, number][];
  other: string;
  /** "of the month" after an ordinal weekday or a day. */
  ofMonth: string;
  ofEveryMonth: string;
  /** "каждое 5 число": after `every`, one group with the number. */
  everyMonthDay: string;
  lastDayOfMonth: string;
  workdays: string;
  weekends: string;
  everyPart: [string, number][];
  times: string;
  priorities: [string, 1 | 2 | 3][];
}

const MORNING = 9 * 60;
const NOON = 12 * 60;
const AFTERNOON = 15 * 60;
const EVENING = 19 * 60;
const NIGHT = 22 * 60;

export const RU: LanguageWords = {
  id: "ru",
  weekdays: [
    "понедельник(?:а|у|ом|е)?|пн",
    "вторник(?:а|у|ом|е)?|вт",
    "сред(?:у|е|ы|ой)|среда(?=\\s*(?:$|[,.]|\\d|в\\s))|ср",
    "четверг(?:а|у|ом|е)?|чт",
    "пятниц(?:а|у|е|ы|ей)|пт",
    "суббот(?:а|у|е|ы|ой)|сб",
    "воскресень(?:е|я|ю|ем)|вс",
  ],
  repeatedWeekdays: ["понедельникам|пн", "вторникам|вт", "средам|ср", "четвергам|чт", "пятницам|пт", "субботам|сб", "воскресеньям|вс"],
  repeatedPrefix: "по",
  months: ["янв(?:ар[ьея])?", "фев(?:рал[ьея])?", "мар(?:та?|те)?", "апр(?:ел[ьея])?", "ма[йея]", "июн[ьея]?", "июл[ьея]?", "авг(?:уста?|усте)?", "сен(?:т(?:ябр[ьея])?)?", "окт(?:ябр[ьея])?", "ноя(?:б(?:р[ьея])?)?", "дек(?:абр[ьея])?"],
  dayEnding: "(?:-?(?:го|ое|е|ого|му|ому))?",
  monthBeforeDay: false,
  yearEnding: "(?:\\s*(?:года|году|год|г\\.?))?",
  dayOnly: "(\\d{1,2})(?:(?:-?(?:го|ое|е|му|ого))?\\s+числ(?:а|о|у)|-?го)",
  relativeDays: [
    ["послезавтра", { days: 2 }],
    ["завтра(?:шний день)?", { days: 1 }],
    ["сегодня", { days: 0 }],
    ["(?:на\\s+)?следующей\\s+неделе", { nextWeek: true }],
    ["(?:на\\s+)?следующ(?:их|ие)\\s+выходны(?:х|е)", { weekend: "next" }],
    ["(?:на|в)\\s+(?:этих\\s+|эти\\s+)?выходны(?:х|е)", { weekend: "this" }],
    ["(?:в\\s+)?следующем\\s+месяце", { monthStart: 1 }],
    ["(?:в\\s+|до\\s+|к\\s+)?конц(?:е|а|у)\\s+месяца", { monthEnd: 0 }],
  ],
  next: "следующ(?:ий|ую|ее|ая|ей|его|ему)|след\\.?",
  this: "эт(?:от|у|о|а|ой|ого|ому)|ближайш(?:ий|ую|ее|ей|его|ему)",
  on: "в|во|на",
  deadline: "до|к|ко|не\\s+позднее|не\\s+позже|срок",
  since: "с|со|начиная\\s+с",
  from: "с|со",
  to: "по|до",
  at: "в|во|на",
  clockUnit: "час(?:ов|а|у|ам)?|ч\\.?",
  am: "утра|ночи",
  pm: "дня|вечера",
  night: "ночи",
  counted: "(?:на|до)\\s+\\d+\\s+(?:(?!часов)\\p{L}{2,}ов|\\p{L}*(?:людей|гостей|детей|рублей)|(?:человек|персон|мест|страниц|штук|порци|глав|тысяч)\\p{L}*|шт|лет|евро)",
  hourWords: ["час", "два", "три", "четыре", "пять", "шесть", "семь", "восемь", "девять", "десять", "одиннадцать", "двенадцать"],
  hourWordNeedsUnit: true,
  half: {
    pattern: "(?:половине\\s+|пол)",
    hours: ["первого", "второго", "третьего", "четвертого", "пятого", "шестого", "седьмого", "восьмого", "девятого", "десятого", "одиннадцатого", "двенадцатого"],
    shift: -30,
  },
  dayParts: [
    ["(?:в\\s+)?полдень", NOON],
    ["(?:в\\s+)?полночь", 0],
    ["(?:с\\s+)?утр(?:ом|а)", MORNING],
    ["(?<!с\\s)днем(?!\\s+рожд)", AFTERNOON],
    ["вечером", EVENING],
    ["ночью", NIGHT],
  ],
  numbers: [["один|одну|одно", 1], ["два|две|пару", 2], ["три", 3], ["четыре", 4], ["пять", 5], ["шесть", 6], ["семь", 7], ["восемь", 8], ["девять", 9], ["десять", 10], ["полтора", 1.5]],
  units: { minute: "минут[ауы]?|мин\\.?", hour: "час(?:а|ов)?|ч\\.?", day: "день|дня|дней", week: "недел[юиь]|недель", month: "месяц(?:а|ев)?", year: "год(?:а)?|лет" },
  within: "через",
  duration: "на",
  halfHour: "полчаса",
  hourAndHalf: "полтора\\s+часа",
  every: "кажд(?:ый|ую|ое|ые|ого|ой|ая)",
  onceIn: "раз\\s+в",
  and: "и",
  adverbs: [["ежедневно", "daily"], ["еженедельно", "weekly"], ["ежемесячно", "monthly"], ["ежегодно", "yearly"]],
  ordinals: [["перв(?:ый|ую|ое|ая)|1-?(?:й|ю|ую|ое|е)", 1], ["втор(?:ой|ую|ое|ая)|2-?(?:й|ю|ую|ое|е)", 2], ["трет(?:ий|ью|ье|ья)|3-?(?:й|ю|ью|ье|е)", 3], ["четверт(?:ый|ую|ое|ая)|4-?(?:й|ю|ую|ое|е)", 4], ["последн(?:ий|юю|ее|яя)", -1]],
  other: "втор(?:ой|ую|ое)",
  ofMonth: "(?:каждого\\s+)?месяца",
  ofEveryMonth: "каждого\\s+месяца|каждый\\s+месяц|ежемесячно",
  everyMonthDay: "(\\d{1,2})(?:-?(?:го|ое|е|ого))?(?:\\s+числ[оа])?(?:\\s+месяца)?",
  lastDayOfMonth: "последн(?:ий|его)\\s+(?:день|числа|число)\\s+(?:каждого\\s+)?месяца",
  workdays: "по\\s+будням|по\\s+будним\\s+дням|по\\s+рабочим\\s+дням|кажд(?:ый|ые)\\s+(?:будни(?:й|е)|рабоч(?:ий|ие))(?:\\s+д(?:ень|ни))?|в\\s+будни",
  weekends: "по\\s+выходным|кажд(?:ые|ый)\\s+выходн(?:ые|ой)",
  everyPart: [["утро", MORNING], ["вечер", EVENING], ["ночь", NIGHT]],
  times: "раза?(?!\\s+в\\s)",
  priorities: [["высок\\p{L}*|важно|срочно", 3], ["средн\\p{L}*", 2], ["низк\\p{L}*", 1]],
};

export const EN: LanguageWords = {
  id: "en",
  weekdays: ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"],
  shortWeekdays: ["mon", "tues?", "wed", "thu(?:rs?)?", "fri", "sat", "sun"],
  repeatedWeekdays: ["mondays", "tuesdays", "wednesdays", "thursdays", "fridays", "saturdays", "sundays"],
  repeatedPrefix: "(?:on)?",
  months: ["jan(?:uary)?", "feb(?:ruary)?", "mar(?:ch)?", "apr(?:il)?", "may", "june?", "july?", "aug(?:ust)?", "sept?(?:ember)?", "oct(?:ober)?", "nov(?:ember)?", "dec(?:ember)?"],
  dayEnding: "(?:st|nd|rd|th)?(?:\\s+of)?",
  monthBeforeDay: true,
  yearEnding: "",
  dayOnly: "(?:the\\s+)?(\\d{1,2})(?:st|nd|rd|th)",
  relativeDays: [
    ["(?:the\\s+)?day\\s+after\\s+tomorrow", { days: 2 }],
    ["tomorrow|tmrw", { days: 1 }],
    ["today", { days: 0 }],
    ["next\\s+week", { nextWeek: true }],
    ["next\\s+weekend", { weekend: "next" }],
    ["(?:this|on\\s+the|at\\s+the|over\\s+the)\\s+weekend", { weekend: "this" }],
    ["next\\s+month", { monthStart: 1 }],
    ["(?:(?:by|at|before)\\s+)?(?:the\\s+)?end\\s+of\\s+(?:the\\s+|this\\s+)?month", { monthEnd: 0 }],
  ],
  next: "next",
  this: "this|coming",
  on: "on",
  deadline: "by|before|until|till|due(?:\\s+(?:on|by))?",
  since: "from|starting(?:\\s+(?:on|from))?|since",
  from: "from",
  to: "to|until|till|through",
  at: "at|@",
  clockUnit: "o'?clock|h",
  am: "a\\.?m\\.?|in\\s+the\\s+morning|at\\s+night",
  pm: "p\\.?m\\.?|in\\s+the\\s+(?:afternoon|evening)",
  night: "at\\s+night",
  counted: "(?:(?<=look(?:ing)?\\s+)at\\s+\\d+\\s+\\p{L}+|\\p{L}+\\s+\\d+\\s+(?:people|persons|guests|options|pages|items|percent|pounds|kilos|dollars|euros|points|places|seats|others))",
  hourWords: ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"],
  hourWordNeedsUnit: false,
  half: { pattern: "half\\s+past\\s+", hours: ["one|1", "two|2", "three|3", "four|4", "five|5", "six|6", "seven|7", "eight|8", "nine|9", "ten|10", "eleven|11", "twelve|12"], shift: 30 },
  dayParts: [
    ["(?:at\\s+)?noon", NOON],
    ["(?:at\\s+)?midnight", 0],
    ["(?:in\\s+the|this|(?<=(?:tomorrow|day|\\u0000)\\s))\\s*morning", MORNING],
    ["(?:in\\s+the|this|(?<=(?:tomorrow|day|\\u0000)\\s))\\s*afternoon", AFTERNOON],
    ["(?:in\\s+the|this|(?<=(?:tomorrow|day|\\u0000)\\s))\\s*evening", EVENING],
    ["tonight", EVENING],
    ["at\\s+night", NIGHT],
  ],
  numbers: [["an?(?:\\s+couple\\s+of)?(?=\\s)|one", 1], ["two|couple\\s+of", 2], ["three", 3], ["four", 4], ["five", 5], ["six", 6], ["seven", 7], ["eight", 8], ["nine", 9], ["ten", 10]],
  units: { minute: "min(?:ute)?s?", hour: "hours?|hrs?|h", day: "days?", week: "weeks?", month: "months?", year: "years?" },
  within: "in",
  duration: "for",
  halfHour: "half\\s+an\\s+hour",
  hourAndHalf: "an\\s+hour\\s+and\\s+a\\s+half",
  every: "every|each",
  onceIn: "once\\s+(?:every|per)|once(?=\\s+an?\\s)",
  and: "and|&",
  adverbs: [["daily", "daily"], ["weekly", "weekly"], ["monthly", "monthly"], ["yearly|annually", "yearly"]],
  ordinals: [["first|1st", 1], ["second|2nd", 2], ["third|3rd", 3], ["fourth|4th", 4], ["last", -1]],
  other: "other|second|2nd",
  ofMonth: "(?:of|in)\\s+(?:the|each|every|a)\\s+month|(?:each|every)\\s+month|monthly",
  ofEveryMonth: "(?:of\\s+)?(?:every|each)\\s+month|monthly",
  everyMonthDay: "(\\d{1,2})(?:st|nd|rd|th)(?:\\s+(?:day\\s+)?of\\s+(?:the|each|every)\\s+month)?",
  lastDayOfMonth: "(?:on\\s+)?(?:the\\s+)?last\\s+day\\s+of\\s+(?:the|each|every)\\s+month",
  workdays: "(?:every|each)\\s+(?:weekday|workday|working\\s+day)|(?:on\\s+)?(?:weekdays|workdays)",
  weekends: "(?:every|each)\\s+weekend|on\\s+weekends",
  everyPart: [["morning", MORNING], ["afternoon", AFTERNOON], ["evening", EVENING], ["night", NIGHT]],
  times: "times(?!\\s+(?:a|per|every)\\s)",
  priorities: [["high|important|urgent", 3], ["med(?:ium)?|normal", 2], ["low", 1]],
};

export const SK: LanguageWords = {
  id: "sk",
  weekdays: ["pondel(?:ok|ka|ku|kom)", "utor(?:ok|ka|ku|kom)", "stred(?:a|u|y|e|ou)", "stvrt(?:ok|ka|ku|kom)", "piat(?:ok|ka|ku|kom)", "sobot(?:a|u|y|e|ou)", "nedel(?:a|u|e|i|ou)"],
  repeatedWeekdays: ["pondelky", "utorky", "stredy", "stvrtky", "piatky", "soboty", "nedele"],
  repeatedPrefix: "v|vo",
  months: ["jan(?:uara?)?", "feb(?:ruara?)?", "mar(?:ec|ca)?", "apr(?:ila?)?", "maja?", "juna?", "jula?", "aug(?:usta?)?", "sept?(?:embra?|ember)?", "okt(?:obra?|ober)?", "nov(?:embra?|ember)?", "dec(?:embra?|ember)?"],
  dayEnding: "\\.?",
  monthBeforeDay: false,
  yearEnding: "",
  dayOnly: "(\\d{1,2})\\.\\s+(?:dna|den)",
  relativeDays: [
    ["pozajtra", { days: 2 }],
    ["zajtra", { days: 1 }],
    ["dnes(?:ka)?", { days: 0 }],
    ["(?:na\\s+)?(?:buduci|dalsi)\\s+tyzden|na\\s+buduci\\s+tyzden", { nextWeek: true }],
    ["(?:na\\s+|cez\\s+)?(?:buduci|dalsi)\\s+vikend", { weekend: "next" }],
    ["(?:na|cez)\\s+(?:tento\\s+)?vikend|tento\\s+vikend", { weekend: "this" }],
    ["(?:na\\s+)?(?:buduci|dalsi)\\s+mesiac", { monthStart: 1 }],
    ["(?:na\\s+|do\\s+)?kon(?:iec|ci|ca)\\s+mesiaca", { monthEnd: 0 }],
  ],
  next: "budu(?:ci|cu|cej|ceho)|dals(?:i|iu|ej|ieho)|nasleduj(?:uci|ucu)",
  this: "t(?:ento|uto|oto)|najbliz(?:si|siu|sej)",
  on: "v|vo|na|dna",
  deadline: "do|najneskor\\s+(?:do|v|vo)?|termin",
  since: "od|odo|pocnuc",
  from: "od|odo",
  to: "do|az\\s+do|po",
  at: "o|na",
  clockUnit: "hod(?:in[aey]?|in)?\\.?|h",
  am: "rano|doobeda|dopoludnia|v\\s+noci",
  pm: "poobede|popoludni|vecer",
  night: "v\\s+noci",
  counted: "(?:na|do)\\s+\\d+\\s+(?:\\p{L}{2,}ov|ludi|osob|osoby|miest|stran|strany|kusy|rokov|eur|eura)",
  hourWords: ["jednej", "druhej", "tretej", "stvrtej", "piatej", "siestej", "siedmej", "osmej", "deviatej", "desiatej", "jedenastej", "dvanastej"],
  hourWordNeedsUnit: false,
  half: { pattern: "pol\\s+", hours: ["jednej|1", "druhej|2", "tretej|3", "stvrtej|4", "piatej|5", "siestej|6", "siedmej|7", "osmej|8", "deviatej|9", "desiatej|10", "jedenastej|11", "dvanastej|12"], shift: -30 },
  dayParts: [
    ["napoludnie|na\\s+poludnie", NOON],
    ["o\\s+polnoci", 0],
    ["rano|dopoludnia|doobeda", MORNING],
    ["poobede|popoludni", AFTERNOON],
    ["vecer", EVENING],
    ["v\\s+noci", NIGHT],
  ],
  numbers: [["jeden|jednu|jedno", 1], ["dva|dve|par", 2], ["tri", 3], ["styri", 4], ["pat", 5], ["sest", 6], ["sedem", 7], ["osem", 8], ["devat", 9], ["desat", 10]],
  units: { minute: "minut[auy]?|min\\.?", hour: "hodin(?:a|u|y)?|hod\\.?|h", day: "den|dni|dna", week: "tyzd(?:en|ne|nov|na)", month: "mesiac(?:e|ov|a)?", year: "rok(?:y|ov|u)?" },
  within: "o|za",
  duration: "na",
  halfHour: "pol\\s*hodin(?:u|y)",
  hourAndHalf: "poldruha\\s+hodiny|hodinu\\s+a\\s+pol",
  every: "kazd(?:y|u|e|eho|ej|a)",
  onceIn: "raz\\s+za",
  and: "a",
  adverbs: [["denne", "daily"], ["tyzdenne", "weekly"], ["mesacne", "monthly"], ["rocne", "yearly"]],
  ordinals: [["prv(?:y|u|a)|1\\.", 1], ["druh(?:y|u|a)|2\\.", 2], ["tret(?:i|iu|ia)|3\\.", 3], ["stvrt(?:y|u|a)|4\\.", 4], ["posledn(?:y|u|a)", -1]],
  other: "druh(?:y|u|e)",
  ofMonth: "v\\s+(?:kazdom\\s+)?mesiaci|(?:kazdeho\\s+)?mesiaca|kazdy\\s+mesiac",
  ofEveryMonth: "(?:dna\\s+)?(?:kazdeho\\s+mesiaca|v\\s+kazdom\\s+mesiaci|kazdy\\s+mesiac|mesacne)",
  everyMonthDay: "(\\d{1,2})\\.?(?:\\s+(?:dna|den))?(?:\\s+v\\s+mesiaci)?",
  lastDayOfMonth: "posledn(?:y|eho)\\s+(?:den|dna)\\s+(?:v\\s+(?:kazdom\\s+)?mesiaci|(?:kazdeho\\s+)?mesiaca)",
  workdays: "(?:v|cez|pocas)\\s+pracovn(?:e|ych)\\s+dn(?:i|och)|kazdy\\s+pracovny\\s+den",
  weekends: "cez\\s+vikendy|kazdy\\s+vikend",
  everyPart: [["rano", MORNING], ["vecer", EVENING], ["noc", NIGHT]],
  times: "\\s*(?:krat|x)",
  priorities: [["vysok\\p{L}*|dolezit\\p{L}*|surn\\p{L}*", 3], ["stredn\\p{L}*", 2], ["nizk\\p{L}*", 1]],
};
