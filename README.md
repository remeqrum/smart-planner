# Smart Planner

English | [Русский](README.ru.md)

A planner for Windows that keeps the calendar, tasks, habits, workouts and food in one window. It works without the internet and without an account: everything you enter stays in a file on your computer.

**[Download the latest version](https://github.com/remeqrum/smart-planner/releases/latest)** (Windows 10 and 11, about 4 MB)

![The Today page: a calendar leaf with the date, the schedule, tasks and habits](docs/en/today.png)

## Today

The page you see first. On the left is a leaf of a tear-off calendar, next to it the schedule with a red line at the current time, the tasks of the day and the habits. Whatever you missed yesterday is on top, in red. Food and water can be added right here.

## Quick entry

Press `Ctrl+E` and write the way you would say it: "dentist tomorrow at 3 pm", "water plants every 3 days", "pay rent every 5th #home !high". The planner works out the date, the time, the repeat and the tag, and shows what it understood before saving. It reads English, Russian and Slovak.

![Quick entry: the phrase "Dentist tomorrow at 3 pm" turned into an event](docs/en/quick.png)

## Calendar

Day, week, month and year. Events can be dragged and stretched, repeated by almost any rule, and changed for one day only or for all the following ones.

In the week view your tasks are on the right. Drag one onto a free hour and it gets time of its own in the schedule.

![The week: events, time for tasks and the task list](docs/en/calendar.png)

Days can have a label, such as a vacation or a deadline. It colors the whole day, so you notice it in the month and in the year too.

![The month with a deadline and a vacation](docs/en/month.png)

## Tasks

A list or a board with your own columns. A task can have a project, tags, a priority, a due date, a checklist, a formatted description and attached files. When a repeating task is done, the next one appears by itself.

![The task board with three columns](docs/en/tasks.png)

## Habits

Every day, on certain weekdays or a few times a week. Cross off the day and watch the streak grow. The map on the right shows half a year at once, including the weeks you would rather forget.

![Habits with streaks and a map of the last months](docs/en/habits.png)

## Health

### Workouts

144 exercises and 10 ready-made programs for the gym, for home and for running. Put a program into the calendar, change it to suit you, and log the sets after the workout. The planner reminds you what you lifted last time and shows how the weights, the volume and the time change.

![Workout progress by week](docs/en/workouts.png)

### Nutrition

A diary of food and water with 702 foods, plus your own foods and recipes. The calorie target is calculated from your measurements and goal, and workouts are added to the balance of the day. After two weeks of entries the planner compares the food with your weight and suggests a more accurate target. You decide whether to accept it.

![The food diary and the balance of the day](docs/en/food.png)

### Body

Weight, height and measurements with a chart for each, and progress photos.

![Body measurements and the weight chart](docs/en/body.png)

The programs and targets are general examples and calculations, not medical advice.

## Statistics

How many tasks were done and how many on time, where the hours went, how the habits are doing. For a week, a month, a quarter or a year. Every chart can be opened as a table.

![Statistics for a month](docs/en/stats.png)

## Settings

Four styles, eight color palettes, light and dark mode. The interface is in English and Russian. Reminders work while the planner is hidden next to the clock, and it can start together with Windows.

![The same day in four styles](docs/en/themes.png)

## Installation

1. Open the [latest release](https://github.com/remeqrum/smart-planner/releases/latest) and download the file that ends with `setup.exe`.
2. Run it. Administrator rights are not needed.
3. Windows may say "Windows protected your PC", because the installer has no paid signature. Click "More info", then "Run anyway".

To update, run a newer installer over the old version. Your data stays.

## Your data

The planner never goes online by itself. The database is in `%APPDATA%\dev.smartplanner.desktop`, attached files and photos are next to it.

Once a day a copy is saved to `Documents\Smart Planner`. The last 7 copies are kept, and one for each of the last 6 months. The folder can be changed and the copies can be turned off in Settings. To move to another computer, save a copy there and restore it on the new one. The copies are not encrypted, so keep them where you would keep a diary.

Events can be exported to `.ics` for Google Calendar and Outlook, the rest to `.csv` for Excel.

## Keyboard

| Keys | Action |
|---|---|
| `Ctrl+E` | quick entry |
| `Ctrl+K` | search |
| `Ctrl+N` | new item |
| `Ctrl+1` ... `Ctrl+7` | go to a section |
| `D`, `W`, `M`, `Y` | day, week, month, year in the calendar |
| `T` and the arrows | today, back and forward in the calendar |

## Building from source

Made with Tauri 2, React, TypeScript and SQLite. You need Node.js, Rust and Microsoft C++ Build Tools ("Desktop development with C++").

```powershell
npm install
npm run tauri dev
```

The first start takes 5-10 minutes while the Rust part compiles.

| Command | What it does |
|---|---|
| `npm test` | runs the tests |
| `npm run dev` | the interface only, at http://localhost:1420, with data in memory |
| `npm run tauri build` | makes the installer in `src-tauri/target/release/bundle/nsis/` |

The interface is in `src/`, the window, the tray and the backups are in `src-tauri/`, the food table is built in `dev/foods/`.

## Credits

Nutrition values come from [USDA FoodData Central](https://fdc.nal.usda.gov/), which is in the public domain. A few dozen dishes have typical values and are marked in the app.
