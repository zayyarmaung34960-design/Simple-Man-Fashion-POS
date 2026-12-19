import React, { useEffect, useState } from 'react';
import {
  collection,
  doc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  Settings,
  Shield,
  Download,
  Upload,
  RotateCcw,
  Save,
  KeyRound,
  Calendar,
  Sliders,
  Phone,
  X,
} from 'lucide-react';
import { db } from '../firebase/firebase.js';
import { useAuth } from '../contexts/AuthContext.jsx';
import {
  DEFAULT_MANAGER_PERMISSIONS,
  MANAGER_PERMISSION_LABELS,
  SUPPORT_CONTACT,
  WEEKDAYS,
} from '../config/constants.js';
import { formatDateTime, hashPin } from '../utils/formatters.js';
import { downloadJsonBackup } from '../utils/exportUtils.js';
import { logAuditEvent } from '../utils/audit.js';

export default function SettingsAuditPage() {
  const { shop, userProfile, globalConfig, isOwner, can } = useAuth();
  const [shopName, setShopName] = useState(shop?.shopName || '');
  const [phone, setPhone] = useState(shop?.phone || '');
  const [address, setAddress] = useState(shop?.address || '');
  const [cutoff, setCutoff] = useState(shop?.attendanceCutoffTime || '09:30');
  const [attendanceMode, setAttendanceMode] = useState(shop?.attendanceMode || 'daily');
  const [dailyReportMode, setDailyReportMode] = useState(shop?.dailyReportMode || 'manual');
  const [dailyReportTime, setDailyReportTime] = useState(shop?.dailyReportTime || '20:30');
  const [weeklyOffDays, setWeeklyOffDays] = useState(shop?.weeklyOffDays || []);
  const [holidayDates, setHolidayDates] = useState(shop?.holidayDates || []);
  const [newHolidayDate, setNewHolidayDate] = useState('');
  const [mgrPerms, setMgrPerms] = useState({ ...DEFAULT_MANAGER_PERMISSIONS, ...(shop?.managerPermissions || {}) });
  const [footer, setFooter] = useState(shop?.receiptFooter || '');
  const [newPin, setNewPin] = useState('');
  const [auditLogs, setAuditLogs] = useState([]);
  const [deletedProducts, setDeletedProducts] = useState([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setShopName(shop?.shopName || '');
    setPhone(shop?.phone || '');
    setAddress(shop?.address || '');
    setCutoff(shop?.attendanceCutoffTime || '09:30');
    setAttendanceMode(shop?.attendanceMode || 'daily');
    setDailyReportMode(shop?.dailyReportMode || 'manual');
    setDailyReportTime(shop?.dailyReportTime || '20:30');
    setWeeklyOffDays(shop?.weeklyOffDays || []);
    setHolidayDates(shop?.holidayDates || []);
    setMgrPerms({ ...DEFAULT_MANAGER_PERMISSIONS, ...(shop?.managerPermissions || {}) });
    setFooter(shop?.receiptFooter || '');
  }, [shop]);

  useEffect(() => {
    if (!shop?.id || !isOwner) return;
    const u1 = onSnapshot(
      query(collection(db, 'shops', shop.id, 'audit_logs'), orderBy('timestamp', 'desc')),
      (snap) => setAuditLogs(snap.docs.map((d) => ({ id: d.id, ...d.data() })).slice(0, 80))
    );
    const u2 = onSnapshot(
      query(collection(db, 'shops', shop.id, 'products'), where('isDeleted', '==', true)),
      (snap) => setDeletedProducts(snap.docs.map((d) => ({ id: d.id, ...d.data() })))
    );
    return () => { u1(); u2(); };
  }, [shop?.id, isOwner]);

  const toggleWeekday = (dayId) => {
    setWeeklyOffDays((prev) => (prev.includes(dayId) ? prev.filter((d) => d !== dayId) : [...prev, dayId]));
  };

  const addHoliday = () => {
    if (!newHolidayDate || holidayDates.includes(newHolidayDate)) return;
    setHolidayDates((prev) => [...prev, newHolidayDate].sort());
    setNewHolidayDate('');
  };

  const handleSaveHolidaysOnly = async () => {
    setSaving(true);
    try {
      await updateDoc(doc(db, 'shops', shop.id), { weeklyOffDays, holidayDates });
      await logAuditEvent({
        shopId: shop.id,
        userProfile,
        action: 'HOLIDAYS_UPDATE',
        targetCollection: 'shops',
        targetId: shop.id,
        summary: `Updated shop holidays/off-days`,
      });
      alert('ရုံးဖွင့်ရက်/ပိတ်ရက် သိမ်းဆည်းပြီးပါပြီ။');
    } catch (err) {
      alert(err?.message || 'သိမ်းဆည်းမရပါ။');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveShopSettings = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const updates = {
        shopName: shopName.trim(),
        phone: phone.trim(),
        address: address.trim(),
        attendanceCutoffTime: cutoff,
        attendanceMode,
        dailyReportMode,
        dailyReportTime,
        weeklyOffDays,
        holidayDates,
        managerPermissions: mgrPerms,
        receiptFooter: footer.trim(),
      };
      if (newPin.trim()) {
        if (newPin.trim().length < 4) throw new Error('Security PIN သည် အနည်းဆုံး ၄ လုံး ရှိရမည်။');
        updates.securityPinHash = await hashPin(newPin.trim());
      }
      await updateDoc(doc(db, 'shops', shop.id), updates);
      await logAuditEvent({
        shopId: shop.id,
        userProfile,
        action: 'SHOP_SETTINGS_UPDATE',
        targetCollection: 'shops',
        targetId: shop.id,
        summary: `Updated shop settings, holidays & manager permissions`,
      });
      setNewPin('');
      alert('ဆိုင်ဆက်တင်အားလုံး သိမ်းဆည်းပြီးပါပြီ။');
    } catch (err) {
      alert(err?.message || 'သိမ်းဆည်းမရပါ။');
    } finally {
      setSaving(false);
    }
  };

  const handleRestoreProduct = async (p) => {
    await updateDoc(doc(db, 'shops', shop.id, 'products', p.id), { isDeleted: false });
    alert(`"${p.name}" ကို စတော့ထဲသို့ ပြန်ယူပြီးပါပြီ။`);
  };

  const handleDownloadBackup = async () => {
    const colNames = ['products', 'sales', 'exchanges', 'customers', 'expenses', 'ledger_entries', 'rate_versions', 'payroll', 'daily_reports', 'attendance_reports'];
    const dump = { exportedAt: new Date().toISOString(), shopCode: shop.shopCode, collections: {} };
    for (const c of colNames) {
      const snap = await getDocs(collection(db, 'shops', shop.id, c));
      dump.collections[c] = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    }
    downloadJsonBackup(dump, shop.shopCode);
  };

  const handleRestoreJson = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!window.confirm('Backup JSON ဖိုင်မှ ဒေတာများကို ပြန်သွင်းမည်လား?')) return;
    try {
      const parsed = JSON.parse(await file.text());
      const cols = parsed?.collections || {};
      let restoredCount = 0;
      for (const colName of ['products', 'customers', 'expenses']) {
        for (const item of cols[colName] || []) {
          const { id, ...rest } = item;
          if (!id) continue;
          await setDoc(doc(db, 'shops', shop.id, colName, id), rest, { merge: true });
          restoredCount++;
        }
      }
      alert(`Backup ပြန်သွင်းပြီးပါပြီ (${restoredCount} မှတ်တမ်း)။`);
    } catch (err) {
      alert('Backup JSON ဖိုင် မမှန်ကန်ပါ: ' + err.message);
    }
  };

  return (
    <div className="space-y-4 pb-20 lg:pb-4">
      {/* Renewal / Support Contact Banner */}
      <div className="bg-navy-950 text-white rounded-2xl p-4 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2">
          <Phone className="w-4 h-4 text-sand-300" />
          <span>သက်တမ်းတိုးရန် / နည်းပညာအကူအညီ (Ph / Viber): <strong className="text-sand-300 text-sm">{globalConfig.founderPhone || SUPPORT_CONTACT.phone}</strong></span>
        </div>
        <span className="font-mono text-slate-300">Shop Code: {shop?.shopCode}</span>
      </div>

      {/* Holidays & Off-days (Owner + Manager if permitted) */}
      {can('canManageHolidays') && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
          <h3 className="font-bold text-navy-900 text-base flex items-center gap-2">
            <Calendar className="w-5 h-5 text-navy-700" />
            ရုံးဖွင့်ရက် / ဆိုင်ပိတ်ရက် သတ်မှတ်ခြင်း (Holidays & Off Days)
          </h3>
          <div>
            <p className="text-xs font-semibold text-slate-600 mb-2">အပတ်စဉ် ပိတ်ရက်များ (Weekly Off Days)</p>
            <div className="flex flex-wrap gap-2">
              {WEEKDAYS.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => toggleWeekday(d.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold border ${
                    weeklyOffDays.includes(d.id) ? 'bg-red-600 text-white border-red-600' : 'bg-slate-50 text-slate-700 border-slate-200'
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold text-slate-600">အထူးပိတ်ရက်များ (Custom Holiday Dates)</p>
            <div className="flex gap-2 max-w-sm">
              <input type="date" value={newHolidayDate} onChange={(e) => setNewHolidayDate(e.target.value)} className="flex-1 px-3 py-2 border rounded-xl text-xs" />
              <button type="button" onClick={addHoliday} className="px-4 py-2 rounded-xl bg-navy-900 text-white text-xs font-bold">+ ထည့်</button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {holidayDates.map((dt) => (
                <span key={dt} className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-900 text-xs font-mono font-bold flex items-center gap-1">
                  {dt}
                  <button type="button" onClick={() => setHolidayDates(holidayDates.filter((x) => x !== dt))}><X className="w-3 h-3" /></button>
                </span>
              ))}
            </div>
          </div>

          {!isOwner && (
            <button onClick={handleSaveHolidaysOnly} disabled={saving} className="px-4 py-2 rounded-xl bg-navy-900 text-white text-xs font-semibold">
              ပိတ်ရက်များ သိမ်းဆည်းမည်
            </button>
          )}
        </div>
      )}

      {/* Owner-Only Full Settings, Schedule Modes & Manager Permissions */}
      {isOwner && (
        <>
          <form onSubmit={handleSaveShopSettings} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
            <h2 className="font-bold text-navy-900 text-base flex items-center gap-2">
              <Settings className="w-5 h-5 text-navy-700" />
              ဆိုင်ဆက်တင်၊ အချိန်ဇယားနှင့် Security PIN
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">ဆိုင်အမည် (ဘောင်ချာတွင်ပြမည်)</label>
                <input required value={shopName} onChange={(e) => setShopName(e.target.value)} className="w-full px-3 py-2 border rounded-xl" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">ဆိုင်ဖုန်းနံပါတ်</label>
                <input value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full px-3 py-2 border rounded-xl" />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-600 mb-1">ဆိုင်လိပ်စာ</label>
                <input value={address} onChange={(e) => setAddress(e.target.value)} className="w-full px-3 py-2 border rounded-xl" />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">ဝန်ထမ်း တက်/ဆင်း စနစ်</label>
                <select value={attendanceMode} onChange={(e) => setAttendanceMode(e.target.value)} className="w-full px-3 py-2 border rounded-xl bg-white">
                  <option value="daily">နေ့တိုင်း အသုံးပြုမည် (Daily)</option>
                  <option value="manual">Manual / အရေးကြီးနေ့မှသာ သုံးမည်</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">ဝန်ထမ်းတက်ချိန် Cut-off (HH:MM)</label>
                <input type="time" value={cutoff} onChange={(e) => setCutoff(e.target.value)} className="w-full px-3 py-2 border rounded-xl" />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">မန်နေဂျာ နေ့စဉ်အရောင်းချုပ် တင်ပြမှု</label>
                <select value={dailyReportMode} onChange={(e) => setDailyReportMode(e.target.value)} className="w-full px-3 py-2 border rounded-xl bg-white">
                  <option value="manual">Manual / မသတ်မှတ် (လိုအပ်မှတင်)</option>
                  <option value="daily">နေ့တိုင်း တင်ရမည် (Daily)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">နေ့စဉ်စာရင်းတင်ရမည့် အချိန်</label>
                <input type="time" value={dailyReportTime} onChange={(e) => setDailyReportTime(e.target.value)} className="w-full px-3 py-2 border rounded-xl" />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1 flex items-center gap-1">
                  <KeyRound className="w-3.5 h-3.5 text-amber-600" /> Stock Edit Security PIN အသစ်
                </label>
                <input type="password" inputMode="numeric" value={newPin} onChange={(e) => setNewPin(e.target.value)} placeholder="မပြောင်းလိုပါက ဗလာထားပါ" className="w-full px-3 py-2 border rounded-xl" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">ဘောင်ချာအောက်ခြေ စာသား</label>
                <input value={footer} onChange={(e) => setFooter(e.target.value)} className="w-full px-3 py-2 border rounded-xl" />
              </div>
            </div>

            {/* Granular Manager Permissions */}
            <div className="pt-3 border-t border-slate-100 space-y-2.5">
              <h3 className="font-bold text-navy-900 text-sm flex items-center gap-1.5">
                <Sliders className="w-4 h-4 text-navy-700" />
                မန်နေဂျာ (Manager / Operator) လုပ်ပိုင်ခွင့်များ ထိန်းချုပ်ရန်
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {Object.entries(MANAGER_PERMISSION_LABELS).map(([key, label]) => (
                  <label key={key} className="flex items-center gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(mgrPerms[key])}
                      onChange={(e) => setMgrPerms((prev) => ({ ...prev, [key]: e.target.checked }))}
                    />
                    <span className="font-medium text-slate-800">{label}</span>
                  </label>
                ))}
              </div>
            </div>

            <button type="submit" disabled={saving} className="px-5 py-2.5 rounded-xl bg-navy-900 text-white font-semibold text-sm flex items-center gap-2">
              <Save className="w-4 h-4" /> {saving ? 'သိမ်းနေသည်...' : 'ဆက်တင်အားလုံး သိမ်းဆည်းမည်'}
            </button>
          </form>

          {/* JSON Backup & Restore */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-bold text-navy-900 text-sm">Data Backup & Restore (JSON)</h3>
              <p className="text-xs text-slate-500">ဆိုင်ဒေတာအားလုံးကို Backup ဖိုင်အဖြစ် သိမ်းဆည်း/ပြန်သွင်းနိုင်သည်။</p>
            </div>
            <div className="flex gap-2">
              <button onClick={handleDownloadBackup} className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold flex items-center gap-1.5">
                <Download className="w-4 h-4" /> Backup ဒေါင်းမည်
              </button>
              <label className="px-4 py-2 rounded-xl bg-slate-100 text-slate-800 text-xs font-semibold flex items-center gap-1.5 cursor-pointer hover:bg-slate-200">
                <Upload className="w-4 h-4" /> Restore JSON
                <input type="file" accept=".json" onChange={handleRestoreJson} className="hidden" />
              </label>
            </div>
          </div>

          {/* Soft Delete Restore Bin */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-2.5">
            <h3 className="font-bold text-navy-900 text-sm">ဖျက်ထားသော ပစ္စည်းများ ပြန်ယူရန် ({deletedProducts.length})</h3>
            {deletedProducts.length === 0 ? (
              <p className="text-xs text-slate-400">ဖျက်ထားသော ပစ္စည်း မရှိပါ။</p>
            ) : (
              deletedProducts.map((p) => (
                <div key={p.id} className="p-3 rounded-xl bg-slate-50 border flex items-center justify-between text-xs">
                  <span><strong>{p.name}</strong> ({p.brand} • {p.category})</span>
                  <button onClick={() => handleRestoreProduct(p)} className="px-3 py-1.5 rounded-lg bg-navy-900 text-white font-semibold flex items-center gap-1">
                    <RotateCcw className="w-3.5 h-3.5" /> ပြန်ယူမည်
                  </button>
                </div>
              ))
            )}
          </div>

          {/* Audit Logs */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
            <h3 className="font-bold text-navy-900 text-sm flex items-center gap-2">
              <Shield className="w-4 h-4 text-navy-700" />
              လုပ်ဆောင်ချက် မှတ်တမ်းများ (Audit Logs — ဖျက်၍မရ)
            </h3>
            <div className="space-y-1.5 max-h-80 overflow-y-auto">
              {auditLogs.map((log) => (
                <div key={log.id} className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                  <div>
                    <span className="px-2 py-0.5 rounded bg-navy-100 text-navy-900 font-mono text-[10px] font-bold mr-2">{log.action}</span>
                    <span className="font-medium text-slate-800">{log.summary}</span>
                  </div>
                  <span className="text-[11px] text-slate-500">{log.actorName} ({log.actorRole}) • {formatDateTime(log.timestamp)}</span>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
