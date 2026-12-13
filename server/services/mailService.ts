import net from 'node:net';
import tls from 'node:tls';
import type { DatabaseSync } from 'node:sqlite';

export type MailPurpose = 'email_verify' | 'password_reset';

export interface DeliverEmailParams {
  db: DatabaseSync;
  recipientEmail: string;
  recipientName?: string;
  purpose: MailPurpose;
  subject: string;
  bodyText: string;
  actionToken: string;
}

export interface DeliverEmailResult {
  delivered: boolean;
  channel: 'resend' | 'smtp' | 'test_mailbox' | 'unconfigured';
  reason?: string;
}

function sanitizeHeaderValue(value: string): string {
  return String(value ?? '').replace(/[\r\n\0]+/g, ' ').trim();
}

export function isMailProviderConfigured(): boolean {
  if (process.env.RESEND_API_KEY && process.env.RESEND_API_KEY.trim()) {
    return true;
  }
  if (process.env.SMTP_HOST && process.env.SMTP_HOST.trim()) {
    return true;
  }
  return false;
}

async function sendViaResend(params: {
  to: string;
  from: string;
  subject: string;
  text: string;
}): Promise<boolean> {
  const apiKey = String(process.env.RESEND_API_KEY ?? '').trim();
  if (!apiKey) return false;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: params.from,
        to: [params.to],
        subject: params.subject,
        text: params.text,
      }),
      signal: controller.signal,
    });
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timeout);
  }
}

async function sendViaSmtp(params: {
  to: string;
  from: string;
  subject: string;
  text: string;
}): Promise<boolean> {
  const host = sanitizeHeaderValue(process.env.SMTP_HOST ?? '');
  if (!host) return false;

  const port = Number(process.env.SMTP_PORT || 587);
  const useImplicitTls = String(process.env.SMTP_SECURE ?? '').toLowerCase() === 'true' || port === 465;
  const user = process.env.SMTP_USER ? sanitizeHeaderValue(process.env.SMTP_USER) : '';
  const pass = process.env.SMTP_PASS ?? '';

  return new Promise<boolean>((resolve) => {
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      resolve(ok);
    };

    const socket: net.Socket | tls.TLSSocket = useImplicitTls
      ? tls.connect({ host, port, servername: host })
      : net.connect({ host, port });

    socket.setTimeout(10_000, () => {
      socket.destroy();
      finish(false);
    });
    socket.on('error', () => finish(false));

    let activeSocket: net.Socket | tls.TLSSocket = socket;
    let buffer = '';
    let step = 'greeting';
    let dataPhase = false;

    const extractEnvelopeAddr = (addr: string): string => {
      const m = addr.match(/<([^<>]+)>/);
      return sanitizeHeaderValue(m ? m[1] : addr);
    };

    const sendCmd = (line: string) => {
      activeSocket.write(`${line}\r\n`);
    };

    const onData = (chunk: Buffer) => {
      buffer += chunk.toString('utf8');
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? '';

      for (const rawLine of lines) {
        if (!rawLine) continue;
        // Wait for final line of multi-line SMTP response (code followed by space, not hyphen)
        if (!/^\d{3} /.test(rawLine)) continue;
        const code = Number(rawLine.slice(0, 3));

        if (step === 'greeting') {
          if (code !== 220) {
            activeSocket.destroy();
            finish(false);
            return;
          }
          step = useImplicitTls ? 'ehlo' : 'ehlo_pre_tls';
          sendCmd('EHLO masar.local');
        } else if (step === 'ehlo_pre_tls') {
          if (code !== 250) {
            activeSocket.destroy();
            finish(false);
            return;
          }
          if (rawLine.toUpperCase().includes('STARTTLS') || port === 587) {
            step = 'starttls';
            sendCmd('STARTTLS');
          } else {
            step = user ? 'auth_plain' : 'mail_from';
            if (user) {
              const authToken = Buffer.from(`\u0000${user}\u0000${pass}`, 'utf8').toString('base64');
              sendCmd(`AUTH PLAIN ${authToken}`);
            } else {
              sendCmd(`MAIL FROM:<${extractEnvelopeAddr(params.from)}>`);
            }
          }
        } else if (step === 'starttls') {
          if (code !== 220) {
            activeSocket.destroy();
            finish(false);
            return;
          }
          const oldSock = activeSocket;
          oldSock.removeAllListeners('data');
          const upgraded = tls.connect({ socket: oldSock, servername: host });
          activeSocket = upgraded;
          upgraded.setTimeout(10_000, () => {
            upgraded.destroy();
            finish(false);
          });
          upgraded.on('error', () => finish(false));
          upgraded.on('data', onData);
          step = 'ehlo';
          sendCmd('EHLO masar.local');
          return;
        } else if (step === 'ehlo') {
          if (code !== 250) {
            activeSocket.destroy();
            finish(false);
            return;
          }
          if (user) {
            step = 'auth_plain';
            const authToken = Buffer.from(`\u0000${user}\u0000${pass}`, 'utf8').toString('base64');
            sendCmd(`AUTH PLAIN ${authToken}`);
          } else {
            step = 'mail_from';
            sendCmd(`MAIL FROM:<${extractEnvelopeAddr(params.from)}>`);
          }
        } else if (step === 'auth_plain') {
          if (code !== 235) {
            activeSocket.destroy();
            finish(false);
            return;
          }
          step = 'mail_from';
          sendCmd(`MAIL FROM:<${extractEnvelopeAddr(params.from)}>`);
        } else if (step === 'mail_from') {
          if (code !== 250) {
            activeSocket.destroy();
            finish(false);
            return;
          }
          step = 'rcpt_to';
          sendCmd(`RCPT TO:<${extractEnvelopeAddr(params.to)}>`);
        } else if (step === 'rcpt_to') {
          if (code !== 250 && code !== 251) {
            activeSocket.destroy();
            finish(false);
            return;
          }
          step = 'data';
          sendCmd('DATA');
        } else if (step === 'data' && !dataPhase) {
          if (code !== 354) {
            activeSocket.destroy();
            finish(false);
            return;
          }
          dataPhase = true;
          const safeText = params.text.replace(/\r?\n/g, '\r\n').replace(/^\./gm, '..');
          const payload = [
            `From: ${params.from}`,
            `To: ${params.to}`,
            `Subject: ${params.subject}`,
            'MIME-Version: 1.0',
            'Content-Type: text/plain; charset=UTF-8',
            '',
            safeText,
            '.',
          ].join('\r\n');
          activeSocket.write(`${payload}\r\n`);
          step = 'quit';
        } else if (step === 'quit') {
          const accepted = code === 250;
          sendCmd('QUIT');
          activeSocket.end();
          finish(accepted);
          return;
        }
      }
    };

    activeSocket.on('data', onData);
  });
}

let warnedMissingProvider = false;

export async function deliverTransactionalEmail(params: DeliverEmailParams): Promise<DeliverEmailResult> {
  const cleanRecipient = sanitizeHeaderValue(params.recipientEmail);
  const cleanSubject = sanitizeHeaderValue(params.subject);
  const fromAddress = sanitizeHeaderValue(process.env.MAIL_FROM || 'MASAR <no-reply@masar.edu>');

  if (process.env.NODE_ENV !== 'production') {
    params.db
      .prepare(
        `INSERT INTO test_mailbox (recipient_email, purpose, subject, body_text, action_token, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(
        cleanRecipient,
        params.purpose,
        cleanSubject,
        params.bodyText,
        params.actionToken,
        new Date().toISOString()
      );
  }

  if (process.env.RESEND_API_KEY && process.env.RESEND_API_KEY.trim()) {
    const ok = await sendViaResend({
      to: cleanRecipient,
      from: fromAddress,
      subject: cleanSubject,
      text: params.bodyText,
    });
    if (ok) return { delivered: true, channel: 'resend' };
  }

  if (process.env.SMTP_HOST && process.env.SMTP_HOST.trim()) {
    const ok = await sendViaSmtp({
      to: cleanRecipient,
      from: fromAddress,
      subject: cleanSubject,
      text: params.bodyText,
    });
    if (ok) return { delivered: true, channel: 'smtp' };
  }

  if (process.env.NODE_ENV !== 'production') {
    return { delivered: true, channel: 'test_mailbox' };
  }

  if (!warnedMissingProvider) {
    warnedMissingProvider = true;
    console.warn('[MASAR] mail_provider_not_configured: set RESEND_API_KEY or SMTP_HOST for production email delivery.');
  }
  return { delivered: false, channel: 'unconfigured', reason: 'mail_provider_not_configured' };
}
