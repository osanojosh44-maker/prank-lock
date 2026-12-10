
import { randomUUID } from "node:crypto";
import { getStore } from "@netlify/blobs";

const json = (data, status = 200) => new Response(
  JSON.stringify(data),
  { status, headers: { "Content-Type": "application/json" } }
);

export default async (request) => {
  if (request.method !== "POST") {
    return json({ error: "Method not allowed" }, 405);
  }

  try {
    const {
      MPESA_CONSUMER_KEY,
      MPESA_CONSUMER_SECRET,
      MPESA_PASSKEY,
      MPESA_SHORTCODE,
      MPESA_ENV
    } = process.env;

    if (!MPESA_CONSUMER_KEY || !MPESA_CONSUMER_SECRET ||
        !MPESA_PASSKEY || !MPESA_SHORTCODE) {
      return json({ error: "Payment configuration incomplete" }, 500);
    }

    if (MPESA_ENV !== "sandbox") {
      return json({ error: "Live payments are not enabled in this version" }, 400);
    }

    const body = await request.json();
    let phone = String(body.phone || "").replace(/\D/g, "");

    if (phone.startsWith("0")) phone = "254" + phone.slice(1);
    if (phone.startsWith("7") || phone.startsWith("1")) phone = "254" + phone;

    if (!/^254[17]\d{8}$/.test(phone)) {
      return json({ error: "Enter a valid Kenyan M-Pesa number" }, 400);
    }

    const credentials = Buffer.from(
      `${MPESA_CONSUMER_KEY}:${MPESA_CONSUMER_SECRET}`
    ).toString("base64");

    const base = "https://sandbox.safaricom.co.ke";

    const tokenResponse = await fetch(
      `${base}/oauth/v1/generate?grant_type=client_credentials`,
      { headers: { Authorization: `Basic ${credentials}` } }
    );

    const tokenData = await tokenResponse.json();

    if (!tokenResponse.ok || !tokenData.access_token) {
      return json({ error: "Could not authenticate with M-Pesa" }, 502);
    }

    const timestamp = new Date().toLocaleString("en-GB", {
      timeZone: "Africa/Nairobi",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false
    }).replace(/\D/g, "");

    const password = Buffer.from(
      MPESA_SHORTCODE + MPESA_PASSKEY + timestamp
    ).toString("base64");

    const reference = "PRANK" + randomUUID().slice(0, 8).toUpperCase();

    const callbackURL =
      `${new URL(request.url).origin}/.netlify/functions/mpesa-callback`;

    const stkResponse = await fetch(
      `${base}/mpesa/stkpush/v1/processrequest`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${tokenData.access_token}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          BusinessShortCode: MPESA_SHORTCODE,
          Password: password,
          Timestamp: timestamp,
          TransactionType: "CustomerPayBillOnline",
          Amount: 100,
          PartyA: phone,
          PartyB: MPESA_SHORTCODE,
          PhoneNumber: phone,
          CallBackURL: callbackURL,
          AccountReference: reference,
          TransactionDesc: "Optional prank contribution"
        })
      }
    );

    const result = await stkResponse.json();

    if (!stkResponse.ok || !result.CheckoutRequestID) {
      return json({
        error: result.errorMessage || result.ResponseDescription ||
          "STK request failed"
      }, 502);
    }

    const store = getStore("mpesa-payments");

    await store.setJSON(result.CheckoutRequestID, {
      status: "pending",
      reference,
      amount: 100,
      createdAt: new Date().toISOString()
    });

    return json({
      success: true,
      message: "Check your phone for the M-Pesa prompt.",
      checkoutRequestId: result.CheckoutRequestID
    });

  } catch (error) {
    return json({ error: "Payment request could not be completed" }, 500);
  }
};
