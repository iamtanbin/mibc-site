import { API_PREFIX, handleTicketApi, serveTicketPage } from './worker/ticketing.mjs';
import { campaignGateway, serveAdmin } from './worker/campaigns/gateway.mjs';
import { PUBLIC_CASE_API, handlePublicCaseApi, serveCasePage } from './worker/cases.mjs';
import { limitRequest } from './worker/protect.mjs';
import { ADMIN_SUPPORT_PREFIX, PUBLIC_SUPPORT_API, handleAdminSupport, handlePublicSupportApi } from './worker/support.mjs';
import { PUBLIC_CONTACT_API, handlePublicContact } from './worker/contact.mjs';
import { isJournalPage, serveJournal } from './worker/journal.mjs';
import { PUBLIC_NEWSLETTER_API, TRACK_PREFIX, handlePublicNewsletter, startDueNewsletters } from './worker/newsletter.mjs';

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    // Turn away floods before any database work.
    const limited = await limitRequest(request, env);
    if (limited) return limited;
    // Help desk screens inside /admin. Handled here, not by the campaign service.
    if (url.pathname === ADMIN_SUPPORT_PREFIX || url.pathname.startsWith(`${ADMIN_SUPPORT_PREFIX}/`)) return handleAdminSupport(request, env);
    if (url.pathname === '/api/campaigns' || url.pathname.startsWith('/api/campaigns/')) return campaignGateway(request, env);
    if (url.pathname === '/admin' || url.pathname.startsWith('/admin/')) return serveAdmin(request, env);
    if (url.pathname.startsWith(API_PREFIX)) return handleTicketApi(request, env, ctx);
    if (url.pathname.startsWith(PUBLIC_NEWSLETTER_API) || url.pathname.startsWith(TRACK_PREFIX)) return handlePublicNewsletter(request, env, ctx);
    if (url.pathname.startsWith(PUBLIC_CONTACT_API)) return handlePublicContact(request, env);
    if (url.pathname.startsWith(PUBLIC_SUPPORT_API)) return handlePublicSupportApi(request, env);
    if (url.pathname.startsWith(PUBLIC_CASE_API)) return handlePublicCaseApi(request, env, ctx);
    if (url.pathname === '/case' || url.pathname.startsWith('/case/')) return serveCasePage(request, env, '/case/', ctx);
    if (url.pathname === '/casemanagement' || url.pathname.startsWith('/casemanagement/')) return serveCasePage(request, env, '/casemanagement/');
    if (url.pathname === '/ticketmanagement' || url.pathname.startsWith('/ticketmanagement/')) return serveTicketPage(request, env);
    if (isJournalPage(url.pathname)) return serveJournal(request, env);
    return env.ASSETS.fetch(request);
  },

  // Every five minutes: start newsletters whose scheduled time has come.
  async scheduled(controller, env, ctx) {
    ctx.waitUntil(startDueNewsletters(env));
  },
};
