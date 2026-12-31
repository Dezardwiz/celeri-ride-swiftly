import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const mpToken = Deno.env.get("MERCADOPAGO_ACCESS_TOKEN");
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    if (!mpToken) {
      return new Response(JSON.stringify({ error: "Missing MERCADOPAGO_ACCESS_TOKEN" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const url = new URL(req.url);
    let paymentId = url.searchParams.get("data.id") ?? url.searchParams.get("id");

    if (!paymentId && req.method === "POST") {
      try {
        const body = await req.json();
        paymentId = body?.data?.id ? String(body.data.id) : body?.id ? String(body.id) : null;
      } catch {
        // ignore empty body
      }
    }

    if (!paymentId) {
      return new Response(JSON.stringify({ ok: true, ignored: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Always verify payment status directly with Mercado Pago API (never trust raw webhook payload)
    const mpRes = await fetch(`https://api.mercadopago.com/v1/payments/${encodeURIComponent(paymentId)}`, {
      headers: { Authorization: `Bearer ${mpToken}` },
    });

    if (!mpRes.ok) {
      console.error("Failed to verify MP payment:", paymentId, mpRes.status);
      return new Response(JSON.stringify({ ok: false }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const mpPayment = await mpRes.json();
    const supabase = createClient(supabaseUrl, serviceRoleKey);

    if (mpPayment.status === "approved") {
      const { data, error } = await supabase.rpc("confirm_pix_charge", {
        _provider_payment_id: String(paymentId),
      });
      if (error) console.error("confirm_pix_charge error:", error);
      return new Response(JSON.stringify({ ok: true, confirmed: data }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (mpPayment.status === "cancelled" || mpPayment.status === "rejected") {
      await supabase
        .from("pix_charges")
        .update({ status: "canceled" })
        .eq("provider_payment_id", String(paymentId))
        .eq("status", "pending");
    }

    return new Response(JSON.stringify({ ok: true, status: mpPayment.status }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("pix-webhook error:", e);
    return new Response(JSON.stringify({ error: (e as Error).message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
