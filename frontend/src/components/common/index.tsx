import React, { Component, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Home } from 'lucide-react';
import { ErrorState } from '@/components/ui';

export const BrandLogo: React.FC<{ darkText?: boolean; compact?: boolean }> = ({
  darkText = true,
  compact = false,
}) => (
  <Link to="/" className="inline-flex items-center gap-2.5 focus:outline-none">
    <img src="/logo.svg" alt="EstateHub Logo" className="h-9 w-9 rounded-xl shadow-sm" />
    {!compact && (
      <div className="leading-tight">
        <span
          className={`font-display text-lg font-extrabold tracking-tight ${
            darkText ? 'text-[#0F172A] dark:text-white' : 'text-white'
          }`}
        >
          Estate<span className="text-[#059669]">Hub</span>
        </span>
        <p className="text-[10px] font-medium tracking-wider text-[#D4AF37] uppercase">
          Discover. Invest. Live Better.
        </p>
      </div>
    )}
  </Link>
);

export const Breadcrumbs: React.FC<{
  items: { label: string; to?: string }[];
}> = ({ items }) => (
  <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
    <Link to="/" className="inline-flex items-center gap-1 hover:text-[#059669]">
      <Home className="h-3.5 w-3.5" />
      <span>Home</span>
    </Link>
    {items.map((item, idx) => (
      <React.Fragment key={item.label + idx}>
        <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
        {item.to ? (
          <Link to={item.to} className="hover:text-[#059669]">
            {item.label}
          </Link>
        ) : (
          <span className="font-semibold text-slate-800 dark:text-slate-200">{item.label}</span>
        )}
      </React.Fragment>
    ))}
  </nav>
);

export const PageHeader: React.FC<{
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}> = ({ title, subtitle, actions }) => (
  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
    <div>
      <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
        {title}
      </h1>
      {subtitle && <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{subtitle}</p>}
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
  </div>
);

interface ErrorBoundaryProps {
  children: ReactNode;
}
interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class AppErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error.message };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="mx-auto max-w-xl p-8">
          <ErrorState
            title="View encountered an unexpected error"
            message={this.state.message || 'Please reload or navigate back.'}
            onRetry={() => this.setState({ hasError: false, message: '' })}
          />
        </div>
      );
    }
    return this.props.children;
  }
}

export const SafeImage: React.FC<
  React.ImgHTMLAttributes<HTMLImageElement> & { fallbackSrc?: string }
> = ({ src, fallbackSrc = '/images/property-fallback.svg', alt = 'Property', ...props }) => (
  <img
    src={src || fallbackSrc}
    alt={alt}
    loading="lazy"
    onError={(e) => {
      const target = e.currentTarget;
      if (target.dataset.fallbackApplied) return;
      target.dataset.fallbackApplied = '1';
      target.src = fallbackSrc;
    }}
    {...props}
  />
);
