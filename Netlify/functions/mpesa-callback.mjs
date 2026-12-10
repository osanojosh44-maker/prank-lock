
import { getStore } from "@netlify/blobs";

export default async (request) => {
  if (request.method !== "POST") {
    return new Response("Method not allowed", { status: 405 });
  }

  try {
    const data = await request.json();
    const result = data?.Body?.stkCallback;

    if (!result?.CheckoutRequestID) {
      return Response.json({ ResultCode: 0, ResultDesc: "Received" });
    }

    const store = getStore("mpesa-payments");
    const previous = await store.get(result.CheckoutRequestID, {
      type: "json"
    }) || {};

    const successful = Number(result.ResultCode) === 0;

    const items = result.CallbackMetadata?.Item || [];
    const metadata = {};

    for (const item of items) {
      metadata[item.Name] = item.Value;
    }

    await store.setJSON(result.CheckoutRequestID, {
      ...previous,
      status: successful ? "paid" : "failed",
      resultCode: result.ResultCode,
      resultDescription: result.ResultDesc,
      receipt: metadata.MpesaReceiptNumber || null,
      amount: metadata.Amount ?? previous.amount,
      phone: metadata.PhoneNumber || null,
      completedAt: new Date().toISOString()
    });

    return Response.json({
      ResultCode: 0,
      ResultDesc: "Accepted"
    });

  } catch (error) {
    return Response.json({
      ResultCode: 0,
      ResultDesc: "Received"
    });
  }
};
