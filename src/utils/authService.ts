const API_BASE = 'https://api.zhongli.dev';
const SESSION_STORAGE_KEY = 'zhongli_admin_session_v1';

export interface AdminSession {
  token: string;
  expiresAt: number;
}

interface AssertionOptions {
  challenge: string;
  challengeToken: string;
  rpId: string;
  allowCredentials: Array<{
    type: string;
    id: string;
    transports?: AuthenticatorTransport[];
  }>;
  userVerification: UserVerificationRequirement;
  timeout: number;
}

interface VerifyResponse {
  token: string;
  expires_at: number;
  authenticated: boolean;
}

function bufferToBase64Url(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  bytes.forEach((b) => {
    binary += String.fromCharCode(b);
  });
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBuffer(value: string): ArrayBuffer {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/');
  const padLength = (4 - (padded.length % 4)) % 4;
  const base64 = padded + '='.repeat(padLength);
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

export function loadAdminSession(): AdminSession | null {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AdminSession;
    if (!parsed.token || !parsed.expiresAt || parsed.expiresAt * 1000 <= Date.now()) {
      localStorage.removeItem(SESSION_STORAGE_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearAdminSession(): void {
  localStorage.removeItem(SESSION_STORAGE_KEY);
}

function saveAdminSession(session: AdminSession): void {
  localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
}

export async function validateAdminSession(session: AdminSession): Promise<boolean> {
  try {
    const response = await fetch(`${API_BASE}/auth/session`, {
      headers: { Authorization: `Bearer ${session.token}` },
    });
    if (!response.ok) return false;
    const body = (await response.json()) as { authenticated?: boolean };
    return !!body.authenticated;
  } catch {
    return false;
  }
}

/**
 * Try existing device passkey for zhongli.dev.
 * If this browser has no matching credential, fails quietly (no login UI).
 */
export async function tryPasskeyAdminLogin(): Promise<AdminSession | null> {
  if (typeof window === 'undefined' || !window.PublicKeyCredential) {
    return null;
  }

  const existing = loadAdminSession();
  if (existing && (await validateAdminSession(existing))) {
    return existing;
  }

  let options: AssertionOptions;
  try {
    const response = await fetch(`${API_BASE}/auth/assertion-options`);
    if (!response.ok) return null;
    options = (await response.json()) as AssertionOptions;
  } catch {
    return null;
  }

  let credential: PublicKeyCredential;
  try {
    const result = await navigator.credentials.get({
      publicKey: {
        challenge: base64UrlToBuffer(options.challenge),
        rpId: options.rpId,
        allowCredentials: options.allowCredentials.map((cred) => ({
          type: 'public-key' as const,
          id: base64UrlToBuffer(cred.id),
          transports: cred.transports,
        })),
        userVerification: options.userVerification,
        timeout: options.timeout,
      },
      // Prefer quiet failure when no matching passkey exists.
      mediation: 'optional',
    });
    if (!result || result.type !== 'public-key') return null;
    credential = result as PublicKeyCredential;
  } catch {
    // NotAllowedError / no credential / user dismissed — stay read-only.
    return null;
  }

  const assertion = credential.response as AuthenticatorAssertionResponse;
  try {
    const response = await fetch(`${API_BASE}/auth/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        challengeToken: options.challengeToken,
        credential: {
          id: credential.id,
          response: {
            clientDataJSON: bufferToBase64Url(assertion.clientDataJSON),
            authenticatorData: bufferToBase64Url(assertion.authenticatorData),
            signature: bufferToBase64Url(assertion.signature),
          },
        },
      }),
    });
    if (!response.ok) return null;
    const body = (await response.json()) as VerifyResponse;
    if (!body.authenticated || !body.token) return null;
    const session: AdminSession = {
      token: body.token,
      expiresAt: body.expires_at,
    };
    saveAdminSession(session);
    return session;
  } catch {
    return null;
  }
}
