import React, { useEffect, useState } from 'react';
import {
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import { ArrowLeftRight, Search, CheckCircle } from 'lucide-react';
import { db } from '../firebase/firebase.js';
import { useAuth } from '../contexts/AuthContext.jsx';
import { PAYMENT_METHODS } from '../config/constants.js';
import { formatDateTime, formatMMK, generateIdempotencyKey, getTodayStr, toInt } from '../utils/formatters.js';
import { logAuditEvent } from '../utils/audit.js';

export default function ExchangePage() {
  const { shop, userProfile } = useAuth();
  const [sales, setSales] = useState([]);
  const [products, setProducts] = useState([]);
  const [exchanges, setExchanges] = useState([]);
  const [invoiceSearch, setInvoiceSearch] = useState('');
  const [selectedSale, setSelectedSale] = useState(null);
  const [selectedItemIdx, setSelectedItemIdx] = useState(0);
  const [mode, setMode] = useState('size_exchange'); // 'size_exchange' | 'return'
  const [replacementProductId, setReplacementProductId] = useState('');
  const [replacementSku, setReplacementSku] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [reason, setReason] = useState('Size မတော်၍ လဲလှယ်ခြင်း');
  const [processing, setProcessing] = useState(false);

  useEffect(() => {
    if (!shop?.id) return;
    const u1 = onSnapshot(
      query(collection(db, 'shops', shop.id, 'sales'), orderBy('createdAt', 'desc')),
      (snap) => setSales(snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((s) => !s.isDeleted))
    );
    const u2 = onSnapshot(
      query(collection(db, 'shops', shop.id, 'products'), where('isDeleted', '!=', true)),
      (snap) => setProducts(snap.docs.map((d) => ({ id: d.id, ...d.data() })))
    );
    const u3 = onSnapshot(
      query(collection(db, 'shops', shop.id, 'exchanges'), orderBy('createdAt', 'desc')),
      (snap) => setExchanges(snap.docs.map((d) => ({ id: d.id, ...d.data() })))
    );
    return () => { u1(); u2(); u3(); };
  }, [shop?.id]);

  const matchingSales = sales.filter((s) => {
    const q = invoiceSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      (s.invoiceNo || '').toLowerCase().includes(q) ||
      (s.customerPhone || '').toLowerCase().includes(q)
    );
  }).slice(0, 15);

  const selectedItem = selectedSale?.items?.[selectedItemIdx] || null;
  const repProd = products.find((p) => p.id === (replacementProductId || selectedItem?.productId));
  const repVariant = repProd?.variants?.find((v) => v.sku === replacementSku) || null;

  const returnedValue = selectedItem ? toInt(selectedItem.unitPrice) : 0;
  const replacementValue = mode === 'size_exchange' && repProd ? toInt(repProd.retailPrice) : 0;
  const netDifference = replacementValue - returnedValue; // + customer pays extra, - shop refunds

  const handleProcess = async (e) => {
    e.preventDefault();
    if (!selectedSale || !selectedItem) return;
    if (mode === 'size_exchange' && (!repProd || !repVariant)) {
      alert('လဲလှယ်ယူမည့် Size/Color အသစ်ကို ရွေးချယ်ပါ။');
      return;
    }
    if (mode === 'size_exchange' && toInt(repVariant.stockQty) <= 0) {
      alert('ရွေးချယ်ထားသော Size အသစ်သည် စတော့ကုန်နေပါသည်။');
      return;
    }

    setProcessing(true);
    try {
      const batch = writeBatch(db);
      const exId = generateIdempotencyKey('EX');

      // 1. Return old item stock (+1) & deduct new item stock (-1)
      const oldProd = products.find((p) => p.id === selectedItem.productId);
      if (oldProd) {
        const sameProd = mode === 'size_exchange' && repProd?.id === oldProd.id;
        const nextOldVariants = (oldProd.variants || []).map((v) => {
          let qty = toInt(v.stockQty);
          if (v.sku === selectedItem.sku) qty += 1;
          if (sameProd && v.sku === repVariant.sku) qty = Math.max(0, qty - 1);
          return { ...v, stockQty: qty };
        });
        batch.update(doc(db, 'shops', shop.id, 'products', oldProd.id), {
          variants: nextOldVariants,
          totalStock: nextOldVariants.reduce((s, v) => s + v.stockQty, 0),
          updatedAt: serverTimestamp(),
        });
      }

      if (mode === 'size_exchange' && repProd && repProd.id !== oldProd?.id) {
        const nextRepVariants = (repProd.variants || []).map((v) =>
          v.sku === repVariant.sku ? { ...v, stockQty: Math.max(0, toInt(v.stockQty) - 1) } : v
        );
        batch.update(doc(db, 'shops', shop.id, 'products', repProd.id), {
          variants: nextRepVariants,
          totalStock: nextRepVariants.reduce((s, v) => s + v.stockQty, 0),
          updatedAt: serverTimestamp(),
        });
      }

      // 2. Update original sale status
      batch.update(doc(db, 'shops', shop.id, 'sales', selectedSale.id), {
        status: mode === 'size_exchange' ? 'exchanged' : 'returned',
      });

      // 3. Create exchange document
      batch.set(doc(db, 'shops', shop.id, 'exchanges', exId), {
        originalSaleId: selectedSale.id,
        originalInvoiceNo: selectedSale.invoiceNo,
        type: mode,
        returnedItems: [{
          productId: selectedItem.productId,
          name: selectedItem.name,
          sku: selectedItem.sku,
          size: selectedItem.size,
          color: selectedItem.color,
          qty: 1,
          unitPrice: returnedValue,
        }],
        replacementItems: mode === 'size_exchange' ? [{
          productId: repProd.id,
          name: repProd.name,
          sku: repVariant.sku,
          size: repVariant.size,
          color: repVariant.color,
          qty: 1,
          unitPrice: replacementValue,
        }] : [],
        netDifference,
        paymentMethod,
        reason: reason.trim(),
        processedByUid: userProfile.uid,
        processedByName: userProfile.displayName || userProfile.loginId,
        createdAt: serverTimestamp(),
      });

      // 4. Ledger adjustment if money changed hands
      if (netDifference !== 0) {
        batch.set(doc(db, 'shops', shop.id, 'ledger_entries', `${exId}_L`), {
          date: getTodayStr(),
          type: mode === 'size_exchange' ? 'exchange_diff' : 'refund',
          direction: netDifference > 0 ? 'in' : 'out',
          amount: Math.abs(netDifference),
          cogsAmount: 0,
          paymentMethod,
          refId: exId,
          description: `${mode === 'size_exchange' ? 'Size Exchange' : 'Return Refund'} (${selectedSale.invoiceNo})`,
          createdAt: serverTimestamp(),
        });
      }

      await batch.commit();

      await logAuditEvent({
        shopId: shop.id,
        userProfile,
        action: mode === 'size_exchange' ? 'SIZE_EXCHANGE' : 'ITEM_RETURN',
        targetCollection: 'exchanges',
        targetId: exId,
        summary: `${selectedSale.invoiceNo}: ${selectedItem.name} (${selectedItem.size}) -> ${
          mode === 'size_exchange' ? `${repProd.name} (${repVariant.size})` : 'Returned'
        }`,
      });

      alert('စတော့နှင့် ငွေစာရင်း အလိုအလျောက် ပြန်ညှိပြီးပါပြီ။');
      setSelectedSale(null);
      setReplacementSku('');
    } catch (err) {
      alert(err?.message || 'လုပ်ဆောင်ရာတွင် အမှားဖြစ်ပွားပါသည်။');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="space-y-4 pb-20 lg:pb-4">
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
        <h2 className="font-bold text-navy-900 text-lg flex items-center gap-2">
          <ArrowLeftRight className="w-5 h-5 text-navy-700" />
          Size လဲလှယ်ခြင်းနှင့် ပစ္စည်းပြန်အမ်းခြင်း (Exchange & Return)
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">
          မူလဘောင်ချာနံပါတ်ဖြင့် ရှာပြီး ဆိုဒ်လဲ/ပြန်အမ်းပါက စတော့နှင့် Master Ledger ကို အလိုအလျောက် ပြန်ညှိပေးပါသည်။
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left: Find Original Invoice */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3.5" />
            <input
              value={invoiceSearch}
              onChange={(e) => setInvoiceSearch(e.target.value)}
              placeholder="ဘောင်ချာနံပါတ် သို့ ဖုန်းနံပါတ် ရှာပါ..."
              className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl"
            />
          </div>

          <div className="space-y-2 max-h-[420px] overflow-y-auto">
            {matchingSales.map((s) => (
              <button
                key={s.id}
                onClick={() => {
                  setSelectedSale(s);
                  setSelectedItemIdx(0);
                  setReplacementProductId(s.items?.[0]?.productId || '');
                  setReplacementSku('');
                }}
                className={`w-full text-left p-3 rounded-xl border transition ${
                  selectedSale?.id === s.id
                    ? 'bg-navy-50 border-navy-700'
                    : 'bg-white border-slate-200 hover:bg-slate-50'
                }`}
              >
                <div className="flex justify-between items-center">
                  <span className="font-mono font-bold text-xs text-navy-900">{s.invoiceNo}</span>
                  <span className="font-bold text-xs text-emerald-700">{formatMMK(s.grandTotal)}</span>
                </div>
                <p className="text-[11px] text-slate-500 mt-1">
                  {formatDateTime(s.createdAt)} • {(s.items || []).length} မျိုး
                  {s.status !== 'completed' && ` • [${s.status}]`}
                </p>
              </button>
            ))}
          </div>
        </div>

        {/* Right: Process Exchange / Return */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          {!selectedSale ? (
            <div className="py-16 text-center text-slate-400 text-sm">
              ဘယ်ဘက်မှ မူလဘောင်ချာ (၁) ခုကို ရွေးချယ်ပါ။
            </div>
          ) : (
            <form onSubmit={handleProcess} className="space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <p className="font-bold text-navy-900">ဘောင်ချာ: {selectedSale.invoiceNo}</p>
                  <p className="text-xs text-slate-500">{formatDateTime(selectedSale.createdAt)}</p>
                </div>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => setMode('size_exchange')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                      mode === 'size_exchange' ? 'bg-navy-900 text-white' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    Size / ပစ္စည်း လဲမည်
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('return')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                      mode === 'return' ? 'bg-red-600 text-white' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    ပြန်အမ်းမည် (Refund)
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">ပြန်သွင်းမည့် ပစ္စည်းရွေးပါ (၁ ထည်)</label>
                <select
                  value={selectedItemIdx}
                  onChange={(e) => {
                    const idx = Number(e.target.value);
                    setSelectedItemIdx(idx);
                    setReplacementProductId(selectedSale.items?.[idx]?.productId || '');
                    setReplacementSku('');
                  }}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white"
                >
                  {(selectedSale.items || []).map((it, idx) => (
                    <option key={idx} value={idx}>
                      {it.name} ({it.size}/{it.color}) — {formatMMK(it.unitPrice)}
                    </option>
                  ))}
                </select>
              </div>

              {mode === 'size_exchange' && (
                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">အသစ်လဲယူမည့် ပစ္စည်း</label>
                    <select
                      value={replacementProductId}
                      onChange={(e) => { setReplacementProductId(e.target.value); setReplacementSku(''); }}
                      className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white"
                    >
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>{p.name} — {formatMMK(p.retailPrice)}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">အသစ်လဲယူမည့် Size / Color</label>
                    <select
                      required
                      value={replacementSku}
                      onChange={(e) => setReplacementSku(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white"
                    >
                      <option value="">-- Size / Color ရွေးပါ --</option>
                      {(repProd?.variants || []).map((v) => (
                        <option key={v.sku} value={v.sku} disabled={toInt(v.stockQty) <= 0}>
                          {v.size} / {v.color} (လက်ကျန်: {v.stockQty})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">ငွေပေး/ပြန်အမ်း နည်းလမ်း</label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white"
                  >
                    {PAYMENT_METHODS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">မှတ်ချက်</label>
                  <input value={reason} onChange={(e) => setReason(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-xl" />
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-navy-900 text-white flex items-center justify-between">
                <span className="text-xs">
                  {netDifference === 0
                    ? 'ဈေးနှုန်းတူ (ငွေကွာဟချက် မရှိ)'
                    : netDifference > 0
                    ? 'ဖောက်သည်ဘက်မှ ထပ်ပေးရမည့်ငွေ'
                    : 'ဖောက်သည်ထံ ပြန်အမ်းရမည့်ငွေ'}
                </span>
                <span className="text-lg font-bold text-sand-300">{formatMMK(Math.abs(netDifference))}</span>
              </div>

              <button
                type="submit"
                disabled={processing}
                className="w-full py-3 rounded-xl bg-emerald-600 text-white font-bold text-sm hover:bg-emerald-700 flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <CheckCircle className="w-4 h-4" />
                {processing ? 'ဆောင်ရွက်နေသည်...' : 'စတော့နှင့် ငွေစာရင်း အတည်ပြုပြင်ဆင်မည်'}
              </button>
            </form>
          )}
        </div>
      </div>

      {/* Exchange History */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
        <h3 className="font-bold text-navy-900 text-sm mb-3">လဲလှယ်/ပြန်အမ်း မှတ်တမ်းများ ({exchanges.length})</h3>
        <div className="space-y-2">
          {exchanges.slice(0, 15).map((ex) => (
            <div key={ex.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <div>
                <p className="font-bold text-navy-900">
                  {ex.originalInvoiceNo} • {ex.type === 'size_exchange' ? 'Size လဲလှယ်' : 'ပြန်အမ်း (Refund)'}
                </p>
                <p className="text-slate-600">
                  ပြန်သွင်း: {ex.returnedItems?.[0]?.name} ({ex.returnedItems?.[0]?.size})
                  {ex.replacementItems?.[0] && ` → အသစ်: ${ex.replacementItems[0].name} (${ex.replacementItems[0].size})`}
                </p>
              </div>
              <div className="text-right">
                <p className="font-bold text-navy-800">{ex.netDifference === 0 ? '0 Ks' : formatMMK(ex.netDifference)}</p>
                <p className="text-[11px] text-slate-400">{formatDateTime(ex.createdAt)}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
