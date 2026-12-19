import React, { useState } from 'react';
import { BookOpen, CheckCircle, Ban, Sparkles } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext.jsx';

const ROLE_GUIDES = {
  owner: {
    title: 'Shop Owner (ဆိုင်ပိုင်ရှင်) အသုံးပြုနည်း',
    steps: [
      'Login ဝင်ရန်: Shop Code + Owner ID/Password (သို့) ချိတ်ဆက်ထားသော Google Account ဖြင့် ဝင်ပါ။',
      'ဆိုင်ဆက်တင်ပြင်ရန်: Settings စာမျက်နှာတွင် ဆိုင်အမည်၊ ဖုန်း၊ လိပ်စာနှင့် Stock Edit Security PIN (မူလ 1234) ကို စိတ်ကြိုက်ပြောင်းထားပါ။',
      'စတော့ထည့်ရန်: Inventory တွင် အင်္ကျီ/ဘောင်းဘီ/ဖိနပ်များကို Size၊ Color၊ Fit Style နှင့် လက်လီ/လက်ကားဈေး သတ်မှတ်ထည့်သွင်းပါ။',
      'ဝန်ထမ်းခန့်ရန်: HR & Payroll → ဝန်ထမ်းများ တွင် Operator/Manager နှင့် Sales Cashier အကောင့်များ ဖန်တီးပြီး လစာနှင့် Commission (%) သတ်မှတ်ပါ။',
      'အရှုံး/အမြတ်စစ်ရန်: Master Ledger တွင် နေ့စဉ်/လစဉ် ရောင်းရငွေ၊ အရင်း၊ အသုံးစရိတ်၊ လစာနှင့် အသားတင်အမြတ်ကို Excel / PDF ထုတ်ကြည့်ပါ။',
    ],
    canDo: [
      'ဆိုင်တစ်ခုလုံး၏ စတော့၊ ဈေးနှုန်း၊ ဝန်ထမ်းအကောင့်နှင့် လစာနှုန်းထား (Rate Versioning) စီမံခွင့်',
      'Master Ledger အသားတင်အမြတ် ကြည့်ရှုခြင်းနှင့် Excel / PDF / JSON Backup ထုတ်ယူခွင့်',
      'Audit Logs ကြည့်ရှုခြင်းနှင့် မှားဖျက်မိသော ပစ္စည်းများ (Soft Delete) ပြန်ယူခွင့်',
    ],
    cannotDo: [
      'Audit Logs မှတ်တမ်းများကို ဖျက်ပစ်ခြင်း သို့မဟုတ် ပြင်ဆင်ခြင်း မပြုလုပ်နိုင်ပါ။',
      'ဆိုင်သက်တမ်း (Expiry Date) ကို ကိုယ်တိုင် ပြောင်းလဲခြင်း မပြုလုပ်နိုင်ပါ။',
    ],
  },
  operator: {
    title: 'Operator / Manager (ဆိုင်မန်နေဂျာ) အသုံးပြုနည်း',
    steps: [
      'Login ဝင်ရန်: ဆိုင်ပိုင်ရှင်ပေးထားသော Shop Code + Operator ID + Password ဖြင့် ဝင်ရောက်ပါ။',
      'နေ့စဉ်စတော့စစ်ရန်: Inventory တွင် ပစ္စည်းအသစ်ထည့်ခြင်း၊ Low Stock စစ်ခြင်းနှင့် Manual Stock Count တိုက်ဆိုင်စစ်ဆေးခြင်း လုပ်ဆောင်ပါ။',
      'ဝန်ထမ်းခွင့် ကိုင်တွယ်ရန်: HR → ခွင့်တိုင်/ခွင့်ပြု တွင် ဝန်ထမ်းများ၏ ခွင့်တိုင်ကြားချက်များကို ခွင့်ပြု/ငြင်းပယ် လုပ်နိုင်သည်။',
      'အသုံးစရိတ်သွင်းရန်: Master Ledger → အသုံးစရိတ်သွင်း တွင် နေ့စဉ် ပို့ဆောင်ခ၊ အိတ်ဖိုး၊ မီးဖိုးများ ထည့်သွင်းပါ။',
    ],
    canDo: [
      'POS အရောင်းဖွင့်ခြင်း၊ Size Exchange/Return နှင့် VIP Customer စီမံခြင်း',
      'ပစ္စည်းအသစ်ထည့်ခြင်း၊ PIN ဖြင့် စတော့ပြင်ခြင်းနှင့် Manual Stock Count လုပ်ခြင်း',
      'ဝန်ထမ်းအလုပ်တက်မှတ်တမ်း ကြည့်ခြင်း၊ ခွင့်ပြုခြင်းနှင့် အသုံးစရိတ်သွင်းခြင်း',
    ],
    cannotDo: [
      'ဝန်ထမ်းအကောင့်အသစ် ဖန်တီး/ပိတ်ခြင်းနှင့် လစာရှင်းတမ်း (Payroll) ထုတ်ပေးခြင်း မလုပ်နိုင်ပါ။',
      'ဆိုင်ဆက်တင်၊ Security PIN ပြောင်းခြင်းနှင့် Audit Logs ကြည့်ခြင်း မလုပ်နိုင်ပါ။',
    ],
  },
  cashier: {
    title: 'Sales / Cashier (အရောင်းဝန်ထမ်း) အသုံးပြုနည်း',
    steps: [
      'အလုပ်တက်မှတ်တမ်း: ဆိုင်ရောက်သည်နှင့် HR → အလုပ်တက်/ဆင်း တွင် Check-In နှိပ်ပါ (Cut-off မကျော်မီ)။',
      'အရောင်းဖွင့်ရန်: POS စာမျက်နှာတွင် Camera Scan ဖတ်၍ သို့မဟုတ် ပစ္စည်း Size/Color ကို နှိပ်၍ အရောင်းထည့်ပါ။',
      'ငွေရှင်း & ဘောင်ချာထုတ်ရန်: Cash / KPay / Wave / Bank သို့မဟုတ် Split Payment ရွေးရှင်းပြီး Thermal Printer ထုတ်ခြင်း သို့မဟုတ် Viber Digital Slip ပို့ပေးပါ။',
      'Size လဲလှယ်ရန်: Exchange စာမျက်နှာတွင် မူလဘောင်ချာနံပါတ် ရှာပြီး Size အသစ်သို့ ပြောင်းလဲပေးပါ (စတော့အလိုအလျောက် ညှိပေးမည်)။',
    ],
    canDo: [
      'POS အရောင်းဖွင့်ခြင်း (Offline ဖြစ်နေလျှင်လည်း ဆက်ရောင်းနိုင်သည်)',
      'Size လဲလှယ်ခြင်း၊ ဘောင်ချာထုတ်ခြင်းနှင့် VIP ဖောက်သည် မှတ်တမ်းတင်ခြင်း',
      'ကိုယ်ပိုင် အလုပ်တက်/ဆင်း မှတ်တမ်းတင်ခြင်း၊ ခွင့်တိုင်ခြင်းနှင့် ကိုယ်ပိုင်လစာမှတ်တမ်း ကြည့်ခြင်း',
    ],
    cannotDo: [
      'ပစ္စည်းအရင်းဈေး (Cost Price) ကြည့်ခြင်း၊ စတော့ပြင်/ဖျက်ခြင်း မလုပ်နိုင်ပါ။',
      'ဆိုင်၏ Master Ledger၊ အသုံးစရိတ်နှင့် အခြားဝန်ထမ်းများ၏ လစာကို မမြင်နိုင်ပါ။',
    ],
  },
};

export default function UserGuidePage() {
  const { userProfile } = useAuth();
  const initialRole = ROLE_GUIDES[userProfile?.role] ? userProfile.role : 'owner';
  const [selectedRole, setSelectedRole] = useState(initialRole);
  const guide = ROLE_GUIDES[selectedRole];

  return (
    <div className="space-y-4 pb-20 lg:pb-4">
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-bold text-navy-900 text-lg flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-navy-700" />
            App အသုံးပြုနည်း လမ်းညွှန် (Built-in User Guide)
          </h2>
          <p className="text-xs text-slate-500">ရာထူးအလိုက် အသုံးပြုနည်းနှင့် လုပ်ပိုင်ခွင့်များကို ကြည့်ရှုနိုင်ပါသည်</p>
        </div>

        <div className="flex gap-1.5">
          {[
            { id: 'owner', label: 'ဆိုင်ပိုင်ရှင်' },
            { id: 'operator', label: 'Operator' },
            { id: 'cashier', label: 'အရောင်းဝန်ထမ်း' },
          ].map((r) => (
            <button
              key={r.id}
              onClick={() => setSelectedRole(r.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold ${
                selectedRole === r.id ? 'bg-navy-900 text-white' : 'bg-slate-100 text-slate-700'
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-5">
        <h3 className="text-base font-bold text-navy-900 border-b pb-2">{guide.title}</h3>

        <div className="space-y-2">
          <h4 className="text-xs font-bold uppercase text-navy-700">အဆင့်ဆင့် အသုံးပြုနည်း</h4>
          <ol className="list-decimal pl-5 space-y-2 text-sm text-slate-700">
            {guide.steps.map((s, i) => <li key={i}>{s}</li>)}
          </ol>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 space-y-2">
            <h4 className="text-xs font-bold text-emerald-800 flex items-center gap-1.5">
              <CheckCircle className="w-4 h-4" /> ပြုလုပ်နိုင်သော လုပ်ပိုင်ခွင့်များ
            </h4>
            <ul className="space-y-1.5 text-xs text-emerald-900 list-disc pl-4">
              {guide.canDo.map((c, i) => <li key={i}>{c}</li>)}
            </ul>
          </div>

          <div className="bg-red-50 border border-red-200 rounded-xl p-4 space-y-2">
            <h4 className="text-xs font-bold text-red-800 flex items-center gap-1.5">
              <Ban className="w-4 h-4" /> ကန့်သတ်ထားသော အရာများ
            </h4>
            <ul className="space-y-1.5 text-xs text-red-900 list-disc pl-4">
              {guide.cannotDo.map((c, i) => <li key={i}>{c}</li>)}
            </ul>
          </div>
        </div>

        <div className="bg-sand-50 border border-sand-200 rounded-xl p-4 space-y-1.5">
          <h4 className="text-xs font-bold text-navy-900 flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-amber-600" /> အထူးအားသာချက်များ
          </h4>
          <p className="text-xs text-slate-700 leading-relaxed">
            • <strong>Offline POS:</strong> အင်တာနက်ပြတ်တောက်နေချိန်တွင်လည်း အရောင်းဆက်ဖွင့်နိုင်ပြီး လိုင်းပြန်ရသည်နှင့် Cloud သို့ အလိုအလျောက် Sync လုပ်ပေးပါသည်။<br />
            • <strong>58mm / 80mm Thermal Printer:</strong> မြန်မာစာ မပျက်စေရန် ပုံရိပ် (Bitmap) ဖြင့် ထုတ်ပေးသဖြင့် Android RawBT၊ Bluetooth နှင့် Wi-Fi Printer များတွင် ကြည်လင်စွာ ထွက်ပါသည်။<br />
            • <strong>iPhone PWA:</strong> iPhone Safari တွင် Share (↑) → Add to Home Screen နှိပ်၍ App ကဲ့သို့ အသုံးပြုနိုင်ပါသည်။
          </p>
        </div>
      </div>
    </div>
  );
}
