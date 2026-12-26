import "server-only";

export const smsReady = () => Boolean(process.env.SEMAPHORE_API_KEY);

/** Each number gets its own text. Semaphore accepts up to 1,000 numbers per request. */
export async function sendSms(numbers: string[], message: string) {
  const url = process.env.SEMAPHORE_URL ?? "https://api.semaphore.co/api/v4/messages";
  for (let i = 0; i < numbers.length; i += 1000) {
    const body = new URLSearchParams({
      apikey: process.env.SEMAPHORE_API_KEY!,
      number: numbers.slice(i, i + 1000).join(","),
      message,
    });
    if (process.env.SEMAPHORE_SENDER) body.set("sendername", process.env.SEMAPHORE_SENDER);
    const response = await fetch(url, { method: "POST", body, signal: AbortSignal.timeout(20000) });
    // Anything other than a list of queued messages is treated as a failure.
    const result: unknown = await response.json().catch(() => null);
    if (!response.ok || !Array.isArray(result) || !(result[0] as { message_id?: unknown })?.message_id) return false;
  }
  return true;
}
