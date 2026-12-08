import { LogoMark } from './Logo.jsx';
import { Spinner } from './ui.jsx';

/** Opening screen: the bahi maroon, the mark and the name, so the app is known at a glance. */
export default function Splash({ message = 'Loading' }) {
  return (
    <div className="grid min-h-dvh place-items-center bg-bahi p-6 text-cover-ink">
      <div className="flex flex-col items-center gap-5 text-center">
        <LogoMark className="size-16 rounded-[18px] ring-1 ring-white/10" />
        <div>
          <p className="font-display text-[28px] leading-none font-semibold tracking-[-0.01em]">SpendWise</p>
          <p lang="ne" className="mt-2 text-[15px] opacity-80">
            हिसाब किताब
          </p>
        </div>
        <div className="flex items-center gap-2 text-sm opacity-80">
          <Spinner className="size-4" label={message} />
          {message}
        </div>
      </div>
    </div>
  );
}
