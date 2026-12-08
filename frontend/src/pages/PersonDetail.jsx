import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowDownLeft, ArrowUpRight, Pencil, Phone, Trash2, UserX } from 'lucide-react';
import PageHeader from '../components/PageHeader.jsx';
import { LoanRow } from '../components/rows.jsx';
import { PersonSheet } from '../components/sheets.jsx';
import { IncomingRequest, LinkAccountCard } from '../components/sharing.jsx';
import { useSharing } from '../hooks/useSharing.jsx';
import { Avatar, ConfirmSheet, EmptyState, FitMoney, Money, Section, Sheet, Skeleton } from '../components/ui.jsx';
import { isLocked } from '@spendwise/shared';
import { useToast } from '../components/Toast.jsx';
import { useData } from '../hooks/useData.jsx';
import { useLoans, usePerson } from '../hooks/useFinance.js';
import { cx } from '../utils/format.js';

export default function PersonDetail() {
  const { id } = useParams();
  const person = usePerson(id);
  const loans = useLoans();
  const { incoming } = useSharing();
  const { remove } = useData();
  const navigate = useNavigate();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState(false);

  const { open, settled, owedToMe, iOwe } = useMemo(() => {
    const mine = (loans || []).filter((l) => l.personId === id);
    return {
      open: mine.filter((l) => l.outstanding > 0),
      settled: mine.filter((l) => l.outstanding === 0),
      owedToMe: mine.filter((l) => l.direction === 'lent').reduce((s, l) => s + l.outstanding, 0),
      iOwe: mine.filter((l) => l.direction === 'borrowed').reduce((s, l) => s + l.outstanding, 0),
    };
  }, [loans, id]);

  if (person === undefined) return <Skeleton className="mx-auto h-64 max-w-2xl" />;
  if (!person) {
    return (
      <div className="mx-auto max-w-2xl">
        <PageHeader title="Person not found" back="/people" />
        <EmptyState icon={UserX} title="This person no longer exists" text="They may have been deleted on another device" />
      </div>
    );
  }

  const net = owedToMe - iOwe;
  const hasLockedLoan = () => [...open, ...settled].some((l) => isLocked(l.createdAt));
  const first = person.name.split(' ')[0];

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader
        title={person.name}
        back="/people"
        actions={
          <div className="flex gap-1">
            <button type="button" className="btn btn-ghost btn-icon" onClick={() => setEditing(true)} aria-label="Edit person">
              <Pencil className="size-5" strokeWidth={1.5} />
            </button>
            <button type="button" className="btn btn-danger-ghost btn-icon" onClick={() => setConfirm(true)} aria-label="Delete person">
              <Trash2 className="size-5" strokeWidth={1.5} />
            </button>
          </div>
        }
      />

      <div className="space-y-4">
        <div className="card flex items-center gap-4 p-6">
          <Avatar name={person.name} size="lg" />
          <div className="min-w-0 flex-1">
            <p className="text-sm text-fg-2">{net > 0 ? `${first} owes you` : net < 0 ? `You owe ${first}` : 'All settled'}</p>
            <span className="mt-2 block"><FitMoney value={Math.abs(net)} max={32} className={net > 0 ? 'text-lent' : net < 0 ? 'text-borrowed' : 'text-fg-3'} /></span>
            {owedToMe > 0 && iOwe > 0 && (
              <p className="mt-1 text-sm text-fg-3">
                They owe you <Money value={owedToMe} /> and you owe them <Money value={iOwe} />
              </p>
            )}
            {person.phone && (
              <a href={`tel:${person.phone}`} className="mt-2 inline-flex items-center gap-2 text-sm text-accent-ink underline-offset-4 hover:underline">
                <Phone className="size-4" strokeWidth={1.5} aria-hidden="true" /> {person.phone}
              </a>
            )}
            {person.note && <p className="mt-1 text-sm text-fg-2">{person.note}</p>}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <Link to={`/add?type=lent&person=${person.id}`} className="btn btn-secondary">
            <ArrowUpRight className="size-4 text-lent" strokeWidth={1.5} aria-hidden="true" /> Lend
          </Link>
          <Link to={`/add?type=borrowed&person=${person.id}`} className="btn btn-secondary">
            <ArrowDownLeft className="size-4 text-borrowed" strokeWidth={1.5} aria-hidden="true" /> Borrow
          </Link>
        </div>
      </div>

      <div className="mt-8 space-y-8">
        {incoming.some((r) => r.personId === person.id) && (
          <Section title="Payments to confirm">
            <div className="space-y-3">
              {incoming
                .filter((r) => r.personId === person.id)
                .map((r) => (
                  <IncomingRequest key={r.id} request={r} />
                ))}
            </div>
          </Section>
        )}

        <Section title="Open">
          {open.length ? (
            <div className="list">
              {open.map((l) => (
                <LoanRow key={l.id} loan={l} showPerson={false} />
              ))}
            </div>
          ) : (
            <p className="card p-4 text-sm text-fg-2">No open loans with {first}</p>
          )}
        </Section>

        {settled.length > 0 && (
          <Section title="Settled">
            <div className="list">
              {settled.map((l) => (
                <LoanRow key={l.id} loan={l} showPerson={false} />
              ))}
            </div>
          </Section>
        )}

        <Section title="Their SpendWise account">
          <LinkAccountCard person={person} />
        </Section>
      </div>

      <PersonSheet open={editing} onClose={() => setEditing(false)} person={person} />
      {/* Deleting a person deletes their loans, so it waits until none of them is locked. */}
      <Sheet open={confirm && hasLockedLoan()} onClose={() => setConfirm(false)} title={`${person.name} can't be deleted`}>
        <p className="text-[15px] text-fg-2">
          {first} has loans saved more than 5 minutes ago, and saved loans are kept for good. You can still rename {first}.
        </p>
        <button type="button" className="btn btn-secondary mt-6 w-full" onClick={() => setConfirm(false)}>
          Close
        </button>
      </Sheet>
      <ConfirmSheet
        open={confirm && !hasLockedLoan()}
        onClose={() => setConfirm(false)}
        title={`Delete ${person.name}?`}
        message={
          open.length + settled.length
            ? `This also deletes ${open.length + settled.length} ${open.length + settled.length === 1 ? 'loan' : 'loans'} with ${first} and their repayments. This cannot be undone.`
            : 'This cannot be undone.'
        }
        onConfirm={async () => {
          await remove('people', person.id);
          toast('Person deleted');
          navigate('/people', { replace: true });
        }}
      />
    </div>
  );
}
