import React, { useEffect, useState } from 'react';
import {
  addDoc,
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { Users, Search, Plus, FileSpreadsheet, History, X } from 'lucide-react';
import { db } from '../firebase/firebase.js';
import { useAuth } from '../contexts/AuthContext.jsx';
import { formatDateTime, formatMMK, toInt } from '../utils/formatters.js';
import { exportToExcel } from '../utils/exportUtils.js';

export default function CustomersPage() {
  const { shop } = useAuth();
  const [customers, setCustomers] = useState([]);
  const [sales, setSales] = useState([]);
  const [search, setSearch] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const [historyCust, setHistoryCust] = useState(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!shop?.id) return;
    const u1 = onSnapshot(
      query(collection(db, 'shops', shop.id, 'customers'), where('isDeleted', '!=', true)),
      (snap) => setCustomers(snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => toInt(b.totalSpent) - toInt(a.totalSpent)))
    );
    const u2 = onSnapshot(
      query(collection(db, 'shops', shop.id, 'sales'), orderBy('createdAt', 'desc')),
      (snap) => setSales(snap.docs.map((d) => ({ id: d.id, ...d.data() })))
    );
    return () => { u1(); u2(); };
  }, [shop?.id]);

  const filtered = customers.filter((c) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (c.name || '').toLowerCase().includes(q) || (c.phone || '').includes(q);
  });

  const handleAddCustomer = async (e) => {
    e.preventDefault();
    await addDoc(collection(db, 'shops', shop.id, 'customers'), {
      name: name.trim(),
      phone: phone.trim(),
      notes: notes.trim(),
      vipLevel: 'Regular',
      totalSpent: 0,
      visitCount: 0,
      isDeleted: false,
      createdAt: serverTimestamp(),
    });
    setName('');
    setPhone('');
    setNotes('');
    setAddOpen(false);
  };

  const handleUpdateNotes = async (cust, nextNote) => {
    await updateDoc(doc(db, 'shops', shop.id, 'customers', cust.id), { notes: nextNote });
  };

  const custHistory = historyCust
    ? sales.filter((s) => s.customerId === historyCust.id || (historyCust.phone && s.customerPhone === historyCust.phone))
    : [];

  return (
    <div className="space-y-4 pb-20 lg:pb-4">
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-bold text-navy-900 text-lg flex items-center gap-2">
            <Users className="w-5 h-5 text-navy-700" />
            VIP ဖောက်သည်များနှင့် ဝယ်ယူမှုသမိုင်း (CRM)
          </h2>
          <p className="text-xs text-slate-500">စုစုပေါင်း ဖောက်သည် {customers.length} ဦး</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setAddOpen(true)}
            className="px-3.5 py-2 rounded-xl bg-navy-900 text-white text-xs font-semibold flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> ဖောက်သည်ထည့်
          </button>
          <button
            onClick={() =>
              exportToExcel(
                [{
                  name: 'VIP_Customers',
                  rows: customers.map((c) => ({
                    Name: c.name,
                    Phone: c.phone,
                    Level: c.vipLevel,
                    Visits: toInt(c.visitCount),
                    TotalSpentMMK: toInt(c.totalSpent),
                    Notes: c.notes || '',
                  })),
                }],
                `${shop?.shopCode || 'MF'}_Customers`
              )
            }
            className="px-3.5 py-2 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold flex items-center gap-1.5"
          >
            <FileSpreadsheet className="w-4 h-4" /> Excel
          </button>
        </div>
      </div>

      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3.5" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="ဖောက်သည်အမည် သို့ ဖုန်းနံပါတ် ရှာပါ..."
          className="w-full pl-9 pr-3 py-2.5 bg-white border border-slate-200 rounded-xl"
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {filtered.map((c) => (
          <div key={c.id} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-2">
            <div className="flex items-start justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <p className="font-bold text-navy-900">{c.name}</p>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    c.vipLevel === 'VIP' ? 'bg-amber-200 text-amber-900' :
                    c.vipLevel === 'Gold' ? 'bg-yellow-100 text-yellow-800' :
                    c.vipLevel === 'Silver' ? 'bg-slate-200 text-slate-800' : 'bg-navy-50 text-navy-700'
                  }`}>
                    {c.vipLevel || 'Regular'}
                  </span>
                </div>
                <p className="text-xs text-slate-600 mt-0.5">{c.phone}</p>
              </div>
              <div className="text-right">
                <p className="font-bold text-emerald-700 text-sm">{formatMMK(c.totalSpent)}</p>
                <p className="text-[11px] text-slate-500">{toInt(c.visitCount)} ကြိမ်ဝယ်ယူ</p>
              </div>
            </div>

            {c.notes && <p className="text-xs text-slate-500 bg-sand-50 px-2.5 py-1.5 rounded-lg">မှတ်ချက်: {c.notes}</p>}

            <div className="flex justify-end gap-2 pt-1">
              <button
                onClick={() => {
                  const next = window.prompt('ဖောက်သည်အတွက် မှတ်ချက် (ဥပမာ - Size L, ခါး 32, Navy ကြိုက်):', c.notes || '');
                  if (next !== null) handleUpdateNotes(c, next);
                }}
                className="px-2.5 py-1.5 rounded-lg bg-slate-100 text-slate-700 text-xs font-medium"
              >
                မှတ်ချက်ပြင်
              </button>
              <button
                onClick={() => setHistoryCust(c)}
                className="px-2.5 py-1.5 rounded-lg bg-navy-50 text-navy-900 text-xs font-semibold flex items-center gap-1"
              >
                <History className="w-3.5 h-3.5" /> ဝယ်ယူမှုသမိုင်း
              </button>
            </div>
          </div>
        ))}
      </div>

      {addOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-2xl space-y-3">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-navy-900">ဖောက်သည်အသစ် ထည့်ရန်</h3>
              <button onClick={() => setAddOpen(false)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>
            <form onSubmit={handleAddCustomer} className="space-y-3">
              <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="အမည် *" className="w-full px-3 py-2 border rounded-xl" />
              <input required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="ဖုန်းနံပါတ် *" className="w-full px-3 py-2 border rounded-xl" />
              <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Size / စတိုင် မှတ်ချက် (Optional)" className="w-full px-3 py-2 border rounded-xl" />
              <button type="submit" className="w-full py-2.5 rounded-xl bg-navy-900 text-white font-semibold">သိမ်းမည်</button>
            </form>
          </div>
        </div>
      )}

      {historyCust && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-5 shadow-2xl max-h-[80vh] flex flex-col">
            <div className="flex justify-between items-center pb-3 border-b">
              <div>
                <h3 className="font-bold text-navy-900">{historyCust.name} — ဝယ်ယူမှုသမိုင်း</h3>
                <p className="text-xs text-slate-500">{historyCust.phone}</p>
              </div>
              <button onClick={() => setHistoryCust(null)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>
            <div className="overflow-y-auto mt-3 space-y-2">
              {custHistory.length === 0 ? (
                <p className="text-center text-xs text-slate-400 py-8">ဝယ်ယူမှုမှတ်တမ်း မရှိသေးပါ။</p>
              ) : (
                custHistory.map((s) => (
                  <div key={s.id} className="p-3 rounded-xl bg-slate-50 border text-xs space-y-1">
                    <div className="flex justify-between font-bold text-navy-900">
                      <span>{s.invoiceNo}</span>
                      <span className="text-emerald-700">{formatMMK(s.grandTotal)}</span>
                    </div>
                    <p className="text-slate-500">{formatDateTime(s.createdAt)}</p>
                    <p className="text-slate-700">
                      {(s.items || []).map((i) => `${i.name} (${i.size}/${i.color} x${i.qty})`).join(', ')}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
