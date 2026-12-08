import { useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Trash2, ReceiptText } from 'lucide-react';
import { PAYMENT_METHOD_LABELS } from '@spendwise/shared';
import LockNote from '../components/LockNote.jsx';
import PageHeader from '../components/PageHeader.jsx';
import TransactionForm from '../components/TransactionForm.jsx';
import { CategoryIcon, ConfirmSheet, EmptyState, FitMoney, Pill, Skeleton } from '../components/ui.jsx';
import { useToast } from '../components/Toast.jsx';
import { useData } from '../hooks/useData.jsx';
import { useEditLock } from '../hooks/useEditLock.js';
import { useCategoryMap, useTransaction } from '../hooks/useFinance.js';
import { formatDate } from '../utils/format.js';
import { goBack } from '../utils/nav.js';

/** A saved entry after its edit window: shown, never changed. */
function EntryView({ tx, category }) {
  const income = tx.type === 'income';
  const rows = [
    ['Category', category?.name ?? 'Uncategorized'],
    ['Date', formatDate(tx.date)],
    tx.paymentMethod && ['Paid with', PAYMENT_METHOD_LABELS[tx.paymentMethod] ?? tx.paymentMethod],
    tx.description && ['Description', tx.description],
    tx.note && ['Note', tx.note],
  ].filter(Boolean);
  return (
    <div className="card p-6">
      <div className="flex items-center gap-3">
        <CategoryIcon category={category} />
        <p className="text-sm text-fg-2">{income ? 'Money in' : 'Money out'}</p>
      </div>
      <span className="mt-4 block">
        <FitMoney value={income ? tx.amount : -tx.amount} max={40} signed={income} className={income ? 'text-income' : 'text-expense'} />
      </span>
      <dl className="mt-6 space-y-3 border-t border-dashed border-line-strong pt-4 text-[15px]">
        {rows.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-4">
            <dt className="text-fg-2">{label}</dt>
            <dd className="min-w-0 text-right break-words">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export default function TransactionDetail() {
  const { id } = useParams();
  const tx = useTransaction(id);
  const categories = useCategoryMap();
  const lock = useEditLock('transactions', tx);
  const { remove } = useData();
  const navigate = useNavigate();
  const toast = useToast();
  const [confirm, setConfirm] = useState(false);
  const deleted = useRef(false);

  if (tx === undefined || (!tx && deleted.current)) {
    return (
      <div className="mx-auto max-w-lg" aria-busy="true">
        <Skeleton className="h-96" />
      </div>
    );
  }
  if (!tx) {
    return (
      <div className="mx-auto max-w-lg">
        <PageHeader title="Entry not found" back="/transactions" />
        <EmptyState icon={ReceiptText} title="This entry no longer exists" text="It may have been deleted on another device" />
      </div>
    );
  }

  const label = tx.type === 'income' ? 'income' : 'expense';
  return (
    <div className="mx-auto max-w-lg">
      <PageHeader
        title={lock.edit ? `Edit ${label}` : tx.type === 'income' ? 'Income' : 'Expense'}
        back="/transactions"
        actions={
          lock.delete && (
            <button type="button" className="btn btn-danger-ghost btn-icon" onClick={() => setConfirm(true)} aria-label="Delete entry">
              <Trash2 className="size-5" strokeWidth={1.5} />
            </button>
          )
        }
      />
      <div className="-mt-2 mb-6 space-y-2">
        {tx._status !== 'synced' && (
          <Pill tone={tx._status === 'failed' ? 'failed' : 'pending'}>
            {tx._status === 'failed' ? 'Sync failed, see Sync status' : 'Saved on this device, waiting to sync'}
          </Pill>
        )}
        <LockNote left={lock.left} window={lock.window} what={tx.type === 'income' ? 'income entry' : 'expense'} />
      </div>
      {lock.edit ? (
        <TransactionForm key={tx.id} type={tx.type} initial={tx} onDone={() => goBack(navigate, '/transactions')} submitLabel="Save changes" />
      ) : (
        <EntryView tx={tx} category={categories.get(tx.categoryId)} />
      )}
      <ConfirmSheet
        open={confirm && lock.delete}
        onClose={() => setConfirm(false)}
        title="Delete this entry?"
        message="It is removed from this device now and from your other devices when they sync."
        onConfirm={async () => {
          deleted.current = true;
          try {
            await remove('transactions', tx.id);
          } catch (err) {
            deleted.current = false;
            throw err;
          }
          toast('Entry deleted');
          goBack(navigate, '/transactions');
        }}
      />
    </div>
  );
}
