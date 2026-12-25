import Link from 'next/link';
import { redirect } from 'next/navigation';
import { readEmployerSession } from '@/lib/access';
import ApiKeysClient from '@/components/employer/ApiKeysClient';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'API keys | JobBrowser',
  description: 'Create API keys to post jobs free with AI tools or scripts.',
};

export default async function ApiKeysPage() {
  const session = await readEmployerSession();
  if (!session) redirect('/employer/login');

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="bg-white shadow">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <h1 className="text-3xl font-bold text-gray-900">API keys</h1>
          <p className="text-gray-600 mt-1">
            Post jobs free, anytime, from an AI assistant or a script.{' '}
            <Link href="/employer/api-docs" className="text-blue-800 underline">How to post via API</Link>
          </p>
        </div>
      </div>
      <div className="max-w-4xl mx-auto py-8 px-4 sm:px-6 lg:px-8">
        {session.verified ? (
          <ApiKeysClient />
        ) : (
          <p className="bg-white rounded-lg shadow p-6 text-gray-700">Verify your company email before creating API keys.</p>
        )}
      </div>
    </div>
  );
}
