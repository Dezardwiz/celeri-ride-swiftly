import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Não autenticado" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY") ?? "";
    const mpToken = Deno.env.get("MERCADOPAGO_ACCESS_TOKEN");

    if (!mpToken) {
      return new Response(
        JSON.stringify({
          error: "PIX automático ainda não configurado. Adicione MERCADOPAGO_ACCESS_TOKEN nos Secrets do Supabase.",
        }),
        { status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const token = authHeader.replace("Bearer ", "");
    const { data: userRes, error: authErr } = await createClient(
      supabaseUrl,
      anonKey || serviceRoleKey
    ).auth.getUser(token);

    if (authErr || !userRes?.user) {
      return new Response(JSON.stringify({ error: "Sessão inválida" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const user = userRes.user;
    const body = await req.json();
    const amount = Number(body.amount);
    const purpose: "wallet_topup" | "ride_payment" =
      body.purpose === "ride_payment" ? "ride_payment" : "wallet_topup";
    const rideId: string | null = body.ride_id ?? null;

    if (!Number.isFinite(amount) || amount < 1 || amount > 5000) {
      return new Response(JSON.stringify({ error: "Valor inválido (mínimo R$ 1,00 e máximo R$ 5.000,00)" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
    const webhookUrl = `${supabaseUrl}/functions/v1/pix-webhook`;
    const idempotencyKey = crypto.randomUUID();

    const mpRes = await fetch("https://api.mercadopago.com/v1/payments", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${mpToken}`,
        "Content-Type": "application/json",
        "X-Idempotency-Key": idempotencyKey,
      },
      body: JSON.stringify({
        transaction_amount: Number(amount.toFixed(2)),
        description:
          purpose === "ride_payment"
            ? `Corrida CELERI${rideId ? ` #${rideId.slice(0, 8)}` : ""}`
            : "Recarga Carteira CELERI",
        payment_method_id: "pix",
        date_of_expiration: expiresAt,
        notification_url: webhookUrl,
        payer: {
          email: user.email ?? `user-${user.id.slice(0, 8)}@celeri.app`,
        },
        metadata: {
          user_id: user.id,
          purpose,
          ride_id: rideId,
        },
      }),
    });

    const mpData = await mpRes.json();
    if (!mpRes.ok || !mpData?.id) {
      console.error("Mercado Pago error:", mpData);
      return new Response(
        JSON.stringify({ error: mpData?.message ?? "Erro ao gerar cobrança PIX no Mercado Pago" }),
        { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const txData = mpData.point_of_interaction?.transaction_data ?? {};
    const supabase = createClient(supabaseUrl, serviceRoleKey);

    const { data: charge, error: dbErr } = await supabase
      .from("pix_charges")
      .insert({
        user_id: user.id,
        ride_id: rideId,
        purpose,
        amount: Number(amount.toFixed(2)),
        provider: "mercadopago",
        provider_payment_id: String(mpData.id),
        qr_code: txData.qr_code ?? null,
        qr_code_base64: txData.qr_code_base64 ?? null,
        ticket_url: txData.ticket_url ?? null,
        status: "pending",
        expires_at: mpData.date_of_expiration ?? expiresAt,
      })
      .select("id, amount, qr_code, qr_code_base64, ticket_url, expires_at, status")
      .single();

    if (dbErr) {
      console.error("pix_charges insert error:", dbErr);
      return new Response(JSON.stringify({ error: "Erro ao salvar cobrança PIX" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ charge }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("create-pix-charge error:", e);
    return new Response(JSON.stringify({ error: (e as Error).message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
