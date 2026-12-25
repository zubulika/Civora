import { db } from './firebase';
import { 
  collection, 
  doc, 
  getDocs, 
  setDoc, 
  serverTimestamp 
} from 'firebase/firestore';

const FIRESTORE_AUTH_TIMEOUT_MS = 8000;

export interface AdminUser {
  id: string;
  email: string;
  passwordHash: string;
  fullName: string;
  role: string;
  department: string;
  badgeNumber: string;
  isActive: boolean;
  createdAt: string;
}

export const MASTER_ADMIN_CREDENTIALS = {
  email: 'admin@absher.moi.gov.sa',
  password: 'AbsherAdmin#2026!',
  fullName: 'Abdullah Al-Otaibi',
  role: 'Admin',
  department: 'Civil Affairs',
  badgeNumber: 'ADM-01',
};

export const DEFAULT_ADMIN_USERS: AdminUser[] = [
  {
    id: 'admin_001',
    email: MASTER_ADMIN_CREDENTIALS.email,
    passwordHash: MASTER_ADMIN_CREDENTIALS.password,
    fullName: MASTER_ADMIN_CREDENTIALS.fullName,
    role: MASTER_ADMIN_CREDENTIALS.role,
    department: MASTER_ADMIN_CREDENTIALS.department,
    badgeNumber: MASTER_ADMIN_CREDENTIALS.badgeNumber,
    isActive: true,
    createdAt: '2026-01-01',
  },
  {
    id: 'admin_abir',
    email: 'abirallmail@gmail.com',
    passwordHash: '12345678',
    fullName: 'Abir',
    role: 'Admin',
    department: 'Civil Affairs',
    badgeNumber: 'ADM-02',
    isActive: true,
    createdAt: '2026-10-15',
  }
];

const LOCAL_ADMIN_USERS_KEY = 'absher_admin_users_list';
const LOCAL_ADMIN_SESSION_KEY = 'absher_active_admin_session';

function getLocalAdmins(): AdminUser[] {
  if (typeof window === 'undefined') return DEFAULT_ADMIN_USERS;
  try {
    const raw = localStorage.getItem(LOCAL_ADMIN_USERS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        let changed = false;
        const currentList = [...parsed];
        for (const def of DEFAULT_ADMIN_USERS) {
          const idx = currentList.findIndex(a => a.email.toLowerCase() === def.email.toLowerCase());
          if (idx === -1) {
            currentList.push(def);
            changed = true;
          } else if (currentList[idx].passwordHash !== def.passwordHash || !currentList[idx].isActive) {
            currentList[idx] = { ...currentList[idx], passwordHash: def.passwordHash, isActive: true };
            changed = true;
          }
        }
        if (changed) {
          try {
            localStorage.setItem(LOCAL_ADMIN_USERS_KEY, JSON.stringify(currentList));
          } catch {}
        }
        return currentList;
      }
    }
  } catch {}

  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(LOCAL_ADMIN_USERS_KEY, JSON.stringify(DEFAULT_ADMIN_USERS));
    } catch {}
  }

  return DEFAULT_ADMIN_USERS;
}

export async function seedAdminToDatabase(): Promise<void> {
  try {
    for (const admin of DEFAULT_ADMIN_USERS) {
      const adminDocRef = doc(db, 'admin_users', admin.id);
      await setDoc(adminDocRef, {
        ...admin,
        email: admin.email.toLowerCase(),
        lastSyncedAt: serverTimestamp(),
      }, { merge: true });
    }
  } catch {
    // Offline / fallback mode
  }
}

export async function authenticateAdmin(
  emailInput: string, 
  passwordInput: string
): Promise<{ success: boolean; user?: AdminUser; error?: string }> {
  const cleanEmail = emailInput.trim().toLowerCase();
  const cleanPassword = passwordInput.trim();

  if (!cleanEmail || !cleanPassword) {
    return { success: false, error: 'Email and password are required.' };
  }

  const localAdmins = getLocalAdmins();
  const localMatch = localAdmins.find(a => a.email.toLowerCase() === cleanEmail);

  if (localMatch) {
    if (!localMatch.isActive) {
      return { success: false, error: 'Account is deactivated.' };
    }
    if (localMatch.passwordHash !== cleanPassword) {
      return { success: false, error: 'Incorrect email or password.' };
    }

    setAdminSession(localMatch);
    return { success: true, user: localMatch };
  }

  // Remote-only admins are checked with a deadline so an unavailable database cannot hang sign-in.
  let lookupFailed = false;
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  try {
    const adminCol = collection(db, 'admin_users');
    const snapshot = await Promise.race([
      getDocs(adminCol),
      new Promise<never>((_, reject) => {
        timeoutId = setTimeout(() => reject(new Error('Admin lookup timed out.')), FIRESTORE_AUTH_TIMEOUT_MS);
      }),
    ]);

    if (!snapshot.empty) {
      let found: AdminUser | null = null;
      snapshot.forEach(docSnap => {
        const data = docSnap.data();
        if (data.email && data.email.toLowerCase() === cleanEmail) {
          found = {
            id: docSnap.id,
            email: data.email,
            passwordHash: data.passwordHash || '',
            fullName: data.fullName || 'Admin',
            role: data.role || 'Admin',
            department: data.department || '',
            badgeNumber: data.badgeNumber || 'ADM-01',
            isActive: data.isActive !== false,
            createdAt: data.createdAt || '',
          };
        }
      });

      if (found) {
        const user = found as AdminUser;
        if (!user.isActive) {
          return { success: false, error: 'Account is deactivated.' };
        }
        if (user.passwordHash !== cleanPassword) {
          return { success: false, error: 'Incorrect email or password.' };
        }
        setAdminSession(user);
        return { success: true, user };
      }
    }
  } catch {
    lookupFailed = true;
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }

  if (lookupFailed) {
    return { success: false, error: 'Unable to reach the sign-in service. Check your connection and try again.' };
  }

  return { success: false, error: 'Incorrect email or password.' };
}

export function getAdminSession(): AdminUser | null {
  if (typeof window === 'undefined') return null;
  try {
    const session = localStorage.getItem(LOCAL_ADMIN_SESSION_KEY);
    if (session) return JSON.parse(session);
  } catch {}
  return null;
}

export function setAdminSession(user: AdminUser): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(LOCAL_ADMIN_SESSION_KEY, JSON.stringify(user));
  } catch {}
}

export function clearAdminSession(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(LOCAL_ADMIN_SESSION_KEY);
  } catch {}
}
