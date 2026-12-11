export default async function handler(req, res) {
  if (req.method === "HEAD" || req.method === "GET" || req.method === "OPTIONS") {
    return res.status(200).json({ ok: true, status: "Webhook NEXO activo" });
  }

  if (req.method !== "POST") {
    return res.status(200).json({ ok: true, ignored: true });
  }

  try {
    const rawBody =
      typeof req.body === "string"
        ? JSON.parse(req.body || "{}")
        : req.body || {};

    if (
      !rawBody ||
      (Array.isArray(rawBody) && rawBody.length === 0) ||
      Object.keys(rawBody).length === 0
    ) {
      return res.status(200).json({ ok: true, verified: true });
    }

    const eventos = Array.isArray(rawBody) ? rawBody : [rawBody];

    for (const item of eventos) {
      const payload = item.payload || item;
      const cf = payload.cf || {};

      const sessionId =
        payload.sessionId ||
        cf.cf_session_id_whatsapp ||
        payload.cf_session_id_whatsapp;

      const message =
        payload.message ||
        cf.cf_respuesta_nexo ||
        payload.cf_respuesta_nexo;

      const ticketId = payload.ticketId || payload.id;
      const orgId =
        req.headers["orgid"] ||
        item.orgId ||
        payload.orgId ||
        process.env.ZOHO_ORG_ID ||
        "718294213";

      if (!message || !String(message).trim() || (!sessionId && !ticketId)) {
        continue;
      }

      const tokenParams = new URLSearchParams({
        grant_type: "refresh_token",
        client_id: process.env.ZOHO_CLIENT_ID,
        client_secret: process.env.ZOHO_CLIENT_SECRET,
        refresh_token: process.env.ZOHO_REFRESH_TOKEN,
      });

      const tokenRes = await fetch("https://accounts.zoho.com/oauth/v2/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: tokenParams,
      });

      const tokenData = await tokenRes.json();
      if (!tokenData.access_token) {
        console.error("Error obteniendo access_token de Zoho:", tokenData);
        return res.status(200).json({ ok: false, error: "Error de token Zoho" });
      }

      if (sessionId) {
        const imRes = await fetch(
          `https://desk.zoho.com/api/v1/im/sessions/${sessionId}/messages`,
          {
            method: "POST",
            headers: {
              Authorization: `Zoho-oauthtoken ${tokenData.access_token}`,
              orgId: String(orgId),
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              type: "TEXT",
              content: String(message).trim(),
            }),
          }
        );

        const imText = await imRes.text();
        console.log("Zoho IM response:", imRes.status, imText);
      }
    }

    return res.status(200).json({ ok: true, message: "Mensaje recibido correctamente" });
  } catch (err) {
    console.error("Error en /api/enviar-whatsapp:", err);
    return res.status(200).json({ ok: false, error: err.message });
  }
}
