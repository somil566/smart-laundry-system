function normalizeIndianPhone(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
  if (digits.length >= 10) return digits.slice(-10);
  return '';
}

function normalizeE164Phone(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (s.startsWith('+')) return `+${s.slice(1).replace(/\D/g, '')}`;
  const digits = s.replace(/\D/g, '');
  if (digits.length === 10) return `+91${digits}`;
  if (digits.length > 10) return `+${digits}`;
  return '';
}

async function sendEmail({ to, subject, text, html }, env = process.env) {
  if (!to || !String(to).includes('@')) {
    return { ok: false, provider: 'none', status: 'skipped', error: 'Missing recipient email' };
  }

  const htmlBody =
    html || `<div style="font-family:sans-serif;line-height:1.5">${String(text).replace(/\n/g, '<br/>')}</div>`;

  // Prefer Brevo HTTP API (allows single verified Gmail sender without a custom domain)
  if (env.BREVO_API_KEY) {
    const senderEmail = (env.BREVO_SENDER_EMAIL || 'somilmittal946@gmail.com').trim();
    const senderName = (env.BREVO_SENDER_NAME || 'Laundry Loop').trim();
    try {
      const res = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          'api-key': env.BREVO_API_KEY,
          'Content-Type': 'application/json',
          accept: 'application/json'
        },
        body: JSON.stringify({
          sender: { name: senderName, email: senderEmail },
          to: [{ email: String(to).trim() }],
          subject,
          textContent: String(text),
          htmlContent: htmlBody
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return {
          ok: false,
          provider: 'brevo',
          status: 'failed',
          error: data.message || `HTTP ${res.status}`
        };
      }
      return { ok: true, provider: 'brevo', status: 'sent', id: data.messageId };
    } catch (err) {
      return { ok: false, provider: 'brevo', status: 'failed', error: err.message };
    }
  }

  const apiKey = env.RESEND_API_KEY;
  if (!apiKey) {
    return { ok: false, provider: 'email', status: 'not_configured', error: 'BREVO_API_KEY or RESEND_API_KEY not set' };
  }
  const from = env.RESEND_FROM_EMAIL || 'Laundry Loop <onboarding@resend.dev>';
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        from,
        to: [String(to).trim()],
        subject,
        text,
        html: htmlBody
      })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { ok: false, provider: 'resend', status: 'failed', error: data.message || `HTTP ${res.status}` };
    }
    return { ok: true, provider: 'resend', status: 'sent', id: data.id };
  } catch (err) {
    return { ok: false, provider: 'resend', status: 'failed', error: err.message };
  }
}

async function sendSms({ to, message }, env = process.env) {
  if (!to || !String(to).trim() || String(to).trim() === 'N/A') {
    return { ok: false, provider: 'none', status: 'skipped', error: 'Missing recipient phone' };
  }

  // Prefer Fast2SMS if configured (popular for +91 India)
  if (env.FAST2SMS_API_KEY) {
    const mobile = normalizeIndianPhone(to);
    if (!mobile || mobile.length !== 10) {
      return { ok: false, provider: 'fast2sms', status: 'failed', error: 'Invalid 10-digit mobile number' };
    }
    try {
      const res = await fetch('https://www.fast2sms.com/dev/bulkV2', {
        method: 'POST',
        headers: {
          authorization: env.FAST2SMS_API_KEY,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          route: 'q',
          message: String(message).slice(0, 320),
          language: 'english',
          flash: 0,
          numbers: mobile
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.return === false) {
        return {
          ok: false,
          provider: 'fast2sms',
          status: 'failed',
          error: data.message?.[0] || data.message || `HTTP ${res.status}`
        };
      }
      return { ok: true, provider: 'fast2sms', status: 'sent' };
    } catch (err) {
      return { ok: false, provider: 'fast2sms', status: 'failed', error: err.message };
    }
  }

  // Fallback to Twilio REST API if configured
  if (env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN && env.TWILIO_FROM_NUMBER) {
    const dest = normalizeE164Phone(to);
    if (!dest) {
      return { ok: false, provider: 'twilio', status: 'failed', error: 'Invalid E.164 phone number' };
    }
    try {
      const creds = Buffer.from(`${env.TWILIO_ACCOUNT_SID}:${env.TWILIO_AUTH_TOKEN}`).toString('base64');
      const body = new URLSearchParams({
        To: dest,
        From: env.TWILIO_FROM_NUMBER,
        Body: String(message).slice(0, 320)
      });
      const res = await fetch(
        `https://api.twilio.com/2010-04-01/Accounts/${env.TWILIO_ACCOUNT_SID}/Messages.json`,
        {
          method: 'POST',
          headers: {
            Authorization: `Basic ${creds}`,
            'Content-Type': 'application/x-www-form-urlencoded'
          },
          body: body.toString()
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { ok: false, provider: 'twilio', status: 'failed', error: data.message || `HTTP ${res.status}` };
      }
      return { ok: true, provider: 'twilio', status: 'sent', id: data.sid };
    } catch (err) {
      return { ok: false, provider: 'twilio', status: 'failed', error: err.message };
    }
  }

  return {
    ok: false,
    provider: 'sms',
    status: 'not_configured',
    error: 'FAST2SMS_API_KEY or Twilio credentials not set'
  };
}

async function logNotification(db, entry) {
  try {
    await db.execute(
      `INSERT INTO notification_logs (order_id, channel, recipient, subject, message, provider, status, error_detail)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        entry.orderId || '',
        entry.channel,
        entry.recipient || '',
        entry.subject || '',
        entry.message,
        entry.provider || 'none',
        entry.status,
        entry.error || null
      ]
    );
  } catch (err) {
    console.error('[NOTIFICATION_LOG_ERROR]', err.message);
  }
}

async function dispatchCustomerNotification({ db, orderId = '', email = '', phone = '', subject, message, html, channel = 'both' }, env = process.env) {
  const results = [];
  if ((channel === 'email' || channel === 'both') && email && String(email).includes('@')) {
    const res = await sendEmail({ to: email, subject: subject || 'Laundry Loop Update', text: message, html }, env);
    await logNotification(db, { orderId, channel: 'email', recipient: email, subject, message, ...res });
    results.push({ channel: 'email', ...res });
  }
  if ((channel === 'sms' || channel === 'both') && phone && String(phone).trim() && String(phone).trim() !== 'N/A') {
    const res = await sendSms({ to: phone, message }, env);
    await logNotification(db, { orderId, channel: 'sms', recipient: phone, subject: '', message, ...res });
    results.push({ channel: 'sms', ...res });
  }
  return results;
}

module.exports = {
  sendEmail,
  sendSms,
  dispatchCustomerNotification
};
