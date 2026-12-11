export default async function handler(req, res) {
  // 1. Handshake / Verificación de URL de Zoho Desk (HEAD, GET, OPTIONS)
  if (req.method === 'HEAD' || req.method === 'GET' || req.method === 'OPTIONS') {
    return res.status(200).json({ status: 'ok', message: 'Webhook NEXO activo' });
  }

  if (req.method !== 'POST') {
    return res.status(200).json({ status: 'ignored' });
  }

  try {
    const body = req.body;

    // 2. Si Zoho envía un POST vacío o de prueba inicial al guardar
    if (!body || (Array.isArray(body) && body.length === 0) || Object.keys(body).length === 0) {
      return res.status(200).json({ status: 'ok', verified: true });
    }

    // Zoho Desk envía un arreglo de eventos: [{ eventType, payload, orgId }]
    const eventos = Array.isArray(body) ? body : [body];

    for (const evento of eventos) {
      const payload = evento.payload || evento;
      const cf = payload.cf || {};

      // Ajusta estos nombres si en Lista de campos tienen otro sufijo
      const mensajeNexo = cf.cf_respuesta_nexo || payload.cf_respuesta_nexo;
      const sessionId = cf.cf_session_id_whatsapp || payload.cf_session_id_whatsapp;
      const orgId = evento.orgId || process.env.ZOHO_ORG_ID || '718294213';

      // Si no hay mensaje nuevo de NEXO o falta el sessionId, responder 200 sin hacer nada
      if (!mensajeNexo || !mensajeNexo.trim() || !sessionId) {
        continue;
      }

      // 3. Obtener Access Token de Zoho (usando tus variables de entorno en Vercel)
      const tokenRes = await fetch('https://accounts.zoho.com/oauth/v2/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          refresh_token: process.env.ZOHO_REFRESH_TOKEN,
          client_id: process.env.ZOHO_CLIENT_ID,
          client_secret: process.env.ZOHO_CLIENT_SECRET,
          grant_type: 'refresh_token'
        })
      });

      const tokenData = await tokenRes.json();
      if (!tokenData.access_token) {
        console.error('Error token Zoho:', tokenData);
        return res.status(200).json({ status: 'token_error', detail: tokenData });
      }

      // 4. Enviar respuesta al chat de WhatsApp IM en Zoho Desk
      const deskRes = await fetch(`https://desk.zoho.com/api/v1/im/sessions/${sessionId}/messages`, {
        method: 'POST',
        headers: {
          'Authorization': `Zoho-oauthtoken ${tokenData.access_token}`,
          'orgId': String(orgId),
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          type: 'TEXT',
          content: mensajeNexo.trim()
        })
      });

      const deskData = await deskRes.text();
      console.log('Respuesta Zoho IM:', deskRes.status, deskData);
    }

    return res.status(200).json({ status: 'processed' });
  } catch (error) {
    console.error('Error en webhook:', error);
    // Siempre devolver 200 para evitar que Zoho Desk desactive el webhook por reintentos
    return res.status(200).json({ status: 'error_handled', message: error.message });
  }
}
