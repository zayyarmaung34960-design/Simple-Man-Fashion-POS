import React, { useEffect, useMemo, useState } from 'react';
import {
  addDoc,
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  UserCheck,
  Clock,
  Calendar,
  DollarSign,
  Plus,
  Check,
  X,
  FileSpreadsheet,
  AlertTriangle,
  Ban,
  CheckCircle,
} from 'lucide-react';
import { db, buildInternalEmail, createAccountWithSecondaryAuth } from '../firebase/firebase.js';
import { useAuth } from '../contexts/AuthContext.jsx';
import { PAYMENT_METHODS, ROLE_LABELS } from '../config/constants.js';
import {
  formatDateTime,
  formatMMK,
  getMonthStr,
  getTodayStr,
  toInt,
} from '../utils/formatters.js';
import { logAuditEvent } from '../utils/audit.js';
import { exportToExcel } from '../utils/exportUtils.js';

export default function HRPayrollPage() {
  const { shop, userProfile, isOwner, isManagerOrOwner } = useAuth();
  const [tab, setTab] = useState('attendance'); // 'attendance' | 'leaves' | 'staff' | 'payroll'
  const [staffList, setStaffList] = useState([]);
  const [attendance, setAttendance] = useState([]);
  const [leaves, setLeaves] = useState([]);
  const [rates, setRates] = useState([]);
  const [payrolls, setPayrolls] = useState([]);
  const [sales, setSales] = useState([]);

  const today = getTodayStr();
  const [selectedMonth, setSelectedMonth] = useState(getMonthStr());

  // Leave request form
  const [leaveStart, setLeaveStart] = useState(today);
  const [leaveEnd, setLeaveEnd] = useState(today);
  const [leaveType, setLeaveType] = useState('paid');
  const [leaveReason, setLeaveReason] = useState('');

  // Create Staff form (Owner only)
  const [staffModal, setStaffModal] = useState(false);
  const [newName, setNewName] = useState('');
  const [newRole, setNewRole] = useState('cashier');
  const [newLoginId, setNewLoginId] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newBaseSalary, setNewBaseSalary] = useState('300000');
  const [newCommPercent, setNewCommPercent] = useState('1');
  const [busy, setBusy] = useState(false);

  // Rate Versioning modal
  const [rateModalStaff, setRateModalStaff] = useState(null);
  const [rateSalary, setRateSalary] = useState('');
  const [rateComm, setRateComm] = useState('');
  const [rateEffectiveFrom, setRateEffectiveFrom] = useState(today);

  // Payroll Pay modal
  const [payStaff, setPayStaff] = useState(null);
  const [payBonus, setPayBonus] = useState('0');
  const [payDeduction, setPayDeduction] = useState('0');
  const [payMethod, setPayMethod] = useState('kpay');
  const [payRef, setPayRef] = useState('');

  useEffect(() => {
    if (!shop?.id || !userProfile?.uid) return;
    const unsubs = [];

    // 1. Staff list (ONLY Owner/Operator can query users collection per Security Rules)
    if (isManagerOrOwner) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'users'), where('shopId', '==', shop.id)),
          (snap) => setStaffList(snap.docs.map((d) => ({ uid: d.id, ...d.data() })))
        )
      );
    } else {
      setStaffList([userProfile]);
    }

    // 2. Attendance (Filtered by staffUid for Cashier to satisfy Security Rules)
    const attQuery = isManagerOrOwner
      ? query(collection(db, 'shops', shop.id, 'attendance'), orderBy('date', 'desc'))
      : query(collection(db, 'shops', shop.id, 'attendance'), where('staffUid', '==', userProfile.uid));
    unsubs.push(
      onSnapshot(attQuery, (snap) => {
        const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        rows.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
        setAttendance(rows);
      })
    );

    // 3. Leaves
    const leaveQuery = isManagerOrOwner
      ? query(collection(db, 'shops', shop.id, 'leaves'), orderBy('createdAt', 'desc'))
      : query(collection(db, 'shops', shop.id, 'leaves'), where('staffUid', '==', userProfile.uid));
    unsubs.push(
      onSnapshot(leaveQuery, (snap) => setLeaves(snap.docs.map((d) => ({ id: d.id, ...d.data() }))))
    );

    // 4. Rate versions & Payroll (Owner sees all, Staff sees own)
    const rateQuery = isOwner
      ? collection(db, 'shops', shop.id, 'rate_versions')
      : query(collection(db, 'shops', shop.id, 'rate_versions'), where('staffUid', '==', userProfile.uid));
    unsubs.push(onSnapshot(rateQuery, (snap) => setRates(snap.docs.map((d) => ({ id: d.id, ...d.data() })))));

    const payrollQuery = isOwner
      ? collection(db, 'shops', shop.id, 'payroll')
      : query(collection(db, 'shops', shop.id, 'payroll'), where('staffUid', '==', userProfile.uid));
    unsubs.push(onSnapshot(payrollQuery, (snap) => setPayrolls(snap.docs.map((d) => ({ id: d.id, ...d.data() })))));

    // 5. Sales (for commission calculation)
    unsubs.push(
      onSnapshot(collection(db, 'shops', shop.id, 'sales'), (snap) =>
        setSales(snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((s) => !s.isDeleted))
      )
    );

    return () => unsubs.forEach((u) => u());
  }, [shop?.id, userProfile?.uid, isOwner, isManagerOrOwner]);

  const myTodayAtt = useMemo(
    () => attendance.find((a) => a.date === today && a.staffUid === userProfile?.uid) || null,
    [attendance, today, userProfile?.uid]
  );

  const cutoffTime = shop?.attendanceCutoffTime || '09:30';
  const nowHHMM = `${String(new Date().getHours()).padStart(2, '0')}:${String(new Date().getMinutes()).padStart(2, '0')}`;
  const showLateReminder = !myTodayAtt && nowHHMM > cutoffTime;

  const handleCheckIn = async () => {
    const attId = `${today}_${userProfile.uid}`;
    const isLate = nowHHMM > cutoffTime;
    await setDoc(
      doc(db, 'shops', shop.id, 'attendance', attId),
      {
        date: today,
        staffUid: userProfile.uid,
        staffName: userProfile.displayName || userProfile.loginId,
        checkInAt: serverTimestamp(),
        checkOutAt: null,
        status: isLate ? 'late' : 'present',
        isLate,
      },
      { merge: true }
    );
  };

  const handleCheckOut = async () => {
    const attId = `${today}_${userProfile.uid}`;
    await updateDoc(doc(db, 'shops', shop.id, 'attendance', attId), {
      checkOutAt: serverTimestamp(),
    });
  };

  const handleRequestLeave = async (e) => {
    e.preventDefault();
    const d1 = new Date(leaveStart);
    const d2 = new Date(leaveEnd);
    const daysCount = Math.max(1, Math.round((d2 - d1) / 86400000) + 1);
    await addDoc(collection(db, 'shops', shop.id, 'leaves'), {
      staffUid: userProfile.uid,
      staffName: userProfile.displayName || userProfile.loginId,
      startDate: leaveStart,
      endDate: leaveEnd,
      daysCount,
      leaveType,
      reason: leaveReason.trim(),
      status: 'pending',
      reviewedByUid: null,
      createdAt: serverTimestamp(),
    });
    setLeaveReason('');
    alert('ခွင့်တိုင်ကြားချက် ပေးပို့ပြီးပါပြီ။');
  };

  const handleReviewLeave = async (leaveItem, status) => {
    await updateDoc(doc(db, 'shops', shop.id, 'leaves', leaveItem.id), {
      status,
      reviewedByUid: userProfile.uid,
      reviewedByName: userProfile.displayName || userProfile.loginId,
      reviewedAt: serverTimestamp(),
    });
  };

  // Owner creates Operator / Cashier using Secondary Auth (never logs Owner out)
  const handleCreateStaff = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const email = buildInternalEmail(newLoginId, shop.shopCode);
      const { uid } = await createAccountWithSecondaryAuth(email, newPassword);
      await setDoc(doc(db, 'users', uid), {
        uid,
        role: newRole,
        shopId: shop.id,
        shopCode: shop.shopCode,
        loginId: newLoginId.trim().toLowerCase(),
        email,
        displayName: newName.trim(),
        status: 'active',
        isDeleted: false,
        createdAt: serverTimestamp(),
      });
      await addDoc(collection(db, 'shops', shop.id, 'rate_versions'), {
        staffUid: uid,
        staffName: newName.trim(),
        baseSalary: toInt(newBaseSalary),
        commissionPercent: Number(newCommPercent || 0),
        effectiveFrom: today,
        createdByUid: userProfile.uid,
        createdAt: serverTimestamp(),
      });
      await logAuditEvent({
        shopId: shop.id,
        userProfile,
        action: 'STAFF_CREATE',
        targetCollection: 'users',
        targetId: uid,
        summary: `Created ${newRole} ${newName.trim()} (${newLoginId})`,
      });
      setStaffModal(false);
      setNewName('');
      setNewLoginId('');
      setNewPassword('');
      alert(`ဝန်ထမ်းအကောင့် ဖန်တီးပြီးပါပြီ။ (Shop Code: ${shop.shopCode}, ID: ${newLoginId})`);
    } catch (err) {
      alert(err?.message || 'ဝန်ထမ်းအကောင့် ဖန်တီးမရပါ။');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleStaffStatus = async (member) => {
    if (member.role === 'owner') return;
    const next = member.status === 'active' ? 'disabled' : 'active';
    if (!window.confirm(`${member.displayName} ကို ${next === 'disabled' ? 'ပိတ်ထား' : 'ပြန်ဖွင့်'} မည်လား?`)) return;
    await updateDoc(doc(db, 'users', member.uid), { status: next });
  };

  // Effective-date salary rate lookup for a given month (YYYY-MM)
  const getEffectiveRate = (uid, monthStr) => {
    const monthEnd = `${monthStr}-31`;
    const candidates = rates
      .filter((r) => r.staffUid === uid && String(r.effectiveFrom || '') <= monthEnd)
      .sort((a, b) => String(b.effectiveFrom || '').localeCompare(String(a.effectiveFrom || '')));
    return candidates[0] || { baseSalary: 0, commissionPercent: 0, effectiveFrom: '-' };
  };

  const handleAddRateVersion = async (e) => {
    e.preventDefault();
    if (!rateModalStaff) return;
    await addDoc(collection(db, 'shops', shop.id, 'rate_versions'), {
      staffUid: rateModalStaff.uid,
      staffName: rateModalStaff.displayName,
      baseSalary: toInt(rateSalary),
      commissionPercent: Number(rateComm || 0),
      effectiveFrom: rateEffectiveFrom,
      createdByUid: userProfile.uid,
      createdAt: serverTimestamp(),
    });
    await logAuditEvent({
      shopId: shop.id,
      userProfile,
      action: 'RATE_CHANGE',
      targetCollection: 'rate_versions',
      targetId: rateModalStaff.uid,
      summary: `Updated salary for ${rateModalStaff.displayName}: ${formatMMK(rateSalary)} + ${rateComm}% from ${rateEffectiveFrom}`,
    });
    setRateModalStaff(null);
    alert('လစာနှုန်းထားအသစ် သတ်မှတ်ပြီးပါပြီ။');
  };

  const getStaffPayrollPreview = (member) => {
    const rate = getEffectiveRate(member.uid, selectedMonth);
    const staffSalesTotal = sales
      .filter((s) => s.cashierUid === member.uid && String(s.saleDate || '').startsWith(selectedMonth))
      .reduce((sum, s) => sum + toInt(s.grandTotal), 0);
    const commissionAmount = Math.round((staffSalesTotal * Number(rate.commissionPercent || 0)) / 100);
    const unpaidLeaveDays = leaves
      .filter(
        (l) =>
          l.staffUid === member.uid &&
          l.status === 'approved' &&
          l.leaveType === 'unpaid' &&
          String(l.startDate || '').startsWith(selectedMonth)
      )
      .reduce((sum, l) => sum + toInt(l.daysCount), 0);
    const suggestedDeduction = Math.round((toInt(rate.baseSalary) / 30) * unpaidLeaveDays);
    const paidRecord = payrolls.find((p) => p.id === `${selectedMonth}_${member.uid}`) || null;
    return {
      rate,
      staffSalesTotal,
      commissionAmount,
      unpaidLeaveDays,
      suggestedDeduction,
      paidRecord,
    };
  };

  const handlePaySalary = async (e) => {
    e.preventDefault();
    if (!payStaff) return;
    const payrollId = `${selectedMonth}_${payStaff.uid}`;
    if (payrolls.some((p) => p.id === payrollId)) {
      alert('ဤဝန်ထမ်းအတွက် ယခုလ လစာရှင်းပြီးသား ဖြစ်နေပါသည် (Duplicate Payment Blocked)။');
      return;
    }

    const preview = getStaffPayrollPreview(payStaff);
    const bonus = toInt(payBonus);
    const deduction = toInt(payDeduction);
    const netPayable = Math.max(
      0,
      toInt(preview.rate.baseSalary) + preview.commissionAmount + bonus - deduction
    );

    const batch = writeBatch(db);
    batch.set(doc(db, 'shops', shop.id, 'payroll', payrollId), {
      month: selectedMonth,
      staffUid: payStaff.uid,
      staffName: payStaff.displayName,
      baseSalarySnapshot: toInt(preview.rate.baseSalary),
      salesTotalSnapshot: preview.staffSalesTotal,
      commissionAmount: preview.commissionAmount,
      unpaidLeaveDeduction: deduction,
      bonus,
      netPayable,
      paymentMethod: payMethod,
      paymentRef: payRef.trim(),
      status: 'paid',
      paidByUid: userProfile.uid,
      paidAt: serverTimestamp(),
    });

    batch.set(doc(db, 'shops', shop.id, 'ledger_entries', `PAY_${payrollId}`), {
      date: getTodayStr(),
      type: 'payroll',
      direction: 'out',
      amount: netPayable,
      cogsAmount: 0,
      paymentMethod: payMethod,
      refId: payrollId,
      description: `Salary ${selectedMonth}: ${payStaff.displayName}`,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    await logAuditEvent({
      shopId: shop.id,
      userProfile,
      action: 'PAYROLL_PAID',
      targetCollection: 'payroll',
      targetId: payrollId,
      summary: `Paid ${payStaff.displayName} ${formatMMK(netPayable)} via ${payMethod}`,
    });

    setPayStaff(null);
    alert(`${payStaff.displayName} လစာရှင်းတမ်း မှတ်တမ်းတင်ပြီးပါပြီ။`);
  };

  return (
    <div className="space-y-4 pb-20 lg:pb-4">
      {/* Sub-navigation */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3 shadow-sm flex flex-wrap gap-2">
        {[
          { id: 'attendance', label: 'အလုပ်တက်/ဆင်း', icon: Clock },
          { id: 'leaves', label: 'ခွင့်တိုင်/ခွင့်ပြု', icon: Calendar },
          ...(isManagerOrOwner ? [{ id: 'staff', label: 'ဝန်ထမ်းများ', icon: UserCheck }] : []),
          { id: 'payroll', label: 'လစာ & ကော်မရှင်', icon: DollarSign },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 ${
                tab === t.id ? 'bg-navy-900 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <Icon className="w-4 h-4" /> {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: Attendance */}
      {tab === 'attendance' && (
        <div className="space-y-4">
          {showLateReminder && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs font-semibold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              သတိပေးချက်: ဆိုင်တက်ချိန် Cut-off ({cutoffTime}) ကျော်နေပါပြီ။ ယနေ့ Check-In မဝင်ရသေးပါ။
            </div>
          )}

          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="font-bold text-navy-900">ယနေ့ အလုပ်တက်မှတ်တမ်း ({today})</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Cut-off အချိန်: {cutoffTime} •{' '}
                {myTodayAtt
                  ? `Check-In: ${formatDateTime(myTodayAtt.checkInAt)} (${myTodayAtt.isLate ? 'နောက်ကျ' : 'အချိန်မှန်'})`
                  : 'Check-In မဝင်ရသေးပါ'}
              </p>
            </div>
            <div className="flex gap-2">
              {!myTodayAtt ? (
                <button
                  onClick={handleCheckIn}
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 text-white font-bold text-sm hover:bg-emerald-700"
                >
                  အလုပ်ဝင်မည် (Check-In)
                </button>
              ) : !myTodayAtt.checkOutAt ? (
                <button
                  onClick={handleCheckOut}
                  className="px-5 py-2.5 rounded-xl bg-navy-900 text-white font-bold text-sm hover:bg-navy-800"
                >
                  အလုပ်ဆင်းမည် (Check-Out)
                </button>
              ) : (
                <span className="px-4 py-2 rounded-xl bg-emerald-50 text-emerald-700 text-xs font-bold">
                  ယနေ့ တက်/ဆင်း ပြီးစီးပါပြီ ✓
                </span>
              )}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
            <h4 className="font-bold text-navy-900 text-sm mb-3">အလုပ်တက်မှတ်တမ်း စာရင်း</h4>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b text-slate-500">
                    <th className="py-2">ရက်စွဲ</th>
                    <th className="py-2">ဝန်ထမ်း</th>
                    <th className="py-2">Check-In</th>
                    <th className="py-2">Check-Out</th>
                    <th className="py-2">အခြေအနေ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {attendance.slice(0, 30).map((a) => (
                    <tr key={a.id}>
                      <td className="py-2 font-mono">{a.date}</td>
                      <td className="py-2 font-semibold">{a.staffName}</td>
                      <td className="py-2">{formatDateTime(a.checkInAt)}</td>
                      <td className="py-2">{formatDateTime(a.checkOutAt)}</td>
                      <td className="py-2">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          a.isLate ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-700'
                        }`}>
                          {a.isLate ? 'Late' : 'Present'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Leaves */}
      {tab === 'leaves' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <form onSubmit={handleRequestLeave} className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-3 h-fit">
            <h3 className="font-bold text-navy-900 text-sm">ခွင့်တိုင်ကြားရန်</h3>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">စတင်ရက်</label>
                <input type="date" value={leaveStart} onChange={(e) => setLeaveStart(e.target.value)} className="w-full px-2.5 py-2 border rounded-xl text-xs" required />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">ပြီးဆုံးရက်</label>
                <input type="date" value={leaveEnd} onChange={(e) => setLeaveEnd(e.target.value)} className="w-full px-2.5 py-2 border rounded-xl text-xs" required />
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">ခွင့်အမျိုးအစား</label>
              <select value={leaveType} onChange={(e) => setLeaveType(e.target.value)} className="w-full px-3 py-2 border rounded-xl bg-white text-sm">
                <option value="paid">လစာပြည့်ခွင့် (Paid Leave)</option>
                <option value="unpaid">လစာမဲ့ခွင့် (Unpaid Leave)</option>
                <option value="medical">ဆေးခွင့် (Medical Leave)</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">အကြောင်းပြချက် *</label>
              <input required value={leaveReason} onChange={(e) => setLeaveReason(e.target.value)} placeholder="ခွင့်ယူရသည့်အကြောင်းရင်း..." className="w-full px-3 py-2 border rounded-xl text-sm" />
            </div>
            <button type="submit" className="w-full py-2.5 rounded-xl bg-navy-900 text-white font-semibold text-sm">
              ခွင့်တင်မည်
            </button>
          </form>

          <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-2.5">
            <h3 className="font-bold text-navy-900 text-sm">ခွင့်တိုင်မှတ်တမ်းများ ({leaves.length})</h3>
            {leaves.map((l) => (
              <div key={l.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div>
                  <p className="font-bold text-navy-900">
                    {l.staffName} • {l.startDate} ~ {l.endDate} ({l.daysCount} ရက်)
                  </p>
                  <p className="text-slate-600 mt-0.5">[{l.leaveType}] {l.reason}</p>
                </div>
                <div className="flex items-center gap-2">
                  {l.status === 'pending' && isManagerOrOwner ? (
                    <>
                      <button
                        onClick={() => handleReviewLeave(l, 'approved')}
                        className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold flex items-center gap-1"
                      >
                        <Check className="w-3.5 h-3.5" /> ခွင့်ပြု
                      </button>
                      <button
                        onClick={() => handleReviewLeave(l, 'rejected')}
                        className="px-2.5 py-1.5 rounded-lg bg-red-600 text-white font-semibold flex items-center gap-1"
                      >
                        <X className="w-3.5 h-3.5" /> ငြင်းပယ်
                      </button>
                    </>
                  ) : (
                    <span className={`px-2.5 py-1 rounded-full font-bold ${
                      l.status === 'approved' ? 'bg-emerald-100 text-emerald-700' :
                      l.status === 'rejected' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-800'
                    }`}>
                      {l.status}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: Staff Management (Owner / Operator) */}
      {tab === 'staff' && isManagerOrOwner && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-bold text-navy-900">ဆိုင်ဝန်ထမ်း အကောင့်များ ({staffList.length})</h3>
              <p className="text-xs text-slate-500">Shop Code: <strong className="font-mono">{shop?.shopCode}</strong></p>
            </div>
            {isOwner && (
              <button
                onClick={() => setStaffModal(true)}
                className="px-3.5 py-2 rounded-xl bg-navy-900 text-white text-xs font-semibold flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" /> ဝန်ထမ်းအသစ် ထည့်
              </button>
            )}
          </div>

          <div className="divide-y divide-slate-100">
            {staffList.map((m) => {
              const rate = getEffectiveRate(m.uid, getMonthStr());
              return (
                <div key={m.uid} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <div>
                    <p className="font-bold text-navy-900 text-sm">
                      {m.displayName} <span className="font-mono text-xs text-slate-500">({m.loginId})</span>
                    </p>
                    <p className="text-slate-600">
                      {ROLE_LABELS[m.role] || m.role} • လစာ: <strong>{formatMMK(rate.baseSalary)}</strong> • Commission: <strong>{rate.commissionPercent || 0}%</strong>
                    </p>
                  </div>
                  {isOwner && m.role !== 'owner' && (
                    <div className="flex gap-2">
                      <button
                        onClick={() => {
                          setRateModalStaff(m);
                          setRateSalary(String(rate.baseSalary || 0));
                          setRateComm(String(rate.commissionPercent || 0));
                          setRateEffectiveFrom(today);
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-navy-50 text-navy-900 font-semibold"
                      >
                        လစာနှုန်းပြင် (Rate Version)
                      </button>
                      <button
                        onClick={() => handleToggleStaffStatus(m)}
                        className={`px-2.5 py-1.5 rounded-lg font-semibold flex items-center gap-1 ${
                          m.status === 'active' ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-700'
                        }`}
                      >
                        {m.status === 'active' ? <Ban className="w-3.5 h-3.5" /> : <CheckCircle className="w-3.5 h-3.5" />}
                        {m.status === 'active' ? 'ပိတ်ထား' : 'ပြန်ဖွင့်'}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 4: Payroll & Commission */}
      {tab === 'payroll' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <h3 className="font-bold text-navy-900">လစဉ်လစာရှင်းတမ်း</h3>
              <input
                type="month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="px-2.5 py-1.5 border border-slate-300 rounded-xl text-xs font-bold"
              />
            </div>
            {isOwner && (
              <button
                onClick={() =>
                  exportToExcel(
                    [{
                      name: `Payroll_${selectedMonth}`,
                      rows: payrolls
                        .filter((p) => p.month === selectedMonth)
                        .map((p) => ({
                          Month: p.month,
                          Staff: p.staffName,
                          BaseSalary: toInt(p.baseSalarySnapshot),
                          SalesTotal: toInt(p.salesTotalSnapshot),
                          Commission: toInt(p.commissionAmount),
                          Bonus: toInt(p.bonus),
                          Deduction: toInt(p.unpaidLeaveDeduction),
                          NetPaidMMK: toInt(p.netPayable),
                          Method: p.paymentMethod,
                        })),
                    }],
                    `${shop?.shopCode || 'MF'}_Payroll_${selectedMonth}`
                  )
                }
                className="px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold flex items-center gap-1"
              >
                <FileSpreadsheet className="w-4 h-4" /> Excel
              </button>
            )}
          </div>

          <div className="space-y-2.5">
            {(isOwner ? staffList : [userProfile]).map((m) => {
              const info = getStaffPayrollPreview(m);
              return (
                <div key={m.uid} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
                  <div className="space-y-0.5">
                    <p className="font-bold text-navy-900 text-sm">{m.displayName} ({m.role})</p>
                    <p className="text-slate-600">
                      အခြေခံလစာ ({info.rate.effectiveFrom}): <strong>{formatMMK(info.rate.baseSalary)}</strong> •
                      လအတွင်းအရောင်း: {formatMMK(info.staffSalesTotal)} •
                      Commission ({info.rate.commissionPercent || 0}%): <strong>{formatMMK(info.commissionAmount)}</strong>
                    </p>
                    {info.unpaidLeaveDays > 0 && (
                      <p className="text-amber-700">လစာမဲ့ခွင့် {info.unpaidLeaveDays} ရက် (ဖြတ်တောက်ရန် အကြံပြု: {formatMMK(info.suggestedDeduction)})</p>
                    )}
                  </div>

                  <div>
                    {info.paidRecord ? (
                      <div className="text-right">
                        <span className="px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 font-bold">
                          ရှင်းပြီး • {formatMMK(info.paidRecord.netPayable)} ({info.paidRecord.paymentMethod})
                        </span>
                      </div>
                    ) : isOwner ? (
                      <button
                        onClick={() => {
                          setPayStaff(m);
                          setPayBonus('0');
                          setPayDeduction(String(info.suggestedDeduction));
                          setPayMethod('kpay');
                          setPayRef('');
                        }}
                        className="px-4 py-2 rounded-xl bg-navy-900 text-white font-semibold"
                      >
                        လစာရှင်းမည်
                      </button>
                    ) : (
                      <span className="px-3 py-1 rounded-full bg-slate-200 text-slate-600 font-semibold">မရှင်းရသေး</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Create Staff Modal */}
      {staffModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 shadow-2xl space-y-3">
            <div className="flex justify-between items-center pb-2 border-b">
              <h3 className="font-bold text-navy-900">ဝန်ထမ်းအကောင့်အသစ် ဖန်တီးရန်</h3>
              <button onClick={() => setStaffModal(false)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>
            <form onSubmit={handleCreateStaff} className="space-y-3">
              <input required value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="ဝန်ထမ်းအမည် *" className="w-full px-3 py-2 border rounded-xl" />
              <select value={newRole} onChange={(e) => setNewRole(e.target.value)} className="w-full px-3 py-2 border rounded-xl bg-white">
                <option value="cashier">Sales / Cashier (အရောင်းဝန်ထမ်း)</option>
                <option value="operator">Operator / Manager (မန်နေဂျာ)</option>
              </select>
              <div className="grid grid-cols-2 gap-2">
                <input required value={newLoginId} onChange={(e) => setNewLoginId(e.target.value)} placeholder="Login ID (e.g. staff1)" className="w-full px-3 py-2 border rounded-xl" />
                <input required minLength={6} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="Password (6+ လုံး)" className="w-full px-3 py-2 border rounded-xl" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] font-semibold text-slate-600">အခြေခံလစာ (Ks)</label>
                  <input type="number" value={newBaseSalary} onChange={(e) => setNewBaseSalary(e.target.value)} className="w-full px-3 py-2 border rounded-xl" />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-slate-600">အရောင်း Commission (%)</label>
                  <input type="number" step="0.1" value={newCommPercent} onChange={(e) => setNewCommPercent(e.target.value)} className="w-full px-3 py-2 border rounded-xl" />
                </div>
              </div>
              <button type="submit" disabled={busy} className="w-full py-2.5 rounded-xl bg-navy-900 text-white font-semibold">
                {busy ? 'ဖန်တီးနေသည်...' : 'ဝန်ထမ်းအကောင့် ဖန်တီးမည်'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Rate Versioning Modal */}
      {rateModalStaff && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-2xl space-y-3">
            <div className="flex justify-between items-center pb-2 border-b">
              <h3 className="font-bold text-navy-900">လစာနှုန်းထားအသစ် ({rateModalStaff.displayName})</h3>
              <button onClick={() => setRateModalStaff(null)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>
            <form onSubmit={handleAddRateVersion} className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-slate-600">စတင်အကျုံးဝင်မည့်ရက် (Effective From)</label>
                <input type="date" required value={rateEffectiveFrom} onChange={(e) => setRateEffectiveFrom(e.target.value)} className="w-full px-3 py-2 border rounded-xl" />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600">အခြေခံလစာ (Ks)</label>
                <input type="number" required value={rateSalary} onChange={(e) => setRateSalary(e.target.value)} className="w-full px-3 py-2 border rounded-xl" />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600">Commission (%)</label>
                <input type="number" step="0.1" value={rateComm} onChange={(e) => setRateComm(e.target.value)} className="w-full px-3 py-2 border rounded-xl" />
              </div>
              <button type="submit" className="w-full py-2.5 rounded-xl bg-navy-900 text-white font-semibold">သိမ်းမည်</button>
            </form>
          </div>
        </div>
      )}

      {/* Pay Salary Modal */}
      {payStaff && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-2xl space-y-3">
            <div className="flex justify-between items-center pb-2 border-b">
              <h3 className="font-bold text-navy-900">လစာရှင်းမည် — {payStaff.displayName}</h3>
              <button onClick={() => setPayStaff(null)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>
            <form onSubmit={handlePaySalary} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-semibold text-slate-600">Bonus (Ks)</label>
                  <input type="number" value={payBonus} onChange={(e) => setPayBonus(e.target.value)} className="w-full px-3 py-2 border rounded-xl" />
                </div>
                <div>
                  <label className="font-semibold text-slate-600">ဖြတ်တောက်ငွေ (Ks)</label>
                  <input type="number" value={payDeduction} onChange={(e) => setPayDeduction(e.target.value)} className="w-full px-3 py-2 border rounded-xl" />
                </div>
              </div>
              <select value={payMethod} onChange={(e) => setPayMethod(e.target.value)} className="w-full px-3 py-2 border rounded-xl bg-white">
                {PAYMENT_METHODS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
              </select>
              <input value={payRef} onChange={(e) => setPayRef(e.target.value)} placeholder="KPay / Bank Ref (Optional)" className="w-full px-3 py-2 border rounded-xl" />
              <button type="submit" className="w-full py-2.5 rounded-xl bg-emerald-600 text-white font-bold text-sm">
                လစာပေးချေမှု အတည်ပြုမည်
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
