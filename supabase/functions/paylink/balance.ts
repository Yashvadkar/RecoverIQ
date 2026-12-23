export function remainingAmount(overdue: number, recovered: number): number {
  return Math.max(0, Math.round(overdue * 100) - Math.round(recovered * 100)) / 100;
}

export function checkoutLink(value?: string | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return ["https://rzp.io", "https://rzp.io.in", "https://razorpay.com"].includes(url.origin)
      && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}
