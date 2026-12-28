import React from 'react';
import { Link } from 'react-router-dom';
import { AlertOctagon, Lock } from 'lucide-react';
import { Button, Card } from '@/components/ui';

export const NotFoundPage: React.FC = () => (
  <div className="flex min-h-[70vh] items-center justify-center p-6">
    <Card className="max-w-md space-y-4 text-center">
      <AlertOctagon className="mx-auto h-12 w-12 text-[#D4AF37]" />
      <h1 className="font-display text-3xl font-extrabold">404 — Page Not Found</h1>
      <p className="text-sm text-slate-500">
        The EstateHub route you requested could not be found.
      </p>
      <div className="flex justify-center gap-3">
        <Link to="/"><Button variant="secondary">Go Home</Button></Link>
        <Link to="/buy"><Button variant="outline">Browse Properties</Button></Link>
      </div>
    </Card>
  </div>
);

export const UnauthorizedPage: React.FC = () => (
  <div className="flex min-h-[70vh] items-center justify-center p-6">
    <Card className="max-w-md space-y-4 text-center">
      <Lock className="mx-auto h-12 w-12 text-[#DC2626]" />
      <h1 className="font-display text-2xl font-extrabold">Simulated Role Access Guard</h1>
      <p className="text-sm text-slate-500">
        Your current demo role does not match this dashboard. Note: frontend route guards are simulated—switch roles anytime to preview any workspace.
      </p>
      <div className="flex justify-center gap-3">
        <Link to="/role-select"><Button variant="secondary">Switch Demo Role</Button></Link>
        <Link to="/"><Button variant="outline">Public Home</Button></Link>
      </div>
    </Card>
  </div>
);
