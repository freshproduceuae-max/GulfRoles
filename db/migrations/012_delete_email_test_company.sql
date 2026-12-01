-- Remove the one-off email test company. Safe to run more than once.
-- Jobs are removed first so a row stored only by company_name still goes.
-- Company members, employer sessions, and other rows that reference the
-- company are removed by ON DELETE CASCADE.

DELETE FROM jobs
WHERE company_name = 'JobBrowser Email Test Do Not Post'
   OR company_id IN (
     SELECT id FROM companies WHERE name = 'JobBrowser Email Test Do Not Post'
   );

DELETE FROM companies
WHERE name = 'JobBrowser Email Test Do Not Post';
