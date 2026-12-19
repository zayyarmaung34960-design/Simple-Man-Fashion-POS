import React, { useEffect, useMemo, useState } from 'react';
import {
  addDoc,
  collection,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  Plus,
  Search,
  Edit,
  Trash2,
  FileSpreadsheet,
  AlertTriangle,
  Layers,
  CheckSquare,
  X,
  Printer,
  Download,
  ScanBarcode,
} from 'lucide-react';
import { db } from '../firebase/firebase.js';
import { useAuth } from '../contexts/AuthContext.jsx';
import {
  BRAND_PRESETS,
  COLOR_PRESETS,
  FASHION_CATEGORIES,
  FIT_STYLES,
  SIZE_PRESETS,
} from '../config/constants.js';
import { formatMMK, generateBarcode, toInt } from '../utils/formatters.js';
import { logAuditEvent } from '../utils/audit.js';
import { exportToExcel } from '../utils/exportUtils.js';
import { printOrDownloadBarcodeSticker } from '../utils/barcodeUtils.js';
import PinConfirmModal from '../components/PinConfirmModal.jsx';

export default function InventoryPage() {
  const { shop, userProfile, can } = useAuth();
  const [products, setProducts] = useState([]);
  const [search, setSearch] = useState('');
  const [lowStockOnly, setLowStockOnly] = useState(false);

  const canEditStock = can('canAddEditStock');
  const canDeleteStock = can('canDeleteStock');
  const canSeeCost = can('canViewCostPrice');

  // Add / Edit Product Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingProd, setEditingProd] = useState(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState(FASHION_CATEGORIES[0]);
  const [customCategory, setCustomCategory] = useState('');
  const [brand, setBrand] = useState(BRAND_PRESETS[0]);
  const [customBrand, setCustomBrand] = useState('');
  const [fitStyle, setFitStyle] = useState(FIT_STYLES[0]);
  const [costPrice, setCostPrice] = useState('');
  const [retailPrice, setRetailPrice] = useState('');
  const [wholesalePrice, setWholesalePrice] = useState('');
  const [wholesaleMinQty, setWholesaleMinQty] = useState('3');
  const [lowStockThreshold, setLowStockThreshold] = useState('3');
  const [variants, setVariants] = useState([]);
  const [sizeGroup, setSizeGroup] = useState('tops');
  const [newSize, setNewSize] = useState('M');
  const [newColor, setNewColor] = useState('Navy Blue');
  const [newQty, setNewQty] = useState('5');
  const [saving, setSaving] = useState(false);

  const [pinModal, setPinModal] = useState({ open: false, title: '', action: null });
  const [countModalOpen, setCountModalOpen] = useState(false);
  const [countInputs, setCountInputs] = useState({});

  // Barcode Sticker Print Modal
  const [stickerTarget, setStickerTarget] = useState(null);
  const [stickerCopies, setStickerCopies] = useState('4');

  useEffect(() => {
    if (!shop?.id) return;
    const unsub = onSnapshot(
      query(collection(db, 'shops', shop.id, 'products'), where('isDeleted', '!=', true)),
      (snap) => setProducts(snap.docs.map((d) => ({ id: d.id, ...d.data() })))
    );
    return () => unsub();
  }, [shop?.id]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (lowStockOnly) {
        const hasLow = (p.variants || []).some((v) => toInt(v.stockQty) <= toInt(p.lowStockThreshold || 3));
        if (!hasLow) return false;
      }
      if (!q) return true;
      return (
        (p.name || '').toLowerCase().includes(q) ||
        (p.brand || '').toLowerCase().includes(q) ||
        (p.category || '').toLowerCase().includes(q)
      );
    });
  }, [products, search, lowStockOnly]);

  const openAddModal = () => {
    setEditingProd(null);
    setName('');
    setCategory(FASHION_CATEGORIES[0]);
    setCustomCategory('');
    setBrand(BRAND_PRESETS[0]);
    setCustomBrand('');
    setFitStyle(FIT_STYLES[0]);
    setCostPrice('');
    setRetailPrice('');
    setWholesalePrice('');
    setWholesaleMinQty('3');
    setLowStockThreshold('3');
    setVariants([
      { sku: `SKU-${Date.now().toString().slice(-4)}-M`, barcode: generateBarcode(), size: 'M', color: 'Navy Blue', stockQty: 5 },
      { sku: `SKU-${Date.now().toString().slice(-4)}-L`, barcode: generateBarcode(), size: 'L', color: 'Navy Blue', stockQty: 5 },
    ]);
    setModalOpen(true);
  };

  const openEditWithPin = (prod) => {
    setPinModal({
      open: true,
      title: 'စတော့ / ဈေးနှုန်း ပြင်ဆင်ရန် PIN ထည့်ပါ',
      action: () => {
        setEditingProd(prod);
        setName(prod.name || '');
        const isPresetCat = FASHION_CATEGORIES.includes(prod.category);
        setCategory(isPresetCat ? prod.category : '__CUSTOM__');
        setCustomCategory(isPresetCat ? '' : prod.category || '');
        const isPresetBrand = BRAND_PRESETS.includes(prod.brand);
        setBrand(isPresetBrand ? prod.brand : '__CUSTOM__');
        setCustomBrand(isPresetBrand ? '' : prod.brand || '');
        setFitStyle(prod.fitStyle || FIT_STYLES[0]);
        setCostPrice(String(prod.costPrice || ''));
        setRetailPrice(String(prod.retailPrice || ''));
        setWholesalePrice(String(prod.wholesalePrice || ''));
        setWholesaleMinQty(String(prod.wholesaleMinQty || '3'));
        setLowStockThreshold(String(prod.lowStockThreshold || '3'));
        setVariants(prod.variants || []);
        setModalOpen(true);
      },
    });
  };

  const deleteWithPin = (prod) => {
    setPinModal({
      open: true,
      title: `"${prod.name}" ကို ဖျက်ရန် PIN ထည့်ပါ`,
      action: async () => {
        await updateDoc(doc(db, 'shops', shop.id, 'products', prod.id), {
          isDeleted: true,
          deletedAt: serverTimestamp(),
        });
        await logAuditEvent({
          shopId: shop.id,
          userProfile,
          action: 'STOCK_SOFT_DELETE',
          targetCollection: 'products',
          targetId: prod.id,
          summary: `Deleted product ${prod.name}`,
          before: { name: prod.name, totalStock: prod.totalStock },
        });
      },
    });
  };

  const addVariantRow = () => {
    const sku = `SKU-${Date.now().toString().slice(-5)}-${newSize}`;
    setVariants((prev) => [
      ...prev,
      { sku, barcode: generateBarcode(), size: newSize.trim() || 'Free', color: newColor.trim() || 'Black', stockQty: toInt(newQty) },
    ]);
  };

  const handleSaveProduct = async (e) => {
    e.preventDefault();
    if (variants.length === 0) {
      alert('Size / Color Variant အနည်းဆုံး ၁ ခု ထည့်ပါ။');
      return;
    }
    setSaving(true);
    try {
      const finalCategory = category === '__CUSTOM__' ? customCategory.trim() || 'Other' : category;
      const finalBrand = brand === '__CUSTOM__' ? customBrand.trim() || 'Local' : brand;
      const cleanVariants = variants.map((v) => ({
        sku: v.sku || `SKU-${Date.now()}`,
        barcode: v.barcode || generateBarcode(),
        size: String(v.size || 'Free').trim(),
        color: String(v.color || 'Black').trim(),
        stockQty: Math.max(0, toInt(v.stockQty)),
      }));
      const totalStock = cleanVariants.reduce((sum, v) => sum + v.stockQty, 0);
      const barcodes = cleanVariants.map((v) => v.barcode);

      const payload = {
        name: name.trim(),
        category: finalCategory,
        brand: finalBrand,
        fitStyle,
        costPrice: toInt(costPrice),
        retailPrice: toInt(retailPrice),
        wholesalePrice: toInt(wholesalePrice),
        wholesaleMinQty: Math.max(1, toInt(wholesaleMinQty || 3)),
        lowStockThreshold: Math.max(1, toInt(lowStockThreshold || 3)),
        variants: cleanVariants,
        barcodes,
        totalStock,
        isDeleted: false,
        updatedAt: serverTimestamp(),
      };

      if (editingProd) {
        await updateDoc(doc(db, 'shops', shop.id, 'products', editingProd.id), payload);
        await logAuditEvent({
          shopId: shop.id,
          userProfile,
          action: 'STOCK_EDIT',
          targetCollection: 'products',
          targetId: editingProd.id,
          summary: `Edited ${payload.name} (Stock: ${editingProd.totalStock} -> ${totalStock})`,
        });
      } else {
        const ref = await addDoc(collection(db, 'shops', shop.id, 'products'), {
          ...payload,
          createdAt: serverTimestamp(),
        });
        await logAuditEvent({
          shopId: shop.id,
          userProfile,
          action: 'STOCK_CREATE',
          targetCollection: 'products',
          targetId: ref.id,
          summary: `Created ${payload.name} (${totalStock} pcs)`,
        });
      }
      setModalOpen(false);
    } catch (err) {
      alert(err?.message || 'သိမ်းဆည်းရာတွင် အမှားဖြစ်ပွားပါသည်။');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveStockCount = () => {
    setPinModal({
      open: true,
      title: 'Manual Stock Count အတည်ပြုရန် PIN ထည့်ပါ',
      action: async () => {
        const diffs = [];
        for (const p of products) {
          let changed = false;
          const nextVariants = (p.variants || []).map((v) => {
            const key = `${p.id}::${v.sku}`;
            if (countInputs[key] === undefined || countInputs[key] === '') return v;
            const actual = Math.max(0, toInt(countInputs[key]));
            const sys = toInt(v.stockQty);
            if (actual !== sys) {
              changed = true;
              diffs.push({ productId: p.id, productName: p.name, sku: v.sku, size: v.size, color: v.color, systemQty: sys, actualQty: actual, diffQty: actual - sys });
              return { ...v, stockQty: actual };
            }
            return v;
          });
          if (changed) {
            const totalStock = nextVariants.reduce((s, v) => s + toInt(v.stockQty), 0);
            await updateDoc(doc(db, 'shops', shop.id, 'products', p.id), { variants: nextVariants, totalStock, updatedAt: serverTimestamp() });
          }
        }
        if (diffs.length > 0) {
          await addDoc(collection(db, 'shops', shop.id, 'stock_counts'), {
            countedByUid: userProfile.uid,
            countedByName: userProfile.displayName || userProfile.loginId,
            approvedByRole: userProfile.role,
            items: diffs,
            countedAt: serverTimestamp(),
          });
        }
        setCountInputs({});
        setCountModalOpen(false);
        alert(`Manual Stock Count ပြီးစီးပါပြီ (${diffs.length} မျိုး ပြင်ဆင်ခဲ့သည်)။`);
      },
    });
  };

  const handleExportInventory = () => {
    const rows = [];
    for (const p of products) {
      for (const v of p.variants || []) {
        rows.push({
          Product: p.name,
          Category: p.category,
          Brand: p.brand,
          FitStyle: p.fitStyle || '',
          Size: v.size,
          Color: v.color,
          Barcode: v.barcode,
          StockQty: toInt(v.stockQty),
          ...(canSeeCost ? { CostMMK: toInt(p.costPrice) } : {}),
          RetailMMK: toInt(p.retailPrice),
          WholesaleMMK: toInt(p.wholesalePrice),
        });
      }
    }
    exportToExcel([{ name: 'Inventory', rows }], `${shop?.shopCode || 'MF'}_Inventory`);
  };

  const totalInventoryValue = useMemo(
    () => products.reduce((sum, p) => sum + toInt(p.totalStock) * toInt(p.costPrice), 0),
    [products]
  );

  return (
    <div className="space-y-4 pb-20 lg:pb-4">
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h2 className="font-bold text-navy-900 text-lg flex items-center gap-2">
            <Layers className="w-5 h-5 text-navy-700" />
            စတော့၊ Barcode Sticker နှင့် Size Matrix
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            ပစ္စည်း {products.length} မျိုး • စုစုပေါင်း {products.reduce((s, p) => s + toInt(p.totalStock), 0)} ထည်
            {canSeeCost && ` • အရင်းတန်ဖိုး ${formatMMK(totalInventoryValue)}`}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {canEditStock && (
            <>
              <button onClick={openAddModal} className="px-3.5 py-2 rounded-xl bg-navy-900 text-white text-xs font-semibold flex items-center gap-1.5 hover:bg-navy-800">
                <Plus className="w-4 h-4" /> ပစ္စည်းအသစ်ထည့်
              </button>
              <button onClick={() => setCountModalOpen(true)} className="px-3.5 py-2 rounded-xl bg-amber-100 text-amber-900 text-xs font-semibold flex items-center gap-1.5 hover:bg-amber-200">
                <CheckSquare className="w-4 h-4" /> Stock Count
              </button>
              <button onClick={handleExportInventory} className="px-3.5 py-2 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold flex items-center gap-1.5">
                <FileSpreadsheet className="w-4 h-4" /> Excel
              </button>
            </>
          )}
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3.5" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="အမည်၊ Brand၊ Category ရှာပါ..." className="w-full pl-9 pr-3 py-2.5 bg-white border border-slate-200 rounded-xl" />
        </div>
        <button onClick={() => setLowStockOnly(!lowStockOnly)} className={`px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 border ${lowStockOnly ? 'bg-amber-600 text-white border-amber-600' : 'bg-white text-amber-800 border-amber-300'}`}>
          <AlertTriangle className="w-4 h-4" /> Low Stock သာကြည့်မည်
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {filtered.map((p) => (
          <div key={p.id} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-bold text-navy-900">{p.name}</h3>
                <p className="text-xs text-slate-500">{p.brand} • {p.category} • {p.fitStyle}</p>
                <div className="flex flex-wrap gap-2 mt-1.5 text-xs">
                  {canSeeCost && <span className="text-slate-500">အရင်း: {formatMMK(p.costPrice)}</span>}
                  <span className="font-bold text-navy-900">လက်လီ: {formatMMK(p.retailPrice)}</span>
                  {toInt(p.wholesalePrice) > 0 && (
                    <span className="text-emerald-700 font-semibold">လက်ကား ({p.wholesaleMinQty}+): {formatMMK(p.wholesalePrice)}</span>
                  )}
                </div>
              </div>

              <div className="flex gap-1">
                {canEditStock && (
                  <button onClick={() => openEditWithPin(p)} className="p-2 rounded-lg bg-slate-100 text-navy-800 hover:bg-navy-100" title="PIN ဖြင့် ပြင်ဆင်ရန်">
                    <Edit className="w-4 h-4" />
                  </button>
                )}
                {canDeleteStock && (
                  <button onClick={() => deleteWithPin(p)} className="p-2 rounded-lg bg-red-50 text-red-600 hover:bg-red-100" title="PIN ဖြင့် ဖျက်ရန်">
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-500">
                    <th className="py-1.5">Size</th>
                    <th className="py-1.5">Color</th>
                    <th className="py-1.5">Barcode</th>
                    <th className="py-1.5 text-right">လက်ကျန်</th>
                    <th className="py-1.5 text-right">Tag</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {(p.variants || []).map((v) => {
                    const low = toInt(v.stockQty) <= toInt(p.lowStockThreshold || 3);
                    return (
                      <tr key={v.sku}>
                        <td className="py-1.5 font-bold text-navy-900">{v.size}</td>
                        <td className="py-1.5">{v.color}</td>
                        <td className="py-1.5 font-mono text-[11px] text-slate-500">{v.barcode}</td>
                        <td className={`py-1.5 text-right font-bold ${low ? 'text-red-600' : 'text-emerald-700'}`}>{v.stockQty}</td>
                        <td className="py-1.5 text-right">
                          <button
                            onClick={() => {
                              setStickerTarget({ productName: p.name, price: p.retailPrice, size: v.size, color: v.color, barcode: v.barcode });
                              setStickerCopies('4');
                            }}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-navy-50 text-navy-900 hover:bg-navy-900 hover:text-white text-[10px] font-bold"
                            title="Barcode Sticker ထုတ်ရန်"
                          >
                            <ScanBarcode className="w-3 h-3" /> Print
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ))}
      </div>

      {/* Barcode Sticker Print Modal */}
      {stickerTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b pb-2">
              <h3 className="font-bold text-navy-900 text-sm flex items-center gap-1.5">
                <ScanBarcode className="w-4 h-4" /> Barcode Sticker ထုတ်ရန်
              </h3>
              <button onClick={() => setStickerTarget(null)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-center space-y-1">
              <p className="font-bold text-navy-900 text-sm">{stickerTarget.productName}</p>
              <p className="text-xs text-slate-600">{stickerTarget.size} / {stickerTarget.color} • {formatMMK(stickerTarget.price)}</p>
              <p className="font-mono text-xs font-bold text-navy-800">{stickerTarget.barcode}</p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">A4/Print ထုတ်မည့် အရေအတွက် (Copies)</label>
              <input type="number" min={1} max={40} value={stickerCopies} onChange={(e) => setStickerCopies(e.target.value)} className="w-full px-3 py-2 border rounded-xl font-bold text-center" />
            </div>

            <div className="grid grid-cols-1 gap-2 text-xs">
              <button
                onClick={() => printOrDownloadBarcodeSticker({ shopName: shop?.shopName, ...stickerTarget, copies: stickerCopies, mode: 'rawbt' })}
                className="py-2.5 rounded-xl bg-navy-900 text-white font-semibold flex items-center justify-center gap-1.5"
              >
                <Printer className="w-4 h-4" /> Thermal Label Printer (RawBT)
              </button>
              <button
                onClick={() => printOrDownloadBarcodeSticker({ shopName: shop?.shopName, ...stickerTarget, copies: stickerCopies, mode: 'print' })}
                className="py-2.5 rounded-xl bg-emerald-600 text-white font-semibold flex items-center justify-center gap-1.5"
              >
                <Printer className="w-4 h-4" /> A4 / Wi-Fi Sticker Sheet Print ({stickerCopies} ခု)
              </button>
              <button
                onClick={() => printOrDownloadBarcodeSticker({ shopName: shop?.shopName, ...stickerTarget, mode: 'download' })}
                className="py-2.5 rounded-xl bg-slate-100 text-slate-800 font-semibold flex items-center justify-center gap-1.5"
              >
                <Download className="w-4 h-4" /> Barcode ပုံ (PNG) ဒေါင်းလုဒ်ဆွဲမည်
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Product Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-3 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-5 shadow-2xl my-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-bold text-navy-900">
                {editingProd ? 'ပစ္စည်း ပြင်ဆင်ရန်' : "Men's Fashion ပစ္စည်းအသစ် ထည့်ရန်"}
              </h3>
              <button onClick={() => setModalOpen(false)} className="p-1 text-slate-400"><X className="w-5 h-5" /></button>
            </div>

            <form onSubmit={handleSaveProduct} className="space-y-4 mt-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">ပစ္စည်းအမည် *</label>
                <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="ဥပမာ - Navy Zip-Front Jacket" className="w-full px-3 py-2 border border-slate-300 rounded-xl" />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Category</label>
                  <select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white">
                    {FASHION_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                    <option value="__CUSTOM__">+ Custom Category</option>
                  </select>
                  {category === '__CUSTOM__' && <input value={customCategory} onChange={(e) => setCustomCategory(e.target.value)} placeholder="Category အမည်သစ်..." className="mt-1.5 w-full px-3 py-1.5 border rounded-lg text-sm" />}
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Brand</label>
                  <select value={brand} onChange={(e) => setBrand(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white">
                    {BRAND_PRESETS.map((b) => <option key={b} value={b}>{b}</option>)}
                    <option value="__CUSTOM__">+ Custom Brand</option>
                  </select>
                  {brand === '__CUSTOM__' && <input value={customBrand} onChange={(e) => setCustomBrand(e.target.value)} placeholder="Brand အမည်သစ်..." className="mt-1.5 w-full px-3 py-1.5 border rounded-lg text-sm" />}
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Fit / Style</label>
                  <select value={fitStyle} onChange={(e) => setFitStyle(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white">
                    {FIT_STYLES.map((f) => <option key={f} value={f}>{f}</option>)}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">အရင်း (Ks) *</label>
                  <input required type="number" value={costPrice} onChange={(e) => setCostPrice(e.target.value)} className="w-full px-2.5 py-2 border border-slate-300 rounded-xl" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">လက်လီ (Ks) *</label>
                  <input required type="number" value={retailPrice} onChange={(e) => setRetailPrice(e.target.value)} className="w-full px-2.5 py-2 border border-slate-300 rounded-xl" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">လက်ကား (Ks)</label>
                  <input type="number" value={wholesalePrice} onChange={(e) => setWholesalePrice(e.target.value)} className="w-full px-2.5 py-2 border border-slate-300 rounded-xl" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">လက်ကားအနည်းဆုံး</label>
                  <input type="number" min={1} value={wholesaleMinQty} onChange={(e) => setWholesaleMinQty(e.target.value)} className="w-full px-2.5 py-2 border border-slate-300 rounded-xl" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Low Alert</label>
                  <input type="number" min={1} value={lowStockThreshold} onChange={(e) => setLowStockThreshold(e.target.value)} className="w-full px-2.5 py-2 border border-slate-300 rounded-xl" />
                </div>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-navy-900">Size / Color / Auto-Barcode Matrix</span>
                  <div className="flex gap-1">
                    {['tops', 'bottoms', 'shoes', 'free'].map((g) => (
                      <button key={g} type="button" onClick={() => { setSizeGroup(g); setNewSize(SIZE_PRESETS[g][0]); }} className={`px-2 py-0.5 rounded text-[11px] font-semibold ${sizeGroup === g ? 'bg-navy-900 text-white' : 'bg-white border text-slate-600'}`}>
                        {g === 'tops' ? 'အင်္ကျီ' : g === 'bottoms' ? 'ဘောင်းဘီ' : g === 'shoes' ? 'ဖိနပ်' : 'Free'}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <select value={newSize} onChange={(e) => setNewSize(e.target.value)} className="px-2.5 py-1.5 border rounded-lg bg-white text-sm">
                    {SIZE_PRESETS[sizeGroup].map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                  <select value={newColor} onChange={(e) => setNewColor(e.target.value)} className="px-2.5 py-1.5 border rounded-lg bg-white text-sm">
                    {COLOR_PRESETS.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                  <input type="number" min={0} value={newQty} onChange={(e) => setNewQty(e.target.value)} placeholder="အရေအတွက်" className="px-2.5 py-1.5 border rounded-lg bg-white text-sm" />
                  <button type="button" onClick={addVariantRow} className="px-3 py-1.5 rounded-lg bg-navy-800 text-white text-xs font-semibold">+ Variant ထည့်</button>
                </div>

                <div className="space-y-1.5 max-h-48 overflow-y-auto">
                  {variants.map((v, i) => (
                    <div key={v.sku + i} className="grid grid-cols-12 gap-1.5 items-center bg-white p-2 rounded-lg border border-slate-200 text-xs">
                      <input value={v.size} onChange={(e) => { const n = [...variants]; n[i] = { ...n[i], size: e.target.value }; setVariants(n); }} className="col-span-2 px-1.5 py-1 border rounded font-bold" />
                      <input value={v.color} onChange={(e) => { const n = [...variants]; n[i] = { ...n[i], color: e.target.value }; setVariants(n); }} className="col-span-3 px-1.5 py-1 border rounded" />
                      <input value={v.barcode} onChange={(e) => { const n = [...variants]; n[i] = { ...n[i], barcode: e.target.value }; setVariants(n); }} className="col-span-4 px-1.5 py-1 border rounded font-mono text-[11px]" />
                      <input type="number" min={0} value={v.stockQty} onChange={(e) => { const n = [...variants]; n[i] = { ...n[i], stockQty: toInt(e.target.value) }; setVariants(n); }} className="col-span-2 px-1.5 py-1 border rounded text-right font-bold" />
                      <button type="button" onClick={() => setVariants(variants.filter((_, idx) => idx !== i))} className="col-span-1 text-red-500 flex justify-center"><X className="w-4 h-4" /></button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex gap-2">
                <button type="button" onClick={() => setModalOpen(false)} className="flex-1 py-2.5 rounded-xl border border-slate-300 font-semibold text-sm">ပိတ်မည်</button>
                <button type="submit" disabled={saving} className="flex-1 py-2.5 rounded-xl bg-navy-900 text-white font-semibold text-sm">{saving ? 'သိမ်းနေသည်...' : 'သိမ်းဆည်းမည်'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Manual Stock Count Modal */}
      {countModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-5 shadow-2xl max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-bold text-navy-900">Manual Stock Count</h3>
              <button onClick={() => setCountModalOpen(false)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>
            <div className="overflow-y-auto flex-1 space-y-2 mt-3">
              {products.map((p) =>
                (p.variants || []).map((v) => {
                  const key = `${p.id}::${v.sku}`;
                  return (
                    <div key={key} className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                      <div>
                        <p className="font-bold text-navy-900">{p.name}</p>
                        <p className="text-slate-500">{v.size} / {v.color} • စနစ်လက်ကျန်: <strong>{v.stockQty}</strong></p>
                      </div>
                      <input type="number" min={0} placeholder={String(v.stockQty)} value={countInputs[key] ?? ''} onChange={(e) => setCountInputs((prev) => ({ ...prev, [key]: e.target.value }))} className="w-24 px-2.5 py-1.5 border border-slate-300 rounded-lg text-right font-bold bg-white" />
                    </div>
                  );
                })
              )}
            </div>
            <div className="flex gap-2 pt-3 border-t border-slate-100 mt-3">
              <button onClick={() => setCountModalOpen(false)} className="flex-1 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold">ပိတ်မည်</button>
              <button onClick={handleSaveStockCount} className="flex-1 py-2.5 rounded-xl bg-navy-900 text-white text-sm font-semibold">PIN ဖြင့် စတော့ညှိမည်</button>
            </div>
          </div>
        </div>
      )}

      <PinConfirmModal
        open={pinModal.open}
        title={pinModal.title}
        expectedPinHash={shop?.securityPinHash}
        onClose={() => setPinModal({ open: false, title: '', action: null })}
        onConfirm={async () => {
          const fn = pinModal.action;
          setPinModal({ open: false, title: '', action: null });
          if (fn) await fn();
        }}
      />
    </div>
  );
}
