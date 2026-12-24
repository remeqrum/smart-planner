import { useEffect, useState } from "react";
import { todayDate } from "./time";

/** Today's date that stays right after midnight: the app can run in the tray for days. */
export function useToday(): string {
  const [today, setToday] = useState(() => todayDate());
  useEffect(() => {
    const check = () => setToday(todayDate());
    const timer = window.setInterval(check, 30_000);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("focus", check);
    };
  }, []);
  return today;
}
