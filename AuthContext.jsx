import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { FirebaseAuthentication } from '@capacitor-firebase/authentication';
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
import { FOUNDER_EMAIL, ROLES } from '../config/constants.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [firebaseUser, setFirebaseUser] = useState(null);
  const [userProfile, setUserProfile] = useState(null);
  const [shop, setShop] = useState(null);
  const [globalConfig, setGlobalConfig] = useState({
    founderName: 'Simple POS Support',
    founderPhone: '09-453735198',
    founderViber: '09-453735198',
    announcement: '',
  });
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState('');
  const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);

  // Track online/offline state for Offline-First POS badge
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

  // Listen to Firebase Auth state & resolve Unified Profile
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

      // Subscribe to global founder contact info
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

      // 1. Master Founder auto-profile (Google Login Only)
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

      // 2. Check existing users/{uid}; if missing and Google verified, check owner_invites/{emailLower}
      try {
        const userRef = doc(db, 'users', fbUser.uid);
        let userSnap = await getDoc(userRef);

        if (!userSnap.exists() && fbUser.emailVerified && emailLower) {
          const inviteRef = doc(db, 'owner_invites', emailLower);
          const inviteSnap = await getDoc(inviteRef);
          if (inviteSnap.exists() && inviteSnap.data().status === 'pending') {
            const invite = inviteSnap.data();
            await setDoc(userRef, {
              uid: fbUser.uid,
              role: ROLES.OWNER,
              shopId: invite.shopId,
              shopCode: invite.shopCode || '',
              loginId: emailLower,
              email: emailLower,
              displayName: invite.ownerName || fbUser.displayName || 'Shop Owner',
              status: 'active',
              isDeleted: false,
              createdAt: serverTimestamp(),
            });
            await updateDoc(inviteRef, {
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

        // Subscribe live to user profile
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

            // Subscribe live to user's shop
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

  // Google Sign-In (Works on both Android Native Capacitor APK & Web/iPhone Safari)
  const loginWithGoogle = async () => {
    setAuthError('');
    try {
      if (Capacitor.isNativePlatform()) {
        const result = await FirebaseAuthentication.signInWithGoogle();
        const idToken = result?.credential?.idToken;
        if (!idToken) {
          throw new Error('Google ID Token မရရှိပါ။ SHA-1 နှင့် google-services.json ကို စစ်ဆေးပါ။');
        }
        const credential = GoogleAuthProvider.credential(idToken);
        await signInWithCredential(auth, credential);
      } else {
        await signInWithPopup(auth, googleProvider);
      }
    } catch (err) {
      console.error('Google sign in error:', err);
      const code = err?.code || '';
      if (code === 'auth/popup-closed-by-user') {
        setAuthError('Google ဝင်ရောက်ခြင်းကို ပိတ်လိုက်ပါသည်။');
      } else if (code === 'auth/unauthorized-domain') {
        setAuthError('ဤ Website Domain ကို Firebase Authorized Domains ထဲ ထည့်ပေးရန် လိုအပ်ပါသည်။');
      } else {
        setAuthError(err?.message || 'Google ဖြင့် ဝင်ရောက်မရပါ။');
      }
      throw err;
    }
  };

  // ID + Password Login (Owner / Operator / Cashier)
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
        await FirebaseAuthentication.signOut().catch(() => {});
      }
      await signOut(auth);
    } catch (err) {
      console.error('Sign out error:', err);
    }
  };

  // Compute lock status (Expired / Suspended / Deleted / Disabled User)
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
        reason: 'ဤဆိုင်အကောင့်ကို စနစ်မှ ပိတ်သိမ်းထားပါသည်။',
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
        reason: `သက်တမ်းကုန်ဆုံးရက် (${expiryDate.toLocaleDateString('en-GB')}) ကျော်လွန်သွားပါပြီ။ ဆက်လက်အသုံးပြုရန် Founder ထံ သက်တမ်းတိုးပေးပါ။`,
      };
    }

    return { locked: false, reason: '' };
  }, [userProfile, shop]);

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
    isFounder: userProfile?.role === ROLES.FOUNDER,
    isOwner: userProfile?.role === ROLES.OWNER,
    isOperator: userProfile?.role === ROLES.OPERATOR,
    isCashier: userProfile?.role === ROLES.CASHIER,
    isManagerOrOwner: userProfile?.role === ROLES.OWNER || userProfile?.role === ROLES.OPERATOR,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
