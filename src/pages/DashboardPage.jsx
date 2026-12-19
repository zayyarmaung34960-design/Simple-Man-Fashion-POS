import React, { useEffect, useMemo, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import {
  TrendingUp,
  ShoppingBag,
  AlertTriangle,
  Calendar,
  Phone,
  Award,
  ArrowRight,
} from 'lucide-react';
import { db } from '../firebase/firebase.js';
import { useAuth } from '../contexts/AuthContext.jsx';
import { SUPPORT_CONTACT } from '../config/constants.js';
import { formatMMK, getMonthStr, getTodayStr, toInt } from '../utils/formatters.js';

export default function DashboardPage({ onNavigate }) {
  const { shop, globalConfig, isOwner } = useAuth();
  const [sales, setSales] = useState([]);
  const [products, setProducts] = useState([]);
  const today = getTodayStr();
  const month = getMonthStr();

  useEffect(() => {
    if (!shop?.id) return;
    const u1 = onSnapshot(collection(db, 'shops', shop.id, 'sales'), (snap) =>
      setSales(snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((s) => !s.isDeleted))
    );
    const u2 = onSnapshot(
      query(collection(db, 'shops', shop.id, 'products'), where('isDeleted', '!=', true)),
      (snap) => setProducts(snap.docs.map((d) => ({ id: d.id, ...d.data() })))
    );
    return () => { u1(); u2(); };
  }, [shop?.id]);

  const stats = useMemo(() => {
    const todaySales = sales.filter((s) => s.saleDate === today);
    const monthSales = sales.filter((s) => String(s.saleDate || '').startsWith(month));
    const todayTotal = todaySales.reduce((sum, s) => sum + toInt(s.grandTotal), 0);
    const monthTotal = monthSales.reduce((sum, s) => sum + toInt(s.grandTotal), 0);

    let lowStockCount = 0;
    for (const p of products) {
      const th = toInt(p.lowStockThreshold || 3);
      for (const v of p.variants || []) {
        if (toInt(v.stockQty) <= th) lowStockCount++;
      }
    }

    // Best seller this month
    const byStaff = {};
    for (const s of monthSales) {
      const key = s.cashierName || 'Staff';
      byStaff[key] = (byStaff[key] || 0) + toInt(s.grandTotal);
    }
    const topStaff = Object.entries(byStaff).sort((a, b) => b[1] - a[1])[0] || null;

    return { todayTotal, todayCount: todaySales.length, monthTotal, lowStockCount, topStaff };
  }, [sales, products, today, month]);

  const dayOfWeek = new Date().getDay();
  const isHolidayToday =
    (shop?.weeklyOffDays || []).includes(dayOfWeek) ||
    (shop?.holidayDates || []).includes(today);

  return (
    <div className="space-y-4 pb-20 lg:pb-4">
      {isHolidayToday && (
        <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-300 text-amber-900 text-xs font-bold flex items-center gap-2">
          <Calendar className="w-4 h-4 shrink-0" />
          ယနေ့ ({today}) သည် ဆိုင်ပိတ်ရက် (Holiday / Off Day) အဖြစ် သတ်မှတ်ထားပါသည်။
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-navy-950 text-white rounded-2xl p-4 shadow-sm">
          <p className="text-[11px] text-sand-300">ယနေ့ ရောင်းရငွေ ({today})</p>
          <p className="text-xl font-extrabold mt-1">{formatMMK(stats.todayTotal)}</p>
          <p className="text-[11px] text-slate-300 mt-1">ဘောင်ချာ {stats.todayCount} စောင်</p>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm">
          <p className="text-[11px] text-slate-500">ယခုလ စုစုပေါင်းအရောင်း</p>
          <p className="text-xl font-extrabold text-navy-900 mt-1">{formatMMK(stats.monthTotal)}</p>
          <p className="text-[11px] text-emerald-600 mt-1 flex items-center gap-1"><TrendingUp className="w-3 h-3" /> {month}</p>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm">
          <p className="text-[11px] text-slate-500">စတော့နည်းနေသော Variant</p>
          <p className={`text-xl font-extrabold mt-1 ${stats.lowStockCount > 0 ? 'text-amber-600' : 'text-emerald-600'}`}>
            {stats.lowStockCount} မျိုး
          </p>
          <button onClick={() => onNavigate('inventory')} className="text-[11px] text-navy-700 font-semibold mt-1 flex items-center gap-0.5 hover:underline">
            စတော့စစ်မည် <ArrowRight className="w-3 h-3" />
          </button>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm">
          <p className="text-[11px] text-slate-500 flex items-center gap-1"><Award className="w-3.5 h-3.5 text-amber-500" /> လအတွင်း အရောင်းအကောင်းဆုံး</p>
          <p className="text-base font-extrabold text-navy-900 mt-1 truncate">{stats.topStaff ? stats.topStaff[0] : '-'}</p>
          <p className="text-[11px] text-emerald-700 font-semibold mt-0.5">{stats.topStaff ? formatMMK(stats.topStaff[1]) : '0 Ks'}</p>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <button onClick={() => onNavigate('pos')} className="p-4 rounded-2xl bg-emerald-600 text-white font-bold text-sm flex items-center justify-center gap-2 hover:bg-emerald-700 shadow-sm">
          <ShoppingBag className="w-5 h-5" /> POS အရောင်းဖွင့်မည်
        </button>
        <button onClick={() => onNavigate('hr')} className="p-4 rounded-2xl bg-white border border-slate-200 text-navy-900 font-bold text-sm hover:bg-slate-50">
          တက်/ဆင်း & Leaderboard
        </button>
        <button onClick={() => onNavigate('ledger')} className="p-4 rounded-2xl bg-white border border-slate-200 text-navy-900 font-bold text-sm hover:bg-slate-50">
          နေ့စဉ်စာရင်း & Ledger
        </button>
        <button onClick={() => onNavigate('guide')} className="p-4 rounded-2xl bg-white border border-slate-200 text-navy-900 font-bold text-sm hover:bg-slate-50">
          အသုံးပြုနည်း လမ်းညွှန်
        </button>
      </div>

      {/* Renewal & Support Banner */}
      <div className="bg-sand-50 border border-sand-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 text-navy-900">
          <Phone className="w-4 h-4 text-navy-700 shrink-0" />
          <span>
            <strong>သက်တမ်းတိုးရန် / နည်းပညာအကူအညီ (Ph / Viber):</strong>{' '}
            <strong className="text-navy-950">{globalConfig.founderPhone || SUPPORT_CONTACT.phone}</strong>
          </span>
        </div>
        {isOwner && (
          <button onClick={() => onNavigate('settings')} className="text-navy-800 font-bold hover:underline text-left sm:text-right">
            ဆိုင်ဆက်တင် / ပိတ်ရက် သတ်မှတ်ရန် →
          </button>
        )}
      </div>
    </div>
  );
}
