import React, { useMemo, useState } from 'react';
import { Heart, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PageHeader } from '@/components/common';
import { PropertyCard } from '@/components/property';
import { Badge, Button, EmptyState, ErrorState, Input, Skeleton } from '@/components/ui';
import { useFavourites } from '@/features/buyer/hooks/useFavourites';

export const BuyerFavourites: React.FC = () => {
  const {
    favourites,
    count,
    loading,
    error,
    removeFavourite,
    refreshFavourites,
  } = useFavourites({ autoFetch: true });
  const [search, setSearch] = useState('');

  const filteredFavourites = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return favourites;
    return favourites.filter((property) =>
      `${property.title} ${property.city} ${property.locality}`
        .toLowerCase()
        .includes(query),
    );
  }, [favourites, search]);

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Saved Properties (${count})`}
        subtitle="Manage your favourite residential and commercial listings."
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <Badge variant="gold" className="gap-1.5 px-3 py-1">
              <Heart className="h-3.5 w-3.5 fill-current text-rose-500" />
              <span data-testid="favourites-count">{count} Saved</span>
            </Badge>
            <Input
              aria-label="Filter saved properties"
              placeholder="Filter saved properties..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-64"
            />
          </div>
        }
      />

      {loading ? (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3" aria-label="Loading saved properties">
          <Skeleton className="h-72" />
          <Skeleton className="h-72" />
          <Skeleton className="h-72" />
        </div>
      ) : error ? (
        <ErrorState
          title="Saved Properties Unavailable"
          message={error}
          onRetry={() => void refreshFavourites()}
        />
      ) : favourites.length === 0 ? (
        <EmptyState
          title="No saved properties"
          description="Save properties from the marketplace to revisit and compare them anytime."
          action={
            <Link to="/buyer/discover">
              <Button variant="secondary">Browse Marketplace</Button>
            </Link>
          }
        />
      ) : filteredFavourites.length === 0 ? (
        <EmptyState
          title="No matching saved properties"
          description="Try a different keyword or clear the saved properties filter."
          action={
            <Button variant="outline" onClick={() => setSearch('')}>
              Clear Filter
            </Button>
          }
        />
      ) : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {filteredFavourites.map((property) => (
            <div key={property.id} className="space-y-2">
              <PropertyCard property={property} />
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-full"
                onClick={() => void removeFavourite(property.id)}
              >
                <Trash2 className="h-3.5 w-3.5" /> Remove from Favourites
              </Button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
