import { createClient } from "@supabase/supabase-js";

export default async function handler(req, res) {
  const cb = req.body?.Body?.stkCallback;
  if (!cb) return res.status(400).json({ error: "Invalid callback" });
  const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
  const { data: pay } = await sb.from("mpesa_payments").select("*").eq("checkout_request_id", cb.CheckoutRequestID).single();
  if (!pay || pay.status === "completed") return res.status(200).json({ ResultCode: 0, ResultDesc: "OK" });

  if (cb.ResultCode === 0) {
    const receipt = cb.CallbackMetadata?.Item?.find(i => i.Name === "MpesaReceiptNumber")?.Value || "MPESA";
    await sb.from("mpesa_payments").update({ status: "completed", mpesa_receipt: receipt }).eq("id", pay.id);
    const { data: prof } = await sb.from("profiles").select("paid_tokens").eq("id", pay.user_id).single();
    await sb.from("profiles").update({ paid_tokens: (prof?.paid_tokens || 0) + pay.tokens_credited }).eq("id", pay.user_id);
    await sb.from("token_transactions").insert({ user_id: pay.user_id, token_type: "paid", amount: pay.tokens_credited, reason: `M-Pesa Top-Up (${receipt})` });
  } else {
    await sb.from("mpesa_payments").update({ status: "failed" }).eq("id", pay.id);
  }
  return res.status(200).json({ ResultCode: 0, ResultDesc: "Accepted" });
}
