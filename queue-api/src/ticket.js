// Pure helpers for ticket numbering. Unit-tested in ticket.test.js.
export const POLIS = {
  UMUM: { code: "A", name: "Poli Umum" },
  GIGI: { code: "B", name: "Poli Gigi" },
  ANAK: { code: "C", name: "Poli Anak" },
  KIA: { code: "D", name: "Poli KIA" },
};

export function isValidPoli(poli) {
  return Object.prototype.hasOwnProperty.call(POLIS, String(poli || "").toUpperCase());
}

// Jakarta local date (UTC+7) in YYYYMMDD, used to reset numbering every day.
export function serviceDate(now = new Date()) {
  const jkt = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  return jkt.toISOString().slice(0, 10).replace(/-/g, "");
}

export function formatTicketNumber(poli, seq) {
  const p = POLIS[String(poli).toUpperCase()];
  if (!p) throw new Error(`Unknown poli: ${poli}`);
  return `${p.code}-${String(seq).padStart(3, "0")}`;
}

export function counterKey(poli, date) {
  return `antre:counter:${String(poli).toUpperCase()}:${date}`;
}

export function currentKey(poli) {
  return `antre:current:${String(poli).toUpperCase()}`;
}
