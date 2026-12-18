// DEMO wallet — loaded only when the user explicitly taps "Load demo wallet"
// on first run. It contains sample cards and one sample gift card so the UI
// can be explored; it deliberately contains NO offers, because offers in this
// app are real, verified catalogue entries (src/data/catalogue.ts), never
// invented sample promotions. The demo is labelled in-app and can be deleted
// in one tap (Profile → Your data → Delete all data).

export interface SeedRecord {
  id: string;
  kind: string;
  data: Record<string, unknown>;
}

function iso(daysFromNow: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysFromNow);
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

export function buildSeed(): { records: SeedRecord[]; settings: Record<string, unknown> } {
  const records: SeedRecord[] = [
    { id: "profile-demo", kind: "profile", data: { name: "Demo", color: "#4338ca" } },
    {
      id: "card-demo-hdfc", kind: "card",
      data: {
        bank: "HDFC Bank", name: "Regalia Gold (demo)", network: "Visa", last4: "0000",
        expiry: "08/28", type: "Credit", gradient: ["#1e1b4b", "#6d28d9"],
        points: 0, annualFee: 2500, feeWaiverTarget: 0, feeWaiverSpent: 0,
        billingDay: 12, dueDay: 2, creditLimit: 0, creditUsed: 0,
        baseRewardPercent: 0, benefits: [],
        archived: false, profileId: "profile-demo", shared: false, demo: true,
      },
    },
    {
      id: "card-demo-rupay", kind: "card",
      data: {
        bank: "Axis Bank", name: "Priority Debit (demo)", network: "RuPay", last4: "0000",
        expiry: "06/27", type: "Debit", gradient: ["#831843", "#be185d"],
        points: 0, annualFee: 0, feeWaiverTarget: 0, feeWaiverSpent: 0,
        billingDay: 0, dueDay: 0, creditLimit: 0, creditUsed: 0,
        baseRewardPercent: 0, benefits: [],
        archived: false, profileId: "profile-demo", shared: false, demo: true,
      },
    },
    {
      id: "wallet-demo-gift", kind: "wallet",
      data: {
        kind2: "gift", brand: "Demo Gift Card", category: "Shopping",
        balance: 500, initialBalance: 500, code: "DEMO-0000", pin: "",
        expiry: iso(30), status: "active",
        notes: "Sample only — replace with your real gift card.",
        profileId: "profile-demo", shared: false, demo: true,
      },
    },
  ];

  const settings: Record<string, unknown> = {
    sampleData: true,
    onboarded: true,
    user: { name: "Demo", email: "", phone: "" },
    theme: "system",
    language: "en",
    currency: "INR",
    hideBalances: false,
    hideCodes: true,
    appLock: { enabled: false, pinHash: "", autoLockMins: 5 },
    reminders: {
      browserPush: false, daysBefore: 3, quietStart: "22:00", quietEnd: "07:00",
      types: { offerExpiry: true, couponExpiry: true, giftExpiry: true, cardExpiry: true, billDue: true },
    },
    activeProfileId: "profile-demo",
    sharedWallet: true,
    recentSearches: [],
    readReminderIds: [],
  };

  return { records, settings };
}
