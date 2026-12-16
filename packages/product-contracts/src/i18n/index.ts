import { enMessages, type Messages } from "./en";
import { nlMessages } from "./nl";

export type Locale = "nl" | "en";

const dictionaries: Record<Locale, Messages> = {
  nl: nlMessages,
  en: enMessages,
};

export function getMessages(locale: Locale = "nl"): Messages {
  return dictionaries[locale] ?? nlMessages;
}

export { enMessages, nlMessages, type Messages };
