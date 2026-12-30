import React from 'react';
import { ArrowLeftRight } from 'lucide-react';
import { usePropertyComparison } from '@/features/buyer/hooks/usePropertyComparison';
import { cn } from '@/utils';

export interface CompareButtonProps {
  propertyId: string;
  className?: string;
  size?: 'sm' | 'md';
  showLabel?: boolean;
}

export const CompareButton: React.FC<CompareButtonProps> = ({
  propertyId,
  className,
  size = 'md',
  showLabel = false,
}) => {
  const { isCompared, toggleComparison } = usePropertyComparison();
  const compared = isCompared(propertyId);

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    toggleComparison(propertyId);
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-label={compared ? 'Remove from comparison' : 'Compare property'}
      aria-pressed={compared}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full backdrop-blur-md transition',
        size === 'sm' ? 'p-1.5 text-xs' : 'p-2 text-xs',
        showLabel && 'px-3',
        compared
          ? 'bg-[#D4AF37] text-[#0F172A] hover:bg-amber-400'
          : 'bg-slate-900/60 text-white hover:bg-slate-900/80',
        className,
      )}
    >
      <ArrowLeftRight className="h-4 w-4" />
      {showLabel && <span>{compared ? 'Comparing' : 'Compare'}</span>}
    </button>
  );
};
