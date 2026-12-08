import { useId } from 'react';
import { LIVE_COLOURS, markArt, markSvg } from '../brand/mark.js';
import { cx } from '../utils/format.js';

/** SpendWise mark: the bahi-khata tied with its string, in the chosen brand colour (matches the app icon). */
export function LogoMark({ className }) {
  const clip = useId();
  return (
    <svg viewBox="0 0 64 64" className={cx('shrink-0', className)} aria-hidden="true">
      <clipPath id={clip}>
        <rect width="64" height="64" rx="14" />
      </clipPath>
      {/* markArt output is built from constants in brand/, never user input */}
      <g clipPath={`url(#${clip})`}>
        <rect width="64" height="64" style={{ fill: LIVE_COLOURS.cover }} />
        <g dangerouslySetInnerHTML={{ __html: markArt(LIVE_COLOURS) }} />
      </g>
    </svg>
  );
}

/** The mark in a fixed palette, for the brand picker in Settings. */
export function BrandMark({ brand, className }) {
  return <img src={`data:image/svg+xml,${encodeURIComponent(markSvg(brand))}`} alt="" className={cx('shrink-0', className)} />;
}

export default function Logo({ className, textClass, markClass }) {
  return (
    <span className={cx('inline-flex items-center gap-2', className)}>
      <LogoMark className={cx('size-7 rounded-[8px]', markClass)} />
      <span className={cx('font-display text-[19px] leading-none font-semibold tracking-[-0.01em]', textClass)}>SpendWise</span>
    </span>
  );
}
