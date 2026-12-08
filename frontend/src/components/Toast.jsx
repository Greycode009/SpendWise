import { createContext, useCallback, useContext, useRef, useState } from 'react';
import { CircleCheck, CloudOff, TriangleAlert, RotateCw } from 'lucide-react';
import { cx } from '../utils/format.js';

const ToastContext = createContext(() => {});

const ICONS = { success: CircleCheck, offline: CloudOff, error: TriangleAlert, update: RotateCw };

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const seq = useRef(0);

  const show = useCallback((message, { tone = 'success', duration } = {}) => {
    const id = ++seq.current;
    setToasts((t) => [...t.slice(-2), { id, message, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), duration ?? (tone === 'error' ? 5000 : 2800));
  }, []);

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-24 z-[60] flex flex-col items-center gap-2 px-4 lg:bottom-8" role="status" aria-live="polite" aria-atomic="false">
        {toasts.map((t) => {
          const Icon = ICONS[t.tone] || CircleCheck;
          return (
            <div
              key={t.id}
              role={t.tone === 'error' ? 'alert' : undefined}
              className="animate-sheet pointer-events-auto flex max-w-sm items-center gap-2 rounded-lg bg-primary px-4 py-3 text-sm font-medium text-primary-fg shadow-[0_8px_24px_rgb(0_0_0/0.16)]"
            >
              <Icon className={cx('size-4 shrink-0', t.tone === 'error' && 'text-[#ff9ea1] dark:text-danger')} strokeWidth={1.75} aria-hidden="true" />
              {t.message}
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
