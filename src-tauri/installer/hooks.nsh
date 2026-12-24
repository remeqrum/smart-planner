; Texts of the first and the last page of the installer.
; This file is included before the languages are loaded, so they are given by number: 1033 English, 1049 Russian.
; Keep the byte order mark, without it NSIS does not read the file as UTF-8.

!define MUI_WELCOMEPAGE_TITLE "$(welcomeTitle)"
!define MUI_WELCOMEPAGE_TEXT "$(welcomeText)"
!define MUI_FINISHPAGE_TITLE "$(finishTitle)"
!define MUI_FINISHPAGE_TEXT "$(finishText)"

LangString welcomeTitle 1033 "Install Smart Planner"
LangString welcomeText 1033 "Calendar, tasks, habits and health in one app. It works offline and keeps your data only on this computer.$\r$\n$\r$\nIf you already have an older version, it will be updated and your records will stay. Close the app before you continue.$\r$\n$\r$\nClick Next to continue."
LangString finishTitle 1033 "Smart Planner is installed"
LangString finishText 1033 "Everything is ready.$\r$\n$\r$\nTo add something quickly, press Ctrl+E in the app and type, for example, “Dentist tomorrow at 3 pm”."

LangString welcomeTitle 1049 "Установка Smart Planner"
LangString welcomeText 1049 "Календарь, задачи, привычки и здоровье в одной программе. Она работает без интернета, а данные хранятся только на этом компьютере.$\r$\n$\r$\nЕсли у вас стоит прежняя версия, она обновится, записи останутся на месте. Перед установкой закройте программу.$\r$\n$\r$\nНажмите «Далее», чтобы продолжить."
LangString finishTitle 1049 "Smart Planner установлен"
LangString finishText 1049 "Всё готово, можно планировать.$\r$\n$\r$\nБыстро добавить дело можно клавишами Ctrl+E: напишите, например, «Стоматолог завтра в 15:00»."
