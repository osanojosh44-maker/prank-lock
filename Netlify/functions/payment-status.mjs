
import { getStore } from "@netlify/blobs";

export default async (request) => {
  if (request.method !== "GET") {
    return Response.json({ error: "Method not allowed" }, { status: 405 });
  }

  const id = new URL(request.url).searchParams.get("id");

  if (!id || !/^ws_CO_[a-zA-Z0-9_-]+$/.test(id)) {
    return Response.json({ error: "Invalid payment reference" }, { status: 400 });
  }

  const store = getStore("mpesa-payments");
  const payment = await store.get(id, { type: "json" });

  if (!payment) {
    return Response.json({ status: "unknown" });
  }

  return Response.json({
    status: payment.status,
    receipt: payment.receipt || null
  });
};
