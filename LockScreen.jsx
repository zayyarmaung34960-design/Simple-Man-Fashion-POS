import React from 'react';
import { Lock, Phone, MessageCircle, LogOut } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext.jsx';

export default function LockScreen() {
  const { lockState, globalConfig, shop, logout } = useAuth();

  return (
    <div className="min-h-screen bg-gradient-to-br from-navy-950 via-navy-900 to-slate-900 flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white rounded-3xl shadow-2xl p-6 text-center space-y-5">
        <div className="w-16 h-16 rounded-2xl bg-red-50 text-red-600 flex items-center justify-center mx-auto">
          <Lock className="w-8 h-8" />
        </div>

        <div className="space-y-2">
          <h1 className="text-xl font-bold text-slate-900">{lockState.title || 'အကောင့် ခေတ္တပိတ်ထားပါသည်'}</h1>
          {shop?.shopName && (
            <p className="text-sm font-semibold text-navy-700">{shop.shopName} ({shop.shopCode})</p>
          )}
          <p className="text-sm text-slate-600 leading-relaxed">{lockState.reason}</p>
        </div>

        <div className="bg-sand-50 border border-sand-200 rounded-2xl p-4 space-y-2 text-left">
          <p className="text-xs font-semibold uppercase tracking-wider text-navy-600">
            Founder ဆက်သွယ်ရန် (သက်တမ်းတိုး / အကူအညီ)
          </p>
          <p className="font-bold text-navy-900">{globalConfig.founderName || 'Simple POS Support'}</p>
          <div className="flex items-center gap-2 text-sm text-slate-700">
            <Phone className="w-4 h-4 text-navy-700" />
            <span>ဖုန်း: {globalConfig.founderPhone || '09-453735198'}</span>
          </div>
          <div className="flex items-center gap-2 text-sm text-slate-700">
            <MessageCircle className="w-4 h-4 text-purple-600" />
            <span>Viber: {globalConfig.founderViber || globalConfig.founderPhone || '09-453735198'}</span>
          </div>
        </div>

        <button
          onClick={logout}
          className="w-full py-3 rounded-xl bg-slate-100 text-slate-700 font-semibold flex items-center justify-center gap-2 hover:bg-slate-200"
        >
          <LogOut className="w-4 h-4" />
          အကောင့်မှ ထွက်မည် (Sign Out)
        </button>
      </div>
    </div>
  );
}
