"use server";

import { refresh } from "next/cache";
import { asUser } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { sendSms, smsReady } from "@/lib/sms";

export async function textAll(_previous: string, form: FormData): Promise<string> {
  const { user, tenantId } = await requireSession();
  const branch = String(form.get("branch") ?? "");
  const message = String(form.get("message") ?? "").trim();
  if (!tenantId) return "You are not allowed to send.";
  if (!smsReady()) return "SMS sending is not set up yet.";
  if (!message || message.length > 160) return "Write a message of up to 160 characters.";
  if (message.includes("[")) return "Replace the part in [brackets] with your promo.";
  if (form.get("confirm") !== "yes") return "Tick the box to confirm.";

  // The numbers come from the database, never from the browser.
  const job = await asUser(user.id, tenantId, async (db) => {
    if (!(await db.query("select app.can_promote($1) as ok", [branch])).rows[0].ok) return null;
    const numbers: string[] = (await db.query(
      `select distinct mobile from customers
       where branch_id = $1 and mobile is not null and not no_promo and (promo_ok or not $2)`,
      [branch, form.get("audience") === "agreed"])).rows.map((r) => r.mobile.replace("+63", "0"));
    // Stops an accidental double send.
    const same = await db.query(
      `select 1 from sms_campaigns where branch_id = $1 and message = $2 and status <> 'failed'
       and created_at > now() - interval '10 minutes'`, [branch, message]);
    if (same.rowCount) return "repeat" as const;
    if (numbers.length === 0) return "empty" as const;
    const id = (await db.query(
      `insert into sms_campaigns (tenant_id, branch_id, message, recipients, sent_by)
       values ($1, $2, $3, $4, $5) returning id`,
      [tenantId, branch, message, numbers.length, user.id])).rows[0].id as string;
    return { id, numbers };
  });
  if (job === null) return "You are not allowed to send.";
  if (job === "repeat") return "This message was already sent in the last 10 minutes.";
  if (job === "empty") return "There is nobody to send to.";

  const ok = await sendSms(job.numbers, message).catch(() => false);
  await asUser(user.id, tenantId, (db) => db.query("update sms_campaigns set status = $2 where id = $1",
    [job.id, ok ? "accepted" : "failed"]));
  refresh();
  return ok ? `The SMS service accepted ${job.numbers.length} texts.`
    : "Sending failed. Check your Semaphore account before trying again, as some texts may have gone out.";
}
