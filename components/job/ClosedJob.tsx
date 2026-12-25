import Link from 'next/link';

export interface SimilarJob {
  id: string;
  title: string;
  company_name: string;
  location: string;
}

export default function ClosedJob({ similar }: { similar: SimilarJob[] }) {
  return (
    <article className="px-4 sm:px-6 lg:px-8 py-16">
      <div className="max-w-3xl mx-auto">
        <h1 className="text-3xl font-bold text-gray-900 dark:text-white mb-3">This job has closed</h1>
        <p className="text-gray-600 dark:text-gray-400 mb-8">
          The listing is no longer open. These are other jobs still on JobBrowser.
        </p>
        {similar.length === 0 ? (
          <Link href="/search" className="text-primary-600 underline">
            Search open jobs
          </Link>
        ) : (
          <ul className="space-y-3">
            {similar.map((job) => (
              <li key={job.id}>
                <a href={`/jobs/${job.id}`} className="block rounded-lg border border-gray-200 p-4 hover:bg-gray-50 dark:hover:bg-gray-700">
                  <span className="font-semibold text-gray-900 dark:text-white">{job.title}</span>
                  <span className="block text-sm text-gray-600 dark:text-gray-400">
                    {job.company_name} · {job.location}
                  </span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>
    </article>
  );
}
