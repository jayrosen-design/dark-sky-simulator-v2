// Two County cases for the Arts Council (JAY-15, JAY-16): what a review or a reissue does to a commission's calendar and
// staff cost, and what a late payment does to grant recipients. Arithmetic on dates and dollars the user enters; the
// defaults are examples, not facts about any call or recipient, and nothing here says whether a hold is required,
// allowed or lawful. City Chapter 5.5 rules are never applied to County decisions.

export const DAY = 86400000;
export const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + Math.round(n) * DAY).toISOString().slice(0, 10);
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY);

export interface CommissionInput {
  start: string;            // the day work would have gone on without a review
  contractWeeks: number; designWeeks: number; fabricationWeeks: number; installWeeks: number;
  reviewDays: number; reviewHours: number;                       // the review itself
  reissueWeeks: number; reissueHours: number; outreach: number;  // a new call: weeks to select again, staff hours repeated, outreach spent again
  rate: number;             // loaded staff cost, $ an hour
  spent: number;            // already spent on the first call
  milestone: string;        // a funding date the installation must meet
}

export const COMMISSION_EXAMPLE: CommissionInput = { start: "2027-01-04", contractWeeks: 4, designWeeks: 6, fabricationWeeks: 16, installWeeks: 3, reviewDays: 45, reviewHours: 30,
  reissueWeeks: 12, reissueHours: 80, outreach: 1500, rate: 55, spent: 4000, milestone: "2027-09-30" };

export interface CommissionPath { key: "original" | "resume" | "reissue"; label: string; installed: string; deferredWeeks: number; addedCost: number; missesMilestone: boolean }

export function commissionPaths(x: CommissionInput): CommissionPath[] {
  const work = 7 * (x.contractWeeks + x.designWeeks + x.fabricationWeeks + x.installWeeks);
  const path = (key: CommissionPath["key"], label: string, delay: number, addedCost: number): CommissionPath => {
    const installed = addDays(x.start, delay + work);
    return { key, label, installed, deferredWeeks: delay / 7, addedCost, missesMilestone: installed > x.milestone };
  };
  const review = x.reviewHours * x.rate;
  return [path("original", "Original timeline", 0, 0), path("resume", "Review, then resume", x.reviewDays, review),
    path("reissue", "Review, then a new call", x.reviewDays + 7 * x.reissueWeeks, review + x.reissueHours * x.rate + x.outreach)];
}

export interface Recipient { id: string; award: number; spentBy: string }   // an anonymous recipient and the day the activity must be paid for
export interface GrantInput { recipients: Recipient[]; onTime: string; delayDays: number; deadline: string; borrowRate: number; cancelled: boolean }

export const GRANT_EXAMPLE: GrantInput = { recipients: [{ id: "Recipient A", award: 3000, spentBy: "2027-02-15" }, { id: "Recipient B", award: 3000, spentBy: "2027-04-10" },
  { id: "Recipient C", award: 3000, spentBy: "2027-06-01" }, { id: "Recipient D", award: 5000, spentBy: "2027-03-20" }],
  onTime: "2027-02-01", delayDays: 60, deadline: "2027-09-30", borrowRate: 0.12, cancelled: false };

export interface GrantRow { id: string; award: number; gapDays: number; atRisk: boolean; carrying: number; lost: number }

/** Payment `delayDays` late: who has to cover an activity first, for how long, and what that costs. A late payment is never a loss; a cancelled one is. */
export function grantDelay(x: GrantInput) {
  const paid = addDays(x.onTime, x.delayDays);
  const rows: GrantRow[] = x.recipients.map((r) => {
    const until = x.cancelled ? x.deadline : paid, gapDays = Math.max(0, daysBetween(r.spentBy, until));
    return { id: r.id, award: r.award, gapDays, atRisk: gapDays > 0, carrying: (r.award * x.borrowRate * gapDays) / 365, lost: x.cancelled ? r.award : 0 };   // interest only: the principal is repaid, not a cost
  });
  const sum = (f: (r: GrantRow) => number) => rows.reduce((s, r) => s + f(r), 0);
  return { paid: x.cancelled ? null : paid, daysToDeadline: x.cancelled ? null : daysBetween(paid, x.deadline), rows,
    totals: { award: sum((r) => r.award), coveredFirst: sum((r) => (r.atRisk ? r.award : 0)), carrying: sum((r) => r.carrying), lost: sum((r) => r.lost), atRisk: rows.filter((r) => r.atRisk).length } };
}
