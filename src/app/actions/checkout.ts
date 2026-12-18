"use server";

import { createOrder, type CreateOrderResult } from "@/lib/orders";

/** Server entry point for the checkout form: pricing never happens in the browser. */
export async function createOrderAction(input: {
  customerName: string;
  customerPhone: string;
  notes: string;
  lines: unknown;
}): Promise<CreateOrderResult> {
  return createOrder(input);
}
