import { useEffect, useState } from "react";

const minute = () => Math.floor(Date.now() / 60_000) * 60_000;

/** The current minute in epoch milliseconds, for marks that move with the time. */
export function useNow(): number {
  const [now, setNow] = useState(minute);
  useEffect(() => {
    const check = () => setNow(minute());
    const timer = window.setInterval(check, 5_000);
    window.addEventListener("focus", check);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", check);
    };
  }, []);
  return now;
}
