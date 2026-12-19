import React, { useEffect, useMemo, useState } from 'react';
import {
  collection,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  Search,
  Camera,
  ShoppingBag,
  Plus,
  Minus,
  Trash2,
  Printer,
  Share2,
  CheckCircle,
  User,
  Tag,
  X,
  PauseCircle,
  PlayCircle,
  ScanBarcode,
} from 'lucide-react';
import { db } from '../firebase/firebase.js';
import { useAuth } from '../contexts/AuthContext.jsx';
import { FASHION_CATEGORIES, PAYMENT_METHODS, VIP_LEVELS } from '../config/constants.js';
import {
  formatMMK,
  generateIdempotencyKey,
  generateInvoiceNo,
  getTodayStr,
  toInt,
} from '../utils/formatters.js';
import { printThermalReceipt, shareOrDownloadDigitalSlip } from '../utils/printerUtils.js';
import { useHardwareBarcodeScanner } from '../utils/scannerUtils.js';
import { sendShopNotification } from '../utils/notifications.js';
import BarcodeScannerModal from '../components/BarcodeScannerModal.jsx';

export default function POSPage() {
  const { shop, userProfile } = useAuth();
  const [products, setProducts] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [search, setSearch] = useState('');
  const [selectedCat, setSelectedCat] = useState('ALL');
  const [cart, setCart] = useState([]);
  const [heldBills, setHeldBills] = useState(() => {
    try { return JSON.parse(localStorage.getItem('smf_held_bills') || '[]'); } catch { return []; }
  });
  const [bundleDiscount, setBundleDiscount] = useState(0);
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [scannerOpen, setScannerOpen] = useState(false);

  // Checkout & Split Payment
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [pay1Method, setPay1Method] = useState('cash');
  const [pay1Amount, setPay1Amount] = useState('');
  const [useSplit, setUseSplit] = useState(false);
  const [pay2Method, setPay2Method] = useState('kpay');
  const [pay2Amount, setPay2Amount] = useState('');
  const [payRef, setPayRef] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [txKey, setTxKey] = useState(() => generateIdempotencyKey('SALE'));

  const [lastSale, setLastSale] = useState(null);
  const [toast, setToast] = useState('');

  useEffect(() => {
    if (!shop?.id) return;
    const unsubP = onSnapshot(
      query(collection(db, 'shops', shop.id, 'products'), where('isDeleted', '!=', true)),
      (snap) => setProducts(snap.docs.map((d) => ({ id: d.id, ...d.data() })))
    );
    const unsubC = onSnapshot(
      query(collection(db, 'shops', shop.id, 'customers'), where('isDeleted', '!=', true)),
      (snap) => setCustomers(snap.docs.map((d) => ({ id: d.id, ...d.data() })))
    );
    return () => { unsubP(); unsubC(); };
  }, [shop?.id]);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  };

  const matchedCustomer = useMemo(() => {
    const clean = customerPhone.trim();
    if (!clean) return null;
    return customers.find((c) => c.phone === clean) || null;
  }, [customerPhone, customers]);

  const categories = useMemo(() => {
    const set = new Set(['ALL', ...FASHION_CATEGORIES]);
    products.forEach((p) => { if (p.category) set.add(p.category); });
    return Array.from(set);
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (selectedCat !== 'ALL' && p.category !== selectedCat) return false;
      if (!q) return true;
      const inBasic =
        (p.name || '').toLowerCase().includes(q) ||
        (p.brand || '').toLowerCase().includes(q) ||
        (p.fitStyle || '').toLowerCase().includes(q);
      const inVariant = (p.variants || []).some(
        (v) =>
          (v.size || '').toLowerCase().includes(q) ||
          (v.color || '').toLowerCase().includes(q) ||
          (v.sku || '').toLowerCase().includes(q) ||
          (v.barcode || '').toLowerCase().includes(q)
      );
      return inBasic || inVariant;
    });
  }, [products, search, selectedCat]);

  const addVariantToCart = (product, variant) => {
    if (toInt(variant.stockQty) <= 0) {
      showToast(`${product.name} (${variant.size}/${variant.color}) စတော့ကုန်နေပါသည်။`);
      return;
    }

    setCart((prev) => {
      const idx = prev.findIndex((i) => i.productId === product.id && i.sku === variant.sku);
      if (idx >= 0) {
        const current = prev[idx];
        if (current.qty + 1 > toInt(variant.stockQty)) {
          showToast('လက်ကျန်စတော့ထက် ပိုမထည့်နိုင်ပါ။');
          return prev;
        }
        const nextQty = current.qty + 1;
        const useWholesale =
          toInt(product.wholesalePrice) > 0 &&
          toInt(product.wholesaleMinQty) > 0 &&
          nextQty >= toInt(product.wholesaleMinQty);
        const unitPrice = useWholesale ? toInt(product.wholesalePrice) : toInt(product.retailPrice);
        const updated = [...prev];
        updated[idx] = { ...current, qty: nextQty, unitPrice, priceTier: useWholesale ? 'wholesale' : 'retail' };
        return updated;
      }

      const useWholesale =
        toInt(product.wholesalePrice) > 0 &&
        toInt(product.wholesaleMinQty) > 0 &&
        1 >= toInt(product.wholesaleMinQty);

      return [
        ...prev,
        {
          productId: product.id,
          name: product.name,
          brand: product.brand || '',
          sku: variant.sku,
          barcode: variant.barcode || '',
          size: variant.size,
          color: variant.color,
          maxStock: toInt(variant.stockQty),
          qty: 1,
          costPriceSnapshot: toInt(product.costPrice),
          retailPrice: toInt(product.retailPrice),
          wholesalePrice: toInt(product.wholesalePrice),
          wholesaleMinQty: toInt(product.wholesaleMinQty),
          unitPrice: useWholesale ? toInt(product.wholesalePrice) : toInt(product.retailPrice),
          priceTier: useWholesale ? 'wholesale' : 'retail',
          itemDiscount: 0,
        },
      ];
    });
  };

  const handleBarcodeScanned = (code) => {
    const clean = String(code || '').trim();
    if (!clean) return;
    for (const p of products) {
      const v = (p.variants || []).find((item) => item.barcode === clean || item.sku === clean);
      if (v) {
        addVariantToCart(p, v);
        showToast(`Scan ထည့်ပြီး: ${p.name} (${v.size}/${v.color})`);
        return;
      }
    }
    showToast(`Barcode "${clean}" ကို စတော့ထဲတွင် ရှာမတွေ့ပါ။`);
  };

  // Universal External USB/Bluetooth Hardware Barcode Scanner (always listening on POS)
  useHardwareBarcodeScanner({
    enabled: !checkoutOpen && !lastSale,
    onScan: handleBarcodeScanned,
  });

  // Hold / Park Bill (for customers still trying on clothes)
  const handleHoldBill = () => {
    if (cart.length === 0) return;
    const entry = {
      id: Date.now(),
      label: customerName.trim() || customerPhone.trim() || `Bill #${heldBills.length + 1}`,
      cart,
      bundleDiscount,
      customerPhone,
      customerName,
    };
    const next = [entry, ...heldBills].slice(0, 8);
    setHeldBills(next);
    localStorage.setItem('smf_held_bills', JSON.stringify(next));
    setCart([]);
    setBundleDiscount(0);
    setCustomerPhone('');
    setCustomerName('');
    showToast(`"${entry.label}" ကို ခဏသိမ်းထားပြီးပါပြီ။`);
  };

  const handleResumeBill = (bill) => {
    setCart(bill.cart || []);
    setBundleDiscount(bill.bundleDiscount || 0);
    setCustomerPhone(bill.customerPhone || '');
    setCustomerName(bill.customerName || '');
    const next = heldBills.filter((b) => b.id !== bill.id);
    setHeldBills(next);
    localStorage.setItem('smf_held_bills', JSON.stringify(next));
  };

  const updateCartQty = (idx, delta) => {
    setCart((prev) => {
      const item = prev[idx];
      if (!item) return prev;
      const nextQty = item.qty + delta;
      if (nextQty <= 0) return prev.filter((_, i) => i !== idx);
      if (nextQty > item.maxStock) {
        showToast('လက်ကျန်စတော့ မလုံလောက်ပါ။');
        return prev;
      }
      const useWholesale = item.wholesalePrice > 0 && item.wholesaleMinQty > 0 && nextQty >= item.wholesaleMinQty;
      const updated = [...prev];
      updated[idx] = {
        ...item,
        qty: nextQty,
        unitPrice: useWholesale ? item.wholesalePrice : item.retailPrice,
        priceTier: useWholesale ? 'wholesale' : 'retail',
      };
      return updated;
    });
  };

  const updateItemDiscount = (idx, disc) => {
    setCart((prev) => {
      const updated = [...prev];
      updated[idx] = { ...updated[idx], itemDiscount: Math.max(0, toInt(disc)) };
      return updated;
    });
  };

  const totals = useMemo(() => {
    let subtotal = 0;
    let itemDiscountTotal = 0;
    let totalCost = 0;
    for (const item of cart) {
      const gross = toInt(item.unitPrice) * toInt(item.qty);
      const disc = Math.min(gross, toInt(item.itemDiscount));
      subtotal += gross;
      itemDiscountTotal += disc;
      totalCost += toInt(item.costPriceSnapshot) * toInt(item.qty);
    }
    const safeBundle = Math.min(Math.max(0, subtotal - itemDiscountTotal), Math.max(0, toInt(bundleDiscount)));
    const grandTotal = Math.max(0, subtotal - itemDiscountTotal - safeBundle);
    return { subtotal, itemDiscountTotal, bundleDiscount: safeBundle, grandTotal, totalCost };
  }, [cart, bundleDiscount]);

  const openCheckout = () => {
    if (cart.length === 0) return;
    setPay1Method('cash');
    setPay1Amount(String(totals.grandTotal));
    setUseSplit(false);
    setPay2Method('kpay');
    setPay2Amount('');
    setPayRef('');
    setTxKey(generateIdempotencyKey('SALE'));
    setCheckoutOpen(true);
  };

  const handleConfirmSale = async (e) => {
    e.preventDefault();
    if (submitting || cart.length === 0) return;

    const p1 = toInt(pay1Amount);
    const p2 = useSplit ? toInt(pay2Amount) : 0;
    if (p1 + p2 < totals.grandTotal) {
      alert(`ငွေပေးချေမှု စုစုပေါင်း (${formatMMK(p1 + p2)}) သည် ကျသင့်ငွေ (${formatMMK(totals.grandTotal)}) ထက် နည်းနေပါသည်။`);
      return;
    }

    setSubmitting(true);
    try {
      const invoiceNo = generateInvoiceNo(shop.shopCode);
      const batch = writeBatch(db);

      const payments = [{ method: pay1Method, amount: useSplit ? p1 : p1, refNo: payRef.trim() }];
      if (useSplit && p2 > 0) {
        payments.push({ method: pay2Method, amount: Math.max(0, totals.grandTotal - p1), refNo: payRef.trim() });
      }

      const saleItems = cart.map((i) => ({
        productId: i.productId,
        name: i.name,
        sku: i.sku,
        size: i.size,
        color: i.color,
        qty: i.qty,
        costPriceSnapshot: i.costPriceSnapshot,
        unitPrice: i.unitPrice,
        priceTier: i.priceTier,
        itemDiscount: i.itemDiscount,
        lineTotal: Math.max(0, i.unitPrice * i.qty - i.itemDiscount),
      }));

      const lowStockAlerts = [];
      const groupedByProduct = {};
      for (const item of cart) {
        if (!groupedByProduct[item.productId]) groupedByProduct[item.productId] = [];
        groupedByProduct[item.productId].push(item);
      }

      for (const [productId, soldItems] of Object.entries(groupedByProduct)) {
        const prod = products.find((p) => p.id === productId);
        if (!prod) continue;
        const threshold = toInt(prod.lowStockThreshold || 3);
        const updatedVariants = (prod.variants || []).map((v) => {
          const sold = soldItems.find((s) => s.sku === v.sku);
          if (!sold) return v;
          const nextQty = Math.max(0, toInt(v.stockQty) - toInt(sold.qty));
          if (nextQty <= threshold) {
            lowStockAlerts.push(`${prod.name} (${v.size}/${v.color}) — ${nextQty} ထည်သာကျန်`);
          }
          return { ...v, stockQty: nextQty };
        });
        const newTotalStock = updatedVariants.reduce((sum, v) => sum + toInt(v.stockQty), 0);
        batch.update(doc(db, 'shops', shop.id, 'products', productId), {
          variants: updatedVariants,
          totalStock: newTotalStock,
          updatedAt: serverTimestamp(),
        });
      }

      let customerId = matchedCustomer?.id || null;
      const cleanPhone = customerPhone.trim();
      const finalCustName = customerName.trim() || matchedCustomer?.name || '';
      if (cleanPhone) {
        const prevSpent = matchedCustomer ? toInt(matchedCustomer.totalSpent) : 0;
        const prevVisits = matchedCustomer ? toInt(matchedCustomer.visitCount) : 0;
        const nextSpent = prevSpent + totals.grandTotal;
        let vipLevel = 'Regular';
        for (const lvl of VIP_LEVELS) {
          if (nextSpent >= lvl.minSpent) vipLevel = lvl.id;
        }
        const custRef = customerId
          ? doc(db, 'shops', shop.id, 'customers', customerId)
          : doc(collection(db, 'shops', shop.id, 'customers'));
        customerId = custRef.id;
        batch.set(
          custRef,
          {
            name: finalCustName || 'Customer',
            phone: cleanPhone,
            vipLevel,
            totalSpent: nextSpent,
            visitCount: prevVisits + 1,
            notes: matchedCustomer?.notes || '',
            lastPurchaseAt: serverTimestamp(),
            isDeleted: false,
          },
          { merge: true }
        );
      }

      const salePayload = {
        invoiceNo,
        items: saleItems,
        subtotal: totals.subtotal,
        itemDiscountTotal: totals.itemDiscountTotal,
        bundleDiscount: totals.bundleDiscount,
        grandTotal: totals.grandTotal,
        totalCost: totals.totalCost,
        payments,
        customerId,
        customerName: finalCustName,
        customerPhone: cleanPhone,
        cashierUid: userProfile.linkedStaffUid || userProfile.uid,
        cashierName: userProfile.displayName || userProfile.loginId,
        status: 'completed',
        isDeleted: false,
        saleDate: getTodayStr(),
        createdAt: serverTimestamp(),
      };
      batch.set(doc(db, 'shops', shop.id, 'sales', txKey), salePayload);

      // Ledger uses exact grandTotal split
      const ledgerLegs = useSplit
        ? [
            { method: pay1Method, amount: p1 },
            { method: pay2Method, amount: Math.max(0, totals.grandTotal - p1) },
          ]
        : [{ method: pay1Method, amount: totals.grandTotal }];

      ledgerLegs.forEach((p, idx) => {
        batch.set(doc(db, 'shops', shop.id, 'ledger_entries', `${txKey}_L${idx}`), {
          date: getTodayStr(),
          type: 'sale',
          direction: 'in',
          amount: toInt(p.amount),
          cogsAmount: idx === 0 ? totals.totalCost : 0,
          paymentMethod: p.method,
          refId: txKey,
          description: `POS Sale ${invoiceNo} (${p.method.toUpperCase()})`,
          createdAt: serverTimestamp(),
        });
      });

      await batch.commit();

      // Send Low Stock Notification to Owner & Manager if triggered
      if (lowStockAlerts.length > 0) {
        sendShopNotification({
          shopId: shop.id,
          title: 'စတော့နည်းနေပါပြီ (Low Stock Alert)',
          message: lowStockAlerts.slice(0, 3).join(', '),
          type: 'stock',
          targetRole: 'managers',
          createdByName: userProfile.displayName || 'POS',
        });
      }

      setLastSale({ id: txKey, ...salePayload, createdAt: new Date() });
      setCart([]);
      setBundleDiscount(0);
      setCustomerPhone('');
      setCustomerName('');
      setCheckoutOpen(false);
    } catch (err) {
      console.error('Sale error:', err);
      alert(err?.message || 'အရောင်းသိမ်းဆည်းရာတွင် အမှားဖြစ်ပွားပါသည်။');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 pb-20 lg:pb-4">
      {toast && (
        <div className="fixed top-16 right-4 z-50 bg-navy-900 text-white px-4 py-2.5 rounded-xl shadow-lg text-sm font-medium">
          {toast}
        </div>
      )}

      {/* Left: Product Catalog */}
      <div className="lg:col-span-7 xl:col-span-8 space-y-3">
        {/* Search & Dual Scanner Bar */}
        <div className="bg-white p-3 rounded-2xl border border-slate-200 shadow-sm space-y-2">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3.5" />
              <input
                data-barcode-input="true"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && search.trim()) {
                    handleBarcodeScanned(search.trim());
                    setSearch('');
                  }
                }}
                placeholder="ပစ္စည်းအမည်၊ Brand၊ Size၊ Barcode ရှာ/Scan ဖတ်ပါ..."
                className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-navy-700"
              />
            </div>
            <button
              onClick={() => setScannerOpen(true)}
              className="px-3.5 py-2.5 rounded-xl bg-navy-900 text-white font-semibold text-xs sm:text-sm flex items-center gap-1.5 hover:bg-navy-800 shrink-0"
            >
              <Camera className="w-4 h-4 text-sand-300" />
              <span>Camera Scan</span>
            </button>
          </div>
          <p className="text-[11px] text-emerald-700 flex items-center gap-1 font-medium">
            <ScanBarcode className="w-3.5 h-3.5" />
            USB / Bluetooth External Barcode Scanner ချိတ်ထားပါက တိုက်ရိုက်ပစ်ဖတ်နိုင်ပါသည် (Ready)
          </p>
        </div>

        {/* Held / Parked Bills */}
        {heldBills.length > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            <span className="text-[11px] font-bold text-amber-800 whitespace-nowrap">ခဏသိမ်းထားသောဘောင်ချာ:</span>
            {heldBills.map((b) => (
              <button
                key={b.id}
                onClick={() => handleResumeBill(b)}
                className="px-3 py-1 rounded-full bg-amber-100 text-amber-900 text-xs font-semibold flex items-center gap-1 whitespace-nowrap hover:bg-amber-200"
              >
                <PlayCircle className="w-3.5 h-3.5" /> {b.label} ({b.cart?.length || 0})
              </button>
            ))}
          </div>
        )}

        {/* Category Pills */}
        <div className="flex gap-2 overflow-x-auto pb-1">
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => setSelectedCat(cat)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition ${
                selectedCat === cat ? 'bg-navy-900 text-white shadow-sm' : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              {cat === 'ALL' ? 'အားလုံး (All)' : cat}
            </button>
          ))}
        </div>

        {/* Product Grid */}
        {filteredProducts.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-slate-500 text-sm">
            ပစ္စည်း မတွေ့ပါ။ Inventory စာမျက်နှာတွင် Men&apos;s Fashion ပစ္စည်းများ အရင်ထည့်ပါ။
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {filteredProducts.map((p) => (
              <div key={p.id} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex flex-col justify-between gap-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-bold text-navy-900 text-sm leading-snug">{p.name}</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {p.brand || 'No Brand'} • {p.category} {p.fitStyle ? `• ${p.fitStyle}` : ''}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-bold text-navy-900 text-sm">{formatMMK(p.retailPrice)}</p>
                    {toInt(p.wholesalePrice) > 0 && (
                      <p className="text-[10px] text-emerald-700 font-medium">
                        လက်ကား ({p.wholesaleMinQty}+): {formatMMK(p.wholesalePrice)}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {(p.variants || []).map((v) => {
                    const out = toInt(v.stockQty) <= 0;
                    const low = !out && toInt(v.stockQty) <= toInt(p.lowStockThreshold || 3);
                    return (
                      <button
                        key={v.sku}
                        disabled={out}
                        onClick={() => addVariantToCart(p, v)}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition text-left ${
                          out
                            ? 'bg-slate-100 text-slate-400 border-slate-200 line-through cursor-not-allowed'
                            : low
                            ? 'bg-amber-50 text-amber-900 border-amber-300 hover:bg-amber-100'
                            : 'bg-navy-50 text-navy-900 border-navy-200 hover:bg-navy-900 hover:text-white'
                        }`}
                      >
                        <span className="font-bold">{v.size}</span>
                        <span className="opacity-80">/{v.color}</span>
                        <span className="ml-1 text-[10px] opacity-75">({v.stockQty})</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Right: Cart & Billing */}
      <div className="lg:col-span-5 xl:col-span-4">
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 space-y-3.5 lg:sticky lg:top-20">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="font-bold text-navy-900 flex items-center gap-2 text-sm">
              <ShoppingBag className="w-5 h-5 text-navy-700" />
              အရောင်းစာရင်း ({cart.reduce((s, i) => s + i.qty, 0)} ထည်)
            </h2>
            {cart.length > 0 && (
              <div className="flex items-center gap-2">
                <button onClick={handleHoldBill} className="text-xs text-amber-700 font-semibold flex items-center gap-0.5 hover:underline">
                  <PauseCircle className="w-3.5 h-3.5" /> ခဏသိမ်း
                </button>
                <button onClick={() => setCart([])} className="text-xs text-red-600 font-semibold hover:underline">
                  ရှင်းမည်
                </button>
              </div>
            )}
          </div>

          <div className="bg-sand-50 border border-sand-200 rounded-xl p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-navy-800 flex items-center gap-1">
                <User className="w-3.5 h-3.5" /> ဖောက်သည် / VIP (Optional)
              </span>
              {matchedCustomer && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-200 text-amber-900">
                  {matchedCustomer.vipLevel} • {matchedCustomer.visitCount} ကြိမ်
                </span>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} placeholder="ဖုန်းနံပါတ် 09..." className="px-2.5 py-1.5 text-sm bg-white border border-slate-200 rounded-lg" />
              <input value={matchedCustomer ? matchedCustomer.name : customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="ဖောက်သည်အမည်" className="px-2.5 py-1.5 text-sm bg-white border border-slate-200 rounded-lg" />
            </div>
          </div>

          <div className="max-h-[280px] overflow-y-auto space-y-2 pr-1">
            {cart.length === 0 ? (
              <p className="text-center text-xs text-slate-400 py-8">
                အဝတ်အထည် Size/Color ကို နှိပ်၍ သို့မဟုတ် Barcode Scan ဖတ်၍ ထည့်ပါ။
              </p>
            ) : (
              cart.map((item, idx) => (
                <div key={`${item.productId}_${item.sku}`} className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold text-navy-900">{item.name}</p>
                      <p className="text-[11px] text-slate-500">
                        {item.size} / {item.color} • {formatMMK(item.unitPrice)}
                        {item.priceTier === 'wholesale' && <span className="ml-1 text-emerald-700 font-semibold">[လက်ကား]</span>}
                      </p>
                    </div>
                    <button onClick={() => updateCartQty(idx, -item.qty)} className="text-slate-400 hover:text-red-600">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <button onClick={() => updateCartQty(idx, -1)} className="w-7 h-7 rounded-lg bg-white border border-slate-300 flex items-center justify-center"><Minus className="w-3.5 h-3.5" /></button>
                      <span className="w-7 text-center text-sm font-bold">{item.qty}</span>
                      <button onClick={() => updateCartQty(idx, 1)} className="w-7 h-7 rounded-lg bg-white border border-slate-300 flex items-center justify-center"><Plus className="w-3.5 h-3.5" /></button>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] text-slate-500">Disc:</span>
                      <input type="number" min={0} value={item.itemDiscount || ''} onChange={(e) => updateItemDiscount(idx, e.target.value)} placeholder="0" className="w-20 px-2 py-1 text-right text-xs bg-white border border-slate-300 rounded-lg" />
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
            <label className="text-xs font-semibold text-slate-600 flex items-center gap-1">
              <Tag className="w-3.5 h-3.5 text-amber-600" /> Outfit/Bundle လျှော့ဈေး
            </label>
            <input type="number" min={0} value={bundleDiscount || ''} onChange={(e) => setBundleDiscount(e.target.value)} placeholder="0 Ks" className="w-28 px-2.5 py-1.5 text-right text-sm border border-slate-300 rounded-lg" />
          </div>

          <div className="space-y-1.5 bg-navy-950 text-white rounded-2xl p-4">
            <div className="flex justify-between text-xs text-slate-300">
              <span>Subtotal</span>
              <span>{formatMMK(totals.subtotal)}</span>
            </div>
            {(totals.itemDiscountTotal + totals.bundleDiscount) > 0 && (
              <div className="flex justify-between text-xs text-sand-300">
                <span>စုစုပေါင်း လျှော့ဈေး</span>
                <span>-{formatMMK(totals.itemDiscountTotal + totals.bundleDiscount)}</span>
              </div>
            )}
            <div className="flex justify-between text-lg font-bold pt-1 border-t border-white/15">
              <span>ကျသင့်ငွေ</span>
              <span className="text-sand-300">{formatMMK(totals.grandTotal)}</span>
            </div>
          </div>

          <button disabled={cart.length === 0} onClick={openCheckout} className="w-full py-3.5 rounded-xl bg-emerald-600 text-white font-bold text-sm hover:bg-emerald-700 disabled:opacity-40 shadow-sm">
            ငွေရှင်းမည် (Checkout)
          </button>
        </div>
      </div>

      {/* Checkout Modal */}
      {checkoutOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-navy-900">ငွေပေးချေမှု အတည်ပြုရန်</h3>
              <button onClick={() => setCheckoutOpen(false)} className="p-1 text-slate-400"><X className="w-5 h-5" /></button>
            </div>
            <div className="bg-navy-50 rounded-xl p-3 text-center">
              <p className="text-xs text-navy-600">စုစုပေါင်း ကျသင့်ငွေ</p>
              <p className="text-2xl font-extrabold text-navy-900">{formatMMK(totals.grandTotal)}</p>
            </div>
            <form onSubmit={handleConfirmSale} className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">ငွေပေးချေနည်း (၁)</label>
                  <select value={pay1Method} onChange={(e) => setPay1Method(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white">
                    {PAYMENT_METHODS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">ပမာဏ (Ks)</label>
                  <input
                    type="number"
                    required
                    value={pay1Amount}
                    onChange={(e) => {
                      setPay1Amount(e.target.value);
                      if (useSplit) setPay2Amount(String(Math.max(0, totals.grandTotal - toInt(e.target.value))));
                    }}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl font-bold"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs font-semibold text-navy-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={useSplit}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setUseSplit(checked);
                    if (checked) {
                      const half = Math.floor(totals.grandTotal / 2);
                      setPay1Amount(String(half));
                      setPay2Amount(String(totals.grandTotal - half));
                    } else {
                      setPay1Amount(String(totals.grandTotal));
                      setPay2Amount('');
                    }
                  }}
                />
                Split Payment (Cash + KPay/Bank ၂ မျိုးပေါင်းရှင်းမည်)
              </label>

              {useSplit && (
                <div className="grid grid-cols-2 gap-2 bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">ငွေပေးချေနည်း (၂)</label>
                    <select value={pay2Method} onChange={(e) => setPay2Method(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white">
                      {PAYMENT_METHODS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">ပမာဏ (Ks)</label>
                    <input type="number" required value={pay2Amount} onChange={(e) => setPay2Amount(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-xl font-bold bg-white" />
                  </div>
                </div>
              )}

              <input value={payRef} onChange={(e) => setPayRef(e.target.value)} placeholder="KPay / Bank Ref No. (Optional)" className="w-full px-3 py-2 border border-slate-300 rounded-xl" />

              {!useSplit && toInt(pay1Amount) > totals.grandTotal && (
                <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 flex justify-between text-sm font-bold text-emerald-800">
                  <span>ပြန်အမ်းငွေ (Change)</span>
                  <span>{formatMMK(toInt(pay1Amount) - totals.grandTotal)}</span>
                </div>
              )}

              <button type="submit" disabled={submitting} className="w-full py-3 rounded-xl bg-navy-900 text-white font-bold hover:bg-navy-800 disabled:opacity-50">
                {submitting ? 'သိမ်းဆည်းနေသည်...' : 'အရောင်း အတည်ပြုမည်'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Universal Printer & Voucher Modal */}
      {lastSale && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-2xl space-y-4 text-center">
            <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
              <CheckCircle className="w-7 h-7" />
            </div>
            <div>
              <h3 className="font-bold text-navy-900 text-lg">အရောင်း အောင်မြင်ပါသည်</h3>
              <p className="text-xs text-slate-500 mt-0.5">ဘောင်ချာ: {lastSale.invoiceNo}</p>
              <p className="text-xl font-extrabold text-emerald-700 mt-1">{formatMMK(lastSale.grandTotal)}</p>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <button onClick={() => printThermalReceipt({ shop, sale: lastSale, paperWidth: 58, mode: 'rawbt' })} className="py-2.5 px-3 rounded-xl bg-navy-900 text-white font-semibold flex items-center justify-center gap-1.5">
                <Printer className="w-4 h-4" /> 58mm (RawBT)
              </button>
              <button onClick={() => printThermalReceipt({ shop, sale: lastSale, paperWidth: 80, mode: 'rawbt' })} className="py-2.5 px-3 rounded-xl bg-navy-800 text-white font-semibold flex items-center justify-center gap-1.5">
                <Printer className="w-4 h-4" /> 80mm (RawBT)
              </button>
              <button onClick={() => printThermalReceipt({ shop, sale: lastSale, paperWidth: 80, mode: 'browser' })} className="py-2.5 px-3 rounded-xl bg-slate-700 text-white font-semibold flex items-center justify-center gap-1.5">
                <Printer className="w-4 h-4" /> Wi-Fi / AirPrint
              </button>
              <button onClick={() => printThermalReceipt({ shop, sale: lastSale, paperWidth: 58, mode: 'bluetooth' }).catch((e) => alert(e.message))} className="py-2.5 px-3 rounded-xl bg-slate-100 text-slate-800 font-semibold flex items-center justify-center gap-1.5">
                <Printer className="w-4 h-4" /> Direct BLE
              </button>
              <button onClick={() => shareOrDownloadDigitalSlip({ shop, sale: lastSale })} className="col-span-2 py-2.5 px-3 rounded-xl bg-purple-600 text-white font-semibold flex items-center justify-center gap-1.5">
                <Share2 className="w-4 h-4" /> Viber / Messenger Digital Slip ပို့မည်
              </button>
            </div>

            <button onClick={() => setLastSale(null)} className="w-full py-2.5 rounded-xl border border-slate-300 text-slate-700 font-semibold text-sm">
              နောက်တစ်ခု ဆက်ရောင်းမည်
            </button>
          </div>
        </div>
      )}

      <BarcodeScannerModal open={scannerOpen} onScan={handleBarcodeScanned} onClose={() => setScannerOpen(false)} />
    </div>
  );
}
