// Realistic SAMPLE data, seeded once at the user's explicit request so every
// screen has content to explore. Everything here is editable/deletable in the
// app, and Settings can clear it all. Dates are generated relative to the
// seed day so "expiring soon" is always meaningful. No real card numbers:
// last-4 digits only, exactly like the Add Card form.

export interface SeedRecord {
  id: string;
  kind: string;
  data: Record<string, unknown>;
}

function iso(daysFromNow: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysFromNow);
  return d.toISOString().slice(0, 10);
}

export function buildSeed(): { records: SeedRecord[]; settings: Record<string, unknown> } {
  const records: SeedRecord[] = [
    // ---- Profiles -------------------------------------------------------
    { id: "profile-krish", kind: "profile", data: { name: "Krish", color: "#4338ca" } },
    { id: "profile-family", kind: "profile", data: { name: "Family", color: "#059669" } },

    // ---- Cards ----------------------------------------------------------
    {
      id: "card-hdfc-regalia", kind: "card",
      data: {
        bank: "HDFC Bank", name: "Regalia Gold", network: "Visa", last4: "4821",
        expiry: "08/28", type: "Credit", gradient: ["#1e1b4b", "#6d28d9"],
        points: 18450, annualFee: 2500, feeWaiverTarget: 400000, feeWaiverSpent: 286400,
        billingDay: 12, dueDay: 2, creditLimit: 450000, creditUsed: 96400,
        benefits: [
          { label: "Domestic lounge visits", total: 12, used: 5 },
          { label: "International lounge visits", total: 6, used: 2 },
          { label: "Golf games", total: 6, used: 1 },
        ],
        archived: false, profileId: "profile-krish", shared: false,
      },
    },
    {
      id: "card-sbi-cashback", kind: "card",
      data: {
        bank: "SBI Card", name: "Cashback Card", network: "Visa", last4: "9034",
        expiry: "03/27", type: "Credit", gradient: ["#0f766e", "#134e4a"],
        points: 6230, annualFee: 999, feeWaiverTarget: 200000, feeWaiverSpent: 142800,
        billingDay: 20, dueDay: 10, creditLimit: 220000, creditUsed: 41750,
        benefits: [{ label: "Fuel surcharge waiver", total: 12, used: 8 }],
        archived: false, profileId: "profile-krish", shared: true,
      },
    },
    {
      id: "card-icici-amazon", kind: "card",
      data: {
        bank: "ICICI Bank", name: "Amazon Pay", network: "Visa", last4: "7712",
        expiry: "11/29", type: "Credit", gradient: ["#7c2d12", "#ea580c"],
        points: 3980, annualFee: 0, feeWaiverTarget: 0, feeWaiverSpent: 0,
        billingDay: 5, dueDay: 25, creditLimit: 300000, creditUsed: 58900,
        benefits: [{ label: "Amazon Prime (renewal)", total: 1, used: 1 }],
        archived: false, profileId: "profile-krish", shared: true,
      },
    },
    {
      id: "card-axis-debit", kind: "card",
      data: {
        bank: "Axis Bank", name: "Priority Debit", network: "RuPay", last4: "2256",
        expiry: "06/27", type: "Debit", gradient: ["#831843", "#be185d"],
        points: 1240, annualFee: 500, feeWaiverTarget: 0, feeWaiverSpent: 0,
        billingDay: 0, dueDay: 0, creditLimit: 0, creditUsed: 0,
        benefits: [
          { label: "Airport lounge visits", total: 8, used: 3 },
          { label: "Movie ticket offers", total: 12, used: 4 },
        ],
        archived: false, profileId: "profile-krish", shared: false,
      },
    },

    // ---- Offers ---------------------------------------------------------
    { id: "offer-swiggy", kind: "offer", data: { merchant: "Swiggy", category: "Food", title: "40% off up to ₹120 on orders above ₹299", discountType: "percent", discountValue: 40, code: "HDFC40", minSpend: 299, maxBenefit: 120, startDate: iso(-12), expiry: iso(2), cardIds: ["card-hdfc-regalia"], bank: "HDFC Bank", source: "Auto-fetched", favorite: true, status: "active", notes: "Weekend orders only", tags: ["weekend"], profileId: "profile-krish" } },
    { id: "offer-bookmyshow", kind: "offer", data: { merchant: "BookMyShow", category: "Entertainment", title: "Buy 1 Get 1 free on movie tickets", discountType: "flat", discountValue: 300, code: "AXISBOGO", minSpend: 400, maxBenefit: 300, startDate: iso(-20), expiry: iso(5), cardIds: ["card-axis-debit"], bank: "Axis Bank", source: "Auto-fetched", favorite: false, status: "active", notes: "", tags: ["movies"], profileId: "profile-krish" } },
    { id: "offer-amazon", kind: "offer", data: { merchant: "Amazon", category: "Shopping", title: "5% cashback on all Amazon.in spends", discountType: "cashback", discountValue: 5, code: "", minSpend: 0, maxBenefit: 0, startDate: iso(-60), expiry: iso(45), cardIds: ["card-icici-amazon"], bank: "ICICI Bank", source: "Auto-fetched", favorite: true, status: "active", notes: "Credited as Amazon Pay balance", tags: ["always-on"], profileId: "profile-krish" } },
    { id: "offer-zomato", kind: "offer", data: { merchant: "Zomato", category: "Food", title: "₹150 off above ₹499 with SBI Cashback", discountType: "flat", discountValue: 150, code: "SBIZOM150", minSpend: 499, maxBenefit: 150, startDate: iso(-6), expiry: iso(9), cardIds: ["card-sbi-cashback"], bank: "SBI Card", source: "Manual", favorite: false, status: "active", notes: "", tags: [], profileId: "profile-krish" } },
    { id: "offer-mmt", kind: "offer", data: { merchant: "MakeMyTrip", category: "Travel", title: "12% off domestic flights up to ₹1,500", discountType: "percent", discountValue: 12, code: "REGALIAFLY", minSpend: 5000, maxBenefit: 1500, startDate: iso(-3), expiry: iso(18), cardIds: ["card-hdfc-regalia"], bank: "HDFC Bank", source: "Auto-fetched", favorite: false, status: "active", notes: "Blackout dates apply", tags: ["flights"], profileId: "profile-krish" } },
    { id: "offer-bigbasket", kind: "offer", data: { merchant: "BigBasket", category: "Groceries", title: "10% off groceries up to ₹250", discountType: "percent", discountValue: 10, code: "BBAXIS10", minSpend: 1200, maxBenefit: 250, startDate: iso(-9), expiry: iso(6), cardIds: ["card-axis-debit", "card-sbi-cashback"], bank: "Axis Bank", source: "Manual", favorite: false, status: "active", notes: "", tags: ["monthly"], profileId: "profile-family" } },
    { id: "offer-croma", kind: "offer", data: { merchant: "Croma", category: "Electronics", title: "₹2,000 instant discount on laptops above ₹50,000", discountType: "flat", discountValue: 2000, code: "", minSpend: 50000, maxBenefit: 2000, startDate: iso(-15), expiry: iso(24), cardIds: ["card-hdfc-regalia", "card-icici-amazon"], bank: "HDFC Bank", source: "Auto-fetched", favorite: false, status: "active", notes: "EMI transactions only", tags: ["emi"], profileId: "profile-krish" } },
    { id: "offer-uber", kind: "offer", data: { merchant: "Uber", category: "Travel", title: "20% off 5 rides up to ₹75 each", discountType: "percent", discountValue: 20, code: "UBERSBI20", minSpend: 149, maxBenefit: 75, startDate: iso(-4), expiry: iso(13), cardIds: ["card-sbi-cashback"], bank: "SBI Card", source: "Manual", favorite: false, status: "active", notes: "", tags: [], profileId: "profile-krish" } },
    { id: "offer-ajio", kind: "offer", data: { merchant: "AJIO", category: "Shopping", title: "Extra 15% off fashion sale", discountType: "percent", discountValue: 15, code: "AJIOHDFC15", minSpend: 1999, maxBenefit: 500, startDate: iso(-30), expiry: iso(-3), cardIds: ["card-hdfc-regalia"], bank: "HDFC Bank", source: "Auto-fetched", favorite: false, status: "expired", notes: "", tags: [], profileId: "profile-krish" } },
    { id: "offer-netflix", kind: "offer", data: { merchant: "Netflix", category: "Entertainment", title: "₹200 cashback on annual plan", discountType: "cashback", discountValue: 200, code: "", minSpend: 1499, maxBenefit: 200, startDate: iso(-40), expiry: iso(30), cardIds: ["card-icici-amazon"], bank: "ICICI Bank", source: "Manual", favorite: false, status: "used", notes: "Used for annual renewal", tags: [], profileId: "profile-krish" } },

    // ---- Gift cards & coupons ------------------------------------------
    { id: "wallet-amazon-gc", kind: "wallet", data: { kind2: "gift", brand: "Amazon", category: "Shopping", balance: 1250, initialBalance: 2000, code: "AMZN-8K2P-94QX", pin: "4821", expiry: iso(140), status: "partial", notes: "Birthday gift", profileId: "profile-krish", shared: true } },
    { id: "wallet-starbucks", kind: "wallet", data: { kind2: "gift", brand: "Starbucks", category: "Food", balance: 430, initialBalance: 1000, code: "SBX-5519-2207", pin: "9134", expiry: iso(4), status: "partial", notes: "", profileId: "profile-krish", shared: false } },
    { id: "wallet-ikea", kind: "wallet", data: { kind2: "gift", brand: "IKEA", category: "Home", balance: 3000, initialBalance: 3000, code: "IKEA-7712-0098", pin: "2266", expiry: iso(210), status: "active", notes: "For the new desk", profileId: "profile-family", shared: true } },
    { id: "wallet-bms-coupon", kind: "wallet", data: { kind2: "coupon", brand: "BookMyShow", category: "Entertainment", balance: 250, initialBalance: 250, code: "BMS250FREE", pin: "", expiry: iso(3), status: "active", notes: "₹250 off any movie", profileId: "profile-krish", shared: false } },
    { id: "wallet-myntra", kind: "wallet", data: { kind2: "coupon", brand: "Myntra", category: "Shopping", balance: 0, initialBalance: 400, code: "MYNTRA400", pin: "", expiry: iso(-10), status: "used", notes: "", profileId: "profile-krish", shared: false } },
    { id: "wallet-dominos", kind: "wallet", data: { kind2: "coupon", brand: "Domino's", category: "Food", balance: 199, initialBalance: 199, code: "DOMFREEPIZZA", pin: "", expiry: iso(-2), status: "expired", notes: "Forgot to use it", profileId: "profile-krish", shared: false } },

    // ---- Savings log (drives analytics) ---------------------------------
    ...([
      [-170, 320, "Amazon", "Shopping", "card-icici-amazon"],
      [-155, 120, "Swiggy", "Food", "card-hdfc-regalia"],
      [-140, 450, "MakeMyTrip", "Travel", "card-hdfc-regalia"],
      [-128, 210, "BigBasket", "Groceries", "card-axis-debit"],
      [-112, 180, "Zomato", "Food", "card-sbi-cashback"],
      [-98, 600, "Croma", "Electronics", "card-hdfc-regalia"],
      [-84, 95, "Uber", "Travel", "card-sbi-cashback"],
      [-70, 275, "Amazon", "Shopping", "card-icici-amazon"],
      [-56, 300, "BookMyShow", "Entertainment", "card-axis-debit"],
      [-42, 150, "Swiggy", "Food", "card-hdfc-regalia"],
      [-28, 520, "MakeMyTrip", "Travel", "card-hdfc-regalia"],
      [-16, 240, "BigBasket", "Groceries", "card-sbi-cashback"],
      [-9, 200, "Netflix", "Entertainment", "card-icici-amazon"],
      [-3, 135, "Zomato", "Food", "card-sbi-cashback"],
    ] as const).map(([days, amount, merchant, category, cardId], i) => ({
      id: `saving-${i + 1}`, kind: "saving",
      data: { amount, merchant, category, cardId, offerId: "", date: iso(days), note: "" },
    })),

    // ---- Notifications ---------------------------------------------------
    { id: "notif-1", kind: "notification", data: { title: "Swiggy offer expires in 2 days", body: "40% off up to ₹120 with HDFC40 — use it before it is gone.", date: iso(0), read: false, type: "offer-expiry" } },
    { id: "notif-2", kind: "notification", data: { title: "Starbucks balance expiring", body: "₹430 left on your Starbucks gift card, expires in 4 days.", date: iso(0), read: false, type: "gift-expiry" } },
    { id: "notif-3", kind: "notification", data: { title: "HDFC Regalia bill due soon", body: "Payment due on the 2nd. ₹96,400 of ₹4,50,000 limit used.", date: iso(-1), read: false, type: "bill-due" } },
    { id: "notif-4", kind: "notification", data: { title: "New offer fetched", body: "MakeMyTrip: 12% off domestic flights with Regalia Gold.", date: iso(-2), read: true, type: "new-offer" } },
    { id: "notif-5", kind: "notification", data: { title: "Weekly digest", body: "You saved ₹335 this week across 2 offers.", date: iso(-4), read: true, type: "digest" } },

    // ---- Wishlist & connected banks --------------------------------------
    { id: "wish-1", kind: "wishlist", data: { brand: "Decathlon", note: "For cycling gear" } },
    { id: "wish-2", kind: "wishlist", data: { brand: "Nykaa", note: "Gift for Mom" } },
    { id: "wish-3", kind: "wishlist", data: { brand: "IRCTC", note: "Train trips" } },
    { id: "bank-hdfc", kind: "bank", data: { bank: "HDFC Bank", enabled: true, lastSync: iso(0) } },
    { id: "bank-sbi", kind: "bank", data: { bank: "SBI Card", enabled: true, lastSync: iso(-1) } },
    { id: "bank-icici", kind: "bank", data: { bank: "ICICI Bank", enabled: true, lastSync: iso(0) } },
    { id: "bank-axis", kind: "bank", data: { bank: "Axis Bank", enabled: false, lastSync: iso(-14) } },
  ];

  const settings: Record<string, unknown> = {
    sampleData: true,
    onboarded: false,
    loggedIn: false,
    user: { name: "Krish", email: "krish@example.com", phone: "+91 98765 43210" },
    theme: "system",
    language: "en",
    currency: "INR",
    hideBalances: false,
    hideCodes: true,
    screenshotWarning: true,
    appLock: { enabled: false, pinHash: "", autoLockMins: 5 },
    reminders: {
      email: true, sms: false, push: true, phone: "+91 98765 43210", phoneVerified: false,
      daysBefore: 3, time: "09:00", quietStart: "22:00", quietEnd: "07:00",
      types: { offerExpiry: true, couponExpiry: true, giftExpiry: true, cardExpiry: true, billDue: true, unusedBalance: true, weeklyDigest: false },
    },
    activeProfileId: "profile-krish",
    sharedWallet: true,
    lastBankRefresh: new Date().toISOString(),
    recentSearches: ["Swiggy", "Amazon"],
  };

  return { records, settings };
}
