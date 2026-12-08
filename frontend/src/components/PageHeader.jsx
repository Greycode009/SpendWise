import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import SyncBadge from './SyncBadge.jsx';
import { cx } from '../utils/format.js';
import { goBack } from '../utils/nav.js';

/**
 * Page title row. On phones it also shows the sync badge (the desktop sidebar
 * shows it instead). `back` renders a back arrow.
 */
export default function PageHeader({ title, subtitle, back, actions, className }) {
  const navigate = useNavigate();
  // Each screen names the browser tab, which screen readers also announce.
  useEffect(() => {
    if (typeof title === 'string') document.title = `${title} · SpendWise`;
  }, [title]);
  return (
    <header className={cx('mb-6 flex min-h-12 items-center gap-3', className)}>
      {back && (
        <button
          type="button"
          onClick={() => goBack(navigate, typeof back === 'string' ? back : '/')}
          className="btn btn-ghost btn-icon -ml-2 shrink-0"
          aria-label="Go back"
        >
          <ArrowLeft className="size-5" strokeWidth={1.5} />
        </button>
      )}
      <div className="title-margin min-w-0 flex-1">
        <h1 className="font-display truncate text-[24px] leading-tight font-medium tracking-[-0.01em] sm:text-[30px]">{title}</h1>
        {subtitle && <p className="mt-1 truncate text-sm text-fg-2">{subtitle}</p>}
      </div>
      {actions}
      {/* Detail screens (with a back arrow) skip the badge to leave room for the title and actions. */}
      {!back && <SyncBadge className="shrink-0 lg:hidden" />}
    </header>
  );
}
