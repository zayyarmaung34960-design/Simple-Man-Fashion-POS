import React, { useState } from 'react';
import { Lock, X } from 'lucide-react';
import { hashPin } from '../utils/formatters.js';

export default function PinConfirmModal({
  open,
  title = 'Security PIN အတည်ပြုပါ',
  description = 'စတော့နှင့် ဈေးနှုန်း ပြင်ဆင်/ဖျက်ဆီးရန် Owner/Manager Security PIN ထည့်ပါ။',
  expectedPinHash,
  onConfirm,
  onClose,
}) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);

  if (!open) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setChecking(true);
    try {
      // Default PIN is "1234" if shop owner hasn't customized one yet
      const enteredHash = await hashPin(pin);
      const defaultHash = await hashPin('1234');
      const targetHash = expectedPinHash || defaultHash;

      if (enteredHash !== targetHash) {
        setError('Security PIN မှားယွင်းနေပါသည်။ (မူလ PIN: 1234)');
        setChecking(false);
        return;
      }

      setPin('');
      setChecking(false);
      await onConfirm();
    } catch (err) {
      setError(err?.message || 'အတည်ပြုရာတွင် အမှားဖြစ်ပွားပါသည်။');
      setChecking(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-2xl border border-slate-200">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2 text-navy-900 font-bold">
            <Lock className="w-5 h-5 text-amber-600" />
            <span>{title}</span>
          </div>
          <button onClick={onClose} className="p-1 text-slate-400 hover:text-slate-700 rounded-lg">
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-sm text-slate-600 mb-4">{description}</p>

        <form onSubmit={handleSubmit} className="space-y-3">
          <input
            type="password"
            inputMode="numeric"
            maxLength={8}
            autoFocus
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            placeholder="PIN ရိုက်ထည့်ပါ (ဥပမာ - 1234)"
            className="w-full px-4 py-3 text-center tracking-widest font-bold border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-navy-700"
            required
          />

          {error && <p className="text-xs text-red-600 font-medium text-center">{error}</p>}

          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 rounded-xl border border-slate-300 text-slate-700 font-medium hover:bg-slate-50"
            >
              မလုပ်တော့ပါ
            </button>
            <button
              type="submit"
              disabled={checking || !pin}
              className="flex-1 py-2.5 rounded-xl bg-navy-900 text-white font-medium hover:bg-navy-800 disabled:opacity-50"
            >
              {checking ? 'စစ်နေသည်...' : 'အတည်ပြုမည်'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
