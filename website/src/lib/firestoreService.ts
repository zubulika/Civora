import { db } from './firebase';
import { 
  collection, 
  doc, 
  getDocs, 
  getDoc, 
  setDoc, 

  deleteDoc, 
  serverTimestamp 
} from 'firebase/firestore';
import { UserProfile, DigitalDocument } from '@/types';
import { INITIAL_USERS, INITIAL_DOCUMENTS } from './mockData';

const LOCAL_STORAGE_USERS_KEY = 'absher_admin_users';
let cachedCitizens: UserProfile[] | null = null;
let citizensRequest: Promise<UserProfile[]> | null = null;
let cachedDocuments: DigitalDocument[] | null = null;
let documentsRequest: Promise<DigitalDocument[]> | null = null;
let dataCacheGeneration = 0;


// Helper to get local fallback state
function getLocalUsers(): UserProfile[] {
  if (typeof window === 'undefined') return INITIAL_USERS;
  try {
    const data = localStorage.getItem(LOCAL_STORAGE_USERS_KEY);
    if (data) {
      const parsed = JSON.parse(data) as UserProfile[];
      // Migrate any legacy 'usr_new' or missing IDs to ensure distinct identity
      let modified = false;
      const sanitized = parsed.map((u, i) => {
        if (!u.id || u.id === 'usr_new') {
          modified = true;
          return {
            ...u,
            id: u.nationalId ? `usr_${u.nationalId.trim()}` : `usr_migrated_${i}_${Date.now()}`
          };
        }
        return u;
      });
      if (modified) {
        saveLocalUsers(sanitized);
      }
      return sanitized;
    }
  } catch (e) {
    console.error('Error reading localStorage users:', e);
  }
  return INITIAL_USERS;
}

function saveLocalUsers(users: UserProfile[]) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(LOCAL_STORAGE_USERS_KEY, JSON.stringify(users));
  } catch (e) {
    console.error('Error writing localStorage users:', e);
  }
}

async function fetchCitizensFromSource(): Promise<UserProfile[]> {
  try {
    const usersCol = collection(db, 'users');
    const snapshot = await getDocs(usersCol);
    if (!snapshot.empty) {
      const users: UserProfile[] = [];
      snapshot.forEach(docSnap => {
        const data = docSnap.data();
        const rawId = docSnap.id;
        const natId = data.nationalId || '';
        const resolvedId = (rawId && rawId !== 'usr_new') ? rawId : (natId ? `usr_${natId}` : rawId);
        users.push({
          id: resolvedId,
          nationalId: natId,
          fullNameEn: data.fullNameEn || '',
          fullNameAr: data.fullNameAr || '',
          dateOfBirth: data.dateOfBirth || '03/02/1988',
          dateOfBirthAr: toArabicYmd(data.dateOfBirthAr || data.dateOfBirth || '1988/02/03'),
          dateOfBirthHijri: data.dateOfBirthHijri || '1408/10/18',
          nationality: data.nationality || 'Bangladesh',
          nationalityAr: data.nationalityAr || 'بنجلاديش',
          placeOfBirthEn: data.placeOfBirthEn || 'Bangladesh',
          placeOfBirthAr: data.placeOfBirthAr || 'بنجلاديش',
          religionEn: data.religionEn || 'Islam',
          religionAr: data.religionAr || 'الاسلام',
          personalReligion: data.personalReligion || '',
          professionEn: data.professionEn || 'Worker',
          professionAr: data.professionAr || 'عامل',
          sponsorId: data.sponsorId || '',
          sponsorNameEn: data.sponsorNameEn || '',
          sponsorName: data.sponsorName || '',
          issuePlaceEn: data.issuePlaceEn || '',
          issuePlace: data.issuePlace || '',
          workPlaceAr: data.workPlaceAr || 'منطقة الرياض',
          expiryDateEn: data.expiryDateEn || '08/10/2026',
          expiryDateAr: toArabicYmd(data.expiryDateAr || data.expiryDateEn || '2026/10/08'),
          versionNumber: data.versionNumber || '٢',
          expiryDateDigits: data.expiryDateDigits || '081026',
          issueDateDigits: data.issueDateDigits || '070926',
          photoUrl: data.photoUrl || '',
          licenseTypeEn: data.licenseTypeEn || '',
          licenseTypeAr: data.licenseTypeAr || '',
          licenseIssueDateEn: data.licenseIssueDateEn || '',
          licenseIssueDateAr: data.licenseIssueDateAr || '',
          licenseExpiryDateEn: data.licenseExpiryDateEn || '',
          licenseExpiryDateAr: data.licenseExpiryDateAr || '',
          bloodType: data.bloodType || '',
          residentIdIssuingDate: data.residentIdIssuingDate || '',
          visaNumber: data.visaNumber || '',
          visaType: data.visaType || '',
          visaExitDate: data.visaExitDate || '',
          birthCity: data.birthCity || '-',
          birthCountry: data.birthCountry || 'Bangladesh',
          maritalStatus: data.maritalStatus || 'SINGLE',
          sponsorshipTransfers: data.sponsorshipTransfers || '2',
          workPermit: data.workPermit || '-',
          biometricsCollected: data.biometricsCollected || 'Yes',
          travelStatus: data.travelStatus || 'Inside Kingdom',
          establishmentStatus: data.establishmentStatus || 'Active (Green)',
          insuranceCompany: data.insuranceCompany || 'Bupa Arabia',
          insurancePolicyNo: data.insurancePolicyNo || 'POL-9842144',
          insuranceStatus: data.insuranceStatus || 'Valid & Active',
          insuranceExpiry: data.insuranceExpiry || '-',
          insuranceIssuingDate: data.insuranceIssuingDate || '-',
          hajjEligibility: data.hajjEligibility || 'Not Eligible / Not Performed',
          lastHajjYear: data.lastHajjYear || '-',
          verificationLevel: data.verificationLevel || 'TIER_3_VERIFIED',
          appPassword: data.appPassword || 'Civora2026!',
          accountStatus: data.accountStatus || 'ACTIVE',
          digitalIdActive: data.digitalIdActive !== false,
          totalDocuments: data.totalDocuments || 4,
          activeRequestsCount: data.activeRequestsCount || 0,
          unreadNotificationsCount: data.unreadNotificationsCount || 0,
          createdAt: data.createdAt ? String(data.createdAt) : new Date().toISOString(),
          updatedAt: data.updatedAt ? String(data.updatedAt) : new Date().toISOString(),
        });
      });
      // Synchronize local cache with Firestore
      saveLocalUsers(users);
      return users;
    }
  } catch (err) {
    console.warn('Firestore fetch failed or offline; using synced local cache:', err);
  }

  // Fallback to local storage or initial mock
  return getLocalUsers();
}

export function fetchCitizens(): Promise<UserProfile[]> {
  if (cachedCitizens) return Promise.resolve(cachedCitizens);
  if (citizensRequest) return citizensRequest;

  const generation = dataCacheGeneration;
  const request = fetchCitizensFromSource()
    .then(users => {
      if (generation === dataCacheGeneration) cachedCitizens = users;
      return users;
    })
    .finally(() => {
      if (generation === dataCacheGeneration) citizensRequest = null;
    });
  citizensRequest = request;
  return request;
}

export async function fetchCitizenById(id: string): Promise<UserProfile | null> {
  const cachedCitizen = cachedCitizens?.find(user => user.id === id || user.nationalId === id);
  if (cachedCitizen) return cachedCitizen;

  try {
    const userRef = doc(db, 'users', id);
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      return { id: snap.id, ...(snap.data() as Partial<UserProfile>) } as UserProfile;
    }
  } catch (err) {
    console.warn('Firestore getDoc failed; checking local cache:', err);
  }

  const local = getLocalUsers();
  return local.find(u => u.id === id || u.nationalId === id) || null;
}

const toArabicNumerals = (str: string): string => {
  if (!str) return '';
  const eastern = '٠١٢٣٤٥٦٧٨٩';
  return str.replace(/\d/g, d => eastern[parseInt(d, 10)] || d);
};

const toWesternNumerals = (str: string): string => {
  if (!str) return '';
  const eastern = '٠١٢٣٤٥٦٧٨٩';
  return str.replace(/[٠-٩]/g, d => String(eastern.indexOf(d)));
};

const toArabicYmd = (str: string): string => {
  if (!str) return '';
  const clean = toWesternNumerals(str).trim();
  const dmy = clean.match(/^(\d{1,2})([\/\-])(\d{1,2})\2(\d{4})$/);
  if (dmy) {
    const [, d, sep, m, y] = dmy;
    return toArabicNumerals(`${y}${sep}${m.padStart(2, '0')}${sep}${d.padStart(2, '0')}`);
  }
  const ymd = clean.match(/^(\d{4})([\/\-])(\d{1,2})\2(\d{1,2})$/);
  if (ymd) {
    const [, y, sep, m, d] = ymd;
    return toArabicNumerals(`${y}${sep}${m.padStart(2, '0')}${sep}${d.padStart(2, '0')}`);
  }
  return toArabicNumerals(clean);
};

const extractDateDigits = (dateStr: string): string => {
  if (!dateStr) return '';
  const clean = dateStr.trim();
  const ymd = clean.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})$/);
  if (ymd) {
    const y = ymd[1].slice(-2);
    const m = ymd[2].padStart(2, '0');
    const d = ymd[3].padStart(2, '0');
    return `${d}${m}${y}`;
  }
  const dmy = clean.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (dmy) {
    const d = dmy[1].padStart(2, '0');
    const m = dmy[2].padStart(2, '0');
    const y = dmy[3].slice(-2);
    return `${d}${m}${y}`;
  }
  const digitsOnly = clean.replace(/\D/g, '');
  return digitsOnly.slice(0, 6);
};

export async function saveCitizen(citizen: UserProfile): Promise<UserProfile> {
  const expiryDateAr = toArabicYmd(citizen.expiryDateAr || citizen.expiryDateEn || '');
  const dateOfBirthAr = toArabicYmd(citizen.dateOfBirthAr || citizen.dateOfBirth || '');
  const licenseIssueDateAr = toArabicYmd(citizen.licenseIssueDateAr || citizen.licenseIssueDateEn || '');
  const licenseExpiryDateAr = toArabicYmd(citizen.licenseExpiryDateAr || citizen.licenseExpiryDateEn || '');
  const expiryDateDigits = citizen.expiryDateEn ? (extractDateDigits(citizen.expiryDateEn) || citizen.expiryDateDigits) : citizen.expiryDateDigits;
  const issueDateDigits = citizen.residentIdIssuingDate ? (extractDateDigits(citizen.residentIdIssuingDate) || citizen.issueDateDigits) : citizen.issueDateDigits;

  const cleanNatId = (citizen.nationalId || '').trim();
  const resolvedId = (citizen.id && citizen.id !== 'usr_new')
    ? citizen.id
    : (cleanNatId ? `usr_${cleanNatId}` : `usr_${Date.now()}`);

  const citizenWithTimestamp: UserProfile = {
    ...citizen,
    id: resolvedId,
    nationalId: cleanNatId,
    expiryDateAr: expiryDateAr || citizen.expiryDateAr || '',
    dateOfBirthAr: dateOfBirthAr || citizen.dateOfBirthAr || '',
    licenseIssueDateAr: licenseIssueDateAr || citizen.licenseIssueDateAr || '',
    licenseExpiryDateAr: licenseExpiryDateAr || citizen.licenseExpiryDateAr || '',
    expiryDateDigits: expiryDateDigits || citizen.expiryDateDigits || '081026',
    issueDateDigits: issueDateDigits || citizen.issueDateDigits || '070926',
    appPassword: citizen.appPassword || 'Civora2026!',
    accountStatus: citizen.accountStatus || 'ACTIVE',
    updatedAt: new Date().toISOString().split('T')[0],
    createdAt: citizen.createdAt || new Date().toISOString().split('T')[0]
  };

  // 1. Try to sync to Firestore
  try {
    const docId = resolvedId;
    const userRef = doc(db, 'users', docId);
    await setDoc(userRef, {
      ...citizenWithTimestamp,
      lastSyncedAt: serverTimestamp()
    }, { merge: true });

    // Clean up legacy 'usr_new' document if it existed
    if (citizen.id === 'usr_new' && docId !== 'usr_new') {
      try {
        await deleteDoc(doc(db, 'users', 'usr_new'));
      } catch {
        // Ignored
      }
    }
  } catch (err) {
    console.warn('Firestore save failed:', err);
    throw err;
  }

  // 2. Persist in local storage
  const existing = getLocalUsers();
  const index = existing.findIndex(u => 
    (resolvedId && u.id === resolvedId) || 
    (cleanNatId && u.nationalId === cleanNatId)
  );
  if (index >= 0) {
    existing[index] = citizenWithTimestamp;
  } else {
    existing.unshift(citizenWithTimestamp);
  }
  saveLocalUsers(existing);
  cachedCitizens = existing;

  return citizenWithTimestamp;
}

export async function removeCitizen(id: string): Promise<void> {
  try {
    const userRef = doc(db, 'users', id);
    await deleteDoc(userRef);
  } catch (err) {
    console.warn('Firestore delete failed:', err);
    throw err;
  }

  const existing = getLocalUsers().filter(u => u.id !== id && u.nationalId !== id);
  saveLocalUsers(existing);
  cachedCitizens = existing;
}

async function fetchDocumentsFromSource(): Promise<DigitalDocument[]> {
  try {
    const documentsCol = collection(db, 'documents');
    const snapshot = await getDocs(documentsCol);
    if (!snapshot.empty) {
      return snapshot.docs.map((document) => ({
        id: document.id,
        ...(document.data() as Omit<DigitalDocument, 'id'>),
      }));
    }
  } catch (err) {
    console.warn('Firestore documents fetch failed; using local records:', err);
  }

  return INITIAL_DOCUMENTS;
}

export function fetchDocuments(): Promise<DigitalDocument[]> {
  if (cachedDocuments) return Promise.resolve(cachedDocuments);
  if (documentsRequest) return documentsRequest;

  const generation = dataCacheGeneration;
  const request = fetchDocumentsFromSource()
    .then(documents => {
      if (generation === dataCacheGeneration) cachedDocuments = documents;
      return documents;
    })
    .finally(() => {
      if (generation === dataCacheGeneration) documentsRequest = null;
    });
  documentsRequest = request;
  return request;
}

export async function preloadAdminData(): Promise<void> {
  await Promise.all([fetchCitizens(), fetchDocuments()]);
}

export function clearAdminDataCache(): void {
  dataCacheGeneration += 1;
  cachedCitizens = null;
  citizensRequest = null;
  cachedDocuments = null;
  documentsRequest = null;
}
