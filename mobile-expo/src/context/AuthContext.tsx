import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { api, onUnauthorized } from '../lib/api';
import { getToken, setToken, deleteToken } from '../lib/tokenStore';
import { useQueryClient } from '@tanstack/react-query';
import { clearPendingChanges } from '../lib/offlineQueue';
import { deviceLabel } from '../lib/device';

type AuthUser = {
  id: number;
  phone: string;
  roles: string[];
};

/** What the server tells the client about a code it has just sent. */
export type OtpDispatch = {
  /** Present only when the backend's log channel handled it — local dev. */
  debugCode: string | null;
  /** whatsapp | sms | log — worth naming, so the candidate knows where to look. */
  channel: string;
  /** Seconds until a resend will be accepted. */
  resendAvailableIn: number;
  expiresIn: number;
};

type AuthContextValue = {
  user: AuthUser | null;
  isLoading: boolean;
  requestOtp: (phone: string, referralToken?: string) => Promise<OtpDispatch>;
  verifyOtp: (phone: string, code: string) => Promise<void>;
  requestPhoneChange: (phone: string) => Promise<OtpDispatch>;
  confirmPhoneChange: (phone: string, code: string) => Promise<void>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

function toDispatch(data: Record<string, unknown>): OtpDispatch {
  return {
    debugCode: (data.debug_otp_code as string | null) ?? null,
    channel: (data.channel as string) ?? 'log',
    resendAvailableIn: Number(data.resend_available_in ?? 60),
    expiresIn: Number(data.expires_in ?? 600),
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const client = useQueryClient();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    async function clearSession() {
      await deleteToken();
      await AsyncStorage.removeItem('auth_user');
      client.clear();
      if (mounted) setUser(null);
    }
    onUnauthorized(clearSession);
    void (async () => {
      try {
        const token = await getToken();
        const raw = await AsyncStorage.getItem('auth_user');
        if (token && raw && mounted) {
          const restored = JSON.parse(raw) as AuthUser;
          await AsyncStorage.setItem('auth_last_user_id', String(restored.id));
          setUser(restored);
        }
      } catch { await clearSession(); }
      finally { if (mounted) setIsLoading(false); }
    })();
    return () => { mounted = false; onUnauthorized(null); };
  }, [client]);

  async function requestOtp(phone: string, referralToken?: string) {
    const { data } = await api.post('/auth/otp/request', { phone, referral_token: referralToken });
    return toDispatch(data);
  }

  async function verifyOtp(phone: string, code: string) {
    // Named at sign-in, because that is the only moment the server can learn
    // what this device is — it shows up in the candidate's session list.
    const { data } = await api.post('/auth/otp/verify', { phone, code, device_name: deviceLabel() });
    const lastUser = await AsyncStorage.getItem('auth_last_user_id');
    if (lastUser !== String(data.user.id)) clearPendingChanges();
    await AsyncStorage.setItem('auth_last_user_id', String(data.user.id));
    await setToken(data.token);
    await AsyncStorage.setItem('auth_user', JSON.stringify(data.user));
    setUser(data.user);
  }

  /**
   * Account recovery from a device that is still signed in: the code goes to
   * the new number, since the old one is by assumption gone.
   */
  async function requestPhoneChange(phone: string) {
    const { data } = await api.post('/auth/phone/change', { phone });
    return toDispatch(data);
  }

  async function confirmPhoneChange(phone: string, code: string) {
    const { data } = await api.post('/auth/phone/change/confirm', { phone, code });
    await AsyncStorage.setItem('auth_user', JSON.stringify(data.user));
    setUser(data.user);
  }

  /**
   * Revoking the token server-side is best-effort: the local session is
   * cleared even when the call fails, because the common reason to log out is
   * handing the phone to someone else, and being offline must not leave the
   * previous candidate's dossier on screen.
   */
  async function logout() {
    clearPendingChanges();
    try {
      await api.post('/auth/logout');
    } catch {
      // Token stays valid until it is pruned; the device still forgets it.
    }
    await deleteToken();
    await AsyncStorage.removeItem('auth_user');
    client.clear();
    setUser(null);
  }

  return (
    <AuthContext.Provider
      value={{ user, isLoading, requestOtp, verifyOtp, requestPhoneChange, confirmPhoneChange, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
