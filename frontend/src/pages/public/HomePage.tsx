import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Building,
  CheckCircle2,
  Compass,
  HelpCircle,
  Home,
  MapPin,
  Search,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { toast } from 'sonner';
import { AgentCard, BuilderCard, ProjectCard, PropertyCard } from '@/components/property';
import { Badge, Button, Card, Input, Select } from '@/components/ui';
import { CATEGORY_LABELS, SUPPORTED_CITIES } from '@/constants';
import { DEMO_BLOG_POSTS, DEMO_FAQS } from '@/data/operations';
import { DEMO_AGENTS, DEMO_BUILDERS } from '@/data/users';
import { featuredPropertyService } from '@/features/marketing/services/featuredProperty.service';
import { usePropertyStore } from '@/store/propertyStore';
import type { ListingIntent, PropertyCategory } from '@/types';

export const HomePage: React.FC = () => {
  const navigate = useNavigate();
  const { properties, projects } = usePropertyStore();
  const [searchTab, setSearchTab] = useState<ListingIntent>('BUY');
  const [city, setCity] = useState('ALL');
  const [category, setCategory] = useState<PropertyCategory | 'ALL'>('ALL');
  const [budget, setBudget] = useState('ALL');
  const [keyword, setKeyword] = useState('');
  const [newsletterEmail, setNewsletterEmail] = useState('');

  const published = properties.filter((p) => p.listingStatus === 'PUBLISHED');
  const featured = featuredPropertyService.getHomepageFeaturedProperties(published, 6);
  const trending = published.filter((p) => p.isTrending).slice(0, 3);
  const luxury = published.filter((p) => p.isLuxury).slice(0, 3);
  const recent = published.slice(0, 3);

  const handleHeroSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const base = searchTab === 'RENT' ? '/rent' : searchTab === 'COMMERCIAL' ? '/commercial' : '/buy';
    const params = new URLSearchParams();
    if (city !== 'ALL') params.set('city', city);
    if (category !== 'ALL') params.set('category', category);
    if (budget !== 'ALL') params.set('maxPrice', budget);
    if (keyword.trim()) params.set('q', keyword.trim());
    navigate(`${base}?${params.toString()}`);
  };

  const handleNewsletter = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newsletterEmail.includes('@')) {
      toast.error('Please enter a valid email address.');
      return;
    }
    toast.success('Subscribed to EstateHub Market Insights (Demo).');
    setNewsletterEmail('');
  };

  return (
    <div className="space-y-16 pb-16">
      {/* Hero Section */}
      <section className="relative overflow-hidden bg-gradient-to-br from-[#0F172A] via-slate-900 to-emerald-950 py-16 text-white sm:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="max-w-3xl space-y-5"
          >
            <Badge variant="gold" className="px-3 py-1 text-xs">
              <Sparkles className="h-3.5 w-3.5" /> India&apos;s Smart Real Estate Marketplace & 12-Role Platform
            </Badge>
            <h1 className="font-display text-3xl leading-tight font-extrabold tracking-tight sm:text-5xl">
              Discover Verified Luxury Homes, High-Yield Assets &amp; Modern Workspaces.
            </h1>
            <p className="text-base text-slate-300 sm:text-lg">
              Discover. Invest. Live Better. Explore 50+ curated demo properties across 10 major Indian
              cities with interactive maps, EMI tools, and full role-based management dashboards.
            </p>
          </motion.div>

          {/* Search Bar */}
          <Card className="mt-8 border-white/10 bg-white/95 p-4 text-slate-900 shadow-luxury backdrop-blur-md dark:bg-slate-900/95 dark:text-white">
            <div className="mb-3 flex flex-wrap gap-2">
              {(['BUY', 'RENT', 'COMMERCIAL'] as ListingIntent[]).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setSearchTab(tab)}
                  className={`rounded-xl px-4 py-1.5 text-xs font-bold transition ${
                    searchTab === tab
                      ? 'bg-[#0F172A] text-white dark:bg-[#059669]'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
            <form onSubmit={handleHeroSearch} className="grid gap-3 md:grid-cols-5">
              <Input
                placeholder="Locality, project or keyword..."
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
              />
              <Select aria-label="Hero location" value={city} onChange={(e) => setCity(e.target.value)}>
                <option value="ALL">All 10 Cities</option>
                {SUPPORTED_CITIES.map((c) => (
                  <option key={c.city} value={c.city}>
                    {c.city}
                  </option>
                ))}
              </Select>
              <Select
                aria-label="Hero property type"
                value={category}
                onChange={(e) => setCategory(e.target.value as PropertyCategory | 'ALL')}
              >
                <option value="ALL">All Property Types</option>
                {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </Select>
              <Select aria-label="Hero budget" value={budget} onChange={(e) => setBudget(e.target.value)}>
                <option value="ALL">Any Budget</option>
                <option value="5000000">Up to Rs. 50 Lakh</option>
                <option value="10000000">Up to Rs. 1 Crore</option>
                <option value="25000000">Up to Rs. 2.5 Crore</option>
              </Select>
              <Button type="submit" variant="secondary" className="w-full">
                <Search className="h-4 w-4" /> Search Properties
              </Button>
            </form>
          </Card>

          {/* Platform Stats */}
          <div className="mt-10 grid grid-cols-2 gap-4 sm:grid-cols-4">
            {[
              { label: 'Demo Listings', value: `${published.length}+` },
              { label: 'Indian Cities', value: '10' },
              { label: 'Role Dashboards', value: '12' },
              { label: 'Verified Agents & Builders', value: `${DEMO_AGENTS.length + DEMO_BUILDERS.length}` },
            ].map((stat) => (
              <div key={stat.label} className="rounded-2xl border border-white/10 bg-white/5 p-4 backdrop-blur-sm">
                <p className="font-display text-2xl font-extrabold text-[#D4AF37]">{stat.value}</p>
                <p className="text-xs text-slate-300">{stat.label}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Property Categories */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="mb-6 flex items-end justify-between">
          <div>
            <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              Browse by Property Category
            </h2>
            <p className="text-sm text-slate-500">Residential homes, plotted land, and Grade-A commercial hubs.</p>
          </div>
          <Link to="/buy" className="text-sm font-semibold text-[#059669] hover:underline">
            Explore All &rarr;
          </Link>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
          {(Object.entries(CATEGORY_LABELS) as [PropertyCategory, string][]).map(([key, label]) => (
            <Link
              key={key}
              to={`/buy?category=${key}`}
              className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white p-4 text-center shadow-soft transition hover:-translate-y-0.5 hover:border-[#059669] dark:border-slate-800 dark:bg-slate-900"
            >
              <Building className="h-6 w-6 text-[#059669]" />
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">{label}</span>
            </Link>
          ))}
        </div>
      </section>

      {/* Featured Properties */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="mb-6 flex items-end justify-between">
          <div>
            <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              Featured Properties
            </h2>
            <p className="text-sm text-slate-500">Handpicked verified demo homes & commercial assets.</p>
          </div>
          <Link to="/featured" className="text-sm font-semibold text-[#059669] hover:underline">
            View All Featured &rarr;
          </Link>
        </div>
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {featured.map((prop) => (
            <PropertyCard key={prop.id} property={prop} />
          ))}
        </div>
      </section>

      {/* Popular Cities */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6">
        <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Popular Indian Real Estate Markets
        </h2>
        <p className="mb-6 text-sm text-slate-500">Click any city to filter verified listings immediately.</p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {SUPPORTED_CITIES.map((c) => {
            const count = published.filter((p) => p.city === c.city).length;
            return (
              <Link
                key={c.city}
                to={`/buy?city=${encodeURIComponent(c.city)}`}
                className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-soft transition hover:border-[#059669] dark:border-slate-800 dark:bg-slate-900"
              >
                <div>
                  <p className="font-bold text-slate-900 dark:text-white">{c.city}</p>
                  <p className="text-xs text-slate-500">{count} listings</p>
                </div>
                <MapPin className="h-5 w-5 text-[#D4AF37]" />
              </Link>
            );
          })}
        </div>
      </section>

      {/* Trending, Luxury & Recent */}
      <section className="mx-auto max-w-7xl space-y-12 px-4 sm:px-6">
        <div>
          <h2 className="mb-4 font-display text-2xl font-bold text-slate-900 dark:text-white">
            Trending &amp; Luxury Collection
          </h2>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {luxury.map((p) => (
              <PropertyCard key={p.id} property={p} />
            ))}
          </div>
        </div>
        <div>
          <h2 className="mb-4 font-display text-2xl font-bold text-slate-900 dark:text-white">
            Recently Added &amp; Recommended
          </h2>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[...trending.slice(0, 1), ...recent.filter((r) => r.id !== trending[0]?.id).slice(0, 2)].map((p) => (
              <PropertyCard key={p.id} property={p} />
            ))}
          </div>
        </div>
      </section>

      {/* New Projects Showcase */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="mb-6 flex items-end justify-between">
          <div>
            <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              Premier Construction Projects
            </h2>
            <p className="text-sm text-slate-500">Explore RERA-registered townships with live unit inventory.</p>
          </div>
          <Link to="/projects" className="text-sm font-semibold text-[#059669] hover:underline">
            All Projects &rarr;
          </Link>
        </div>
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {projects.slice(0, 3).map((proj) => (
            <ProjectCard key={proj.id} project={proj} />
          ))}
        </div>
      </section>

      {/* How EstateHub Works */}
      <section className="bg-slate-900 py-14 text-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <h2 className="text-center font-display text-2xl font-bold sm:text-3xl">
            How EstateHub Connects Every Stakeholder
          </h2>
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { icon: Compass, title: '1. Discover & Compare', desc: 'Filter 50+ demo properties across 10 cities by map, price & amenities.' },
              { icon: ShieldCheck, title: '2. Simulated Verification', desc: 'Verification & Legal officers review mock deeds, RERA IDs & checklists.' },
              { icon: Home, title: '3. Visit, Offer or Rent', desc: 'Schedule visits, submit purchase offers, or apply for rentals seamlessly.' },
              { icon: TrendingUp, title: '4. Track & Optimize', desc: 'Monitor INR ledgers, AI price estimates, maintenance & yield analytics.' },
            ].map((step) => (
              <div key={step.title} className="rounded-2xl border border-white/10 bg-white/5 p-5">
                <step.icon className="mb-3 h-7 w-7 text-[#D4AF37]" />
                <h3 className="font-bold">{step.title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-300">{step.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Agents & Builders Showcase */}
      <section className="mx-auto max-w-7xl space-y-12 px-4 sm:px-6">
        <div>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">Top Real Estate Advisors</h2>
            <Link to="/agents" className="text-sm font-semibold text-[#059669] hover:underline">All Agents &rarr;</Link>
          </div>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {DEMO_AGENTS.slice(0, 3).map((agent) => (
              <AgentCard key={agent.id} agent={agent} />
            ))}
          </div>
        </div>

        <div>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">Featured Builders &amp; Developers</h2>
            <Link to="/builders" className="text-sm font-semibold text-[#059669] hover:underline">All Builders &rarr;</Link>
          </div>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {DEMO_BUILDERS.slice(0, 3).map((builder) => (
              <BuilderCard key={builder.id} builder={builder} />
            ))}
          </div>
        </div>
      </section>

      {/* Market Insights & Testimonials */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="mb-6 flex items-center justify-between">
          <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">Real Estate Market Insights</h2>
          <Link to="/blog" className="text-sm font-semibold text-[#059669] hover:underline">All Articles &rarr;</Link>
        </div>
        <div className="grid gap-6 md:grid-cols-3">
          {DEMO_BLOG_POSTS.map((post) => (
            <Card key={post.id} className="flex flex-col justify-between">
              <div>
                <Badge variant="info">{post.category}</Badge>
                <h3 className="mt-3 font-display text-base font-bold text-slate-900 dark:text-white">{post.title}</h3>
                <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">{post.excerpt}</p>
              </div>
              <Link to={`/blog/${post.slug}`} className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-[#059669]">
                Read Insight <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Card>
          ))}
        </div>

        <div className="mt-12 grid gap-4 md:grid-cols-3">
          {[
            { name: 'Karthik Reddy (Demo Buyer)', city: 'Vijayawada', quote: 'Comparing apartments in Benz Circle and tracking our home loan EMI in one place made our decision effortless.' },
            { name: 'Ananya Sharma (Demo Owner)', city: 'Hyderabad', quote: 'Automated rent tracking and tenant maintenance tickets cut my monthly coordination time in half.' },
            { name: 'Surya Horizon Developers (Demo)', city: 'Amaravati', quote: 'The tower-by-tower unit matrix lets buyers reserve available flats with instant simulated status updates.' },
          ].map((item) => (
            <Card key={item.name} className="bg-slate-50/80 dark:bg-slate-900">
              <p className="text-xs italic text-slate-600 dark:text-slate-300">&ldquo;{item.quote}&rdquo;</p>
              <p className="mt-3 text-xs font-bold text-slate-900 dark:text-white">{item.name}</p>
              <p className="text-[11px] text-[#059669]">{item.city} &bull; Fictional Demo Testimonial</p>
            </Card>
          ))}
        </div>
      </section>

      {/* FAQ & Newsletter */}
      <section className="mx-auto grid max-w-7xl gap-8 px-4 sm:px-6 lg:grid-cols-2">
        <Card className="space-y-4">
          <div className="flex items-center gap-2">
            <HelpCircle className="h-5 w-5 text-[#059669]" />
            <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">Frequently Asked Questions</h2>
          </div>
          <div className="space-y-3">
            {DEMO_FAQS.map((faq) => (
              <div key={faq.q} className="rounded-xl border border-slate-100 p-3 dark:border-slate-800">
                <p className="text-xs font-bold text-slate-900 dark:text-white">{faq.q}</p>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{faq.a}</p>
              </div>
            ))}
          </div>
        </Card>

        <Card className="flex flex-col justify-between bg-gradient-to-br from-[#0F172A] to-emerald-950 text-white">
          <div className="space-y-3">
            <Badge variant="gold">Weekly Digest</Badge>
            <h2 className="font-display text-2xl font-bold">Stay Ahead of Property Trends</h2>
            <p className="text-sm text-slate-300">
              Receive curated market intelligence, new township launches, and rental yield reports across 10 Indian cities.
            </p>
            <form onSubmit={handleNewsletter} className="mt-4 flex flex-col gap-2 sm:flex-row">
              <Input
                type="email"
                placeholder="Enter your email address"
                value={newsletterEmail}
                onChange={(e) => setNewsletterEmail(e.target.value)}
                className="bg-white text-slate-900"
              />
              <Button type="submit" variant="accent">
                Subscribe
              </Button>
            </form>
          </div>
          <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-5">
            <div>
              <p className="text-sm font-bold">Want to explore all 12 role dashboards?</p>
              <p className="text-xs text-slate-300">Jump straight into Buyer, Seller, Builder, Finance, or Admin views.</p>
            </div>
            <Link to="/role-select">
              <Button variant="secondary" size="sm">
                <CheckCircle2 className="h-4 w-4" /> Open 12-Role Preview
              </Button>
            </Link>
          </div>
        </Card>
      </section>
    </div>
  );
};
