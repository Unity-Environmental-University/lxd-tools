import { Temporal } from "temporal-polyfill";

export function oldDateToPlainDate(date: Date) {
  const data = {
    day: date.getDate(),
    month: date.getMonth() + 1,
    year: date.getFullYear(),
  };
  return Temporal.PlainDate.from(data);
}
