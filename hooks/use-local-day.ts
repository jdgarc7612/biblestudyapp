import { useEffect, useState } from "react";
import { AppState } from "react-native";

import { localDateString, localDayCheckDelay } from "../lib/date";

/** Roll over with the device's calendar, whether Home is left open or resumed later. */
// A static web export cannot know the device’s date or time zone.
export function useLocalDay(): string | null {
  const [day, setDay] = useState<string | null>(null);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const refresh = () => {
      clearTimeout(timer);
      const now = new Date();
      setDay(localDateString(now));
      timer = setTimeout(refresh, localDayCheckDelay(now));
    };
    refresh();
    const sub = AppState.addEventListener("change", (status) => {
      if (status === "active") refresh();
      else clearTimeout(timer);
    });
    return () => {
      clearTimeout(timer);
      sub.remove();
    };
  }, []);
  return day;
}
