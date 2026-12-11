/* The club's sponsor and partner list: the single source for the home page strip and the Partners page.
   PLACEHOLDERS: every name below stands in for a real partner until the club supplies its list.

   One line per partner per season. Fields:
     name      the partner's name as it should appear
     season    the season it backed, e.g. "2026"
     type      "title" (title partner), "sponsor", "media" (media partner) or "vendor" (venue and vendors)
     role      what it did, in a few words, e.g. "Gold sponsor" or "Food partner"
     events    which events it backed: "marxcellence", "innovade", "amelior", "intra-ignite", or "club" for club-wide
     featured  true to show it in the home page strip (current season only)
     url       its website (optional)
     logo      path to its logo, e.g. "a/partners/brand.svg" (optional; light logos read best on the dark tiles)

   To start a new season: add its year to SEASONS (newest first) and add its partners. The home strip and the
   Partners page both open on the first season in the list. */
(() => {
  const SEASONS = ['2026', '2025', '2024'];

  const EVENTS = {
    marxcellence: { name: 'MarXcellence', color: '#c8404a' },
    innovade: { name: 'Innovade', color: '#b5596b' },
    amelior: { name: 'Amelior', color: '#d98f93' },
    'intra-ignite': { name: 'Intra-Ignite', color: '#ef6a72' },
    club: { name: 'Club-wide', color: '#f4efe4' },
  };

  const TYPES = {
    title: { name: 'Title partners', one: 'Title partner' },
    sponsor: { name: 'Sponsors', one: 'Sponsor' },
    media: { name: 'Media partners', one: 'Media partner' },
    vendor: { name: 'Venue and vendors', one: 'Venue or vendor' },
  };

  const P = (name, season, type, role, events, featured = false) => ({ name, season, type, role, events, featured });

  const PARTNERS = [
    // 2026 season
    P('Title Sponsor A', '2026', 'title', 'Title sponsor', ['marxcellence'], true),
    P('Title Sponsor B', '2026', 'title', 'Title sponsor', ['innovade'], true),
    P('Sponsor A', '2026', 'sponsor', 'Gold sponsor', ['marxcellence', 'innovade'], true),
    P('Sponsor B', '2026', 'sponsor', 'Gold sponsor', ['innovade'], true),
    P('Sponsor C', '2026', 'sponsor', 'Session partner', ['amelior'], true),
    P('Sponsor D', '2026', 'sponsor', 'Prize partner', ['intra-ignite'], true),
    P('Sponsor E', '2026', 'sponsor', 'Club partner', ['club'], true),
    P('Sponsor F', '2026', 'sponsor', 'Silver sponsor', ['marxcellence']),
    P('Sponsor G', '2026', 'sponsor', 'Silver sponsor', ['innovade']),
    P('Media Partner A', '2026', 'media', 'Online media partner', ['marxcellence', 'innovade', 'amelior'], true),
    P('Media Partner B', '2026', 'media', 'Print media partner', ['innovade']),
    P('Media Partner C', '2026', 'media', 'Radio partner', ['club']),
    P('Venue Partner A', '2026', 'vendor', 'Venue partner', ['innovade']),
    P('Food Vendor A', '2026', 'vendor', 'Food partner', ['marxcellence']),
    P('Food Vendor B', '2026', 'vendor', 'Beverage partner', ['intra-ignite']),
    P('Print Vendor A', '2026', 'vendor', 'Print and merchandise', ['club']),
    P('Photo Partner A', '2026', 'vendor', 'Photography partner', ['amelior']),

    // 2025 season
    P('Title Sponsor C', '2025', 'title', 'Title sponsor', ['marxcellence', 'innovade']),
    P('Sponsor A', '2025', 'sponsor', 'Gold sponsor', ['marxcellence']),
    P('Sponsor H', '2025', 'sponsor', 'Gold sponsor', ['innovade']),
    P('Sponsor I', '2025', 'sponsor', 'Session partner', ['amelior']),
    P('Sponsor J', '2025', 'sponsor', 'Prize partner', ['intra-ignite']),
    P('Sponsor K', '2025', 'sponsor', 'Silver sponsor', ['marxcellence']),
    P('Media Partner A', '2025', 'media', 'Online media partner', ['marxcellence', 'innovade']),
    P('Media Partner D', '2025', 'media', 'Television partner', ['innovade']),
    P('Venue Partner B', '2025', 'vendor', 'Venue partner', ['marxcellence']),
    P('Food Vendor C', '2025', 'vendor', 'Food partner', ['innovade', 'intra-ignite']),
    P('Print Vendor A', '2025', 'vendor', 'Print and merchandise', ['club']),
    P('Gift Partner A', '2025', 'vendor', 'Gift partner', ['amelior']),

    // 2024 season
    P('Title Sponsor D', '2024', 'title', 'Title sponsor', ['innovade']),
    P('Sponsor L', '2024', 'sponsor', 'Gold sponsor', ['marxcellence']),
    P('Sponsor M', '2024', 'sponsor', 'Session partner', ['amelior']),
    P('Sponsor N', '2024', 'sponsor', 'Prize partner', ['intra-ignite']),
    P('Sponsor O', '2024', 'sponsor', 'Club partner', ['club']),
    P('Media Partner E', '2024', 'media', 'Online media partner', ['marxcellence', 'innovade']),
    P('Media Partner B', '2024', 'media', 'Print media partner', ['innovade']),
    P('Venue Partner B', '2024', 'vendor', 'Venue partner', ['innovade']),
    P('Food Vendor D', '2024', 'vendor', 'Food partner', ['marxcellence']),
    P('Print Vendor B', '2024', 'vendor', 'Print partner', ['club']),
  ];

  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

  /* A partner's mark: its logo when supplied, otherwise a typographic stand-in that varies by name,
     so a wall of placeholders still reads like a wall of different brands. */
  const hash = s => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  const mark = p => {
    if (p.logo) return `<img class="pm-img" src="${esc(p.logo)}" alt="" loading="lazy" decoding="async">`;
    const v = hash(p.name) % 4;
    return `<span class="pm pm-${v}" aria-hidden="true"><i></i>${esc(p.name)}</span>`;
  };

  window.MIBC_PARTNERS = { SEASONS, EVENTS, TYPES, PARTNERS, mark, esc };
})();
