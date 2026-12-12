// Staging-only business logic. No network listener, credential, or production adapter.
const DAY = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit"
});
const CLOSED = /^(approved|completed|cancelled|canceled|deleted|archive|archived)$/i;
const ID = /^[A-Za-z0-9_.:-]{1,160}$/;
function dateOnly(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw Error("INVALID_DATE");
  const ms = Date.parse(value + "T00:00:00Z");
  if (!Number.isFinite(ms) || new Date(ms).toISOString().slice(0, 10) !== value) throw Error("INVALID_DATE");
  return value;
}
function businessDate(now) {
  const p = Object.fromEntries(DAY.formatToParts(now).map(x => [x.type, x.value]));
  return p.year + "-" + p.month + "-" + p.day;
}
function exactKeys(input, allowed) {
  if (!input || typeof input !== "object" || Array.isArray(input) ||
      Object.keys(input).some(key => !allowed.includes(key))) throw Error("INVALID_INPUT");
}
const taskIsOpen = task => !!task && !CLOSED.test(String(task.status || "").trim());
const bounded = (v, size) => typeof v === "string" ? v.trim().slice(0, size) : "";
const dialable = value => {
  const compact = typeof value === "string" ? value.trim().replace(/[ ().-]/g, "") : "";
  return /^\+?[0-9]{7,15}$/.test(compact) ? compact : "";
};
const phoneKey = value => {
  const digits = dialable(value).replace(/^\+/, "");
  return /^(?:91|0)[0-9]{10}$/.test(digits) ? digits.slice(-10) : digits;
};
// The trusted adapter supplies contactSource only after matching the exact customer/lead.
// The generic Staff App mobile/assignee fields must never confer this provenance.
function projectContact(row) {
  const contact = dialable(row.contact);
  const staffPhones = Array.isArray(row.staffPhones) ? row.staffPhones.map(phoneKey).filter(Boolean) : [];
  if (row.contactSource !== "verified-customer-record" || !contact ||
      staffPhones.includes(phoneKey(contact))) {
    return {contact: "", contactStatus: "hold-for-verification"};
  }
  return {contact, contactStatus: "verified"};
}

// authenticate must validate issuer, audience, expiry and signature at the trusted server boundary.
// staffId and serviceSubject are deployment settings, never values supplied by a request.
// Store methods must enforce the exact immutable staff assignment. No broad listing fallback.
// scheduleAtomic must read current task and source receipt in one transaction and enforce the
// fixed field allowlist. Only an existing, uniquely verified task may be updated.
export function makeStaffAutomation({authenticate, store, staffId, serviceSubject, clock = Date.now}) {
  if (typeof authenticate !== "function" || !store || typeof store.listAssignedByDate !== "function" ||
      typeof store.scheduleAtomic !== "function" || !ID.test(staffId || "") || !serviceSubject) {
    throw Error("AUTOMATION_NOT_CONFIGURED");
  }
  async function authorize(credential, scope) {
    const p = await authenticate(credential);
    if (!p || p.subject !== serviceSubject || !Array.isArray(p.scopes) ||
        !p.scopes.includes(scope)) throw Error("FORBIDDEN");
  }
  return Object.freeze({
    async today(credential, input = {}) {
      await authorize(credential, "staff.today.read");
      exactKeys(input, ["dates"]);
      const today = businessDate(clock());
      if (input.dates !== undefined && (!Array.isArray(input.dates) ||
          !input.dates.length || input.dates.length > 3)) throw Error("INVALID_DATES");
      const dates = [...new Set((input.dates || [today]).map(dateOnly))].sort();
      const rows = await store.listAssignedByDate({staffId, dates});
      const output = new Map();
      for (const row of rows) {
        if (row?.staffId !== staffId || !ID.test(row?.id || "") ||
            !dates.includes(row?.dueDate) || !taskIsOpen(row)) continue;
        // Match the normal dated view: a timed hold remains scheduled until the app releases it.
        if (row.dueDate === today && row.timedHold === true) continue;
        const key = row.dueDate + ":" + row.id;
        if (output.has(key)) continue;
        output.set(key, {
          taskId: row.id, date: row.dueDate, title: bounded(row.title, 160),
          customer: bounded(row.customer, 100), ...projectContact(row),
          stage: bounded(row.stage, 60)
        });
      }
      return [...output.values()];
    },
    async schedule(credential, input) {
      await authorize(credential, "staff.schedule.write");
      exactKeys(input, ["taskId", "date", "sourceRef"]);
      if (typeof input.taskId !== "string" || typeof input.sourceRef !== "string" ||
          !ID.test(input.taskId) || !ID.test(input.sourceRef)) throw Error("INVALID_ID");
      const date = dateOnly(input.date);
      const today = businessDate(clock());
      if (date < today) throw Error("PAST_DATE_REQUIRES_REVIEW");
      return store.scheduleAtomic({staffId, taskId: input.taskId, sourceRef: input.sourceRef},
        ({task, previous}) => {
          if (previous) {
            if (previous.taskId !== input.taskId || previous.date !== date) throw Error("SOURCE_CONFLICT");
            return {status: "duplicate"};
          }
          if (!taskIsOpen(task) || task.staffId !== staffId || task.id !== input.taskId)
            throw Error("TASK_NOT_AVAILABLE");
          if (task.dueDate === date && task.dateOnly === true) return {status: "already-scheduled"};
          // Never discard an existing confirmed time or overwrite a different future appointment.
          if (task.timedHold === true || (task.dueDate > today && task.dueDate !== date))
            throw Error("EXISTING_SCHEDULE_REQUIRES_REVIEW");
          return {
            status: "scheduled",
            patch: {due_date: date, due_time: null, due_date_only: true, scheduled_hold: date > today,
                    status: date > today ? "Scheduled" : "Pending"},
            receipt: {taskId: input.taskId, date}
          };
        });
    }
  });
}
