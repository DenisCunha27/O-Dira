interface VercelReq {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: { action?: 'exchange' | 'refresh' | 'logout'; code?: string } | string;
}

interface VercelRes {
  status: (code: number) => VercelRes;
  setHeader: (name: string, value: string | string[]) => void;
  json: (data: unknown) => void;
}

interface GoogleTokenResponse {
  access_token?: string;
  expires_in?: number;
  refresh_token?: string;
  error?: string;
  error_description?: string;
}

const COOKIE_NAME = 'odira_drive_rt';
const SIX_MONTHS_SECONDS = 60 * 60 * 24 * 180;

function readCookie(cookieHeader: string | string[] | undefined, name: string): string | null {
  const raw = Array.isArray(cookieHeader) ? cookieHeader.join('; ') : cookieHeader || '';
  const match = raw.match(new RegExp(`(?:^|;\\s*)${name}=([^;]+)`));
  return match ? decodeURIComponent(match[1]) : null;
}

function buildCookie(value: string, maxAge: number, isSecure: boolean): string {
  const parts = [
    `${COOKIE_NAME}=${encodeURIComponent(value)}`,
    'HttpOnly',
    'SameSite=Lax',
    'Path=/api/drive-token',
    `Max-Age=${maxAge}`,
  ];
  if (isSecure) parts.push('Secure');
  return parts.join('; ');
}

export default async function handler(req: VercelReq, res: VercelRes): Promise<void> {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const clientId = process.env.GOOGLE_CLIENT_ID || process.env.VITE_GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const isSecure = req.headers['x-forwarded-proto'] === 'https' || process.env.NODE_ENV === 'production';

  let parsed: { action?: 'exchange' | 'refresh' | 'logout'; code?: string } = {};
  if (typeof req.body === 'string') {
    try {
      const rawParsed: unknown = JSON.parse(req.body || '{}');
      if (rawParsed && typeof rawParsed === 'object') {
        parsed = rawParsed as typeof parsed;
      }
    } catch {
      res.status(400).json({ error: 'Malformed JSON body' });
      return;
    }
  } else if (req.body && typeof req.body === 'object') {
    parsed = req.body;
  }
  const action = parsed.action;

  if (action === 'logout') {
    res.setHeader('Set-Cookie', buildCookie('', 0, isSecure));
    res.status(200).json({ ok: true });
    return;
  }

  if (!clientId || !clientSecret) {
    res.status(500).json({ error: 'Missing GOOGLE_CLIENT_ID or GOOGLE_CLIENT_SECRET on Vercel' });
    return;
  }

  const params = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
  });

  if (action === 'exchange') {
    if (!parsed.code) {
      res.status(400).json({ error: 'Missing authorization code' });
      return;
    }
    params.set('code', parsed.code);
    params.set('grant_type', 'authorization_code');
    params.set('redirect_uri', 'postmessage');
  } else if (action === 'refresh') {
    const refreshToken = readCookie(req.headers.cookie, COOKIE_NAME);
    if (!refreshToken) {
      res.status(401).json({ needsReconnect: true });
      return;
    }
    params.set('refresh_token', refreshToken);
    params.set('grant_type', 'refresh_token');
  } else {
    res.status(400).json({ error: 'Invalid action' });
    return;
  }

  let tokenResp: Response;
  let data: GoogleTokenResponse = {};
  try {
    tokenResp = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params.toString(),
    });
    data = (await tokenResp.json()) as GoogleTokenResponse;
  } catch (err) {
    res.status(502).json({
      needsReconnect: false,
      error: err instanceof Error ? err.message : 'Failed to reach Google OAuth token endpoint',
    });
    return;
  }

  if (!tokenResp.ok || !data.access_token) {
    if (data.error === 'invalid_grant') {
      res.setHeader('Set-Cookie', buildCookie('', 0, isSecure));
    }
    res.status(401).json({
      needsReconnect: true,
      error: data.error_description || data.error || 'Token refresh failed',
    });
    return;
  }

  if (data.refresh_token) {
    res.setHeader('Set-Cookie', buildCookie(data.refresh_token, SIX_MONTHS_SECONDS, isSecure));
  }

  res.status(200).json({
    accessToken: data.access_token,
    expiresIn: data.expires_in ?? 3600,
  });
}
