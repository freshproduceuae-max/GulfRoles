'use client';

import { useEffect, useState } from 'react';
import Button from '@/components/ui/Button';
import ApplyModal from '@/components/seeker/ApplyModal';
import AdSlot from '@/components/monetization/AdSlot';
import DeskEssentials from '@/components/monetization/DeskEssentials';
import { policyFor, sourceCredit } from '@/lib/sources/policy';

function leavesSite(source: string): boolean {
  return source !== 'direct';
}

export interface JobDetailProps {
  id: string;
  title: string;
  company_name: string;
  location: string;
  region: string;
  description: string;
  salary_min?: number | null;
  salary_max?: number | null;
  salary_currency?: string | null;
  job_type?: string | null;
  employer_verified: boolean;
  posted_at: string;
  expires_at?: string | null;
  benefits?: Record<string, unknown> | null;
  culture_notes?: string | null;
  source: string;
  source_url?: string | null;
  attribution?: string | null;
  cpc_tracked?: boolean;
  is_featured?: boolean;
}

function SaveJobButton({ jobId }: { jobId: string }) {
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem('savedJobs');
      const ids = raw ? (JSON.parse(raw) as string[]) : [];
      setSaved(Array.isArray(ids) && ids.includes(jobId));
    } catch {
      setSaved(false);
    }
  }, [jobId]);

  function toggle() {
    const raw = window.localStorage.getItem('savedJobs');
    const ids = raw ? (JSON.parse(raw) as string[]) : [];
    const next = saved ? ids.filter((id) => id !== jobId) : [...ids, jobId];
    window.localStorage.setItem('savedJobs', JSON.stringify(next));
    setSaved(!saved);
  }

  return (
    <button
      type="button"
      onClick={toggle}
      className="inline-flex items-center justify-center rounded-lg border border-gray-300 px-6 py-3 font-medium text-gray-900"
    >
      {saved ? 'Saved' : 'Save job'}
    </button>
  );
}

export default function JobDetailView({ job }: { job: JobDetailProps }) {
  const [showApplyModal, setShowApplyModal] = useState(false);
  const partner = leavesSite(job.source);

  const formatSalary = (): string | null => {
    if (!job.salary_min && !job.salary_max) return null;
    const currency = job.salary_currency || 'USD';
    const min = job.salary_min ? job.salary_min.toLocaleString() : '';
    const max = job.salary_max ? job.salary_max.toLocaleString() : '';
    if (job.salary_min && job.salary_max) return `${currency} ${min} - ${max}`;
    if (job.salary_min) return `From ${currency} ${min}`;
    return `Up to ${currency} ${max}`;
  };

  const posted = new Date(job.posted_at).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
  const salary = formatSalary();
  const location = (job.location || '').trim();
  const region = (job.region || '').trim();
  const regionAdds =
    region &&
    region.toLowerCase() !== location.toLowerCase() &&
    !location.toLowerCase().includes(region.toLowerCase());
  const jobType =
    job.job_type && job.job_type.toLowerCase() !== location.toLowerCase() ? job.job_type : null;
  const facts = [location, regionAdds ? region : null, jobType, posted, salary].filter(Boolean);
  const via = sourceCredit(job.source) || (partner ? { label: policyFor(job.source).label, href: '' } : null);

  return (
    <div className="min-h-screen bg-white dark:bg-gray-950">
      <article className="px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
        <div className="max-w-3xl mx-auto">
          <header className="mb-8">
            <h1 className="text-3xl sm:text-4xl font-bold text-gray-900 dark:text-white mb-2">{job.title}</h1>
            <p className="text-lg text-gray-600 dark:text-gray-400 mb-3">
              {job.company_name}
              {job.employer_verified ? <span className="text-sm text-green-700"> · Verified</span> : null}
              {job.is_featured ? <span className="text-sm text-amber-700"> · Featured</span> : null}
            </p>
            <p className="text-gray-600 dark:text-gray-400 mb-4">{facts.join(' · ')}</p>
            <div className="flex flex-wrap items-center gap-3">
              {partner ? (
                <a
                  href={`/api/out/${encodeURIComponent(job.id)}`}
                  target="_blank"
                  rel="nofollow sponsored noopener"
                  className="inline-flex items-center justify-center rounded-lg bg-primary-500 px-6 py-3 font-medium text-white hover:bg-primary-600"
                >
                  Apply
                </a>
              ) : (
                <Button variant="primary" size="lg" onClick={() => setShowApplyModal(true)}>
                  Apply now
                </Button>
              )}
              <SaveJobButton jobId={job.id} />
              {via ? (
                <p className="text-sm text-gray-500">
                  Via{' '}
                  {via.href ? (
                    <a href={via.href} target="_blank" rel="noopener noreferrer" className="underline">
                      {via.label}
                    </a>
                  ) : (
                    via.label
                  )}
                </p>
              ) : null}
            </div>
          </header>

          <AdSlot slot={process.env.NEXT_PUBLIC_ADSENSE_SLOT_JOB} />

          <div className="mt-8 mb-8">
            <h2 className="sr-only">Job description</h2>
            <div className="text-gray-700 dark:text-gray-300 whitespace-pre-wrap leading-relaxed">{job.description}</div>
          </div>

          <DeskEssentials compact />

          {job.culture_notes && (
            <div className="mb-8">
              <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-4">Company culture</h2>
              <p className="text-gray-700 dark:text-gray-300 leading-relaxed">{job.culture_notes}</p>
            </div>
          )}

          {job.benefits && Object.keys(job.benefits).length > 0 && (
            <div className="mb-8">
              <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-4">Benefits</h2>
              <ul className="space-y-2">
                {Object.entries(job.benefits).map(([key, value]) => (
                  <li key={key} className="text-gray-700 dark:text-gray-300">
                    <span className="font-medium capitalize">{key.replace(/_/g, ' ')}</span>
                    {typeof value === 'string' ? `: ${value}` : ''}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </article>
      {showApplyModal && (
        <ApplyModal jobId={job.id} jobTitle={job.title} onClose={() => setShowApplyModal(false)} />
      )}
    </div>
  );
}
