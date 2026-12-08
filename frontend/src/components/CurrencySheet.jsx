/**
 * Change the account currency. By default only the name and symbol change;
 * ticking "Convert" also multiplies every amount by the exchange rate.
 */
import { useEffect, useId, useState } from 'react';
import { CURRENCIES, computeSummary, convertMinor, formatMoney, parseRate } from '@spendwise/shared';
import { Sheet, Spinner } from './ui.jsx';
import { useToast } from './Toast.jsx';
import { useSyncSummary } from './SyncBadge.jsx';
import { FieldError } from './fields.jsx';
import { useFinancials } from '../hooks/useFinance.js';
import { useData } from '../hooks/useData.jsx';
import { useOnline } from '../hooks/useOnline.js';
import { getMeta, setMeta } from '../db/db.js';
import { api, errorMessage } from '../services/api.js';
import { session as sessionStore } from '../services/session.js';

const RATE_API = 'https://open.er-api.com/v6/latest/';

/** Today's rate from a free public source. Resolves to null when it cannot be fetched. */
async function fetchRate(from, to, signal) {
  try {
    const res = await fetch(RATE_API + from, { signal });
    if (!res.ok) return null;
    const body = await res.json();
    const rate = body?.rates?.[to];
    if (body?.result !== 'success' || !(rate > 0)) return null;
    return { rate, updated: body.time_last_update_unix ? new Date(body.time_last_update_unix * 1000) : null };
  } catch {
    return null;
  }
}

/** A rate shown with enough digits to matter: 0.00749 or 133.42. */
const showRate = (n) => String(Number(n.toPrecision(n < 1 ? 4 : 6)));

export default function CurrencySheet({ open, onClose, current, onChangeCurrency }) {
  const { db, engine } = useData();
  const data = useFinancials();
  const sync = useSyncSummary();
  const online = useOnline();
  const toast = useToast();
  const ids = { to: useId(), convert: useId(), rate: useId(), rateHint: useId() };

  const [to, setTo] = useState(current);
  const [convert, setConvert] = useState(false);
  const [rateText, setRateText] = useState('');
  const [fetched, setFetched] = useState(null); // { rate, updated } | 'loading' | 'failed'
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  // Start fresh every time the sheet opens.
  useEffect(() => {
    if (!open) return;
    setTo(current);
    setConvert(false);
    setRateText('');
    setFetched(null);
    setError(null);
  }, [open, current]);

  // Look up today's rate once conversion is wanted; the user can always overwrite it.
  useEffect(() => {
    if (!open || !convert || to === current) return undefined;
    if (!navigator.onLine) {
      setFetched('failed');
      return undefined;
    }
    let stale = false;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    setFetched('loading');
    fetchRate(current, to, ctrl.signal).then((r) => {
      if (stale) return; // the user picked another currency meanwhile
      setFetched(r || 'failed');
      if (r) setRateText((t) => t || showRate(r.rate));
    });
    return () => {
      stale = true;
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [open, convert, to, current]);

  const same = to === current;
  const rate = parseRate(rateText);
  const unsynced = sync.pending + sync.failed;
  const blocked = convert && (unsynced > 0 || !online);

  const balance = data ? computeSummary({ ...data }).balance : null;
  const example = balance ?? 125000;
  const exampleAfter = convert ? (rate ? Math.sign(example) * convertMinor(Math.abs(example), rate) : null) : example;

  async function submit(e) {
    e.preventDefault();
    if (busy || same) return;
    if (convert && !rate) {
      setError('Enter the exchange rate, like 0.0075');
      document.getElementById(ids.rate)?.focus();
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (convert) {
        // The server converts every amount in one go, including locked records,
        // then this device downloads the new figures.
        const { data: res } = await api.post('/auth/me/convert-currency', { currency: to, rate });
        sessionStore.update({ user: res.user });
        const pending = (await getMeta(db, 'profilePatch')) || {};
        if ('currency' in pending) {
          delete pending.currency;
          await setMeta(db, 'profilePatch', pending);
        }
        await engine.sync().catch(() => engine.request(0));
        toast(`Converted ${res.converted} ${res.converted === 1 ? 'amount' : 'amounts'} to ${to}`);
      } else {
        await onChangeCurrency(to);
        engine.request(0);
        toast(`Currency changed to ${to}`);
      }
      onClose();
    } catch (err) {
      setError(convert ? errorMessage(err, 'Could not convert. Nothing was changed.') : 'Could not change the currency');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet open={open} onClose={busy ? () => {} : onClose} title="Change currency">
      <form onSubmit={submit} noValidate className="space-y-5">
        <div>
          <label htmlFor={ids.to} className="field-label">
            Currency
          </label>
          <select id={ids.to} className="input" value={to} onChange={(e) => { setTo(e.target.value); setRateText(''); setError(null); }} data-autofocus>
            {CURRENCIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code} · {c.label}
              </option>
            ))}
          </select>
        </div>

        <div className="rounded-lg border border-line-strong">
          <label htmlFor={ids.convert} className="flex cursor-pointer items-start gap-3 p-4">
            <input
              id={ids.convert}
              type="checkbox"
              className="mt-0.5 size-5 shrink-0 accent-[var(--sw-accent)]"
              checked={convert}
              disabled={same}
              onChange={(e) => {
                setConvert(e.target.checked);
                setError(null);
              }}
            />
            <span>
              <span className="block font-medium">Convert my amounts</span>
              <span className="mt-1 block text-sm text-fg-2">
                {convert
                  ? 'Every entry, loan and repayment is multiplied by the rate below'
                  : 'Leave it off to only change the name and symbol. The numbers stay the same.'}
              </span>
            </span>
          </label>

          {convert && !same && (
            <div className="border-t border-line p-4">
              <label htmlFor={ids.rate} className="field-label">
                Exchange rate
              </label>
              <div className="flex items-center gap-2">
                <span className="num shrink-0 text-sm text-fg-2">1 {current} =</span>
                <input
                  id={ids.rate}
                  className="input num"
                  inputMode="decimal"
                  autoComplete="off"
                  value={rateText}
                  placeholder={fetched === 'loading' ? 'Looking up…' : '0.0075'}
                  onChange={(e) => {
                    setRateText(e.target.value.replace(',', '.'));
                    setError(null);
                  }}
                  aria-invalid={Boolean(error) && !rate}
                  aria-describedby={ids.rateHint}
                />
                <span className="num shrink-0 text-sm text-fg-2">{to}</span>
              </div>
              <p id={ids.rateHint} className="mt-2 flex items-center gap-2 text-sm text-fg-3" aria-live="polite">
                {fetched === 'loading' && (
                  <>
                    <span aria-hidden="true" className="inline-block size-3.5 animate-spin rounded-full border-2 border-current border-r-transparent" /> Looking up today's rate
                  </>
                )}
                {fetched === 'failed' && "Couldn't get today's rate. Type it in."}
                {fetched?.rate && (
                  <span>
                    Today's rate {showRate(fetched.rate)}
                    {fetched.updated && `, updated ${fetched.updated.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}`}
                    {' · '}
                    <a href="https://www.exchangerate-api.com" target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-fg">
                      Rates by Exchange Rate API
                    </a>
                  </span>
                )}
              </p>
            </div>
          )}
        </div>

        {!same && (
          <p className="rounded-lg bg-raised px-4 py-3 text-sm text-fg-2">
            {balance === null ? 'For example ' : 'Your balance '}
            <span className="num text-fg">{formatMoney(example, current)}</span> becomes{' '}
            <span className="num text-fg">{exampleAfter === null ? '…' : formatMoney(exampleAfter, to)}</span>
            {convert && <span className="mt-1 block text-fg-3">Rounding can change totals by a few cents. Converting back may not give the exact old figures.</span>}
          </p>
        )}

        {convert && !online && (
          <p className="rounded-lg bg-warn-soft px-4 py-3 text-sm text-warn" role="status">
            Converting needs an internet connection. Changing only the name works offline.
          </p>
        )}
        {convert && online && unsynced > 0 && (
          <p className="rounded-lg bg-warn-soft px-4 py-3 text-sm text-warn" role="status">
            {unsynced === 1 ? '1 change is' : `${unsynced} changes are`} still waiting to sync. Connect to the internet and let {unsynced === 1 ? 'it' : 'them'} finish before converting.
          </p>
        )}

        <FieldError id={`${ids.rate}-err`}>{error}</FieldError>

        <button type="submit" className="btn btn-primary w-full" disabled={same || busy || blocked}>
          {busy && <Spinner className="size-4" label="Saving" />}
          {convert ? 'Convert and change currency' : 'Change currency'}
        </button>
      </form>
    </Sheet>
  );
}
