import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  Wallet,
  TrendingUp,
  Plus,
  FileSpreadsheet,
  FileText,
  Trash2,
  X,
  Send,
  CheckCircle,
} from 'lucide-react';
import { db } from '../firebase/firebase.js';
import { useAuth } from '../contexts/AuthContext.jsx';
import { EXPENSE_CATEGORIES, PAYMENT_METHODS } from '../config/constants.js';
import { formatDateTime, formatMMK, generateIdempotencyKey, getMonthStr, getTodayStr, toInt } from '../utils/formatters.js';
import { exportElementToPDF, exportToExcel } from '../utils/exportUtils.js';
import { logAuditEvent } from '../utils/audit.js';
import { sendShopNotification } from '../utils/notifications.js';

export default function LedgerExpensesPage() {
  const { shop, userProfile, isOwner, can } = useAuth();
  const [ledger, setLedger] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [dailyReports, setDailyReports] = useState([]);
  const [filterMonth, setFilterMonth] = useState(getMonthStr());
  const [expModal, setExpModal] = useState(false);
  const [closingNote, setClosingNote] = useState('');

  const [expCat, setExpCat] = useState('rent');
  const [expTitle, setExpTitle] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expMethod, setExpMethod] = useState('cash');
  const [expDate, setExpDate] = useState(getTodayStr());
  const [expNote, setExpNote] = useState('');
  const pdfRef = useRef(null);
  const today = getTodayStr();

  useEffect(() => {
    if (!shop?.id) return;
    const u1 = onSnapshot(
      query(collection(db, 'shops', shop.id, 'ledger_entries'), orderBy('createdAt', 'desc')),
      (snap) => setLedger(snap.docs.map((d) => ({ id: d.id, ...d.data() })))
    );
    const u2 = onSnapshot(
      query(collection(db, 'shops', shop.id, 'expenses'), orderBy('createdAt', 'desc')),
      (snap) => setExpenses(snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((e) => !e.isDeleted))
    );
    const u3 = onSnapshot(
      query(collection(db, 'shops', shop.id, 'daily_reports'), orderBy('submittedAt', 'desc')),
      (snap) => setDailyReports(snap.docs.map((d) => ({ id: d.id, ...d.data() })))
    );
    return () => { u1(); u2(); u3(); };
  }, [shop?.id]);

  const monthLedger = useMemo(
    () => ledger.filter((l) => String(l.date || '').startsWith(filterMonth)),
    [ledger, filterMonth]
  );

  const monthExpenses = useMemo(
    () => expenses.filter((e) => String(e.expenseDate || '').startsWith(filterMonth)),
    [expenses, filterMonth]
  );

  const todaySummary = useMemo(() => {
    const todayEntries = ledger.filter((l) => l.date === today);
    let salesTotal = 0;
    let expenseTotal = 0;
    const byMethod = { cash: 0, kpay: 0, wave: 0, bank: 0 };
    for (const e of todayEntries) {
      const amt = toInt(e.amount);
      const m = e.paymentMethod || 'cash';
      if (e.type === 'sale' || (e.type === 'exchange_diff' && e.direction === 'in')) {
        salesTotal += amt;
        byMethod[m] = (byMethod[m] || 0) + amt;
      } else if (e.type === 'expense') {
        expenseTotal += amt;
        byMethod[m] = (byMethod[m] || 0) - amt;
      }
    }
    return { salesTotal, expenseTotal, byMethod };
  }, [ledger, today]);

  const alreadySubmittedToday = dailyReports.some((r) => r.id === today);
  const dailyReportMode = shop?.dailyReportMode || 'manual';
  const dailyReportTime = shop?.dailyReportTime || '20:30';

  const handleSubmitDailyClosing = async () => {
    if (alreadySubmittedToday) {
      alert('ယနေ့အတွက် တစ်နေ့တာ အရောင်းစာရင်းချုပ် တင်ပြပြီးသား ဖြစ်ပါသည်။');
      return;
    }
    await setDoc(doc(db, 'shops', shop.id, 'daily_reports', today), {
      date: today,
      salesTotal: todaySummary.salesTotal,
      expenseTotal: todaySummary.expenseTotal,
      byMethod: todaySummary.byMethod,
      note: closingNote.trim(),
      submittedByUid: userProfile.uid,
      submittedByName: userProfile.displayName || userProfile.loginId,
      submittedAt: serverTimestamp(),
    });
    await sendShopNotification({
      shopId: shop.id,
      title: `တစ်နေ့တာ အရောင်းစာရင်းချုပ် (${today}) 📊`,
      message: `${userProfile.displayName} မှ တင်ပြသည် — ယနေ့အရောင်း ${formatMMK(todaySummary.salesTotal)}၊ စရိတ် ${formatMMK(todaySummary.expenseTotal)}။`,
      type: 'daily_report',
      targetRole: 'owner',
      createdByName: userProfile.displayName,
    });
    setClosingNote('');
    alert('ယနေ့ တစ်နေ့တာ အရောင်းစာရင်းချုပ်ကို ပိုင်ရှင်ထံ တင်ပြပြီးပါပြီ။');
  };

  const summary = useMemo(() => {
    let totalSales = 0;
    let totalCOGS = 0;
    let totalRefunds = 0;
    let totalExpenses = 0;
    let totalPayroll = 0;
    const byMethod = { cash: 0, kpay: 0, wave: 0, bank: 0 };

    for (const entry of monthLedger) {
      const amt = toInt(entry.amount);
      const cogs = toInt(entry.cogsAmount);
      const m = entry.paymentMethod || 'cash';
      if (entry.type === 'sale' || (entry.type === 'exchange_diff' && entry.direction === 'in')) {
        totalSales += amt;
        totalCOGS += cogs;
        byMethod[m] = (byMethod[m] || 0) + amt;
      } else if (entry.type === 'refund' || (entry.type === 'exchange_diff' && entry.direction === 'out')) {
        totalRefunds += amt;
        byMethod[m] = (byMethod[m] || 0) - amt;
      } else if (entry.type === 'expense') {
        totalExpenses += amt;
        byMethod[m] = (byMethod[m] || 0) - amt;
      } else if (entry.type === 'payroll') {
        totalPayroll += amt;
        byMethod[m] = (byMethod[m] || 0) - amt;
      }
    }

    const netSales = totalSales - totalRefunds;
    const grossProfit = netSales - totalCOGS;
    const netProfit = grossProfit - totalExpenses - totalPayroll;
    return { totalSales, totalRefunds, netSales, totalCOGS, grossProfit, totalExpenses, totalPayroll, netProfit, byMethod };
  }, [monthLedger]);

  const handleAddExpense = async (e) => {
    e.preventDefault();
    const expId = generateIdempotencyKey('EXP');
    const amt = toInt(expAmount);
    const batch = writeBatch(db);
    batch.set(doc(db, 'shops', shop.id, 'expenses', expId), {
      category: expCat,
      title: expTitle.trim(),
      amount: amt,
      paymentMethod: expMethod,
      expenseDate: expDate,
      note: expNote.trim(),
      recordedByUid: userProfile.uid,
      recordedByName: userProfile.displayName || userProfile.loginId,
      isDeleted: false,
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'shops', shop.id, 'ledger_entries', `${expId}_L`), {
      date: expDate,
      type: 'expense',
      direction: 'out',
      amount: amt,
      cogsAmount: 0,
      paymentMethod: expMethod,
      refId: expId,
      description: `Expense (${expCat}): ${expTitle.trim()}`,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
    await logAuditEvent({
      shopId: shop.id,
      userProfile,
      action: 'EXPENSE_ADD',
      targetCollection: 'expenses',
      targetId: expId,
      summary: `Added expense ${expTitle.trim()} (${formatMMK(amt)})`,
    });
    setExpTitle('');
    setExpAmount('');
    setExpNote('');
    setExpModal(false);
  };

  const handleDeleteExpense = async (item) => {
    if (!window.confirm(`"${item.title}" (${formatMMK(item.amount)}) ကို ဖျက်မည်လား?`)) return;
    await updateDoc(doc(db, 'shops', shop.id, 'expenses', item.id), { isDeleted: true });
  };

  const handleExportExcel = () => {
    exportToExcel(
      [
        {
          name: 'Summary',
          rows: [
            { Metric: 'Month', Value: filterMonth },
            { Metric: 'Net Sales (MMK)', Value: summary.netSales },
            { Metric: 'COGS (MMK)', Value: summary.totalCOGS },
            { Metric: 'Gross Profit (MMK)', Value: summary.grossProfit },
            { Metric: 'Expenses (MMK)', Value: summary.totalExpenses },
            { Metric: 'Payroll (MMK)', Value: summary.totalPayroll },
            { Metric: 'Net Profit (MMK)', Value: summary.netProfit },
          ],
        },
        {
          name: 'Master_Ledger',
          rows: monthLedger.map((l) => ({
            Date: l.date, Type: l.type, Direction: l.direction, AmountMMK: toInt(l.amount),
            Method: l.paymentMethod, Description: l.description,
          })),
        },
      ],
      `${shop?.shopCode || 'MF'}_MasterLedger_${filterMonth}`
    );
  };

  return (
    <div className="space-y-4 pb-20 lg:pb-4">
      {/* Daily Sales Closing Report Box (Manager -> Owner) */}
      {can('canSubmitDailyReport') && (
        <div className="bg-sand-50 border border-sand-200 rounded-2xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-bold text-navy-900 text-sm flex items-center gap-1.5">
                <Send className="w-4 h-4 text-navy-700" />
                တစ်နေ့တာ အရောင်းစာရင်းချုပ် တင်ပြရန် ({today})
              </h3>
              <p className="text-[11px] text-slate-600">
                စနစ်: <strong>{dailyReportMode === 'daily' ? `နေ့တိုင်း (${dailyReportTime} တွင် တင်ရမည်)` : 'Manual (လိုအပ်မှ တင်နိုင်သည်)'}</strong> • ယနေ့အရောင်း: <strong>{formatMMK(todaySummary.salesTotal)}</strong>
              </p>
            </div>
            {alreadySubmittedToday ? (
              <span className="px-3 py-1.5 rounded-xl bg-emerald-100 text-emerald-800 text-xs font-bold flex items-center gap-1">
                <CheckCircle className="w-4 h-4" /> ယနေ့ စာရင်းတင်ပြီး ✓
              </span>
            ) : (
              <div className="flex gap-2 w-full sm:w-auto">
                <input value={closingNote} onChange={(e) => setClosingNote(e.target.value)} placeholder="မှတ်ချက် (Optional)" className="flex-1 sm:w-48 px-3 py-1.5 border rounded-xl bg-white text-xs" />
                <button onClick={handleSubmitDailyClosing} className="px-4 py-1.5 rounded-xl bg-navy-900 text-white text-xs font-bold whitespace-nowrap">
                  ပိုင်ရှင်ထံ တင်မည်
                </button>
              </div>
            )}
          </div>

          {dailyReports.length > 0 && (
            <div className="space-y-1.5 pt-2 border-t border-sand-200">
              <p className="text-[11px] font-bold text-navy-800">တင်ပြပြီးသော နေ့စဉ်အရောင်းချုပ်များ</p>
              {dailyReports.slice(0, 5).map((r) => (
                <div key={r.id} className="p-2.5 rounded-xl bg-white border text-xs flex flex-wrap justify-between gap-2">
                  <div>
                    <strong className="font-mono">{r.date}</strong> • အရောင်း: <strong className="text-emerald-700">{formatMMK(r.salesTotal)}</strong> • စရိတ်: <strong className="text-red-600">{formatMMK(r.expenseTotal)}</strong>
                    {r.note && <span className="text-slate-500"> • {r.note}</span>}
                  </div>
                  <span className="text-[11px] text-slate-400">{r.submittedByName} • {formatDateTime(r.submittedAt)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Top Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h2 className="font-bold text-navy-900 text-lg flex items-center gap-2">
            <Wallet className="w-5 h-5 text-navy-700" />
            Master Ledger & အသုံးစရိတ်
          </h2>
          <input type="month" value={filterMonth} onChange={(e) => setFilterMonth(e.target.value)} className="px-2.5 py-1.5 border border-slate-300 rounded-xl text-xs font-bold" />
        </div>

        <div className="flex flex-wrap gap-2">
          {can('canRecordExpenses') && (
            <button onClick={() => setExpModal(true)} className="px-3.5 py-2 rounded-xl bg-navy-900 text-white text-xs font-semibold flex items-center gap-1.5">
              <Plus className="w-4 h-4" /> အသုံးစရိတ်သွင်း
            </button>
          )}
          <button onClick={handleExportExcel} className="px-3 py-2 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold flex items-center gap-1">
            <FileSpreadsheet className="w-4 h-4" /> Excel
          </button>
          <button onClick={() => exportElementToPDF(pdfRef.current, `${shop?.shopCode || 'MF'}_Ledger_${filterMonth}`)} className="px-3 py-2 rounded-xl bg-red-50 text-red-700 border border-red-200 text-xs font-semibold flex items-center gap-1">
            <FileText className="w-4 h-4" /> PDF
          </button>
        </div>
      </div>

      <div ref={pdfRef} className="space-y-4">
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="bg-white p-3.5 rounded-2xl border border-slate-200">
            <p className="text-[11px] text-slate-500">အသားတင်အရောင်း</p>
            <p className="text-base font-bold text-navy-900 mt-1">{formatMMK(summary.netSales)}</p>
          </div>
          <div className="bg-white p-3.5 rounded-2xl border border-slate-200">
            <p className="text-[11px] text-slate-500">ကုန်အရင်း (COGS)</p>
            <p className="text-base font-bold text-slate-700 mt-1">{formatMMK(summary.totalCOGS)}</p>
          </div>
          <div className="bg-white p-3.5 rounded-2xl border border-slate-200">
            <p className="text-[11px] text-slate-500">အကြမ်းအမြတ်</p>
            <p className="text-base font-bold text-blue-700 mt-1">{formatMMK(summary.grossProfit)}</p>
          </div>
          <div className="bg-white p-3.5 rounded-2xl border border-slate-200">
            <p className="text-[11px] text-slate-500">အထွေထွေစရိတ်</p>
            <p className="text-base font-bold text-amber-700 mt-1">{formatMMK(summary.totalExpenses)}</p>
          </div>
          <div className="bg-white p-3.5 rounded-2xl border border-slate-200">
            <p className="text-[11px] text-slate-500">ဝန်ထမ်းလစာ</p>
            <p className="text-base font-bold text-purple-700 mt-1">{formatMMK(summary.totalPayroll)}</p>
          </div>
          <div className={`p-3.5 rounded-2xl border ${summary.netProfit >= 0 ? 'bg-emerald-600 text-white border-emerald-700' : 'bg-red-600 text-white border-red-700'}`}>
            <p className="text-[11px] opacity-85 flex items-center gap-1"><TrendingUp className="w-3.5 h-3.5" /> အသားတင်အမြတ်</p>
            <p className="text-base font-extrabold mt-1">{formatMMK(summary.netProfit)}</p>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <h3 className="font-bold text-navy-900 text-xs uppercase tracking-wider mb-2.5">ငွေပေးချေနည်းအလိုက် လက်ကျန် ({filterMonth})</h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
            {PAYMENT_METHODS.map((m) => (
              <div key={m.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <p className="text-slate-500">{m.label}</p>
                <p className="font-bold text-navy-900 text-sm mt-0.5">{formatMMK(summary.byMethod[m.id] || 0)}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <h3 className="font-bold text-navy-900 text-sm mb-3">အထွေထွေ အသုံးစရိတ်များ ({monthExpenses.length})</h3>
          <div className="divide-y divide-slate-100">
            {monthExpenses.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">ယခုလ အသုံးစရိတ် မရှိသေးပါ။</p>
            ) : (
              monthExpenses.map((e) => (
                <div key={e.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div>
                    <p className="font-bold text-navy-900">{e.title}</p>
                    <p className="text-slate-500">{e.expenseDate} • {e.category} • {e.paymentMethod}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-bold text-red-600">-{formatMMK(e.amount)}</span>
                    {isOwner && (
                      <button onClick={() => handleDeleteExpense(e)} className="text-slate-400 hover:text-red-600"><Trash2 className="w-4 h-4" /></button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <h3 className="font-bold text-navy-900 text-sm mb-3">Master Ledger စာရင်းချုပ် ({monthLedger.length})</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b text-slate-500">
                  <th className="py-2">ရက်စွဲ</th>
                  <th className="py-2">အမျိုးအစား</th>
                  <th className="py-2">အကြောင်းအရာ</th>
                  <th className="py-2">Method</th>
                  <th className="py-2 text-right">ပမာဏ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {monthLedger.slice(0, 60).map((l) => (
                  <tr key={l.id}>
                    <td className="py-2 font-mono">{l.date}</td>
                    <td className="py-2 uppercase font-semibold text-[11px]">{l.type}</td>
                    <td className="py-2">{l.description}</td>
                    <td className="py-2 uppercase">{l.paymentMethod}</td>
                    <td className={`py-2 text-right font-bold ${l.direction === 'in' ? 'text-emerald-700' : 'text-red-600'}`}>
                      {l.direction === 'in' ? '+' : '-'}{formatMMK(l.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {expModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 shadow-2xl space-y-3">
            <div className="flex justify-between items-center pb-2 border-b">
              <h3 className="font-bold text-navy-900">အသုံးစရိတ် မှတ်တမ်းတင်ရန်</h3>
              <button onClick={() => setExpModal(false)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>
            <form onSubmit={handleAddExpense} className="space-y-3">
              <select value={expCat} onChange={(e) => setExpCat(e.target.value)} className="w-full px-3 py-2 border rounded-xl bg-white">
                {EXPENSE_CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
              </select>
              <input required value={expTitle} onChange={(e) => setExpTitle(e.target.value)} placeholder="ခေါင်းစဉ် (ဥပမာ - ဆိုင်ခန်းလခ)" className="w-full px-3 py-2 border rounded-xl" />
              <div className="grid grid-cols-2 gap-2">
                <input required type="number" min={1} value={expAmount} onChange={(e) => setExpAmount(e.target.value)} placeholder="ပမာဏ (Ks)" className="w-full px-3 py-2 border rounded-xl" />
                <input type="date" value={expDate} onChange={(e) => setExpDate(e.target.value)} className="w-full px-3 py-2 border rounded-xl" />
              </div>
              <select value={expMethod} onChange={(e) => setExpMethod(e.target.value)} className="w-full px-3 py-2 border rounded-xl bg-white">
                {PAYMENT_METHODS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
              </select>
              <input value={expNote} onChange={(e) => setExpNote(e.target.value)} placeholder="မှတ်ချက် (Optional)" className="w-full px-3 py-2 border rounded-xl" />
              <button type="submit" className="w-full py-2.5 rounded-xl bg-navy-900 text-white font-semibold">သိမ်းဆည်းမည်</button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
