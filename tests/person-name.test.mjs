import test from "node:test";
import assert from "node:assert/strict";
import {
  cleanPersonName,
  personNameError,
} from "../src/features/profile/person-name.js";
import { certificateNameError } from "../src/features/certificates/certificate-format.js";

const rightToLeftOverride = String.fromCodePoint(0x202e);
const rightQuote = String.fromCodePoint(0x2019);

test("profile names accept real names in any script and tidy spacing", () => {
  for (const name of [
    "Aisha Rahman",
    "José Núñez",
    "عائشہ رحمان",
    `O${rightQuote}Brien-Smith Jr.`,
  ])
    assert.equal(personNameError(name), "", name);
  assert.equal(cleanPersonName("  Aisha   Rahman "), "Aisha Rahman");
});

test("profile names refuse empty, short, long and unsafe text", () => {
  assert.equal(personNameError("   "), "Enter your name.");
  assert.equal(personNameError("A"), "Enter your full name.");
  assert.equal(personNameError("x".repeat(81)), "Use 80 characters or fewer.");
  for (const name of [
    "Aisha 2",
    "https://example.test",
    "<b>Aisha</b>",
    `Aisha${rightToLeftOverride}Rahman`,
  ])
    assert.match(personNameError(name), /letters, spaces/, name);
});

test("certificates keep their own empty-name message but share the rule", () => {
  assert.equal(
    certificateNameError(""),
    "Enter your name as it should appear on the certificate.",
  );
  assert.equal(certificateNameError("Aisha 2"), personNameError("Aisha 2"));
});
