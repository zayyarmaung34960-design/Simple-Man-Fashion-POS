import React, { useState } from 'react';
import { ShieldCheck, Store, KeyRound, Eye, EyeOff, Wifi, WifiOff } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext.jsx';
import { APP_VERSION } from '../config/constants.js';

export default function LoginScreen() {
  const { loginWithGoogle, loginWithIdPassword, authError, setAuthError, isOnline } = useAuth();
  const [mode, setMode] = useState('id'); // 'id' | 'google'
  const [shopCode, setShopCode] = useState(() => localStorage.getItem('smf_last_shop_code') || '');
  const [loginId, setLoginId] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleIdLogin = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setAuthError('');
    try {
      localStorage.setItem('smf_last_shop_code', shopCode.trim().toUpperCase());
      await loginWithIdPassword(shopCode, loginId, password);
    } catch {
      // Error already set in context
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogle = async () => {
    setSubmitting(true);
    setAuthError('');
    try {
      await loginWithGoogle();
    } catch {
      // Error already set in context
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-gradient-to-br from-navy-950 via-navy-900 to-slate-900 flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl overflow-hidden">
        {/* Brand Header */}
        <div className="bg-navy-900 text-white px-6 py-7 text-center relative">
          <div className="absolute top-3 right-3">
            <span
              className={`inline-flex items-center gap-1 text-[11px] px-2.5 py-1 rounded-full font-medium ${
                isOnline ? 'bg-emerald-500/20 text-emerald-200' : 'bg-amber-500/20 text-amber-200'
              }`}
            >
              {isOnline ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
              {isOnline ? 'Online' : 'Offline'}
            </span>
          </div>

          <div className="w-16 h-16 rounded-2xl bg-navy-800 border border-sand-400/50 flex items-center justify-center mx-auto mb-3 shadow-inner">
            <span className="text-2xl font-extrabold tracking-tight text-sand-200">MF</span>
          </div>
          <h1 className="text-xl font-bold tracking-tight">Simple Man Fashion POS</h1>
          <p className="text-xs text-sand-300 mt-1">အမျိုးသားဖက်ရှင်ဆိုင် အရောင်း၊ စတော့နှင့် ငွေစာရင်းစနစ်</p>
        </div>

        {/* Mode Switch Tabs */}
        <div className="p-6 space-y-5">
          <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => { setMode('id'); setAuthError(''); }}
              className={`py-2.5 rounded-lg text-sm font-semibold transition flex items-center justify-center gap-1.5 ${
                mode === 'id' ? 'bg-white text-navy-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <KeyRound className="w-4 h-4" />
              ID / Password
            </button>
            <button
              type="button"
              onClick={() => { setMode('google'); setAuthError(''); }}
              className={`py-2.5 rounded-lg text-sm font-semibold transition flex items-center justify-center gap-1.5 ${
                mode === 'google' ? 'bg-white text-navy-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <ShieldCheck className="w-4 h-4" />
              Google Login
            </button>
          </div>

          {authError && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium leading-relaxed">
              {authError}
            </div>
          )}

          {mode === 'id' ? (
            <form onSubmit={handleIdLogin} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  ဆိုင်ကုဒ် (Shop Code)
                </label>
                <div className="relative">
                  <Store className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                  <input
                    type="text"
                    value={shopCode}
                    onChange={(e) => setShopCode(e.target.value.toUpperCase())}
                    placeholder="ဥပမာ - MF001"
                    className="w-full pl-10 pr-4 py-2.5 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-navy-700 uppercase font-medium"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  ဝန်ထမ်း / ပိုင်ရှင် ID (Login ID)
                </label>
                <input
                  type="text"
                  value={loginId}
                  onChange={(e) => setLoginId(e.target.value)}
                  placeholder="ဥပမာ - owner1, cashier1"
                  className="w-full px-4 py-2.5 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-navy-700"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  လျှို့ဝှက်နံပါတ် (Password)
                </label>
                <div className="relative">
                  <input
                    type={showPw ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-4 pr-11 py-2.5 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-navy-700"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw(!showPw)}
                    className="absolute right-3 top-2.5 p-1 text-slate-400 hover:text-slate-600"
                  >
                    {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 rounded-xl bg-navy-900 text-white font-semibold hover:bg-navy-800 active:scale-[0.99] transition disabled:opacity-50"
              >
                {submitting ? 'ဝင်ရောက်နေသည်...' : 'အကောင့်ဝင်မည် (Sign In)'}
              </button>

              <p className="text-[11px] text-slate-500 text-center">
                Shop Owner၊ Operator နှင့် Sales Staff များအတွက် (OTP မလိုအပ်ပါ)
              </p>
            </form>
          ) : (
            <div className="space-y-4 py-2">
              <div className="bg-navy-50 border border-navy-100 rounded-2xl p-4 text-xs text-navy-800 space-y-1.5 leading-relaxed">
                <p className="font-bold">Google Account ဖြင့် ဝင်ရောက်ရန်</p>
                <p>• <strong>Founder:</strong> စနစ်ပိုင်ရှင် Google Account ဖြင့်သာ ဝင်ရမည်။</p>
                <p>• <strong>Shop Owner:</strong> Founder မှ Google Email ချိတ်ပေးထားသော ဆိုင်ပိုင်ရှင်များ ဝင်ရောက်နိုင်သည်။</p>
              </div>

              <button
                type="button"
                onClick={handleGoogle}
                disabled={submitting}
                className="w-full py-3.5 px-4 rounded-xl bg-white border-2 border-slate-200 text-slate-800 font-semibold flex items-center justify-center gap-3 hover:bg-slate-50 hover:border-navy-300 active:scale-[0.99] transition disabled:opacity-50 shadow-sm"
              >
                <svg className="w-5 h-5" viewBox="0 0 24 24">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
                </svg>
                <span>{submitting ? 'ချိတ်ဆက်နေသည်...' : 'Continue with Google'}</span>
              </button>
            </div>
          )}
        </div>
      </div>

      <p className="text-xs text-slate-400 mt-5">
        Simple Man Fashion POS v{APP_VERSION} • Standalone SaaS
      </p>
    </div>
  );
}
