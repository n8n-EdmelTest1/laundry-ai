import { createHmac, timingSafeEqual } from "node:crypto";
import { handle, type Reply } from "@/lib/bot";

// Meta calls this once to check that the address is ours.
export async function GET(request: Request) {
  const q = new URL(request.url).searchParams;
  const token = process.env.MESSENGER_VERIFY_TOKEN;
  return token && q.get("hub.verify_token") === token
    ? new Response(q.get("hub.challenge"))
    : new Response("Forbidden", { status: 403 });
}

async function send(to: string, reply: Reply) {
  const url = process.env.MESSENGER_API_URL ?? "https://graph.facebook.com/me/messages";
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${process.env.MESSENGER_PAGE_TOKEN}` },
    body: JSON.stringify({
      recipient: { id: to },
      messaging_type: "RESPONSE",
      message: {
        text: reply.text.slice(0, 2000),
        quick_replies: reply.options?.map(([title, payload]) => ({ content_type: "text", title, payload })),
      },
    }),
  });
  if (!response.ok) console.error("Messenger send failed:", response.status);
}

export async function POST(request: Request) {
  const secret = process.env.MESSENGER_APP_SECRET;
  const shop = process.env.MESSENGER_TENANT_ID;
  if (!secret || !shop) return new Response("Not set up", { status: 404 });

  // Only requests signed by Meta with our app secret are accepted.
  const raw = await request.text();
  const expected = Buffer.from("sha256=" + createHmac("sha256", secret).update(raw).digest("hex"));
  const given = Buffer.from(request.headers.get("x-hub-signature-256") ?? "");
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) {
    return new Response("Bad signature", { status: 401 });
  }

  type Event = {
    sender?: { id: string }; timestamp: number;
    message?: { mid: string; text?: string; is_echo?: boolean; quick_reply?: { payload: string } };
    postback?: { payload: string; mid?: string };
  };
  const body = JSON.parse(raw) as { entry?: { messaging?: Event[] }[] };
  for (const event of (body.entry ?? []).flatMap((e) => e.messaging ?? [])) {
    const input = event.message?.quick_reply?.payload ?? event.postback?.payload ?? event.message?.text;
    if (!event.sender || event.message?.is_echo || !input) continue;
    const mid = event.message?.mid ?? event.postback?.mid ?? `${event.timestamp}`;
    for (const reply of await handle(shop, event.sender.id, mid, input)) await send(event.sender.id, reply);
  }
  return new Response("OK");
}
