import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import PageHeader from '../components/PageHeader.jsx';
import { CategorySheet } from '../components/sheets.jsx';
import { CategoryIcon, ConfirmSheet, Section, Skeleton } from '../components/ui.jsx';
import { useToast } from '../components/Toast.jsx';
import { useData } from '../hooks/useData.jsx';
import { useCategories } from '../hooks/useFinance.js';

export default function Categories() {
  const categories = useCategories();
  const { remove } = useData();
  const toast = useToast();
  const [editing, setEditing] = useState(null); // category | 'new' | null
  const [deleting, setDeleting] = useState(null);

  const groups = [
    { type: 'expense', title: 'Expense categories' },
    { type: 'income', title: 'Income categories' },
  ];

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader
        title="Categories"
        back="/settings"
        actions={
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setEditing('new')}>
            <Plus className="size-4" strokeWidth={1.75} aria-hidden="true" /> New
          </button>
        }
      />
      <div className="space-y-8">
        {groups.map((g) => {
          const list = (categories || []).filter((c) => c.type === g.type);
          return (
            <Section key={g.type} title={g.title}>
              {!categories ? (
                <Skeleton className="h-40" />
              ) : list.length === 0 ? (
                <p className="card p-4 text-sm text-fg-2">No {g.type} categories</p>
              ) : (
                <div className="list">
                  {list.map((c) => (
                    <div key={c.id} className="flex min-h-14 items-center gap-2 pr-2">
                      <button
                        type="button"
                        className="row-link flex min-w-0 flex-1 items-center gap-3 self-stretch py-2 pl-4 text-left"
                        onClick={() => setEditing(c)}
                        aria-label={`Edit ${c.name}`}
                      >
                        <CategoryIcon category={c} size="sm" />
                        <span className="truncate">{c.name}</span>
                      </button>
                      <button type="button" className="btn btn-ghost btn-icon size-9 text-fg-3" onClick={() => setDeleting(c)} aria-label={`Delete ${c.name}`}>
                        <Trash2 className="size-4" strokeWidth={1.5} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </Section>
          );
        })}
      </div>

      <CategorySheet open={Boolean(editing)} onClose={() => setEditing(null)} category={editing === 'new' ? null : editing} />
      <ConfirmSheet
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        title={`Delete ${deleting?.name ?? 'category'}?`}
        message="Existing entries in this category are kept and show as uncategorized."
        onConfirm={async () => {
          await remove('categories', deleting.id);
          toast('Category deleted');
        }}
      />
    </div>
  );
}
