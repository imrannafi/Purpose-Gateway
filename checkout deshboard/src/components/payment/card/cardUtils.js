/* Card brand detection and validation helpers. */
export const BRANDS = [
  { id: "amex", re: /^3[47]/, lengths: [15], cvv: 4, gaps: [4, 10], label: "American Express" },
  { id: "visa", re: /^4/, lengths: [13, 16, 19], cvv: 3, gaps: [4, 8, 12, 16], label: "Visa" },
  { id: "mastercard", re: /^(5[1-5]|2(2[2-9]|[3-6]\d|7[01]|720))/, lengths: [16], cvv: 3, gaps: [4, 8, 12], label: "Mastercard" },
];
export const DEFAULT_GAPS = [4, 8, 12, 16];

export const detectBrand = (digits) => BRANDS.find((b) => b.re.test(digits)) || null;

export function luhn(num) {
  let sum = 0, dbl = false;
  for (let i = num.length - 1; i >= 0; i--) {
    let d = +num[i];
    if (dbl) { d *= 2; if (d > 9) d -= 9; }
    sum += d; dbl = !dbl;
  }
  return sum % 10 === 0;
}

/** Validators take the raw input values and return an error message ("" when valid). */
export const validators = {
  cardNumber({ number }) {
    const digits = number.replace(/\D/g, "");
    const brand = detectBrand(digits);
    if (!digits) return "Card number is required.";
    const okLen = brand ? brand.lengths.includes(digits.length) : digits.length >= 12 && digits.length <= 19;
    if (!okLen || !luhn(digits)) return "Please enter a valid card number.";
    return "";
  },
  cardExpiry({ expiry }) {
    const m = expiry.match(/^(\d{2})\s?\/\s?(\d{2})$/);
    if (!expiry) return "Expiry date is required.";
    if (!m) return "Use MM / YY format.";
    const mm = +m[1], yy = 2000 + +m[2];
    if (mm < 1 || mm > 12) return "Invalid month.";
    const now = new Date();
    if (new Date(yy, mm, 0, 23, 59, 59) < now) return "This card has expired.";
    if (yy > now.getFullYear() + 20) return "Invalid year.";
    return "";
  },
  cardCvv({ cvv, number }) {
    const need = detectBrand(number.replace(/\D/g, ""))?.cvv;
    if (!cvv) return "CVV is required.";
    if (need ? cvv.length !== need : !/^\d{3,4}$/.test(cvv)) return `CVV must be ${need || "3–4"} digits.`;
    return "";
  },
  cardName({ name }) {
    const v = name.trim();
    if (!v) return "Cardholder name is required.";
    if (v.length < 2 || !/^[\p{L} .'-]+$/u.test(v)) return "Enter the name exactly as on the card.";
    return "";
  },
};

/** Published demo test cards (the demo card processor accepts only these). */
export const TEST_CARDS = [
  { number: "4242424242424242", display: "4242 4242 4242 4242", outcome: "Visa · approved", ok: true },
  { number: "5555555555554444", display: "5555 5555 5555 4444", outcome: "Mastercard · approved", ok: true },
  { number: "378282246310005", display: "3782 822463 10005", outcome: "Amex · approved", ok: true },
  { number: "4000000000000002", display: "4000 0000 0000 0002", outcome: "Visa · declined", ok: false },
  { number: "4000000000009995", display: "4000 0000 0000 9995", outcome: "Visa · insufficient funds", ok: false },
];
export const testCardFor = (digits) => TEST_CARDS.find((c) => c.number === digits) || null;
