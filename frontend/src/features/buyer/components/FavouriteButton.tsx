import React from 'react';
import { Heart } from 'lucide-react';
import { useFavourites } from '@/features/buyer/hooks/useFavourites';
import { cn } from '@/utils';

export interface FavouriteButtonProps {
  propertyId: string;
  className?: string;
  size?: 'sm' | 'md';
  showLabel?: boolean;
}

export const FavouriteButton: React.FC<FavouriteButtonProps> = ({
  propertyId,
  className,
  size = 'md',
  showLabel = false,
}) => {
  const { isFavourite, isPending, toggleFavourite } = useFavourites();
  const saved = isFavourite(propertyId);
  const pending = isPending(propertyId);

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    void toggleFavourite(propertyId);
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={pending}
      aria-label={saved ? 'Remove from saved properties' : 'Save property'}
      aria-pressed={saved}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full backdrop-blur-md transition disabled:pointer-events-none disabled:opacity-60',
        size === 'sm' ? 'p-1.5 text-xs' : 'p-2 text-xs',
        showLabel && 'px-3',
        saved
          ? 'bg-rose-500 text-white hover:bg-rose-600'
          : 'bg-slate-900/60 text-white hover:bg-slate-900/80',
        className,
      )}
    >
      <Heart className={cn('h-4 w-4', saved && 'fill-current')} />
      {showLabel && <span>{saved ? 'Saved' : 'Save'}</span>}
    </button>
  );
};
