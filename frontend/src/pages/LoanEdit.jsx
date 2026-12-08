import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { HandCoins, Lock } from 'lucide-react';
import PageHeader from '../components/PageHeader.jsx';
import LoanForm from '../components/LoanForm.jsx';
import { EmptyState, Segmented, Skeleton } from '../components/ui.jsx';
import { useEditLock } from '../hooks/useEditLock.js';
import { useLoan } from '../hooks/useFinance.js';
import { goBack } from '../utils/nav.js';

export default function LoanEdit() {
  const { id } = useParams();
  const loan = useLoan(id);
  const navigate = useNavigate();
  const [direction, setDirection] = useState(null);
  const lock = useEditLock('loans', loan);

  if (loan === undefined) return <Skeleton className="mx-auto h-96 max-w-lg" />;
  if (!loan) {
    return (
      <div className="mx-auto max-w-lg">
        <PageHeader title="Loan not found" back="/people" />
        <EmptyState icon={HandCoins} title="This loan no longer exists" text="It may have been deleted on another device" />
      </div>
    );
  }
  if (!lock.edit) {
    return (
      <div className="mx-auto max-w-lg">
        <PageHeader title="Edit loan" back={`/loans/${id}`} />
        <EmptyState icon={Lock} title="This loan is locked" text="Loans can only be changed for 5 minutes after saving. You can still record money against it." />
      </div>
    );
  }
  const dir = direction || loan.direction;

  return (
    <div className="mx-auto max-w-lg">
      <PageHeader title="Edit loan" back={`/loans/${id}`} />
      <Segmented
        label="Direction"
        className="mb-6"
        value={dir}
        onChange={setDirection}
        options={[
          { value: 'lent', label: 'I lent' },
          { value: 'borrowed', label: 'I borrowed' },
        ]}
      />
      <LoanForm
        key={loan.id}
        direction={dir}
        initial={loan}
        minAmount={loan.repaid}
        submitLabel="Save changes"
        onDone={() => goBack(navigate, `/loans/${id}`)}
      />
    </div>
  );
}
