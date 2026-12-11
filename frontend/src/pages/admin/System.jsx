import { useEffect, useState } from 'react';
import { ConfirmSheet, Section, Segmented, Spinner } from '../../components/ui.jsx';
import { TextField } from '../../components/fields.jsx';
import { useToast } from '../../components/Toast.jsx';
import { adminApi } from '../../services/admin.js';
import { errorMessage } from '../../services/api.js';
import { cx } from '../../utils/format.js';
import { AdminHeader, Facts, LoadState, RefreshButton, Stat, bytes, duration, useAdminQuery } from './ui.jsx';

const TASKS = {
  'prune-tokens': {
    title: 'Expired sessions',
    text: 'Sign-in tokens that expired or were revoked over a week ago.',
  },
  'prune-sync-log': {
    title: 'Old sync receipts',
    text: 'Records of processed uploads, kept so a re-sent change is not applied twice. Old ones are no longer needed.',
  },
  'purge-tombstones': {
    title: 'Old deleted records',
    text: 'Deleted entries are kept as markers so other devices learn about the deletion. A device offline longer than this would not.',
  },
  'prune-invites': {
    title: 'Unanswered invites',
    text: 'Shared-ledger invites nobody accepted.',
  },
  'prune-audit': {
    title: 'Old activity log',
    text: 'Sign-in and admin history.',
  },
};

function SettingsCard() {
  const toast = useToast();
  const query = useAdminQuery(() => adminApi.settings());
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (query.data) setForm(query.data.settings);
  }, [query.data]);

  async function save(patch) {
    setBusy(true);
    try {
      const { settings } = await adminApi.updateSettings(patch);
      setForm(settings);
      toast('Settings saved');
    } catch (err) {
      toast(errorMessage(err, 'Could not save'), { tone: 'error' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <LoadState query={query} skeleton="h-48">
      {() =>
        form && (
          <div className="card space-y-6 p-5">
            <div className="flex flex-wrap items-center gap-4">
              <div className="min-w-0 flex-1">
                <p className="font-medium">New sign-ups</p>
                <p className="text-sm text-fg-2">When closed, only admins can create accounts. Existing accounts are not affected</p>
              </div>
              <Segmented
                className="w-48"
                size="sm"
                label="New sign-ups"
                value={form.registrationOpen !== false}
                onChange={(open) => save({ registrationOpen: open })}
                options={[
                  { value: true, label: 'Open' },
                  { value: false, label: 'Closed' },
                ]}
              />
            </div>
            <form
              className="space-y-3 border-t border-line pt-5"
              onSubmit={(e) => {
                e.preventDefault();
                save({ announcement: form.announcement.trim(), announcementTone: form.announcementTone });
              }}
            >
              <TextField
                label="Announcement"
                multiline
                maxLength={280}
                value={form.announcement}
                onChange={(v) => setForm((f) => ({ ...f, announcement: v }))}
                placeholder="For example: SpendWise will be offline on Friday from 10 pm for maintenance"
                hint="Shown as a banner to everyone who is signed in. Leave empty to hide it"
              />
              <div className="flex flex-wrap items-center gap-3">
                <Segmented
                  className="w-56"
                  size="sm"
                  label="Banner style"
                  value={form.announcementTone}
                  onChange={(v) => setForm((f) => ({ ...f, announcementTone: v }))}
                  options={[
                    { value: 'info', label: 'Notice' },
                    { value: 'warn', label: 'Warning' },
                  ]}
                />
                <button type="submit" className="btn btn-primary btn-sm ml-auto" disabled={busy}>
                  {busy && <Spinner className="size-4" label="Saving" />}
                  Save announcement
                </button>
              </div>
            </form>
          </div>
        )
      }
    </LoadState>
  );
}

function Housekeeping({ data, onDone }) {
  const toast = useToast();
  const [task, setTask] = useState(null);
  const [days, setDays] = useState({});
  const info = task ? TASKS[task] : null;
  const ageOf = (key) => days[key] ?? data[key].days;

  return (
    <>
      <div className="list">
        {Object.entries(TASKS).map(([key, t]) => {
          const row = data[key];
          return (
            <div key={key} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1 basis-64">
                <p className="text-[15px] font-medium">{t.title}</p>
                <p className="text-sm text-fg-2">{t.text}</p>
                <p className="mt-1 text-xs text-fg-3">
                  <span className="num">{row.removable.toLocaleString()}</span> to remove{row.days ? ` at the default ${row.days} days` : ''}
                </p>
              </div>
              {row.days && (
                <label className="flex items-center gap-2 text-sm text-fg-2">
                  Older than
                  <input
                    type="number"
                    min={7}
                    max={3650}
                    className="input num h-9 w-20 px-2"
                    value={ageOf(key)}
                    onChange={(e) => setDays((d) => ({ ...d, [key]: Number(e.target.value) }))}
                  />
                  days
                </label>
              )}
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setTask(key)}>
                Clean up
              </button>
            </div>
          );
        })}
      </div>
      <ConfirmSheet
        open={Boolean(task)}
        onClose={() => setTask(null)}
        title={info ? `Remove ${info.title.toLowerCase()}?` : ''}
        message={info ? `${info.text}${data[task].days ? ` Removes everything older than ${ageOf(task)} days.` : ''} This cannot be undone.` : ''}
        confirmLabel="Remove"
        onConfirm={async () => {
          const age = data[task].days ? ageOf(task) : undefined;
          if (age !== undefined && (!Number.isInteger(age) || age < 7)) throw new Error('Use at least 7 days');
          try {
            const r = await adminApi.maintenance(task, age);
            toast(`Removed ${r.removed.toLocaleString()}`);
            onDone();
          } catch (err) {
            throw new Error(errorMessage(err));
          }
        }}
      />
    </>
  );
}

export default function AdminSystem() {
  const query = useAdminQuery(() => adminApi.system());
  return (
    <div className="mx-auto max-w-5xl">
      <AdminHeader title="System" subtitle="Server status, app settings and housekeeping" actions={<RefreshButton query={query} />} />
      <div className="space-y-8">
        <Section title="App settings">
          <SettingsCard />
        </Section>

        <LoadState query={query}>
          {(d) => (
            <div className="space-y-8">
              <Section title="Status">
                <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                  <Stat label="Database" value={d.database.ok ? 'Online' : 'Down'} tone={d.database.ok ? 'good' : 'danger'} hint={d.database.ok ? `${d.database.latencyMs} ms response` : d.database.error} />
                  <Stat label="Uptime" value={duration(d.app.uptimeSec)} hint={`Version ${d.app.version} · ${d.app.env}`} />
                  <Stat label="Database size" value={bytes(d.database.sizeBytes)} hint={d.database.version} />
                  <Stat label="Memory" value={bytes(d.memory.rssBytes)} hint={`Heap ${bytes(d.memory.heapUsedBytes)} of ${bytes(d.memory.heapTotalBytes)}`} />
                </div>
              </Section>

              <Section title="Housekeeping">
                <Housekeeping data={d.housekeeping} onDone={query.reload} />
                <p className="mt-2 text-sm text-fg-3">The server already removes expired sessions, 60-day-old sync receipts and year-old activity once a day</p>
              </Section>

              <div className="grid gap-8 lg:grid-cols-2">
                <Section title="Stored rows">
                  <Facts
                    rows={[
                      ['Accounts', d.tables.users.toLocaleString()],
                      ['Entries', d.tables.transactions.toLocaleString()],
                      ['Loans', d.tables.loans.toLocaleString()],
                      ['Repayments', d.tables.repayments.toLocaleString()],
                      ['People', d.tables.people.toLocaleString()],
                      ['Categories', d.tables.categories.toLocaleString()],
                      ['Deleted-record markers', d.tombstones.toLocaleString()],
                      ['Shared-ledger links', d.tables.links.toLocaleString()],
                      ['Settlement requests', d.tables.settlements.toLocaleString()],
                      ['Sync receipts', d.tables.syncLog.toLocaleString()],
                      ['Activity log', d.tables.auditLog.toLocaleString()],
                    ]}
                  />
                </Section>
                <div className="space-y-8">
                  <Section title="Sessions">
                    <Facts
                      rows={[
                        ['Active', d.tokens.active.toLocaleString()],
                        ['Expired', d.tokens.expired.toLocaleString()],
                        ['Revoked', d.tokens.revoked.toLocaleString()],
                      ]}
                    />
                  </Section>
                  <Section title="Configuration">
                    <Facts
                      rows={[
                        ['Node.js', `${d.app.node} · ${d.app.platform}`],
                        ['Access token lifetime', d.config.accessTokenTtl],
                        ['Session lifetime', `${d.config.refreshTokenDays} days`],
                        ['Sign-in attempts per 15 min', d.config.authRateLimit],
                        ['API requests per minute', d.config.apiRateLimit],
                        ['Allowed origins', d.config.corsOrigins.length ? d.config.corsOrigins.join(', ') : 'Same origin only'],
                        ['Trusted proxies', d.config.trustProxy],
                        ['Serves the web app', d.config.serveClient ? 'Yes' : 'No'],
                      ]}
                    />
                  </Section>
                </div>
              </div>
              <p className={cx('num text-center text-xs text-fg-3')}>Server time {new Date(d.serverTime).toLocaleString()}</p>
            </div>
          )}
        </LoadState>
      </div>
    </div>
  );
}
