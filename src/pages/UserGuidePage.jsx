import React, { useState } from 'react';
import { BookOpen, CheckCircle, Ban, Printer, ScanBarcode, Phone } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext.jsx';
import { SUPPORT_CONTACT } from '../config/constants.js';

const ROLE_GUIDES = {
  owner: {
    title: 'Shop Owner (ဆိုင်ပိုင်ရှင်) အသုံးပြုနည်း',
    steps: [
      'Login ဝင်ရန်: Shop Code + Owner ID/Password သို့မဟုတ် ချိတ်ဆက်ထားသော Google Account ဖြင့် ဝင်ပါ။',
      'ဆိုင်ဆက်တင်နှင့် မန်နေဂျာလုပ်ပိုင်ခွင့်: Settings တွင် ဆိုင်အမည်၊ ဖုန်း၊ Security PIN (မူလ 1234)၊ ဆိုင်ပိတ်ရက်များ၊ တက်/ဆင်းစနစ် (Daily/Manual)၊ နေ့စဉ်စာရင်းတင်ချိန် နှင့် မန်နေဂျာ လုပ်ပိုင်ခွင့်များကို စိတ်ကြိုက် ဖွင့်/ပိတ် သတ်မှတ်ပါ။',
      'စတော့နှင့် Barcode ထုတ်ရန်: Inventory တွင် အဝတ်အထည် Size/Color ထည့်ပြီး Barcode မပါသော ပစ္စည်းများအတွက် "Print" နှိပ်၍ Barcode Sticker ထုတ်ကပ်ပါ။',
      'ဝန်ထမ်းခန့်ရန် & Dual Login: HR → ဝန်ထမ်းများ တွင် ID/Password အပြင် Gmail ပါထည့်ပေးထားပါက ဝန်ထမ်းများသည် ID/Password နှင့် Google ၂ မျိုးလုံး ဝင်နိုင်ပါသည်။',
      'လစာရှင်း & Best Seller Bonus: HR → လစာ တွင် ဝန်ထမ်း၏ KPay/Wave/Bank နံပါတ်ကို Copy ကူး၍ လစာရှင်းပြီး Auto Notification ပို့နိုင်သလို အရောင်းအကောင်းဆုံးဝန်ထမ်းကို Bonus ချီးမြှင့်နိုင်သည်။',
      'Master Ledger: နေ့စဉ်/လစဉ် အရောင်း၊ အရင်း၊ အသုံးစရိတ်၊ လစာနှင့် အသားတင်အမြတ်ကို Excel/PDF ထုတ်ကြည့်ပါ။',
    ],
    canDo: [
      'ဆိုင်တစ်ခုလုံး၏ စတော့၊ ဈေးနှုန်း၊ ဝန်ထမ်းအကောင့်၊ လစာနှုန်းထားနှင့် မန်နေဂျာလုပ်ပိုင်ခွင့်များ စီမံခွင့်',
      'KPay/Wave/Bank/Cash ဖြင့် လစာရှင်းခြင်း၊ Bonus ပေးခြင်းနှင့် Excel / PDF / JSON Backup ထုတ်ယူခွင့်',
      'Audit Logs ကြည့်ရှုခြင်းနှင့် ဖျက်ထားသောပစ္စည်းများ ပြန်ယူခွင့်',
    ],
    cannotDo: [
      'Audit Logs မှတ်တမ်းများကို ဖျက်ပစ်ခြင်း/ပြင်ဆင်ခြင်း မပြုလုပ်နိုင်ပါ။',
    ],
  },
  operator: {
    title: 'Manager / Operator (မန်နေဂျာ) အသုံးပြုနည်း',
    steps: [
      'Login ဝင်ရန်: Shop Code + ID/Password သို့မဟုတ် ချိတ်ဆက်ထားသော Google Account ဖြင့် ဝင်ရောက်ပါ။',
      'တက်/ဆင်း စိစစ်တင်ပြရန်: HR → တက်/ဆင်း တွင် ဝန်ထမ်းများ၏ အဝင်အထွက်ကို စိစစ်ပြီး "ပိုင်ရှင်ထံ တင်ပြမည်" နှိပ်၍ တင်ပြနိုင်သည်။',
      'နေ့စဉ်အရောင်းချုပ် တင်ပြရန်: Master Ledger စာမျက်နှာအပေါ်ဆုံးမှ "တစ်နေ့တာ အရောင်းစာရင်းချုပ်" ကို ပိုင်ရှင်သတ်မှတ်ချိန်အတိုင်း တင်ပြပါ။',
      'စတော့၊ ခွင့်နှင့် ပိတ်ရက်: ပိုင်ရှင်ခွင့်ပြုထားသော လုပ်ပိုင်ခွင့်များအတိုင်း စတော့ထည့်/ပြင်ခြင်း၊ ခွင့်ခွင့်ပြုခြင်းနှင့် ဆိုင်ပိတ်ရက်သတ်မှတ်ခြင်း လုပ်ဆောင်နိုင်သည်။',
    ],
    canDo: [
      'POS အရောင်းဖွင့်ခြင်း၊ Hold Bill ဘောင်ချာခဏသိမ်းခြင်း၊ Size Exchange နှင့် VIP CRM',
      'ပိုင်ရှင်ခွင့်ပြုထားသော စတော့စီမံခွင့်၊ ခွင့်ခွင့်ပြုခွင့်၊ တက်/ဆင်း စိစစ်တင်ပြခွင့်နှင့် နေ့စဉ်အရောင်းချုပ်တင်ပြခွင့်',
    ],
    cannotDo: [
      'ပိုင်ရှင် ပိတ်ထားသော လုပ်ပိုင်ခွင့်များ၊ ဝန်ထမ်းအကောင့်ဖန်တီးခြင်းနှင့် လစာရှင်းတမ်းထုတ်ခြင်း မလုပ်နိုင်ပါ။',
    ],
  },
  cashier: {
    title: 'Sales / Cashier (အရောင်းဝန်ထမ်း) အသုံးပြုနည်း',
    steps: [
      'ကိုယ်ပိုင် KPay/Bank ဖြည့်ထားရန်: HR → ကိုယ်ပိုင် KPay/Bank တွင် မိမိလစာလက်ခံမည့် KPay/Wave/Bank အကောင့်များ ဖြည့်ထားပါ။',
      'အလုပ်တက်/ဆင်း: ဆိုင်ရောက်သည်နှင့် HR → တက်/ဆင်း တွင် Check-In နှိပ်ပါ။',
      'POS အရောင်း & Scanner: အပြင် USB/Bluetooth Scanner ဖြင့် တိုက်ရိုက်ပစ်ဖတ်၍ဖြစ်စေ၊ Camera Scan နှိပ်၍ဖြစ်စေ အရောင်းထည့်ပါ။ ဖောက်သည် အင်္ကျီစမ်းနေပါက "ခဏသိမ်း" နှိပ်ထားနိုင်သည်။',
      'ဘောင်ချာထုတ်ရန်: 58mm/80mm Thermal Printer (RawBT), BLE, Wi-Fi သို့မဟုတ် Viber Digital Slip ဖြင့် ထုတ်ပေးပါ။',
    ],
    canDo: [
      'POS အရောင်းဖွင့်ခြင်း (Offline ဖြစ်နေလျှင်လည်း ဆက်ရောင်းနိုင်သည်)၊ Size လဲလှယ်ခြင်းနှင့် VIP မှတ်တမ်းတင်ခြင်း',
      'ကိုယ်ပိုင် တက်/ဆင်း၊ ခွင့်တိုင်ခြင်း၊ ကိုယ်ပိုင် KPay/Bank ဖြည့်ခြင်းနှင့် လစာ Notification လက်ခံခြင်း',
    ],
    cannotDo: [
      'ပစ္စည်းအရင်းဈေး ကြည့်ခြင်း၊ စတော့ပြင်/ဖျက်ခြင်းနှင့် ဆိုင်၏ Master Ledger ကြည့်ခြင်း မလုပ်နိုင်ပါ။',
    ],
  },
};

export default function UserGuidePage() {
  const { userProfile, globalConfig } = useAuth();
  const initialRole = ROLE_GUIDES[userProfile?.role] ? userProfile.role : 'owner';
  const [selectedRole, setSelectedRole] = useState(initialRole);
  const guide = ROLE_GUIDES[selectedRole];

  return (
    <div className="space-y-4 pb-20 lg:pb-4">
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-bold text-navy-900 text-lg flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-navy-700" />
            App အသုံးပြုနည်း လမ်းညွှန် (User Guide)
          </h2>
          <p className="text-xs text-slate-500">ရာထူးအလိုက် အသုံးပြုနည်း၊ Printer နှင့် Scanner ချိတ်ဆက်နည်းများ</p>
        </div>

        <div className="flex gap-1.5">
          {[
            { id: 'owner', label: 'ဆိုင်ပိုင်ရှင်' },
            { id: 'operator', label: 'မန်နေဂျာ' },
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

        <ol className="list-decimal pl-5 space-y-2 text-sm text-slate-700">
          {guide.steps.map((s, i) => <li key={i}>{s}</li>)}
        </ol>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 space-y-2">
            <h4 className="text-xs font-bold text-emerald-800 flex items-center gap-1.5"><CheckCircle className="w-4 h-4" /> ပြုလုပ်နိုင်သော လုပ်ပိုင်ခွင့်များ</h4>
            <ul className="space-y-1.5 text-xs text-emerald-900 list-disc pl-4">
              {guide.canDo.map((c, i) => <li key={i}>{c}</li>)}
            </ul>
          </div>
          <div className="bg-red-50 border border-red-200 rounded-xl p-4 space-y-2">
            <h4 className="text-xs font-bold text-red-800 flex items-center gap-1.5"><Ban className="w-4 h-4" /> ကန့်သတ်ထားသော အရာများ</h4>
            <ul className="space-y-1.5 text-xs text-red-900 list-disc pl-4">
              {guide.cannotDo.map((c, i) => <li key={i}>{c}</li>)}
            </ul>
          </div>
        </div>

        {/* Universal Printer & Barcode Scanner Setup Guide */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-navy-50 border border-navy-200 rounded-xl p-4 space-y-2 text-xs text-navy-900">
            <h4 className="font-bold flex items-center gap-1.5"><Printer className="w-4 h-4" /> Printer ချိတ်ဆက်နည်း (မြန်မာ & နိုင်ငံတကာ)</h4>
            <p>• <strong>Xprinter / Sunmi / Rongta / Hoin / Epson / Star:</strong> Android ဖုန်း/Tablet တွင် Play Store မှ <strong>RawBT</strong> App ထည့်ပြီး Bluetooth/USB/Wi-Fi Printer ချိတ်ထားပါ။ ထို့နောက် App ထဲမှ <strong>58mm / 80mm (RawBT)</strong> နှိပ်ရုံဖြင့် မြန်မာစာ ကြည်လင်စွာ ထွက်ပါသည်။</p>
            <p>• <strong>Wi-Fi / AirPrint / iPhone:</strong> <strong>Wi-Fi / AirPrint</strong> ခလုတ်ကို သုံးပါ။</p>
            <p>• <strong>Viber / Messenger:</strong> <strong>Digital Slip</strong> နှိပ်၍ ပုံအဖြစ် တိုက်ရိုက်ပို့နိုင်သည်။</p>
          </div>

          <div className="bg-sand-50 border border-sand-200 rounded-xl p-4 space-y-2 text-xs text-navy-900">
            <h4 className="font-bold flex items-center gap-1.5"><ScanBarcode className="w-4 h-4" /> Barcode Scanner ချိတ်ဆက်နည်း</h4>
            <p>• <strong>USB / Bluetooth / 2.4G Scanner:</strong> Honeywell, Zebra, Netum, Syble, Sunlux စသည့် မည်သည့် Scanner မဆို Bluetooth Pair (သို့) USB OTG တပ်လိုက်ရုံဖြင့် POS စာမျက်နှာတွင် တိုက်ရိုက်ပစ်ဖတ်နိုင်သည်။</p>
            <p>• <strong>ဖုန်း Camera Scanner:</strong> POS မှ <strong>Camera Scan</strong> ခလုတ်နှိပ်၍ မီးဖွင့် (Flash) ပြီး ဖတ်နိုင်သည်။</p>
            <p>• <strong>Barcode မပါသော Stock:</strong> Inventory ထဲမှ <strong>Print</strong> နှိပ်၍ Sticker ထုတ်ကပ်ပါ။</p>
          </div>
        </div>

        <div className="bg-navy-950 text-white rounded-xl p-4 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <Phone className="w-4 h-4 text-sand-300" />
            <span>သက်တမ်းတိုးရန် / နည်းပညာအကူအညီ (Ph / Viber): <strong className="text-sand-300">{globalConfig.founderPhone || SUPPORT_CONTACT.phone}</strong></span>
          </div>
          <span className="text-slate-300">Simple Man Fashion POS v2.0</span>
        </div>
      </div>
    </div>
  );
}
