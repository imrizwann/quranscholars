// Prices as learners read them: whole amounts without decimals (₹599, not
// ₹599.00), other amounts with the currency's usual decimals (₹599.50).
export function formatPrice(amount, currency = "INR") {
  const value = Number(amount) || 0;
  const whole = Number.isInteger(value);
  try {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency,
      ...(whole && { minimumFractionDigits: 0, maximumFractionDigits: 0 }),
    }).format(value);
  } catch {
    // An unknown currency code still shows the amount.
    return `${currency} ${value}`;
  }
}

// The enroll button's words: "Enroll Now for ₹599", or "Enroll for free".
export function enrollLabel(price) {
  const current = Number(price?.current || 0);
  return current > 0
    ? `Enroll Now for ${formatPrice(current, price?.currency)}`
    : "Enroll for free";
}
