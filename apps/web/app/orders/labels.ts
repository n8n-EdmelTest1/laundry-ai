export const statusLabel: Record<string, string> = {
  received: "Received", washing: "Washing", drying: "Drying", folding: "Folding", ready: "Ready",
  claimed: "Picked up / delivered", on_hold: "On hold", rewash: "Rewash", cancelled: "Cancelled",
};

/** Red: not yet with the customer. Green: picked up or delivered. */
export const statusColor = (status: string) =>
  status === "claimed" ? "border-green-500" : status === "cancelled" ? "border-gray-500" : "border-red-500";

export const duration = (hours: number) =>
  hours < 24 ? `${hours} h` : `${Math.floor(hours / 24)} d ${hours % 24} h`;
