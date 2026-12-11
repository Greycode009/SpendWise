/**
 * Insights as a CSV file that opens in Excel or Google Sheets: highlights,
 * headline figures, then each table. Counts only, like the screen.
 */
const cell = (v) => {
  const s = v == null ? '' : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const line = (...values) => values.map(cell).join(',');

export function reportCsv(d, highlights) {
  const days = d.days === 365 ? '12 months' : `${d.days} days`;
  const rows = [
    line('SpendWise insights report'),
    line('Period', `Last ${days}`),
    line('Generated', new Date(d.generatedAt).toLocaleString()),
    line('Time zone', d.timeZone),
    line('Note', 'Counts across all regular users. No amounts. Admin accounts are not counted.'),
    '',
    line('Highlights'),
    ...highlights.map((h) => line(h)),
    '',
    line('Metric', 'This period', 'Period before'),
    line('New users', d.totals.signups.now, d.totals.signups.prev),
    line('Users who added something', d.totals.activeUsers.now, d.totals.activeUsers.prev),
    line('Entries added', d.totals.entries.now, d.totals.entries.prev),
    line('Loans added', d.totals.loans.now, d.totals.loans.prev),
    '',
    line('Engagement', 'Users'),
    line('Total users', d.totals.users),
    line('Active today', d.engagement.dau),
    line('Active this week', d.engagement.wau),
    line('Active this month', d.engagement.mau),
    line('Stickiness (%)', d.engagement.stickiness),
    '',
    line('New users getting started', 'Users'),
    line('Signed up', d.funnel.signedUp),
    line('Added a first entry', d.funnel.firstEntry),
    line('Within their first week', d.funnel.firstWeek),
    line('Added 10 or more entries', d.funnel.tenEntries),
    line('Still active this week', d.funnel.activeThisWeek),
    '',
    line('Feature', 'Users', 'Share of users (%)'),
    ...d.adoption.features.map((f) => line(f.label, f.users, f.share)),
    line('Entries per user with entries: median', d.depth.median),
    line('Entries per user with entries: average', d.depth.mean),
    '',
    line(d.unit === 'week' ? 'Week starting' : 'Day', 'New users', 'Total users', 'Entries added', 'Records added', 'Users who added something'),
    ...d.series.map((s) => line(s.bucket, s.signups, s.totalUsers, s.entries, s.records, s.activeUsers)),
    '',
    line('Joined week of', 'Users', ...d.cohorts[0].weeks.map((_, k) => (k === 0 ? 'Week 0 (%)' : `Week +${k} (%)`))),
    ...d.cohorts.map((c) => line(c.week, c.size, ...c.weeks.map((v) => (v === null || !c.size ? '' : Math.round((v / c.size) * 100))))),
    '',
    line('Category', 'Type', 'Entries'),
    ...d.habits.categories.map((c) => line(c.name, c.type, c.count)),
    '',
    line('Payment method', 'Entries'),
    ...d.habits.paymentMethods.map((m) => line(m.label, m.count)),
    '',
    line('Entries by hour', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'),
    ...Array.from({ length: 24 }, (_, h) => line(`${String(h).padStart(2, '0')}:00`, ...d.habits.heatmap.map((row) => row[h]))),
    '',
    line('Loans', 'Count'),
    line('All loans', d.loans.total),
    line('Lent', d.loans.lent),
    line('Borrowed', d.loans.borrowed),
    line('Open', d.loans.open),
    line('Overdue', d.loans.overdue),
    line('Settled', d.loans.settled),
  ];
  return rows.join('\r\n');
}

export function downloadReport(d, highlights) {
  // A byte-order mark so Excel reads the file as UTF-8.
  const blob = new Blob(['\ufeff', reportCsv(d, highlights)], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `spendwise-insights-${d.days === 365 ? '12-months' : `${d.days}-days`}-${d.generatedAt.slice(0, 10)}.csv`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
