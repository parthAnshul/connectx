import Link from "next/link";
import { getDb } from "@/db/client";
import { computeMetrics } from "@/lib/metrics";

export const dynamic = "force-dynamic";

export default async function Metrics() {
  const m = await computeMetrics(getDb());
  const pct = m.searchShareFew === null ? "No answers yet" : `${Math.round(m.searchShareFew * 100)}% (${m.answers} ${m.answers === 1 ? "answer" : "answers"})`;
  const rows: [string, string, string, boolean | null][] = [
    ["Students who used the view", "10+", String(m.distinctUsers), m.distinctUsers >= 10],
    ["Came back on 2 or more days", "5+", String(m.returningUsers), m.returningUsers >= 5],
    ["Checked 0–1 other rooms before checking in", "70%", pct, m.searchShareFew === null ? null : m.searchShareFew >= 0.7],
    ["New students who arrived through a share link", "3+", String(m.referrals), m.referrals >= 3],
    ["Campus owner commits to a 2-week pilot", "Yes", "Tracked outside the app", null],
  ];
  return (
    <>
      <p>
        <Link href="/operator">← Operator</Link>
      </p>
      <h1>Pilot numbers</h1>
      <p className="hint">Gate 1 success criteria. Students are counted by anonymous device, so one person on two phones counts twice.</p>
      <table>
        <thead>
          <tr>
            <th>Criterion</th>
            <th>Target</th>
            <th>So far</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([label, target, actual, met]) => (
            <tr key={label}>
              <td>{label}</td>
              <td>{target}</td>
              <td className={met ? "ok" : undefined}>
                {actual}
                {met ? " ✓" : ""}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p style={{ marginTop: 16 }}>
        <a className="btn ghost" href="/operator/export">
          Download all events (CSV)
        </a>
      </p>
    </>
  );
}
