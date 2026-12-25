import Link from 'next/link';

export const metadata = {
  title: 'Post via API / AI tools | JobBrowser',
  description: 'Post jobs free, anytime, through the JobBrowser API from an AI assistant or script. No fees, no credit card.',
};

export default function ApiDocsPage() {
  return (
    <div className="min-h-screen bg-gray-50">
      <div className="bg-white shadow">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <h1 className="text-3xl font-bold text-gray-900">Post via API / AI tools</h1>
          <p className="text-gray-600 mt-1">Post jobs free, anytime. No fees, no credit card.</p>
        </div>
      </div>
      <div className="max-w-4xl mx-auto py-8 px-4 sm:px-6 lg:px-8 space-y-6 text-gray-800">
        <section className="bg-white rounded-lg shadow p-6">
          <h2 className="text-xl font-semibold text-gray-900">Get started</h2>
          <ol className="list-decimal list-inside mt-3 space-y-1">
            <li>
              <Link href="/employer/login" className="text-blue-800 underline">Sign in</Link> with your company email and open the verification link.
            </li>
            <li>
              Open <Link href="/employer/api-keys" className="text-blue-800 underline">API keys</Link> in your dashboard and create a key. Copy it now; it is shown only once.
            </li>
            <li>Give the key to your AI assistant or script, and have it send the job as JSON.</li>
          </ol>
        </section>

        <section className="bg-white rounded-lg shadow p-6">
          <h2 className="text-xl font-semibold text-gray-900">Example request</h2>
          <pre className="mt-3 overflow-x-auto bg-gray-900 text-gray-100 text-sm rounded-lg p-4">{[
            'curl -X POST https://jobbrowser.app/api/v1/jobs \\',
            '  -H "Authorization: Bearer YOUR_API_KEY" \\',
            '  -H "Content-Type: application/json" \\',
            "  -d '{",
            '    "title": "Accounts Assistant",',
            '    "description": "We are hiring an accounts assistant to manage invoices, reconciliations and monthly reports in Dubai.",',
            '    "location": "Dubai",',
            '    "region": "UAE",',
            '    "job_type": "full-time",',
            '    "salary_min": 5000,',
            '    "salary_max": 7000,',
            '    "salary_currency": "AED"',
            "  }'",
          ].join('\n')}</pre>
          <p className="mt-3 text-sm">
            Machine-readable description:{' '}
            <a href="/api/v1/openapi.json" className="text-blue-800 underline">/api/v1/openapi.json</a>
          </p>
        </section>

        <section className="bg-white rounded-lg shadow p-6">
          <h2 className="text-xl font-semibold text-gray-900">Fields</h2>
          <ul className="list-disc list-inside mt-3 space-y-1 text-sm">
            <li>Required: title, description (at least 50 characters), location, region, job_type.</li>
            <li>region: UAE, Saudi, India, Australia or USA.</li>
            <li>job_type: full-time, part-time, contract or internship.</li>
            <li>Optional: company_name (defaults to your company), salary_min, salary_max, salary_currency, apply_url (http or https).</li>
          </ul>
        </section>

        <section className="bg-white rounded-lg shadow p-6">
          <h2 className="text-xl font-semibold text-gray-900">Limits and review</h2>
          <ul className="list-disc list-inside mt-3 space-y-1 text-sm">
            <li>Up to 10 API posts per hour and 30 per day, per key and per account.</li>
            <li>Up to 50 active jobs per account.</li>
            <li>A job with the same title, company and location posted in the last 30 days is rejected as a duplicate.</li>
            <li>Requests must be 32 KB or smaller. HTML is removed, and links must be http or https.</li>
            <li>API posts go through the same checks as the posting form. Posts from new accounts wait for review before they appear.</li>
            <li>The response says whether the job is published or waiting for review, and gives its link.</li>
          </ul>
        </section>
      </div>
    </div>
  );
}
