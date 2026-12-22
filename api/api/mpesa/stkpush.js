import { createClient } from "@supabase/supabase-js";

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  const { userId, phone, kes, tokens } = req.body;
  const formattedPhone = String(phone).replace(/\D/g, "").replace(/^0/, "254");
  const auth = Buffer.from(`${process.env.MPESA_CONSUMER_KEY}:${process.env.MPESA_CONSUMER_SECRET}`).toString("base64");
  const tokenRes = await fetch("https://sandbox.safaricom.co.ke/oauth/v1/generate?grant_type=client_credentials", { headers: { Authorization: `Basic ${auth}` } });
  const { access_token } = await tokenRes.json();

  const timestamp = new Date().toISOString().replace(/[-T:.Z]/g, "").slice(0, 14);
  const password = Buffer.from(`${process.env.MPESA_SHORTCODE}${process.env.MPESA_PASSKEY}${timestamp}`).toString("base64");
  const stkRes = await fetch("https://sandbox.safaricom.co.ke/mpesa/stkpush/v1/processrequest", {
    method: "POST",
    headers: { Authorization: `Bearer ${access_token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ BusinessShortCode: process.env.MPESA_SHORTCODE, Password: password, Timestamp: timestamp, TransactionType: "CustomerPayBillOnline", Amount: kes, PartyA: formattedPhone, PartyB: process.env.MPESA_SHORTCODE, PhoneNumber: formattedPhone, CallBackURL: `${process.env.PUBLIC_APP_URL}/api/mpesa/callback`, AccountReference: "NiaConnect", TransactionDesc: "Nia Tokens" })
  });
  const stkData = await stkRes.json();
  const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
  await sb.from("mpesa_payments").insert({ user_id: userId, phone: formattedPhone, amount_kes: kes, tokens_credited: tokens, checkout_request_id: stkData.CheckoutRequestID || "", status: "pending" });
  return res.status(200).json(stkData);
}
