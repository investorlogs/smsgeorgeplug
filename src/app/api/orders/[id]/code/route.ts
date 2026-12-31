import { NextResponse } from "next/server";

import { syncPendingOrder, type OrderState } from "@/lib/orders";
import { prisma } from "@/lib/prisma";
import { getCurrentSession } from "@/lib/session";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const order = await prisma.numberOrder.findUnique({ where: { id } });

  if (!order) {
    return NextResponse.json({ error: "Order not found" }, { status: 404 });
  }

  if (order.userId !== session.sub) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  let state: OrderState = order;
  try {
    state = await syncPendingOrder(order);
  } catch (error) {
    // Still pending: the next poll checks again.
    console.error("Vendor code polling failed", error);
  }

  return NextResponse.json({ status: state.status, code: state.code, phoneNumber: order.phoneNumber });
}
