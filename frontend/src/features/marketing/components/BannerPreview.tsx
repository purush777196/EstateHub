import React from 'react';
import { Calendar, ImageIcon, MapPin } from 'lucide-react';
import { Badge } from '@/components/ui';
import {
  BANNER_PLACEMENTS,
  type BannerPlacement,
} from '@/features/marketing/services/advertisement.service';
import { formatINR } from '@/utils';

export interface BannerPreviewProps {
  title: string;
  description: string;
  placement: BannerPlacement;
  imageUrl?: string;
  propertyTitle?: string;
  propertyCity?: string;
  propertyPrice?: number;
  startDate?: string;
  endDate?: string;
}

export const BannerPreview: React.FC<BannerPreviewProps> = ({
  title,
  description,
  placement,
  imageUrl,
  propertyTitle,
  propertyCity,
  propertyPrice,
  startDate,
  endDate,
}) => {
  const placementLabel =
    BANNER_PLACEMENTS.find((p) => p.value === placement)?.label ?? placement;

  return (
    <div
      className="overflow-hidden rounded-2xl border border-slate-200 bg-gradient-to-r from-[#0F172A] to-emerald-950 text-white shadow-soft dark:border-slate-700"
      data-testid="banner-preview-card"
    >
      <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
        <div className="h-24 w-full shrink-0 overflow-hidden rounded-xl border border-white/10 bg-slate-900/70 sm:w-40">
          {imageUrl ? (
            <img
              src={imageUrl}
              alt={title || 'Advertisement banner preview'}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center gap-1 text-xs text-slate-400">
              <ImageIcon className="h-5 w-5" />
              <span>No Banner Selected</span>
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="gold">{placementLabel}</Badge>
            {propertyPrice !== undefined && propertyPrice > 0 && (
              <span className="text-xs font-semibold text-emerald-300">
                {formatINR(propertyPrice)}
              </span>
            )}
          </div>

          <h4 className="truncate font-display text-base font-bold text-white">
            {title || 'Untitled Advertisement Banner'}
          </h4>

          <p className="line-clamp-2 text-xs text-slate-300">
            {description || 'Banner preview description will appear here.'}
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-0.5 text-[11px] text-slate-300">
            {propertyTitle && (
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3 w-3 text-emerald-400" />
                {propertyTitle}
                {propertyCity ? ` (${propertyCity})` : ''}
              </span>
            )}
            {startDate && endDate && (
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3 w-3 text-amber-400" />
                {startDate} to {endDate}
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
