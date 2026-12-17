// Member 3 - Module 3: heart button to save a pharmacy or medicine to the patient's favourites.
import { cx } from './ui';

export default function FavouriteButton({ active, onClick, label = 'favourites', className }) {
  return (
    <button
      type="button"
      onClick={(e) => { e.preventDefault(); e.stopPropagation(); onClick(); }}
      aria-pressed={active}
      aria-label={active ? `Remove from ${label}` : `Add to ${label}`}
      title={active ? 'Saved to favourites' : 'Save to favourites'}
      className={cx(
        'inline-flex h-9 w-9 items-center justify-center rounded-full border text-lg leading-none transition',
        active ? 'border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100' : 'border-slate-300 bg-white text-slate-400 hover:border-rose-300 hover:text-rose-500',
        className
      )}
    >
      {active ? '♥' : '♡'}
    </button>
  );
}
