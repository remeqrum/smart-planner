import { describe, expect, it } from "vitest";
import { buildRule } from "../recurrence";
import { parsePhrase, type PhraseContext } from "./parsePhrase";

/** Wednesday, 8 July 2026, 10:00. */
const CTX: PhraseContext = { today: "2026-07-08", now: "10:00" };

/** The result as one line: kind, title, dates, rule, marks. */
function read(text: string, ctx = CTX): string {
  const r = parsePhrase(text, ctx);
  let when = r.date ?? "";
  if (r.time) when += ` ${r.time}-${r.endDate === r.date ? "" : `${r.endDate} `}${r.endTime}`;
  else if (r.endDate) when += `..${r.endDate}`;
  const rule = r.recurrence && r.date ? buildRule(r.recurrence, r.date) : null;
  const marks = [...r.tags.map((t) => `#${t}`), r.project && `@${r.project}`, r.priority && `!${r.priority}`];
  return [r.kind, r.title, when, rule, ...marks].filter(Boolean).join(" | ");
}

const RU: [string, string][] = [
  ["Стоматолог завтра в 15:00", "event | Стоматолог | 2026-07-09 15:00-16:00"],
  ["созвон с Игорем завтра в 15", "event | Созвон с Игорем | 2026-07-09 15:00-16:00"],
  ["оплатить квартиру каждое 5 число #дом !высокий", "task | Оплатить квартиру | 2026-08-05 | FREQ=MONTHLY;BYMONTHDAY=5 | #дом | !3"],
  ["отпуск с 20 по 27 июля", "event | Отпуск | 2026-07-20..2026-07-27"],
  ["купить молоко", "task | Купить молоко"],
  ["купить молоко сегодня", "task | Купить молоко | 2026-07-08"],
  ["Позвонить маме послезавтра", "task | Позвонить маме | 2026-07-10"],
  ["встреча в пятницу в 18:30", "event | Встреча | 2026-07-10 18:30-19:30"],
  ["в следующую пятницу ужин в 19:00", "event | Ужин | 2026-07-17 19:00-20:00"],
  ["стоматолог 15 июля в 9:30", "event | Стоматолог | 2026-07-15 09:30-10:30"],
  ["день рождения Ани 3 марта", "task | День рождения Ани | 2027-03-03"],
  ["сдать отчёт до пятницы", "task | Сдать отчёт | 2026-07-10"],
  ["сдать отчёт до 18:00", "task | Сдать отчёт | 2026-07-08 18:00-19:00"],
  ["тренировка по понедельникам, средам и пятницам в 7 утра", "event | Тренировка | 2026-07-10 07:00-08:00 | FREQ=WEEKLY;BYDAY=MO,WE,FR"],
  ["йога каждый вторник в 19:00", "event | Йога | 2026-07-14 19:00-20:00 | FREQ=WEEKLY;BYDAY=TU"],
  ["принимать витамины каждый день", "task | Принимать витамины | 2026-07-08 | FREQ=DAILY"],
  ["полить цветы каждые 3 дня", "task | Полить цветы | 2026-07-08 | FREQ=DAILY;INTERVAL=3"],
  ["уборка раз в 2 недели по субботам", "task | Уборка | 2026-07-11 | FREQ=WEEKLY;INTERVAL=2;BYDAY=SA"],
  ["планёрка по будням в 9", "event | Планёрка | 2026-07-09 09:00-10:00 | FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR"],
  ["созвон с 14 до 15:30 завтра", "event | Созвон | 2026-07-09 14:00-15:30"],
  ["собеседование 12.07 в 11:00 на 2 часа", "event | Собеседование | 2026-07-12 11:00-13:00"],
  ["через 3 дня забрать посылку", "task | Забрать посылку | 2026-07-11"],
  ["через 2 часа выключить духовку", "event | Выключить духовку | 2026-07-08 12:00-13:00"],
  ["через неделю проверить анализы", "task | Проверить анализы | 2026-07-15"],
  ["позвонить в банк завтра утром", "event | Позвонить в банк | 2026-07-09 09:00-10:00"],
  ["кино в субботу вечером", "event | Кино | 2026-07-11 19:00-20:00"],
  ["встреча завтра в полдень", "event | Встреча | 2026-07-09 12:00-13:00"],
  ["обед в половине второго", "event | Обед | 2026-07-08 13:30-14:30"],
  ["командировка 13-15 июля", "event | Командировка | 2026-07-13..2026-07-15"],
  ["зарплата в последний день месяца", "task | Зарплата | 2026-07-31 | FREQ=MONTHLY;BYMONTHDAY=28,29,30,31;BYSETPOS=-1"],
  ["собрание каждый первый понедельник месяца в 18:00", "event | Собрание | 2026-08-03 18:00-19:00 | FREQ=MONTHLY;BYDAY=1MO"],
  ["отчёт @Работа !1 на следующей неделе", "task | Отчёт | 2026-07-13 | @Работа | !3"],
  ["купить 2 кг яблок #покупки #еда", "task | Купить 2 кг яблок | #покупки | #еда"],
  ["годовщина каждый год 5 сентября", "task | Годовщина | 2026-09-05 | FREQ=YEARLY;BYMONTH=9;BYMONTHDAY=5"],
  ["курс английского по вторникам до 1 сентября в 18:00", "event | Курс английского | 2026-07-14 18:00-19:00 | FREQ=WEEKLY;BYDAY=TU;UNTIL=20260901"],
  ["прочитать главу 5", "task | Прочитать главу 5"],
  ["встреча 20.08.2026 в 15:00", "event | Встреча | 2026-08-20 15:00-16:00"],
];

const EN: [string, string][] = [
  // The examples shown on the last page of the installer (hooks.nsh)
  ["Dentist tomorrow at 3 pm", "event | Dentist | 2026-07-09 15:00-16:00"],
  ["dentist next friday at 9:30", "event | Dentist | 2026-07-17 09:30-10:30"],
  ["call Igor tomorrow at 3pm", "event | Call Igor | 2026-07-09 15:00-16:00"],
  ["pay rent every 5th #home !high", "task | Pay rent | 2026-08-05 | FREQ=MONTHLY;BYMONTHDAY=5 | #home | !3"],
  ["vacation from July 20 to July 27", "event | Vacation | 2026-07-20..2026-07-27"],
  ["buy milk", "task | Buy milk"],
  ["buy milk today", "task | Buy milk | 2026-07-08"],
  ["submit report by friday", "task | Submit report | 2026-07-10"],
  ["meeting on monday at 10", "event | Meeting | 2026-07-13 10:00-11:00"],
  ["meeting on Monday 10am-11:30am", "event | Meeting | 2026-07-13 10:00-11:30"],
  ["lunch with Kate tomorrow at noon", "event | Lunch with Kate | 2026-07-09 12:00-13:00"],
  ["gym every monday, wednesday and friday at 7am", "event | Gym | 2026-07-10 07:00-08:00 | FREQ=WEEKLY;BYDAY=MO,WE,FR"],
  ["standup every weekday at 9:15", "event | Standup | 2026-07-09 09:15-10:15 | FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR"],
  ["take vitamins daily", "task | Take vitamins | 2026-07-08 | FREQ=DAILY"],
  ["water plants every 3 days", "task | Water plants | 2026-07-08 | FREQ=DAILY;INTERVAL=3"],
  ["clean the garage every other saturday", "task | Clean the garage | 2026-07-11 | FREQ=WEEKLY;INTERVAL=2;BYDAY=SA"],
  ["pick up the parcel in 3 days", "task | Pick up the parcel | 2026-07-11"],
  ["turn off the oven in 2 hours", "event | Turn off the oven | 2026-07-08 12:00-13:00"],
  ["check results in a week", "task | Check results | 2026-07-15"],
  ["movie tonight", "event | Movie | 2026-07-08 19:00-20:00"],
  ["dinner on saturday at half past seven pm", "event | Dinner | 2026-07-11 19:30-20:30"],
  ["interview on July 15 at 14:00 for 2 hours", "event | Interview | 2026-07-15 14:00-16:00"],
  ["conference July 20-22", "event | Conference | 2026-07-20..2026-07-22"],
  ["Anna's birthday on March 3rd", "task | Anna's birthday | 2027-03-03"],
  ["team sync the first monday of every month at 4pm", "event | Team sync | 2026-08-03 16:00-17:00 | FREQ=MONTHLY;BYDAY=1MO"],
  ["send invoices last day of the month", "task | Send invoices | 2026-07-31 | FREQ=MONTHLY;BYMONTHDAY=28,29,30,31;BYSETPOS=-1"],
  ["yoga on tuesdays at 6:30pm", "event | Yoga | 2026-07-14 18:30-19:30 | FREQ=WEEKLY;BYDAY=TU"],
  ["plan the sprint next week @Work !1", "task | Plan the sprint | 2026-07-13 | @Work | !3"],
  ["read chapter 5", "task | Read chapter 5"],
  ["do 10 pushups", "task | Do 10 pushups"],
  ["buy 2 kg of apples #shopping #food", "task | Buy 2 kg of apples | #shopping | #food"],
  ["flight on 2026-08-20 at 6:45", "event | Flight | 2026-08-20 06:45-07:45"],
  ["day after tomorrow visit grandma", "task | Visit grandma | 2026-07-10"],
  ["spanish class every tuesday until September 1 at 6pm", "event | Spanish class | 2026-07-14 18:00-19:00 | FREQ=WEEKLY;BYDAY=TU;UNTIL=20260901"],
  ["it may rain, take an umbrella", "task | It may rain, take an umbrella"],
  ["wedding anniversary every year on September 5", "task | Wedding anniversary | 2026-09-05 | FREQ=YEARLY;BYMONTH=9;BYMONTHDAY=5"],
];

const SK: [string, string][] = [
  ["stretnutie v pondelok o 10", "event | Stretnutie | 2026-07-13 10:00-11:00"],
  ["zavolať Igorovi zajtra o 15:00", "event | Zavolať Igorovi | 2026-07-09 15:00-16:00"],
  ["zaplatiť nájom každého 5. dňa v mesiaci #domov !vysoká", "task | Zaplatiť nájom | 2026-08-05 | FREQ=MONTHLY;BYMONTHDAY=5 | #domov | !3"],
  ["dovolenka od 20. do 27. júla", "event | Dovolenka | 2026-07-20..2026-07-27"],
  ["kúpiť mlieko", "task | Kúpiť mlieko"],
  ["kúpiť mlieko dnes", "task | Kúpiť mlieko | 2026-07-08"],
  ["odovzdať správu do piatku", "task | Odovzdať správu | 2026-07-10"],
  ["zubár 15. júla o 9:30", "event | Zubár | 2026-07-15 09:30-10:30"],
  ["obed s Katkou pozajtra na poludnie", "event | Obed s Katkou | 2026-07-10 12:00-13:00"],
  ["joga každý utorok o 19:00", "event | Joga | 2026-07-14 19:00-20:00 | FREQ=WEEKLY;BYDAY=TU"],
  ["tréning každý pondelok, stredu a piatok o 7 ráno", "event | Tréning | 2026-07-10 07:00-08:00 | FREQ=WEEKLY;BYDAY=MO,WE,FR"],
  ["brať vitamíny každý deň", "task | Brať vitamíny | 2026-07-08 | FREQ=DAILY"],
  ["poliať kvety každé 3 dni", "task | Poliať kvety | 2026-07-08 | FREQ=DAILY;INTERVAL=3"],
  ["upratovanie každý druhý týždeň", "task | Upratovanie | 2026-07-08 | FREQ=WEEKLY;INTERVAL=2;BYDAY=WE"],
  ["vyzdvihnúť balík o 3 dni", "task | Vyzdvihnúť balík | 2026-07-11"],
  ["vypnúť rúru o 2 hodiny", "event | Vypnúť rúru | 2026-07-08 12:00-13:00"],
  ["skontrolovať výsledky o týždeň", "task | Skontrolovať výsledky | 2026-07-15"],
  ["kino v sobotu večer", "event | Kino | 2026-07-11 19:00-20:00"],
  ["budúci piatok večera o 19:00", "event | Večera | 2026-07-17 19:00-20:00"],
  ["porada od 14:00 do 15:30 zajtra", "event | Porada | 2026-07-09 14:00-15:30"],
  ["pohovor 12.7. o 11:00 na 2 hodiny", "event | Pohovor | 2026-07-12 11:00-13:00"],
  ["služobná cesta 13.-15. júla", "event | Služobná cesta | 2026-07-13..2026-07-15"],
  ["narodeniny Anny 3. marca", "task | Narodeniny Anny | 2027-03-03"],
  ["porada v pracovné dni o 9:00", "event | Porada | 2026-07-09 09:00-10:00 | FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR"],
  ["obed o pol druhej", "event | Obed | 2026-07-08 13:30-14:30"],
  ["schôdza každý prvý pondelok v mesiaci o 18:00", "event | Schôdza | 2026-08-03 18:00-19:00 | FREQ=MONTHLY;BYDAY=1MO"],
  ["poslať faktúry posledný deň v mesiaci", "task | Poslať faktúry | 2026-07-31 | FREQ=MONTHLY;BYMONTHDAY=28,29,30,31;BYSETPOS=-1"],
  ["naplánovať šprint budúci týždeň @Práca !1", "task | Naplánovať šprint | 2026-07-13 | @Práca | !3"],
  ["prečítať kapitolu 5", "task | Prečítať kapitolu 5"],
  ["kúpiť 2 kg jabĺk #nákupy #jedlo", "task | Kúpiť 2 kg jabĺk | #nákupy | #jedlo"],
  ["kurz angličtiny každý utorok do 1. septembra o 18:00", "event | Kurz angličtiny | 2026-07-14 18:00-19:00 | FREQ=WEEKLY;BYDAY=TU;UNTIL=20260901"],
  ["výročie každý rok 5. septembra", "task | Výročie | 2026-09-05 | FREQ=YEARLY;BYMONTH=9;BYMONTHDAY=5"],
  ["zavolať do banky vo štvrtok", "task | Zavolať do banky | 2026-07-09"],
  ["vlak 20.8.2026 o 6:45", "event | Vlak | 2026-08-20 06:45-07:45"],
];

describe("less usual phrases", () => {
  it.each([
    ["отпуск на 2 недели с 3 августа", "event | Отпуск | 2026-08-03..2026-08-16"],
    ["отпуск на неделю с 3 августа", "event | Отпуск | 2026-08-03..2026-08-09"],
    ["план на неделю", "task | План на неделю"],
    ["отпуск с понедельника по пятницу", "event | Отпуск | 2026-07-13..2026-07-17"],
    ["поездка 30 июля - 2 августа", "event | Поездка | 2026-07-30..2026-08-02"],
    ["каждые полгода стоматолог", "task | Стоматолог | 2026-07-08 | FREQ=MONTHLY;INTERVAL=6;BYMONTHDAY=8"],
    ["кредит 5 каждого месяца", "task | Кредит | 2026-08-05 | FREQ=MONTHLY;BYMONTHDAY=5"],
    ["футбол каждую среду в 20:00 10 раз", "event | Футбол | 2026-07-08 20:00-21:00 | FREQ=WEEKLY;BYDAY=WE;COUNT=10"],
    ["ужин завтра вечером в 8", "event | Ужин | 2026-07-09 20:00-21:00"],
    ["поезд завтра ночью в 2", "event | Поезд | 2026-07-09 02:00-03:00"],
    ["через неделю в понедельник встреча", "task | Встреча | 2026-07-13"],
    ["работа с 22 до 6", "event | Работа | 2026-07-08 22:00-2026-07-09 06:00"],
    ["в 12.10 позвонить", "event | Позвонить | 2026-07-08 12:10-13:10"],
    ["запись к врачу на 12.07", "task | Запись к врачу | 2026-07-12"],
    ["купить iPhone 15 завтра", "task | Купить iPhone 15 | 2026-07-09"],
    ["iPhone отдать в ремонт", "task | iPhone отдать в ремонт"],
    ["позвонить Марте", "task | Позвонить Марте"],
    ["оплатить 1500 руб до 10.07", "task | Оплатить 1500 руб | 2026-07-10"],
    ["купить 1.5 л воды", "task | Купить 1.5 л воды"],
    ["movie at 8 tonight", "event | Movie | 2026-07-08 20:00-21:00"],
    ["dentist 7/15 at 2:30pm", "event | Dentist | 2026-07-15 14:30-15:30"],
    ["every 2 weeks on monday 1:1 with Ann at 11", "event | 1:1 with Ann | 2026-07-13 11:00-12:00 | FREQ=WEEKLY;INTERVAL=2;BYDAY=MO"],
    ["15th of every month pay loan", "task | Pay loan | 2026-07-15 | FREQ=MONTHLY;BYMONTHDAY=15"],
    ["order #42 pizza", "task | Order #42 pizza"],
    ["email john@example.com tomorrow", "task | Email john@example.com | 2026-07-09"],
    ["5 days ago", "task | 5 days ago"],
    ["second hand shop", "task | Second hand shop"],
    ["každý mesiac 15. zaplatiť hypotéku", "task | Zaplatiť hypotéku | 2026-07-15 | FREQ=MONTHLY;BYMONTHDAY=15"],
    ["kupit chlieb zajtra", "task | Kupit chlieb | 2026-07-09"],
    ["porada o 14.30", "event | Porada | 2026-07-08 14:30-15:30"],
    ["29 февраля праздник", "task | Праздник | 2028-02-29"],
    ["31 февраля праздник", "task | 31 февраля праздник"],
    ["завтра", "task | 2026-07-09"],
    ["купить торт 🎂", "task | Купить торт 🎂"],
    ["🎂 купить торт завтра", "task | 🎂 купить торт | 2026-07-09"],
    ["gym every monday for 4 weeks", "task | Gym | 2026-07-13 | FREQ=WEEKLY;BYDAY=MO;UNTIL=20260809"],
    ["пить таблетки каждый день на 2 недели", "task | Пить таблетки | 2026-07-08 | FREQ=DAILY;UNTIL=20260721"],
    ["йога каждый вторник в 19:00 на 2 часа", "event | Йога | 2026-07-14 19:00-21:00 | FREQ=WEEKLY;BYDAY=TU"],
    ["поезд в 11 ночи", "event | Поезд | 2026-07-08 23:00-2026-07-09 00:00"],
    ["поезд в 2 ночи", "event | Поезд | 2026-07-09 02:00-03:00"],
    ["работа с 10 до 2 ночи", "event | Работа | 2026-07-08 22:00-2026-07-09 02:00"],
    ["flight at 2 at night", "event | Flight | 2026-07-09 02:00-03:00"],
    ["flight at 11 at night", "event | Flight | 2026-07-08 23:00-2026-07-09 00:00"],
    ["party tomorrow at 12 at night", "event | Party | 2026-07-09 00:00-01:00"],
    ["vlak o 11 v noci", "event | Vlak | 2026-07-08 23:00-2026-07-09 00:00"],
    ["забронировать стол на 5 человек", "task | Забронировать стол на 5 человек"],
    ["забронировать стол на 5 человек завтра в 19", "event | Забронировать стол на 5 человек | 2026-07-09 19:00-20:00"],
    ["записаться на 15 к врачу", "event | Записаться к врачу | 2026-07-08 15:00-16:00"],
    ["look at 3 options", "task | Look at 3 options"],
    ["set up 24/7 support", "task | Set up 24/7 support"],
    ["do 10 pushups so I stay fit", "task | Do 10 pushups so I stay fit"],
    ["do 10 pushups at mom's", "task | Do 10 pushups at mom's"],
    ["", "task"],
  ])("%s", (text, expected) => expect(read(text)).toBe(expected));

  it("reads 5/7 the way the user writes dates", () => {
    expect(read("party 5/8", CTX)).toBe("task | Party | 2026-08-05");
    expect(read("party 5/8", { ...CTX, monthFirst: true })).toBe("task | Party | 2027-05-08");
  });

  it("finds existing projects and tags with spaces in any case", () => {
    const ctx = { ...CTX, projects: ["Дом", "Дом и сад"], tags: ["Важное дело"] };
    expect(read("полить розы @дом и сад #важное дело", ctx)).toBe("task | Полить розы | #Важное дело | @Дом и сад");
    expect(read("полить розы @домик", ctx)).toBe("task | Полить розы | @домик");
  });
});

describe.each([
  ["Russian", RU],
  ["English", EN],
  ["Slovak", SK],
])("%s phrases", (_, phrases) => {
  it("has at least 30 of them", () => expect(phrases.length).toBeGreaterThanOrEqual(30));
  it.each(phrases)("%s", (text, expected) => expect(read(text)).toBe(expected));
});
