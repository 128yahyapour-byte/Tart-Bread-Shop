import { createHash, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { getCustomerSession } from "@/lib/auth/session";

type ProtectedOrder = {
  order_number: string;
  customer_id: string | null;
  tracking_token_hash: string | null;
};

export async function canAccessOrder(order: ProtectedOrder): Promise<boolean> {
  const session = await getCustomerSession();
  if (session && order.customer_id && session.customer.id === order.customer_id) return true;

  const token = cookies().get(`tart_order_${order.order_number}`)?.value;
  if (!token || !order.tracking_token_hash) return false;
  const tokenHash = createHash("sha256").update(token).digest();
  const expectedHash = Buffer.from(order.tracking_token_hash, "hex");
  return tokenHash.length === expectedHash.length && timingSafeEqual(tokenHash, expectedHash);
}
