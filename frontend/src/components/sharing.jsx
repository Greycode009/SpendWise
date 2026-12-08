/** Pieces of the "settle from another account" feature, used on several screens. */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, ChevronRight, Link2, Mail, UserCheck, X } from 'lucide-react';
import { formatMoney } from '@spendwise/shared';
import { ConfirmSheet, Sheet, Spinner } from './ui.jsx';
import { TextField } from './fields.jsx';
import { useToast } from './Toast.jsx';
import { useSharing } from '../hooks/useSharing.jsx';
import { useCurrency } from '../hooks/useSession.js';
import { errorMessage } from '../services/api.js';
import { dayLabel } from '../utils/format.js';

/** Run an action with a busy flag and a toast for success or failure. */
function useAction() {
  const toast = useToast();
  const [busy, setBusy] = useState(null);
  async function run(key, fn, success) {
    if (busy) return;
    setBusy(key);
    try {
      await fn();
      if (success) toast(success);
    } catch (err) {
      toast(errorMessage(err, 'Something went wrong. Try again.'), { tone: 'error' });
    } finally {
      setBusy(null);
    }
  }
  return [busy, run];
}

/** "Aarav says they paid you Rs 2,000" with Confirm and Decline. */
export function IncomingRequest({ request, showLoan = true }) {
  const { act } = useSharing();
  const currency = useCurrency();
  const [busy, run] = useAction();
  const amount = formatMoney(request.amount, currency);
  const lent = request.loan.direction === 'lent';
  const who = request.from.name;

  return (
    <div className="card p-4">
      <p className="text-[15px]">
        <span className="font-medium">{who}</span> says {lent ? 'they paid you' : 'you paid them'}{' '}
        <span className="num font-medium">{amount}</span>
      </p>
      <p className="mt-1 text-sm text-fg-3">
        {dayLabel(request.date)}
        {showLoan && ` · for the ${formatMoney(request.loan.amount, currency)} ${lent ? 'you lent' : 'you borrowed'} on ${dayLabel(request.loan.date)}`}
        {request.note && ` · ${request.note}`}
      </p>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          disabled={Boolean(busy)}
          onClick={() => run('decline', () => act((api) => api.post(`/sharing/requests/${request.id}/decline`)), 'Payment declined')}
        >
          {busy === 'decline' ? <Spinner className="size-4" label="Declining" /> : <X className="size-4" strokeWidth={1.5} aria-hidden="true" />}
          Decline
        </button>
        <button
          type="button"
          className="btn btn-primary btn-sm"
          disabled={Boolean(busy)}
          onClick={() =>
            run('confirm', () => act((api) => api.post(`/sharing/requests/${request.id}/confirm`), { pull: true }), 'Payment confirmed and recorded')
          }
        >
          {busy === 'confirm' ? <Spinner className="size-4" label="Confirming" /> : <Check className="size-4" strokeWidth={1.5} aria-hidden="true" />}
          Confirm
        </button>
      </div>
    </div>
  );
}

/** Someone wants to share their loans with you. */
export function InviteCard({ invite }) {
  const { act } = useSharing();
  const [busy, run] = useAction();
  return (
    <div className="card p-4">
      <p className="text-[15px]">
        <span className="font-medium">{invite.from.name}</span> wants to share the loans between you
      </p>
      <p className="mt-1 truncate text-sm text-fg-3">{invite.from.email}</p>
      <p className="mt-2 text-sm text-fg-2">You will see what they recorded and can settle from your account. They confirm each payment.</p>
      <p className="mt-2 text-sm text-fg-2">These loans count in your balance. If you already recorded them yourself, delete your copies after accepting so they aren't counted twice.</p>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          disabled={Boolean(busy)}
          onClick={() => run('decline', () => act((api) => api.delete(`/sharing/links/${invite.id}`)), 'Invite declined')}
        >
          Decline
        </button>
        <button
          type="button"
          className="btn btn-primary btn-sm"
          disabled={Boolean(busy)}
          onClick={() => run('accept', () => act((api) => api.post(`/sharing/links/${invite.id}/accept`)), `Loans with ${invite.from.name} are now shared`)}
        >
          {busy === 'accept' && <Spinner className="size-4" label="Accepting" />}
          Accept
        </button>
      </div>
    </div>
  );
}

/** Invites and payments waiting for this user, for the People screen. */
export function WaitingForYou() {
  const { invites, incoming } = useSharing();
  if (!invites.length && !incoming.length) return null;
  return (
    <section aria-labelledby="waiting-title" className="mb-8">
      <h2 id="waiting-title" className="mb-3 text-[17px] font-medium">
        Waiting for you
      </h2>
      <div className="space-y-3">
        {invites.map((i) => (
          <InviteCard key={i.id} invite={i} />
        ))}
        {incoming.map((r) => (
          <IncomingRequest key={r.id} request={r} />
        ))}
      </div>
    </section>
  );
}

/** People who shared their loans with you, linking to each shared ledger. */
export function SharedWithYou() {
  const { shared, sharedLoans } = useSharing();
  const currency = useCurrency();
  if (!shared.length) return null;
  const converted = new Map(sharedLoans.loans.map((l) => [l.id, l]));
  return (
    <section aria-labelledby="shared-title" className="mt-8">
      <h2 id="shared-title" className="mb-3 text-[17px] font-medium">
        Shared with you
      </h2>
      <p className="-mt-1 mb-3 text-sm text-fg-3">These count in your balance, at today's rate when kept in another currency</p>
      <div className="list">
        {shared.map((s) => {
          const youOwe = s.loans.filter((l) => l.direction === 'borrowed').reduce((t, l) => t + l.outstanding, 0);
          const owedToYou = s.loans.filter((l) => l.direction === 'lent').reduce((t, l) => t + l.outstanding, 0);
          const net = owedToYou - youOwe;
          // Their currency is not yours: also show it in yours, at today's rate.
          const mine =
            s.owner.currency !== currency && s.loans.every((l) => converted.has(l.id))
              ? s.loans.reduce((t, l) => t + (l.direction === 'lent' ? 1 : -1) * converted.get(l.id).outstanding, 0)
              : null;
          return (
            <Link key={s.linkId} to={`/shared/${s.linkId}`} className="row-link flex min-h-16 items-center gap-3 px-4 py-3">
              <UserCheck className="size-[18px] shrink-0 text-fg-3" strokeWidth={1.5} aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{s.owner.name}</span>
                <span className="block text-sm text-fg-3">
                  {s.loans.length} {s.loans.length === 1 ? 'loan' : 'loans'} from their account
                </span>
              </span>
              <span className="text-right">
                <span className="block text-xs text-fg-3">{net > 0 ? 'owes you' : net < 0 ? 'you owe' : 'settled'}</span>
                <span className={net > 0 ? 'num text-lent' : net < 0 ? 'num text-borrowed' : 'num text-fg-3'}>{formatMoney(Math.abs(net), s.owner.currency)}</span>
                {mine !== null && net !== 0 && <span className="num block text-xs text-fg-3">≈ {formatMoney(Math.abs(mine), currency)}</span>}
              </span>
              <ChevronRight className="size-4 shrink-0 text-fg-3" strokeWidth={1.5} aria-hidden="true" />
            </Link>
          );
        })}
      </div>
    </section>
  );
}

/** On a person's page: link them to their SpendWise account, or show the link. */
export function LinkAccountCard({ person }) {
  const { links, available, loaded, act } = useSharing();
  const [busy, run] = useAction();
  const [inviting, setInviting] = useState(false);
  const [email, setEmail] = useState('');
  const [error, setError] = useState(null);
  const [confirmStop, setConfirmStop] = useState(false);
  const link = links.find((l) => l.personId === person.id);
  const first = person.name.split(' ')[0];

  if (!available || !loaded) {
    return (
      <p className="card flex items-center gap-3 p-4 text-sm text-fg-2">
        <Link2 className="size-[18px] shrink-0 text-fg-3" strokeWidth={1.5} aria-hidden="true" />
        {available ? 'Checking linked account…' : `Connect to the internet to link ${first}'s SpendWise account`}
      </p>
    );
  }

  async function sendInvite(e) {
    e.preventDefault();
    const value = email.trim();
    if (!/^\S+@\S+\.\S+$/.test(value)) return setError('Enter an email address like name@example.com');
    setError(null);
    await run(
      'invite',
      async () => {
        await act((api) => api.post('/sharing/links', { personId: person.id, email: value }));
        setInviting(false);
      },
      `Invite sent to ${value}`,
    );
  }

  return (
    <div className="card p-4">
      <div className="flex items-start gap-3">
        <Link2 className="mt-0.5 size-[18px] shrink-0 text-fg-3" strokeWidth={1.5} aria-hidden="true" />
        <div className="min-w-0 flex-1">
          {!link && (
            <>
              <p className="font-medium">Settle from {first}'s account</p>
              <p className="mt-1 text-sm text-fg-2">Link {first}'s SpendWise account so they can see these loans and send payments for you to confirm</p>
            </>
          )}
          {link?.status === 'pending' && (
            <>
              <p className="font-medium">Invite sent</p>
              <p className="mt-1 text-sm break-words text-fg-2">
                {first} sees it after signing in with <span className="text-fg">{link.email}</span>
              </p>
            </>
          )}
          {link?.status === 'accepted' && (
            <>
              <p className="font-medium">Linked to {first}'s account</p>
              <p className="mt-1 text-sm break-words text-fg-2">
                <span className="text-fg">{link.email}</span> can see your loans with {first} and send payments for you to confirm
              </p>
            </>
          )}
        </div>
      </div>
      <div className="mt-4 flex justify-end gap-2">
        {!link && (
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              setEmail('');
              setError(null);
              setInviting(true);
            }}
          >
            <Mail className="size-4" strokeWidth={1.5} aria-hidden="true" /> Link account
          </button>
        )}
        {link && (
          <button type="button" className="btn btn-ghost btn-sm" disabled={Boolean(busy)} onClick={() => setConfirmStop(true)}>
            {link.status === 'pending' ? 'Cancel invite' : 'Stop sharing'}
          </button>
        )}
      </div>

      <Sheet open={inviting} onClose={() => setInviting(false)} title={`Link ${first}'s account`} description={`${first} gets an invite the next time they open SpendWise with this email`}>
        <form onSubmit={sendInvite} noValidate className="space-y-5">
          <TextField label={`${first}'s SpendWise email`} type="email" inputMode="email" autoComplete="off" value={email} onChange={(v) => { setEmail(v); setError(null); }} error={error} required />
          <p className="text-sm text-fg-3">They see the amounts and dates of your loans with them, not your notes</p>
          <button type="submit" className="btn btn-primary w-full" disabled={busy === 'invite'}>
            {busy === 'invite' && <Spinner className="size-4" label="Sending" />}
            Send invite
          </button>
        </form>
      </Sheet>

      <ConfirmSheet
        open={confirmStop}
        onClose={() => setConfirmStop(false)}
        title={link?.status === 'pending' ? 'Cancel this invite?' : `Stop sharing with ${first}?`}
        message={
          link?.status === 'pending'
            ? `${first} won't see the invite any more.`
            : `${first} can no longer see these loans. Payments waiting for your confirmation are dropped. Repayments you already confirmed stay.`
        }
        confirmLabel={link?.status === 'pending' ? 'Cancel invite' : 'Stop sharing'}
        onConfirm={async () => {
          await act((api) => api.delete(`/sharing/links/${link.id}`));
        }}
      />
    </div>
  );
}
