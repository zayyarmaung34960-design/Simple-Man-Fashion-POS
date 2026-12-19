import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { Capacitor, registerPlugin } from '@capacitor/core';
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithCredential,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { auth, db, googleProvider, buildInternalEmail } from '../firebase/firebase.js';
import {
  DEFAULT_MANAGER_PERMISSIONS,
  FOUNDER_EMAIL,
  ROLES,
  SUPPORT_CONTACT,
} from '../config/constants.js';

const AuthContext = createContext(null);
const NativeGoogleAuth = registerPlugin('NativeGoogleAuth');

export function AuthProvider({ children }) {
  const [firebaseUser, setFirebaseUser] = useState(null);
  const [userProfile, setUserProfile] = useState(null);
  const [shop, setShop] = useState(null);
  const [globalConfig, setGlobalConfig] = useState({
    founderName: SUPPORT_CONTACT.name,
    founderPhone: SUPPORT_CONTACT.phone,
    founderViber: SUPPORT_CONTACT.viber,
    announcement: '',
  });
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState('');
  const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    let unsubProfile = null;
    let unsubShop = null;
    let unsubGlobal = null;

    const cleanupSubs = () => {
      if (unsubProfile) { unsubProfile(); unsubProfile = null; }
      if (unsubShop) { unsubShop(); unsubShop = null; }
      if (unsubGlobal) { unsubGlobal(); unsubGlobal = null; }
    };

    const unsubAuth = onAuthStateChanged(auth, async (fbUser) => {
      cleanupSubs();
      setAuthError('');

      if (!fbUser) {
        setFirebaseUser(null);
        setUserProfile(null);
        setShop(null);
        setLoading(false);
        return;
      }

      setFirebaseUser(fbUser);
      setLoading(true);

      unsubGlobal = onSnapshot(
        doc(db, 'system_config', 'global'),
        (snap) => {
          if (snap.exists()) {
            setGlobalConfig((prev) => ({ ...prev, ...snap.data() }));
          }
        },
        () => {}
      );

      const emailLower = (fbUser.email || '').toLowerCase();

      // 1. Founder (Google Account)
      if (emailLower === FOUNDER_EMAIL.toLowerCase() && fbUser.emailVerified) {
        const founderRef = doc(db, 'users', fbUser.uid);
        try {
          const existing = await getDoc(founderRef);
          if (!existing.exists()) {
            await setDoc(founderRef, {
              uid: fbUser.uid,
              role: ROLES.FOUNDER,
              shopId: null,
              shopCode: null,
              loginId: 'founder',
              email: emailLower,
              displayName: fbUser.displayName || 'Founder',
              status: 'active',
              isDeleted: false,
              createdAt: serverTimestamp(),
            });
          }
        } catch (err) {
          console.error('Founder profile init error:', err);
        }

        setUserProfile({
          uid: fbUser.uid,
          role: ROLES.FOUNDER,
          shopId: null,
          email: emailLower,
          displayName: fbUser.displayName || 'Founder',
          status: 'active',
          isDeleted: false,
        });
        setShop(null);
        setLoading(false);
        return;
      }

      try {
        const userRef = doc(db, 'users', fbUser.uid);
        let userSnap = await getDoc(userRef);

        // 2. Claim Owner Google Invite if first time logging in with Google
        if (!userSnap.exists() && fbUser.emailVerified && emailLower) {
          const ownerInviteRef = doc(db, 'owner_invites', emailLower);
          const ownerInviteSnap = await getDoc(ownerInviteRef);
          if (ownerInviteSnap.exists() && ownerInviteSnap.data().status === 'pending') {
            const invite = ownerInviteSnap.data();
            await setDoc(userRef, {
              uid: fbUser.uid,
              role: ROLES.OWNER,
              shopId: invite.shopId,
              shopCode: invite.shopCode || '',
              loginId: emailLower,
              email: emailLower,
              googleEmail: emailLower,
              displayName: invite.ownerName || fbUser.displayName || 'Shop Owner',
              status: 'active',
              isDeleted: false,
              createdAt: serverTimestamp(),
            });
            await updateDoc(ownerInviteRef, {
              status: 'claimed',
              claimedUid: fbUser.uid,
              claimedAt: serverTimestamp(),
            });
            userSnap = await getDoc(userRef);
          }
        }

        // 3. Claim Staff (Manager/Cashier) Google Invite — enables Dual Login for Staff!
        if (!userSnap.exists() && fbUser.emailVerified && emailLower) {
          const staffInviteRef = doc(db, 'staff_invites', emailLower);
          const staffInviteSnap = await getDoc(staffInviteRef);
          if (staffInviteSnap.exists() && staffInviteSnap.data().status === 'pending') {
            const invite = staffInviteSnap.data();
            await setDoc(userRef, {
              uid: fbUser.uid,
              role: invite.role || ROLES.CASHIER,
              shopId: invite.shopId,
              shopCode: invite.shopCode || '',
              loginId: invite.loginId || emailLower,
              email: emailLower,
              googleEmail: emailLower,
              linkedStaffUid: invite.primaryUid || fbUser.uid,
              displayName: invite.displayName || fbUser.displayName || 'Staff',
              paymentAccounts: invite.paymentAccounts || {
                kpayPhone: '',
                kpayName: '',
                wavePhone: '',
                bankName: '',
                bankAccountNo: '',
                bankAccountName: '',
              },
              status: 'active',
              isDeleted: false,
              createdAt: serverTimestamp(),
            });
            await updateDoc(staffInviteRef, {
              status: 'claimed',
              claimedUid: fbUser.uid,
              claimedAt: serverTimestamp(),
            });
            userSnap = await getDoc(userRef);
          }
        }

        if (!userSnap.exists()) {
          setAuthError('ဤအကောင့်သည် စနစ်ထဲတွင် မှတ်ပုံတင်ထားခြင်း မရှိပါ။ Founder သို့မဟုတ် ဆိုင်ပိုင်ရှင်ထံ ဆက်သွယ်ပါ။');
          setUserProfile(null);
          setShop(null);
          setLoading(false);
          return;
        }

        unsubProfile = onSnapshot(
          userRef,
          (snap) => {
            if (!snap.exists()) {
              setUserProfile(null);
              setLoading(false);
              return;
            }
            const pData = { uid: fbUser.uid, ...snap.data() };
            setUserProfile(pData);

            if (pData.shopId && !unsubShop) {
              unsubShop = onSnapshot(
                doc(db, 'shops', pData.shopId),
                (shopSnap) => {
                  if (shopSnap.exists()) {
                    setShop({ id: shopSnap.id, ...shopSnap.data() });
                  } else {
                    setShop(null);
                  }
                  setLoading(false);
                },
                (err) => {
                  console.error('Shop listen error:', err);
                  setLoading(false);
                }
              );
            } else if (!pData.shopId) {
              setLoading(false);
            }
          },
          (err) => {
            console.error('Profile listen error:', err);
            setAuthError('အကောင့်အချက်အလက် ဖတ်ယူရာတွင် အမှားဖြစ်ပွားပါသည်။');
            setLoading(false);
          }
        );
      } catch (err) {
        console.error('Auth resolution error:', err);
        setAuthError(err.message || 'ဝင်ရောက်ရာတွင် အမှားဖြစ်ပွားပါသည်။');
        setLoading(false);
      }
    });

    return () => {
      cleanupSubs();
      unsubAuth();
    };
  }, []);

  const loginWithGoogle = async () => {
    setAuthError('');
    try {
      if (Capacitor.isNativePlatform()) {
        const res = await NativeGoogleAuth.signIn();
        if (!res?.idToken) {
          throw new Error('Google ID Token မရရှိပါ။ SHA-1 ကို Firebase Console ထဲ ထည့်ပေးပါ။');
        }
        const credential = GoogleAuthProvider.credential(res.idToken);
        await signInWithCredential(auth, credential);
      } else {
        await signInWithPopup(auth, googleProvider);
      }
    } catch (err) {
      console.error('Google sign in error:', err);
      const code = err?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === '12501' || code === 'CANCELLED') {
        setAuthError('Google ဝင်ရောက်ခြင်းကို ပိတ်လိုက်ပါသည်။');
      } else if (code === 'auth/unauthorized-domain') {
        setAuthError('ဤ Website Domain ကို Firebase Authorized Domains ထဲ ထည့်ပေးရန် လိုအပ်ပါသည်။');
      } else {
        setAuthError(err?.message || 'Google ဖြင့် ဝင်ရောက်မရပါ။');
      }
      throw err;
    }
  };

  const loginWithIdPassword = async (shopCode, loginId, password) => {
    setAuthError('');
    try {
      const email = loginId.includes('@')
        ? loginId.trim().toLowerCase()
        : buildInternalEmail(loginId, shopCode);
      await signInWithEmailAndPassword(auth, email, password);
    } catch (err) {
      console.error('ID login error:', err);
      const code = err?.code || '';
      if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
        setAuthError('Shop Code၊ Login ID သို့မဟုတ် Password မှားယွင်းနေပါသည်။');
      } else if (code === 'auth/too-many-requests') {
        setAuthError('အကြိမ်ရေများစွာ မှားယွင်းထားသဖြင့် ခဏစောင့်ပြီးမှ ပြန်ဝင်ပါ။');
      } else {
        setAuthError(err?.message || 'ဝင်ရောက်ရာတွင် အမှားဖြစ်ပွားပါသည်။');
      }
      throw err;
    }
  };

  const logout = async () => {
    try {
      if (Capacitor.isNativePlatform()) {
        await NativeGoogleAuth.signOut().catch(() => {});
      }
      await signOut(auth);
    } catch (err) {
      console.error('Sign out error:', err);
    }
  };

  const lockState = useMemo(() => {
    if (!userProfile) return { locked: false, reason: '' };
    if (userProfile.role === ROLES.FOUNDER) return { locked: false, reason: '' };

    if (userProfile.isDeleted || userProfile.status !== 'active') {
      return {
        locked: true,
        title: 'အကောင့် ပိတ်ထားပါသည်',
        reason: 'သင့်ဝန်ထမ်းအကောင့်ကို ယာယီပိတ်ထား သို့မဟုတ် ဖျက်သိမ်းထားပါသည်။ ဆိုင်ပိုင်ရှင်ထံ ဆက်သွယ်ပါ။',
      };
    }

    if (!shop) {
      return {
        locked: true,
        title: 'ဆိုင်အချက်အလက် မတွေ့ပါ',
        reason: 'သင့်ဆိုင်အကောင့်ကို ရှာမတွေ့ပါ။ Founder ထံ ဆက်သွယ်စစ်ဆေးပါ။',
      };
    }

    if (shop.isDeleted || shop.status === 'deleted') {
      return {
        locked: true,
        title: 'ဆိုင်အကောင့် ဖျက်သိမ်းထားပါသည်',
        reason: 'ဤဆိုင်အကောင့်ကို Recycle Bin ထဲသို့ ရွှေ့ထားပါသည်။ ပြန်ဖွင့်ရန် Founder ထံ ဆက်သွယ်ပါ။',
      };
    }

    if (shop.status === 'suspended') {
      return {
        locked: true,
        title: 'ဆိုင်အကောင့် ယာယီရပ်ဆိုင်းထားပါသည်',
        reason: 'အကောင့်ပြန်လည်ဖွင့်လှစ်ရန် Founder ထံ ဆက်သွယ်ပေးပါ။',
      };
    }

    const expiryDate = shop.expiryDate?.toDate ? shop.expiryDate.toDate() : null;
    if (expiryDate && expiryDate.getTime() < Date.now()) {
      return {
        locked: true,
        title: 'လစဉ်/နှစ်စဉ် သက်တမ်းကုန်ဆုံးသွားပါပြီ',
        reason: `သက်တမ်းကုန်ဆုံးရက် (${expiryDate.toLocaleDateString('en-GB')}) ကျော်လွန်သွားပါပြီ။ ဆက်လက်အသုံးပြုရန် ဖုန်း/Viber (${globalConfig.founderPhone || SUPPORT_CONTACT.phone}) သို့ ဆက်သွယ်ပါ။`,
      };
    }

    return { locked: false, reason: '' };
  }, [userProfile, shop, globalConfig.founderPhone]);

  // Granular Manager Permissions controlled by Shop Owner
  const managerPermissions = useMemo(() => {
    return { ...DEFAULT_MANAGER_PERMISSIONS, ...(shop?.managerPermissions || {}) };
  }, [shop?.managerPermissions]);

  const isFounder = userProfile?.role === ROLES.FOUNDER;
  const isOwner = userProfile?.role === ROLES.OWNER;
  const isOperator = userProfile?.role === ROLES.OPERATOR;
  const isCashier = userProfile?.role === ROLES.CASHIER;
  const isManagerOrOwner = isOwner || isOperator;

  const can = (permissionKey) => {
    if (isOwner || isFounder) return true;
    if (isOperator) return Boolean(managerPermissions[permissionKey]);
    return false;
  };

  const value = {
    firebaseUser,
    userProfile,
    shop,
    globalConfig,
    loading,
    authError,
    setAuthError,
    isOnline,
    lockState,
    loginWithGoogle,
    loginWithIdPassword,
    logout,
    isFounder,
    isOwner,
    isOperator,
    isCashier,
    isManagerOrOwner,
    managerPermissions,
    can,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
