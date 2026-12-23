import { expect, it } from "vitest"
import { checkoutLink, remainingAmount } from "../../supabase/functions/paylink/balance"

it("uses remaining rupees to the paise and never requests a negative payment", () => {
  expect(remainingAmount(100.10, 90.09)).toBe(10.01)
  expect(remainingAmount(100, 110)).toBe(0)
})

it("only returns provider-hosted HTTPS checkout links", () => {
  expect(checkoutLink("https://rzp.io/i/issued")).toBe("https://rzp.io/i/issued")
  for (const link of ["http://rzp.io/i/issued", "https://rzp.io.example.org", "invalid", null]) {
    expect(checkoutLink(link)).toBeNull()
  }
})
