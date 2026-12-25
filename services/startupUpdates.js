// The one-time start-up updates (grants, per-company copies, role trims, department lists). Moved here unchanged from
// index.js on 2 Dec 2026 (feature 40) so a Platform Backup restore can run them again straight after the swap
// (decision J): an older backup then comes up to today's shape. Each one checks its own "done" mark, so running
// them twice is safe. None of them may stop the server starting.
export async function runStartupUpdates() {
    // People with no login (2026-11-06): email is unique only when filled in.
    try {
        const { ensureUserIndexes } = await import('./peopleService.js');
        await ensureUserIndexes();
    }
    catch (indexError) {
        console.error('User index update failed:', indexError.message);
    }
    // HR permissions that were impossible to give (2026-11-11): once per user.
    try {
        const { backfillHrPermissions, grantHrFeatureOnce, grantModuleFeatureOnce, ORDER_TRACKING_GRANTS, MARKETING_CONTENT_GRANTS, SALES_FUNNEL_GRANTS, CAMPAIGNS_GRANTS, AGENCIES_GRANTS, EXPENSES_GRANTS, EVENT_FLYER_GRANTS, separatePurchaseOnce } = await import('./hrPermissionBackfill.js');
        await backfillHrPermissions();
        await grantHrFeatureOnce('manpowerScore', 'hrManpowerScoreGrantedAt'); // feature 10, 2026-11-13
        await grantHrFeatureOnce('kra', 'hrKraGrantedAt'); // feature 25, 2026-11-23
        // Security re-check M5, 2026-11-27: the new switches for Holidays / HR Policy / HR Expenses, fully on
        // for every HR once, so nobody loses a page they had.
        await grantHrFeatureOnce('holidays', 'hrHolidaysGrantedAt');
        await grantHrFeatureOnce('hrPolicy', 'hrPolicyGrantedAt');
        await grantHrFeatureOnce('hrExpenses', 'hrExpensesGrantedAt');
        const { grantCompanyAdminPagesOnce } = await import('./hrPermissionBackfill.js');
        await grantCompanyAdminPagesOnce(); // feature 27, 2026-11-24: Company Admins saved with no pages
        const { grantHrOrgPagesOnce } = await import('./hrPermissionBackfill.js');
        await grantHrOrgPagesOnce(); // feature 29, 2026-11-24: HR sees Departments, sets Designations
        const { copyPlatformListsOnce } = await import('../controllers/adminSettingsController.js');
        await copyPlatformListsOnce(); // feature 28, 2026-11-24: packing checklist / document types / custom roles per company
        const { copySmtpToCompaniesOnce } = await import('../controllers/adminSettingsController.js');
        await copySmtpToCompaniesOnce(); // feature 37, 2026-12-01: the shared mailboxes copied into every company, once
        const { copyApiSettingsToCompaniesOnce } = await import('./integrations/companyIntegrations.js');
        await copyApiSettingsToCompaniesOnce(); // feature 37: the shared integrations copied into the companies they fed, once
        await grantModuleFeatureOnce('orderTracking', 'orderTrackingGrantedAt', ORDER_TRACKING_GRANTS); // feature 12, 2026-11-14
        await grantModuleFeatureOnce('salesFunnel', 'salesFunnelGrantedAt', SALES_FUNNEL_GRANTS); // feature 47 slice 2, 2026-12-09
        await grantModuleFeatureOnce('marketingContent', 'marketingContentGrantedAt', MARKETING_CONTENT_GRANTS); // F27, 2026-12-24
        await grantModuleFeatureOnce('campaigns', 'campaignsGrantedAt', CAMPAIGNS_GRANTS); // feature 47 slice 3, 2026-12-09
        await grantModuleFeatureOnce('agencies', 'agenciesGrantedAt', AGENCIES_GRANTS); // feature 62, 2026-12-15
        await grantModuleFeatureOnce('expenses', 'expensesGrantedAt', EXPENSES_GRANTS); // feature 62 slice 2, 2026-12-15 (security row 16)
        await grantModuleFeatureOnce('eventFlyer', 'eventFlyerGrantedAt', EVENT_FLYER_GRANTS); // security row 16 V1, 2026-12-15
        const { numberExistingOnce } = await import('./kraTasks/kraEscalation.js');
        await numberExistingOnce(); // feature 63, 2026-12-15: given tasks without a number get one, oldest first (then a no-op)
        const { stopStale } = await import('./leads/leadImport.js');
        await stopStale(); // feature 65, 2026-12-15: a lead import left "Running" by a restart → "Stopped"
        await separatePurchaseOnce(); // Purchase separated from Accounts, 2026-11-16 (docs/purchase-separation)
        const { grantTaskManagementOnce } = await import('./hrPermissionBackfill.js');
        await grantTaskManagementOnce(); // feature 33, 2026-11-25: the Task Management switch, kept on for everyone who has the page
        const { grantTaskManagementToNewHeadsOnce } = await import('./hrPermissionBackfill.js');
        await grantTaskManagementToNewHeadsOnce(); // feature 46, 2026-12-08: Complaint and Marketing heads get the page
        const { syncPermissionRoleOnce } = await import('./hrPermissionBackfill.js');
        await syncPermissionRoleOnce(); // feature 30, 2026-11-24: hidden permission role = real role (last, after the grants above)
        // Feature 34, 2026-11-26: the grants above give pages by role; nobody on a custom role keeps more than it allows.
        const { trimAllCustomRoleUsersAtStart } = await import('./access/customRoles.js');
        await trimAllCustomRoleUsersAtStart();
        // 26 Nov 2026: Store holds only R&D's two views (machines, sub child parts); the grants above can add more.
        const { applyRoleLimitsAtStart } = await import('./access/roleLimits.js');
        await applyRoleLimitsAtStart();
    }
    catch (permError) {
        console.error('HR permission backfill failed:', permError.message);
    }
    // Departments from roles (2026-11-06): an existing company with none gets
    // the list once. Must never stop the server starting.
    try {
        const { seedExistingCompanies } = await import('./departmentSeedService.js');
        await seedExistingCompanies();
    }
    catch (seedError) {
        console.error('Department seed failed:', seedError.message);
    }
}
