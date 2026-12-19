import { test } from "node:test";
import assert from "node:assert/strict";
import { formatTicketNumber, isValidPoli, serviceDate, counterKey } from "./ticket.js";

test("formats ticket numbers per poli", () => {
  assert.equal(formatTicketNumber("UMUM", 7), "A-007");
  assert.equal(formatTicketNumber("gigi", 120), "B-120");
});

test("validates poli codes", () => {
  assert.equal(isValidPoli("ANAK"), true);
  assert.equal(isValidPoli("kia"), true);
  assert.equal(isValidPoli("BEDAH"), false);
});

test("service date follows Asia/Jakarta", () => {
  // 2027-01-24T18:30:00Z is already 25 Jan in Jakarta
  assert.equal(serviceDate(new Date("2027-01-24T18:30:00Z")), "20270125");
  assert.equal(counterKey("umum", "20270125"), "antre:counter:UMUM:20270125");
});
