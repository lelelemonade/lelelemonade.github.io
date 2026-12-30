const API_BASE = 'https://api.zhongli.dev';
const SESSION_STORAGE_KEY = 'zhongli_admin_session_v1';

export interface AdminSession {
  token: string;
  expiresAt: number;
}

export interface PasskeyLoginOptions {
  /**
   * When false (default), only restores a stored session — never calls
   * WebAuthn. When true (owner gesture), may show a platform biometric
   * prompt — still no cross-device hybrid QR.
   */
  interactive?: boolean;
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
 * Restore a previously issued admin session from localStorage.
 * Never calls WebAuthn — safe on anonymous page loads.
 */
export async function restoreAdminSession(): Promise<AdminSession | null> {
  const existing = loadAdminSession();
  if (!existing) return null;
  if (await validateAdminSession(existing)) return existing;
  clearAdminSession();
  return null;
}

/**
 * Try existing device passkey for zhongli.dev.
 *
 * Default (page load): restore stored session only — no WebAuthn.
 *
 * Interactive (owner gesture): may show a local biometric prompt; still
 * excludes hybrid so Chrome does not offer "scan with phone".
 */
export async function tryPasskeyAdminLogin(
  loginOptions: PasskeyLoginOptions = {},
): Promise<AdminSession | null> {
  const interactive = loginOptions.interactive === true;

  const restored = await restoreAdminSession();
  if (restored) return restored;
  if (!interactive) return null;

  if (typeof window === 'undefined' || !window.PublicKeyCredential) {
    return null;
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
          // Never advertise hybrid — that is what triggers the phone QR sheet.
          transports: ['internal'],
        })),
        userVerification: options.userVerification,
        timeout: options.timeout,
      },
      mediation: 'optional',
    });
    if (!result || result.type !== 'public-key') return null;
    credential = result as PublicKeyCredential;
  } catch {
    // NotAllowedError / no local credential / user cancelled.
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
