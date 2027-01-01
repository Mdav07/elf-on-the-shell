import type { ActionPayload } from "./types.ts";

type Message = Extract<ActionPayload, { kind: "message.template" | "message.freeform" }>;

/** The exact email. The card shows this and the elf sends this, so nobody approves words they haven't read. */
export function emailText(message: Message): { subject: string; body: string } {
  if (message.kind === "message.freeform") return { subject: message.subject ?? "Your potluck signup", body: message.text };
  const { name = "there", dish = "a dish", swap = "something else" } = message.params;
  return {
    subject: "A small potluck swap idea",
    body: [
      `Hi ${name},`,
      `Thank you for signing up to bring ${dish}. Could you bring ${swap} instead? If you'd rather keep your dish, that's fine too.`,
      "A small, helpful elf",
    ].join("\n\n"),
  };
}
