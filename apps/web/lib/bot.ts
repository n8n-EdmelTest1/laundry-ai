import "server-only";
import { Pool } from "pg";
import { normalizeMobile } from "./mobile";
import { statusLabel } from "@/app/orders/labels";

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
type State = {
  step?: string; branch?: string; branchName?: string; name?: string; mobile?: string;
  address?: string; kg?: string; day?: string; wanted?: string; ticket?: string; human?: number;
};
export type Reply = { text: string; options?: [title: string, payload: string][] };

const MENU: [string, string][] = [["Prices", "prices"], ["Book pickup", "book"],
  ["Track my order", "track"], ["Talk to staff", "staff"], ["Change branch", "start"]];
const TIMES = ["9 AM", "11 AM", "1 PM", "3 PM", "5 PM"];
const day = (ahead: number) => new Date(Date.now() + ahead * 86400000)
  .toLocaleDateString("en-PH", { timeZone: "Asia/Manila", weekday: "short", month: "short", day: "numeric" });

/** One incoming message in, the bot's replies out. Every inquiry starts with the branch. */
export async function handle(shop: string, who: string, mid: string, input: string): Promise<Reply[]> {
  const db = await pool.connect();
  try {
    await db.query("begin");
    await db.query("set local role app_bot");
    const saved = (await db.query("select app.bot_begin($1, $2, $3) as s", [shop, who, mid])).rows[0].s as State | null;
    if (!saved) { await db.query("commit"); return []; }
    const branches = (await db.query("select * from app.bot_branches($1)", [shop])).rows;
    let s: State = saved;
    const out: Reply[] = [];
    const say = (text: string, options?: [string, string][]) => out.push({ text, options });
    const askBranch = () => {
      s = {};
      say("Hi! Which branch is this about?", branches.map((b) =>
        [b.name.replace(/^CleanWave /, "").slice(0, 20), `branch:${b.id}`]));
    };
    const menu = (text: string) => { s = { branch: s.branch, branchName: s.branchName }; say(text, MENU); };
    // After an inquiry is finished, the next one asks for the branch again.
    const done = (text: string) => { s = {}; say(text, [["New inquiry", "start"]]); };
    const next = (step: string, text: string, options?: [string, string][]) => { s.step = step; say(text, options); };
    const text = input.trim().slice(0, 300);
    const picked = branches.find((b) => text === `branch:${b.id}`);

    if (s.human && s.human > Date.now() && !["menu", "start"].includes(text.toLowerCase())) {
      // A person is handling this conversation, so the bot stays quiet.
    } else if (picked) {
      s = { branch: picked.id, branchName: picked.name };
      menu(`You chose ${picked.name}. How can we help?`);
    } else if (!branches.some((b) => b.id === s.branch) || ["start", "menu", "hi", "hello"].includes(text.toLowerCase())) {
      askBranch();
    } else if (text === "prices") {
      const { rows } = await db.query("select * from app.bot_prices($1, $2)", [shop, s.branch]);
      menu(rows.length ? `${s.branchName}\n` + rows.map((r) => `${r.name}: ₱${r.price}`).join("\n")
        : "Prices are not posted yet. Please talk to our staff.");
    } else if (text === "staff") {
      s.human = Date.now() + 24 * 3600000;
      const phone = branches.find((b) => b.id === s.branch)?.phone;
      say(`A staff member of ${s.branchName} will reply here.${phone ? ` You can also call ${phone}.` : ""} Type MENU to return to the bot.`);
    } else if (text === "book") {
      next("name", "We keep your name, number and address to arrange the pickup. What is your name?");
    } else if (text === "track") {
      next("ticket", "What is your ticket number? Example: CW1-00001");
    } else if (s.step === "name") {
      s.name = text; next("mobile", "Your cell number? Example: 09171234567");
    } else if (s.step === "mobile" || s.step === "trackMobile") {
      const mobile = normalizeMobile(text);
      if (!mobile) say("Please type an 11-digit number starting with 09.");
      else if (s.step === "mobile") { s.mobile = mobile; next("address", "What is the pickup address?"); }
      else {
        const status = (await db.query("select app.bot_track($1, $2, $3, $4) as status",
          [shop, s.branch, s.ticket, mobile])).rows[0].status;
        done(status ? `Ticket ${s.ticket}: ${statusLabel[status]}.` : "No order matches that ticket and number at this branch.");
      }
    } else if (s.step === "ticket") {
      s.ticket = text.toUpperCase(); next("trackMobile", "And the cell number on the order?");
    } else if (s.step === "address") {
      s.address = text; next("kg", "About how many kilos? Type a number.");
    } else if (s.step === "kg") {
      if (!/^\d{1,3}(\.\d)?$/.test(text) || Number(text) <= 0) say("Please type a number, such as 6.");
      else { s.kg = text; next("day", "Which day?", [0, 1, 2, 3, 4, 5, 6].map((n) => [day(n), `day:${day(n)}`])); }
    } else if (s.step === "day" && text.startsWith("day:")) {
      s.day = text.slice(4); next("time", "What time?", TIMES.map((t) => [t, `time:${t}`]));
    } else if (s.step === "time" && text.startsWith("time:")) {
      s.wanted = `${s.day}, ${text.slice(5)}`;
      next("confirm", `Please check:\n${s.branchName}\n${s.name}, ${s.mobile}\n${s.address}\nAbout ${s.kg} kg\n${s.wanted}`,
        [["Confirm", "yes"], ["Cancel", "start"]]);
    } else if (s.step === "confirm" && text === "yes") {
      const ok = (await db.query("select app.bot_book($1, $2, $3, $4, $5, $6, $7) as ok",
        [shop, s.branch, s.name, s.mobile, s.address, s.kg, s.wanted])).rows[0].ok;
      done(ok ? "Request received. Our staff will confirm your pickup and fee."
        : "You already have requests waiting. Please wait for our staff to reply.");
    } else {
      menu("Please choose one of the buttons.");
    }

    await db.query("select app.bot_save($1, $2, $3)", [shop, who, JSON.stringify(s)]);
    await db.query("commit");
    return out;
  } catch (error) {
    await db.query("rollback");
    throw error;
  } finally {
    db.release();
  }
}
