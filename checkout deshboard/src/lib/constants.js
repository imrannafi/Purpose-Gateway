// UI method key → DB payment_methods.code
export const METHOD_CODE = { card: "card", mobile: "mobile_banking", wallet: "wallet", group: "group" };
export const METHOD_LABEL = { card: "Card Payment", mobile: "Mobile Banking", wallet: "Wallet", group: "Group Payment" };
export const METHOD_ICON = { card: "i-card", mobile: "i-phone", wallet: "i-wallet", group: "i-users" };
export const STEP_NAMES = ["", "payment_method", "payment_details", "complete"];
