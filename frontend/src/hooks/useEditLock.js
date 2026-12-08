import { useEffect, useState } from 'react';
import { editTimeLeft, editWindow, recordPermissions } from '@spendwise/shared';

/**
 * What a saved record still allows, updated every second until it locks.
 * @returns {{ edit: boolean, delete: boolean, left: number, window: number }}
 */
export function useEditLock(entity, record) {
  const createdAt = record?.createdAt;
  const windowMs = editWindow(entity, record);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    setNow(Date.now());
    if (!createdAt || editTimeLeft(createdAt, Date.now(), windowMs) === 0) return undefined;
    const timer = setInterval(() => {
      const t = Date.now();
      setNow(t);
      if (editTimeLeft(createdAt, t, windowMs) === 0) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
  }, [createdAt, windowMs]);

  return { ...recordPermissions(entity, record, now), left: editTimeLeft(createdAt, now, windowMs), window: windowMs };
}
