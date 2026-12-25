import type { Metadata } from 'next';
import { appBaseUrl } from '@/lib/site';
import { OperatorNotice, PageSection, StaticPage, InPageLink } from '@/components/content/StaticPage';

export const metadata: Metadata = {
  alternates: { canonical: `${appBaseUrl()}/privacy` },
  title: 'Privacy Policy | JobBrowser',
  description: 'How JobBrowser uses email addresses, applications, and cookies. CVs are not sold.',
};

export default function PrivacyPage() {
  return (
    <StaticPage
      title="Privacy policy"
      lede="This policy describes the data JobBrowser collects on jobbrowser.app. It is written for the launch version of the site."
    >
      <OperatorNotice />
      <PageSection heading="Job alerts">
        <p>
          If you subscribe, we store your email address, the keywords and location you gave us, and when the last digest was sent. That address is used to send the weekly digest and to process an unsubscribe. It is not sold, rented, or added to an advertising audience.
        </p>
      </PageSection>
      <PageSection heading="Applications and CVs">
        <p>
          When you apply to a job posted on JobBrowser, we store your name, email, phone number if you give one, an optional cover note, and your CV so that employer can read them. The file is PDF or DOCX only, size-limited, and checked for active content before it is stored. It is kept in private storage: the database by default, or a private file store if the operator turns that on. There is no public link to the file.
        </p>
        <p>
          Only the employer who posted that job, and a JobBrowser admin, can open or download the CV. Candidates can see the application status. They cannot download the file from the status page. JobBrowser does not sell CVs, resumes, or applicant lists.
        </p>
        <p>
          An application and its CV are deleted 12 months after the application date. You can ask for deletion sooner with the <InPageLink href="/contact?topic=legal-privacy">contact form</InPageLink>. We delete the application record and the file, except where a copy must be kept for a legal claim or a security log.
        </p>
        <p>
          Applications to partner sites such as Jooble, Remote OK, Himalayas, Remotive, and Jobicy happen on those sites. We do not receive the CV you submit there. We record that a click left JobBrowser so we can count affiliate referrals.
        </p>
      </PageSection>
      <PageSection heading="Searchable profiles">
        <p>
          A profile is searchable only after you tick the consent box and confirm the email link. Employers can then search your headline, skills, location, experience, and CV text. They do not see your name, email, or phone until you accept an invitation to a specific job. You can turn search off or delete the profile, including the CV, from the profile page. A deletion record says only that a profile was removed. It does not keep your contact details.
        </p>
      </PageSection>
      <PageSection heading="Employer accounts">
        <p>
          Posting a job starts with an email link. We store the company name, contact email, and a session cookie so you can finish the post and open the applicant inbox. The cookie is necessary for that task.
        </p>
      </PageSection>
      <PageSection heading="Cookies and advertising">
        <p>
          The site uses a session cookie for employers and a sign-in cookie for the admin moderation queue. Saved jobs stay in your browser and are not sent to us. If advertising is turned on later, the ad network may set its own cookies. That is described on the <InPageLink href="/cookies">cookie page</InPageLink>. Advertising is off until a publisher id is configured.
        </p>
      </PageSection>
      <PageSection heading="Requests">
        <p>
          To unsubscribe, use the link in a digest. To ask for deletion of an alert, an application, or an employer post, use the <InPageLink href="/contact?topic=legal-privacy">contact form</InPageLink>. We will delete the records we hold, except where we must keep a copy for a legal claim or for security logs.
        </p>
      </PageSection>
    </StaticPage>
  );
}
