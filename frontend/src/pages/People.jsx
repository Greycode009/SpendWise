import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowDownLeft, ArrowUpRight, ChevronRight, UserPlus, Users } from 'lucide-react';
import PageHeader from '../components/PageHeader.jsx';
import { PersonSheet } from '../components/sheets.jsx';
import { SharedWithYou, WaitingForYou } from '../components/sharing.jsx';
import { Avatar, EmptyState, FitMoney, Money, Segmented, Skeleton } from '../components/ui.jsx';
import { usePeople, usePersonBalances } from '../hooks/useFinance.js';
import { useSharing } from '../hooks/useSharing.jsx';
import { cx } from '../utils/format.js';

export default function People() {
  const people = usePeople();
  const balances = usePersonBalances();
  const { sharedLoans } = useSharing();
  const navigate = useNavigate();
  const [adding, setAdding] = useState(false);
  const [filter, setFilter] = useState('active');

  const rows = useMemo(() => {
    if (!people || !balances) return [];
    return people
      .map((p) => ({ ...p, balance: balances.get(p.id) }))
      .filter((p) => filter === 'all' || p.balance?.activeLoans > 0)
      .sort((a, b) => Math.abs(b.balance?.net || 0) - Math.abs(a.balance?.net || 0) || a.name.localeCompare(b.name));
  }, [people, balances, filter]);

  const totals = useMemo(() => {
    let owedToMe = 0;
    let iOwe = 0;
    for (const b of balances?.values() || []) {
      owedToMe += b.owedToMe;
      iOwe += b.iOwe;
    }
    // Loans other accounts shared with you, in your currency.
    for (const l of sharedLoans.loans) {
      if (l.direction === 'lent') owedToMe += l.outstanding;
      else iOwe += l.outstanding;
    }
    return { owedToMe, iOwe };
  }, [balances, sharedLoans]);

  return (
    <div>
      <PageHeader
        title="People"
        subtitle="Money lent and borrowed"
        actions={
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setAdding(true)}>
            <UserPlus className="size-4" strokeWidth={1.5} aria-hidden="true" /> Add person
          </button>
        }
      />

      <WaitingForYou />

      <div className="space-y-4">
        <dl className="grid grid-cols-2 gap-4">
          <div className="card p-5">
            <dt className="text-sm text-fg-2">Others owe you</dt>
            <dd>
              <span className="mt-2 block"><FitMoney value={totals.owedToMe} max={24} className="text-lent" /></span>
            </dd>
          </div>
          <div className="card p-5">
            <dt className="text-sm text-fg-2">You owe others</dt>
            <dd>
              <span className="mt-2 block"><FitMoney value={totals.iOwe} max={24} className="text-borrowed" /></span>
            </dd>
          </div>
        </dl>

        <div className="grid grid-cols-2 gap-2">
          <Link to="/add?type=lent" className="btn btn-secondary">
            <ArrowUpRight className="size-4 text-lent" strokeWidth={1.5} aria-hidden="true" /> I lent money
          </Link>
          <Link to="/add?type=borrowed" className="btn btn-secondary">
            <ArrowDownLeft className="size-4 text-borrowed" strokeWidth={1.5} aria-hidden="true" /> I borrowed
          </Link>
        </div>
      </div>

      <div className="mt-8">
        <Segmented
          label="Show"
          size="sm"
          className="mb-4 sm:w-80"
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'active', label: 'Open balance' },
            { value: 'all', label: 'Everyone' },
          ]}
        />

        {!people ? (
          <Skeleton className="h-40" />
        ) : rows.length === 0 ? (
          <EmptyState
            icon={Users}
            title={filter === 'active' && people.length ? 'All settled up' : 'No people yet'}
            text={filter === 'active' && people.length ? 'Nobody owes you and you owe nobody' : 'Add friends or family to keep track of money you lend or borrow'}
            action={
              <button type="button" className="btn btn-primary" onClick={() => setAdding(true)}>
                <UserPlus className="size-4" strokeWidth={1.5} aria-hidden="true" /> Add person
              </button>
            }
          />
        ) : (
          <div className="list">
            {rows.map((p) => {
              const net = p.balance?.net || 0;
              return (
                <Link key={p.id} to={`/people/${p.id}`} className="row-link flex min-h-16 items-center gap-3 px-4 py-3">
                  <Avatar name={p.name} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{p.name}</p>
                    <p className="truncate text-sm text-fg-3">
                      {p.balance?.activeLoans ? `${p.balance.activeLoans} open ${p.balance.activeLoans === 1 ? 'loan' : 'loans'}` : p.balance?.totalLoans ? 'Settled up' : 'No loans yet'}
                    </p>
                  </div>
                  <div className="text-right">
                    {net !== 0 ? (
                      <>
                        <p className="text-xs text-fg-3">{net > 0 ? 'owes you' : 'you owe'}</p>
                        <Money value={Math.abs(net)} className={cx('text-[15px]', net > 0 ? 'text-lent' : 'text-borrowed')} />
                      </>
                    ) : p.balance?.totalLoans ? (
                      <span className="stamp text-income">Settled</span>
                    ) : null}
                  </div>
                  <ChevronRight className="size-4 text-fg-3" strokeWidth={1.5} aria-hidden="true" />
                </Link>
              );
            })}
          </div>
        )}
      </div>

      <SharedWithYou />

      <PersonSheet open={adding} onClose={() => setAdding(false)} onSaved={(p) => navigate(`/people/${p.id}`)} />
    </div>
  );
}
