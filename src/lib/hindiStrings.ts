// ============================================================================
// Platform Hindi/English strings (lib layer).
// ----------------------------------------------------------------------------
// Landing copy lives in src/components/landingStrings.ts and app-shell
// strings in App.tsx; this module holds the shared platform vocabulary
// (Finder honesty labels, notifications, expiry, verification) so new
// surfaces reuse one translation instead of inventing variants. Key
// parity between en/hi is asserted by scripts/platform-check.mjs.
// NOTE: not yet wired into every UI surface — Hindi detailed terms
// remain partial in the app and are labelled as such (baseline §8).
// ============================================================================

export type PlatformLang = "en" | "hi";

export const PLATFORM_STR = {
  en: {
    verifiedOffer: "Verified offer",
    unverifiedOffer: "Unverified — check the official page before paying",
    guaranteedSaving: "Guaranteed saving",
    conditionalSaving: "Conditional saving (terms apply)",
    estimatedSaving: "Estimated saving",
    payableToday: "Payable today",
    effectiveCost: "Final effective cost",
    bestCardFinder: "Best Card Finder",
    noEligibleSaving: "No eligible saving yet for this purchase",
    enterMerchantOrCategory: "Enter a merchant or category to count a matched offer",
    minimumSpend: "Minimum spend",
    maximumBenefit: "Maximum benefit",
    validTill: "Valid till",
    noEndDateStated: "No end date stated on source",
    lastVerified: "Last verified",
    officialSource: "Official source",
    termsApply: "Terms apply — re-check before paying",
    expiresToday: "Expires today",
    expiresTomorrow: "Expires tomorrow",
    expiringSoon: "Expiring soon",
    expiredHidden: "Expired offers are hidden automatically",
    inAppAlertsOnly: "In-app alerts only — no push, email or SMS delivery yet",
    weeklyDigest: "Weekly digest",
    watchlist: "Watchlist",
    quietHours: "Quiet hours",
    remindMeBefore: "Remind me before expiry",
    lastFourOnly: "Last 4 digits only — never a full card number, CVV or PIN",
    noBankLogin: "No bank login, no OTP",
    giftCardBalance: "Gift card balance (your own money — spending it is not a saving)",
    couponDiscount: "Coupon discount",
    cashbackLater: "Cashback (paid later, never instant)",
    rewardEstimate: "Reward value (estimated, your entered rate)",
    feesIncluded: "Fees included",
    hindiPartialNote: "Hindi is available for key screens; detailed terms may show in English",
  },
  hi: {
    verifiedOffer: "सत्यापित ऑफ़र",
    unverifiedOffer: "असत्यापित — भुगतान से पहले आधिकारिक पेज देखें",
    guaranteedSaving: "गारंटीड बचत",
    conditionalSaving: "शर्तों वाली बचत (नियम लागू)",
    estimatedSaving: "अनुमानित बचत",
    payableToday: "आज देय राशि",
    effectiveCost: "अंतिम प्रभावी लागत",
    bestCardFinder: "बेस्ट कार्ड फाइंडर",
    noEligibleSaving: "इस खरीद पर अभी कोई योग्य बचत नहीं",
    enterMerchantOrCategory: "मिला हुआ ऑफ़र गिनने के लिए मर्चेंट या श्रेणी डालें",
    minimumSpend: "न्यूनतम खर्च",
    maximumBenefit: "अधिकतम लाभ",
    validTill: "वैधता समाप्ति",
    noEndDateStated: "स्रोत पर समाप्ति तिथि नहीं दी गई",
    lastVerified: "अंतिम सत्यापन",
    officialSource: "आधिकारिक स्रोत",
    termsApply: "नियम लागू — भुगतान से पहले फिर से देखें",
    expiresToday: "आज समाप्त हो रहा है",
    expiresTomorrow: "कल समाप्त हो रहा है",
    expiringSoon: "जल्द समाप्त हो रहा है",
    expiredHidden: "समाप्त ऑफ़र अपने-आप छिप जाते हैं",
    inAppAlertsOnly: "केवल ऐप के अंदर अलर्ट — अभी पुश, ईमेल या SMS डिलीवरी नहीं है",
    weeklyDigest: "साप्ताहिक डाइजेस्ट",
    watchlist: "वॉचलिस्ट",
    quietHours: "शांत घंटे",
    remindMeBefore: "समाप्ति से पहले याद दिलाएँ",
    lastFourOnly: "केवल अंतिम 4 अंक — कभी पूरा कार्ड नंबर, CVV या PIN नहीं",
    noBankLogin: "कोई बैंक लॉगिन नहीं, कोई OTP नहीं",
    giftCardBalance: "गिफ़्ट कार्ड बैलेंस (आपका अपना पैसा — खर्च करना बचत नहीं है)",
    couponDiscount: "कूपन छूट",
    cashbackLater: "कैशबैक (बाद में मिलता है, तुरंत नहीं)",
    rewardEstimate: "रिवॉर्ड मूल्य (अनुमानित, आपकी डाली दर)",
    feesIncluded: "फीस शामिल",
    hindiPartialNote: "मुख्य स्क्रीन हिंदी में हैं; विस्तृत नियम अंग्रेज़ी में दिख सकते हैं",
  },
} as const;

export type PlatformStringKey = keyof typeof PLATFORM_STR.en;

/** Lookup with English fallback — a missing Hindi key must never render blank. */
export function platformStr(lang: PlatformLang, key: PlatformStringKey): string {
  return PLATFORM_STR[lang]?.[key] ?? PLATFORM_STR.en[key];
}

/** "Expires in N days" with correct Hindi/English plural handling. */
export function expiresInDays(lang: PlatformLang, days: number): string {
  if (days < 0) return lang === "hi" ? "समाप्त हो चुका है" : "Already expired";
  if (days === 0) return platformStr(lang, "expiresToday");
  if (days === 1) return platformStr(lang, "expiresTomorrow");
  return lang === "hi" ? `${days} दिनों में समाप्त` : `Expires in ${days} days`;
}
