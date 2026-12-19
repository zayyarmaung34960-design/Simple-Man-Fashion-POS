export const FOUNDER_EMAIL = 'zayyarmaung34960@gmail.com';
export const INTERNAL_EMAIL_DOMAIN = 'simplefashion.app';
export const APP_VERSION = '2.0.0';

export const SUPPORT_CONTACT = {
  name: 'Simple Man Fashion POS Support',
  phone: '09-453735198',
  viber: '09-453735198',
};

export const ROLES = {
  FOUNDER: 'founder',
  OWNER: 'owner',
  OPERATOR: 'operator',
  CASHIER: 'cashier',
};

export const ROLE_LABELS = {
  founder: 'Founder (စနစ်ပိုင်ရှင်)',
  owner: 'Shop Owner (ဆိုင်ပိုင်ရှင်)',
  operator: 'Manager / Operator (မန်နေဂျာ)',
  cashier: 'Sales / Cashier (အရောင်းဝန်ထမ်း)',
};

export const DEFAULT_MANAGER_PERMISSIONS = {
  canAddEditStock: true,
  canDeleteStock: false,
  canViewCostPrice: true,
  canApproveLeaves: true,
  canVerifyAttendance: true,
  canSubmitDailyReport: true,
  canManageHolidays: true,
  canRecordExpenses: true,
  canViewLedger: true,
  canViewLeaderboard: true,
};

export const MANAGER_PERMISSION_LABELS = {
  canAddEditStock: 'ပစ္စည်းအသစ်ထည့် / စတော့ပြင်ခွင့် (PIN ဖြင့်)',
  canDeleteStock: 'ပစ္စည်းဖျက်ခွင့် (Soft Delete)',
  canViewCostPrice: 'ပစ္စည်းအရင်းဈေး (Cost Price) ကြည့်ခွင့်',
  canApproveLeaves: 'ဝန်ထမ်းခွင့် ခွင့်ပြု/ငြင်းပယ်ခွင့်',
  canVerifyAttendance: 'ဝန်ထမ်းတက်/ဆင်း စိစစ်ပြီး ပိုင်ရှင်ထံတင်ပြခွင့်',
  canSubmitDailyReport: 'တစ်နေ့တာ အရောင်းစာရင်းချုပ် တင်ပြခွင့်',
  canManageHolidays: 'ဆိုင်ပိတ်ရက် / ရုံးဖွင့်ရက် သတ်မှတ်ခွင့်',
  canRecordExpenses: 'အထွေထွေ အသုံးစရိတ် သွင်းခွင့်',
  canViewLedger: 'Master Ledger & အမြတ်စာရင်း ကြည့်ခွင့်',
  canViewLeaderboard: 'အရောင်းအကောင်းဆုံး ဝန်ထမ်းစာရင်း ကြည့်ခွင့်',
};

export const WEEKDAYS = [
  { id: 0, label: 'တနင်္ဂနွေ (Sun)' },
  { id: 1, label: 'တနင်္လာ (Mon)' },
  { id: 2, label: 'အင်္ဂါ (Tue)' },
  { id: 3, label: 'ဗုဒ္ဓဟူး (Wed)' },
  { id: 4, label: 'ကြာသပတေး (Thu)' },
  { id: 5, label: 'သောကြာ (Fri)' },
  { id: 6, label: 'စနေ (Sat)' },
];

export const FASHION_CATEGORIES = [
  'Shirts',
  'T-Shirts',
  'Polo',
  'Jackets / Blazers',
  'Trousers / Chinos',
  'Jeans',
  'Shorts',
  'Shoes',
  'Belts / Watches / Accessories',
];

export const BRAND_PRESETS = [
  'Zara',
  'Uniqlo',
  'H&M',
  'Ralph Lauren',
  'Nike',
  'Adidas',
  'Lacoste',
  'Tommy Hilfiger',
  'Thai Import',
  'China Import',
  'Local Brand',
];

export const FIT_STYLES = [
  'Regular Fit',
  'Slim Fit',
  'Oversized',
  'Smart Casual',
  'Old Money',
  'Formal',
  'Streetwear',
];

export const SIZE_PRESETS = {
  tops: ['S', 'M', 'L', 'XL', 'XXL', '3XL'],
  bottoms: ['28', '29', '30', '31', '32', '33', '34', '36', '38', '40', '42'],
  shoes: ['39', '40', '41', '42', '43', '44', '45'],
  free: ['Free Size'],
};

export const COLOR_PRESETS = [
  'Navy Blue',
  'Black',
  'White',
  'Beige',
  'Khaki',
  'Taupe',
  'Olive',
  'Charcoal',
  'Grey',
  'Brown',
  'Burgundy',
  'Light Blue',
];

export const PAYMENT_METHODS = [
  { id: 'cash', label: 'ငွေသား (Cash)' },
  { id: 'kpay', label: 'KBZPay (KPay)' },
  { id: 'wave', label: 'WavePay' },
  { id: 'bank', label: 'Bank Transfer' },
];

export const EXPENSE_CATEGORIES = [
  { id: 'rent', label: 'ဆိုင်ခန်းလခ (Rent)' },
  { id: 'electricity', label: 'မီးဖိုး / ရေဖိုး (Utilities)' },
  { id: 'ads', label: 'ကြော်ငြာခ / Boost (Marketing)' },
  { id: 'delivery', label: 'ပို့ဆောင်ခ (Delivery)' },
  { id: 'packaging', label: 'အိတ် / ဘူး / Tag (Packaging)' },
  { id: 'other', label: 'အထွေထွေ (Other)' },
];

export const VIP_LEVELS = [
  { id: 'Regular', label: 'Regular', minSpent: 0 },
  { id: 'Silver', label: 'Silver', minSpent: 300000 },
  { id: 'Gold', label: 'Gold', minSpent: 1000000 },
  { id: 'VIP', label: 'VIP', minSpent: 2500000 },
];
