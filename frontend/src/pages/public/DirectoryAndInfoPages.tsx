import React, { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Building2, CheckCircle2, Mail, MapPin, Phone, Search } from 'lucide-react';
import { toast } from 'sonner';
import { Breadcrumbs, PageHeader, SafeImage } from '@/components/common';
import { AgentCard, BuilderCard, ProjectCard, PropertyCard } from '@/components/property';
import { Badge, Button, Card, ErrorState, Input, ProgressBar, StatusBadge, Textarea } from '@/components/ui';
import { DEMO_BLOG_POSTS, DEMO_FAQS } from '@/data/operations';
import { DEMO_AGENTS, DEMO_BUILDERS } from '@/data/users';
import { useAuthStore } from '@/store/authStore';
import { usePropertyStore } from '@/store/propertyStore';
import { formatINR } from '@/utils';

export const AgentsDirectoryPage: React.FC = () => {
  const [q, setQ] = useState('');
  const filtered = DEMO_AGENTS.filter((a) =>
    `${a.name} ${a.city} ${a.company}`.toLowerCase().includes(q.toLowerCase()),
  );
  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
      <Breadcrumbs items={[{ label: 'Agents' }]} />
      <PageHeader
        title="Real Estate Agent Directory"
        subtitle="Connect with verified demo advisors across 10 Indian cities."
        actions={
          <Input
            placeholder="Filter agents or city..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="w-64"
          />
        }
      />
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.map((a) => (
          <AgentCard key={a.id} agent={a} />
        ))}
      </div>
    </div>
  );
};

export const AgentProfilePage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const agent = DEMO_AGENTS.find((a) => a.id === id);
  const properties = usePropertyStore((s) => s.properties).filter(
    (p) => p.agentId === id && p.listingStatus === 'PUBLISHED',
  );
  if (!agent) {
    return (
      <div className="mx-auto max-w-3xl p-8">
        <ErrorState title="Agent Not Found" message="Requested agent profile does not exist." />
      </div>
    );
  }
  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
      <Breadcrumbs items={[{ label: 'Agents', to: '/agents' }, { label: agent.name }]} />
      <Card className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <img src={agent.avatar} alt={agent.name} className="h-20 w-20 rounded-full" />
          <div>
            <Badge variant="gold">{agent.reraId}</Badge>
            <h1 className="mt-1 font-display text-2xl font-bold">{agent.name}</h1>
            <p className="text-sm text-[#059669]">{agent.company} &bull; {agent.city}</p>
            <p className="mt-1 text-xs text-slate-500">{agent.bio}</p>
          </div>
        </div>
        <div className="space-y-1 text-xs">
          <p className="flex items-center gap-1.5"><Phone className="h-3.5 w-3.5" /> {agent.phone}</p>
          <p className="flex items-center gap-1.5"><Mail className="h-3.5 w-3.5" /> {agent.email}</p>
        </div>
      </Card>
      <h2 className="font-display text-xl font-bold">Assigned Listings ({properties.length})</h2>
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {properties.map((p) => (
          <PropertyCard key={p.id} property={p} />
        ))}
      </div>
    </div>
  );
};

export const BuildersDirectoryPage: React.FC = () => (
  <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
    <Breadcrumbs items={[{ label: 'Builders' }]} />
    <PageHeader
      title="Builders & Developers Directory"
      subtitle="Premier real estate developers delivering residential townships & commercial towers."
    />
    <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {DEMO_BUILDERS.map((b) => (
        <BuilderCard key={b.id} builder={b} />
      ))}
    </div>
  </div>
);

export const BuilderProfilePage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const builder = DEMO_BUILDERS.find((b) => b.id === id);
  const projects = usePropertyStore((s) => s.projects).filter((pr) => pr.builderId === id);
  if (!builder) {
    return (
      <div className="mx-auto max-w-3xl p-8">
        <ErrorState title="Builder Not Found" message="Requested builder profile does not exist." />
      </div>
    );
  }
  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
      <Breadcrumbs items={[{ label: 'Builders', to: '/builders' }, { label: builder.name }]} />
      <Card className="flex items-center gap-4">
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#0F172A] text-[#D4AF37]">
          <Building2 className="h-8 w-8" />
        </div>
        <div>
          <Badge variant="success">{builder.reraId}</Badge>
          <h1 className="mt-1 font-display text-2xl font-bold">{builder.name}</h1>
          <p className="text-xs text-slate-500">{builder.city} &bull; {builder.bio}</p>
        </div>
      </Card>
      <h2 className="font-display text-xl font-bold">Projects by {builder.name}</h2>
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {projects.map((pr) => (
          <ProjectCard key={pr.id} project={pr} />
        ))}
      </div>
    </div>
  );
};

export const ProjectsListingPage: React.FC = () => {
  const projects = usePropertyStore((s) => s.projects);
  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
      <Breadcrumbs items={[{ label: 'New Projects' }]} />
      <PageHeader
        title="New Construction Projects"
        subtitle="Explore ongoing, upcoming, and completed townships with interactive unit booking."
      />
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {projects.map((pr) => (
          <ProjectCard key={pr.id} project={pr} />
        ))}
      </div>
    </div>
  );
};

export const ProjectDetailsPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { projects, projectUnits, bookProjectUnit } = usePropertyStore();
  const currentUser = useAuthStore((s) => s.currentUser);
  const project = projects.find((p) => p.id === id);
  const units = projectUnits.filter((u) => u.projectId === id);

  if (!project) {
    return (
      <div className="mx-auto max-w-3xl p-8">
        <ErrorState title="Project Not Found" message="Construction project could not be located." />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
      <Breadcrumbs items={[{ label: 'Projects', to: '/projects' }, { label: project.name }]} />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <SafeImage src={project.images[0]} alt={project.name} className="h-72 w-full rounded-2xl object-cover" />
          <Card className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={project.status} />
              <Badge variant="gold">{project.reraNumber}</Badge>
            </div>
            <h1 className="font-display text-2xl font-bold">{project.name}</h1>
            <p className="flex items-center gap-1 text-xs text-slate-500">
              <MapPin className="h-4 w-4 text-[#059669]" /> {project.locality}, {project.city} &bull; By {project.builderName}
            </p>
            <p className="text-sm text-slate-600 dark:text-slate-300">{project.description}</p>
          </Card>

          <Card className="space-y-4">
            <h2 className="font-display text-lg font-bold">Construction Milestones</h2>
            {project.milestones.map((ms) => (
              <div key={ms.id} className="space-y-1.5 rounded-xl border border-slate-100 p-3 dark:border-slate-800">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span>{ms.phase}: {ms.title}</span>
                  <StatusBadge status={ms.status} />
                </div>
                <ProgressBar value={ms.completionPercent} />
                <p className="text-[11px] text-slate-500">Target: {ms.expectedDate} &bull; {ms.notes}</p>
              </div>
            ))}
          </Card>
        </div>

        <Card className="space-y-4">
          <h2 className="font-display text-lg font-bold">Available Unit Inventory</h2>
          <p className="text-xs text-slate-500">
            {project.availableUnits} / {project.totalUnits} units open. Reserve a unit in demo mode:
          </p>
          {units.length === 0 ? (
            <p className="text-xs text-slate-500">Sample tower matrix shown for flagship projects; contact builder for phase-2 inventory.</p>
          ) : (
            <div className="space-y-2.5">
              {units.slice(0, 8).map((u) => (
                <div
                  key={u.id}
                  className="flex items-center justify-between rounded-xl border border-slate-100 p-3 text-xs dark:border-slate-800"
                >
                  <div>
                    <p className="font-bold">{u.unitNumber} ({u.configuration})</p>
                    <p className="text-slate-500">{u.areaSqFt} sq.ft. &bull; {formatINR(u.price)}</p>
                  </div>
                  {u.status === 'AVAILABLE' ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        const res = bookProjectUnit(
                          u.id,
                          currentUser?.id ?? 'buyer-001',
                          currentUser?.name ?? 'Demo Buyer',
                        );
                        if (res.ok) toast.success(res.message);
                        else toast.error(res.message);
                      }}
                    >
                      Demo Book
                    </Button>
                  ) : (
                    <StatusBadge status={u.status} />
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
};

export const AboutPage: React.FC = () => (
  <div className="mx-auto max-w-5xl space-y-6 px-4 py-10 sm:px-6">
    <Breadcrumbs items={[{ label: 'About Us' }]} />
    <PageHeader
      title="About EstateHub"
      subtitle="Discover. Invest. Live Better. Unified marketplace & enterprise property operations."
    />
    <Card className="space-y-4 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
      <p>
        EstateHub is a comprehensive real estate marketplace and property management platform engineered
        to unite 12 distinct real estate stakeholders—from first-time homebuyers and tenants to builders,
        agents, verification officers, legal teams, finance controllers, and platform administrators.
      </p>
      <div className="grid gap-4 pt-2 sm:grid-cols-3">
        <div className="rounded-xl bg-slate-50 p-4 dark:bg-slate-800/60">
          <p className="font-display text-2xl font-bold text-[#059669]">12</p>
          <p className="text-xs text-slate-500">Role-Specific Dashboards</p>
        </div>
        <div className="rounded-xl bg-slate-50 p-4 dark:bg-slate-800/60">
          <p className="font-display text-2xl font-bold text-[#059669]">10</p>
          <p className="text-xs text-slate-500">Major Indian Cities</p>
        </div>
        <div className="rounded-xl bg-slate-50 p-4 dark:bg-slate-800/60">
          <p className="font-display text-2xl font-bold text-[#059669]">11</p>
          <p className="text-xs text-slate-500">Cross-Dashboard Workflows</p>
        </div>
      </div>
    </Card>
  </div>
);

export const ContactPage: React.FC = () => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [msg, setMsg] = useState('');
  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-10 sm:px-6">
      <Breadcrumbs items={[{ label: 'Contact Us' }]} />
      <PageHeader title="Contact EstateHub Support" subtitle="Reach our demo advisory desk for feedback or inquiries." />
      <Card>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim() || !email.includes('@')) {
              toast.error('Please enter your name and a valid email.');
              return;
            }
            toast.success('Demo inquiry received! Our team will respond shortly.');
            setName('');
            setEmail('');
            setMsg('');
          }}
          className="space-y-4"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Input placeholder="Full Name" value={name} onChange={(e) => setName(e.target.value)} />
            <Input type="email" placeholder="Email Address" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <Textarea rows={4} placeholder="How can we help?" value={msg} onChange={(e) => setMsg(e.target.value)} />
          <Button type="submit" variant="secondary">Send Message (Demo)</Button>
        </form>
      </Card>
    </div>
  );
};

export const HelpFaqPage: React.FC = () => {
  const [q, setQ] = useState('');
  const filtered = DEMO_FAQS.filter((f) => `${f.q} ${f.a}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-10 sm:px-6">
      <Breadcrumbs items={[{ label: 'Help & FAQ' }]} />
      <PageHeader title="Help Center & Frequently Asked Questions" />
      <div className="relative">
        <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search help topics..." className="pl-9" />
      </div>
      <div className="space-y-3">
        {filtered.map((faq) => (
          <Card key={faq.q}>
            <h3 className="font-bold text-slate-900 dark:text-white">{faq.q}</h3>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">{faq.a}</p>
          </Card>
        ))}
      </div>
    </div>
  );
};

export const BlogListPage: React.FC = () => (
  <div className="mx-auto max-w-6xl space-y-6 px-4 py-10 sm:px-6">
    <Breadcrumbs items={[{ label: 'Blog & Insights' }]} />
    <PageHeader title="Real Estate Market Insights" subtitle="Research briefs, rental yield guides, and compliance checklists." />
    <div className="grid gap-6 md:grid-cols-3">
      {DEMO_BLOG_POSTS.map((post) => (
        <Card key={post.id} className="flex flex-col justify-between overflow-hidden p-0">
          <SafeImage src={post.image} alt={post.title} className="h-44 w-full object-cover" />
          <div className="flex flex-1 flex-col justify-between p-5">
            <div>
              <Badge variant="info">{post.category}</Badge>
              <h3 className="mt-2 font-display text-base font-bold">{post.title}</h3>
              <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300">{post.excerpt}</p>
            </div>
            <Link to={`/blog/${post.slug}`} className="mt-4 text-xs font-semibold text-[#059669] hover:underline">
              Read Article &rarr;
            </Link>
          </div>
        </Card>
      ))}
    </div>
  </div>
);

export const BlogDetailsPage: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const post = DEMO_BLOG_POSTS.find((p) => p.slug === slug);
  if (!post) {
    return (
      <div className="mx-auto max-w-3xl p-8">
        <ErrorState title="Article Not Found" message="The requested blog article does not exist." />
      </div>
    );
  }
  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-10 sm:px-6">
      <Breadcrumbs items={[{ label: 'Blog', to: '/blog' }, { label: post.title }]} />
      <Badge variant="info">{post.category}</Badge>
      <h1 className="font-display text-3xl font-extrabold">{post.title}</h1>
      <p className="text-xs text-slate-500">By {post.author} &bull; {post.publishedAt} &bull; {post.readTime}</p>
      <SafeImage src={post.image} alt={post.title} className="h-72 w-full rounded-2xl object-cover" />
      <Card className="space-y-4 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
        {post.content.map((para, idx) => (
          <p key={idx}>{para}</p>
        ))}
      </Card>
    </div>
  );
};

export const LegalTextPage: React.FC<{ title: string; type: 'privacy' | 'terms' }> = ({ title, type }) => (
  <div className="mx-auto max-w-4xl space-y-6 px-4 py-10 sm:px-6">
    <Breadcrumbs items={[{ label: title }]} />
    <PageHeader title={title} subtitle="Demo Platform Documentation Notice" />
    <Card className="space-y-4 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
      <p className="flex items-center gap-2 font-semibold text-amber-700 dark:text-amber-300">
        <CheckCircle2 className="h-4 w-4" /> Simulated Frontend Application Notice
      </p>
      {type === 'privacy' ? (
        <p>
          EstateHub stores only non-sensitive demonstration preferences (such as active demo role,
          theme, and saved demo property IDs) in browser localStorage. No real personal data, payment
          credentials, or government documents are collected or transmitted in this frontend phase.
        </p>
      ) : (
        <p>
          All property listings, RERA numbers, financial transactions, verification statuses, and legal
          drafts displayed in EstateHub are fictional demo records intended strictly for UI/UX and
          architecture demonstration prior to backend Spring Boot integration.
        </p>
      )}
    </Card>
  </div>
);
