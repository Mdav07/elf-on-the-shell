import type { MailClient } from "./types.ts";

/**
 * Refuses anyone not on the list. Addresses come from sheets and events that other people write,
 * so this check must not depend on what a chore or the model decided. An empty list blocks all mail.
 */
export function guardMail(mail: MailClient, allowed: readonly string[]): MailClient {
  const list = new Set(allowed.map((a) => a.trim().toLowerCase()).filter(Boolean));
  return {
    async send(message) {
      // Exact match only: "a@x.com, b@y.com" or "Name <a@x.com>" never matches.
      if (!list.has(message.to.trim().toLowerCase())) throw new Error("The elf may not email that address");
      if (/[\r\n]/.test(message.to + message.subject)) throw new Error("Line breaks are not allowed in an email header");
      return mail.send({ ...message, to: message.to.trim() });
    },
  };
}
