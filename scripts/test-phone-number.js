import assert from "node:assert/strict";
import { normalizeIndianMobile } from "../js/phone-number.js";

for (const input of [
  "9876543210",
  "+919876543210",
  "919876543210",
  "+91 98765 43210",
  "(+91) 98765-43210"
]) {
  assert.equal(normalizeIndianMobile(input), "+919876543210");
}

for (const input of ["", "1234567890", "987654321", "+91987654321000", "++919876543210", "abcdefghij"]) {
  assert.equal(normalizeIndianMobile(input), null);
}

console.log("Indian mobile normalization checks passed.");
