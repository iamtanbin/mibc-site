// The MIBC Journal: sample stories and shared helpers for journal.html and article.html.
// Real stories are written on /organizer/journal/ and placed in the page by worker/journal.mjs as JOURNAL_LIVE.
// CONTENT NOTE: the articles below are samples written from public facts about the four events; dates and bylines are
// placeholders. They show only while no story is published, and in previews that run without the Worker.
window.JOURNAL = {
  sections: ['News', 'Features', 'Guides', 'Opinion'],
  articles: [
    {
      slug: 'marxcellence-2026-opens-registration',
      section: 'News',
      title: 'MarXcellence 2026 opens registration for its digital marketing case competition',
      dek: 'The club’s flagship competition returns for university teams who want to build a campaign for a real brand and defend it in front of industry judges.',
      author: 'MIBC Editorial Team',
      date: '2026-11-28',
      image: 'photo-f31955593-960', imageAlt: 'A packed audience at a competition session',
      source: { label: 'Coverage on TBS Graduates', url: 'https://tbsgraduates.net/campus/nsu-mibc-unveils-marxcellence-2026-opens-registration-for-digital-marketing-case-competition/' },
      tags: ['MarXcellence', 'Competitions'],
      body: [
        { p: 'Registration is open for MarXcellence 2026, the digital marketing case competition run by the Marketing and International Business Club of North South University. The competition invites university teams to take on a real brand problem, find the insight that matters and turn it into a digital campaign.' },
        { h: 'What teams are asked to do' },
        { p: 'Every MarXcellence brief follows the same arc. Teams study the brand’s audience, decide which insight the campaign should rest on, and then build the plan: the channels, the content and how the budget is spent. The final step is the hardest one. Teams present their plan to industry professionals and answer their questions.' },
        { q: 'The best campaigns do not start with a channel. They start with a person and a problem worth solving for them.' },
        { h: 'Who should enter' },
        { p: 'MarXcellence is built for students who want to practise marketing the way it is done at work: under a deadline, as a team, with a client in mind. Teams usually mix skills, pairing someone comfortable with research and numbers with someone who can write and someone who can present.' },
        { ul: ['Read the brief twice before brainstorming anything.', 'Agree on one insight early and test every idea against it.', 'Leave time to rehearse the presentation, not just to finish the slides.'] },
        { h: 'Where to find the details' },
        { p: 'Dates, rules and the registration form are published on the official MarXcellence website. The club will share announcements and results on its social channels and here in the Journal.' }
      ]
    },
    {
      slug: 'inside-amelior',
      section: 'Features',
      title: 'Inside Amelior: why the club brings industry into the classroom',
      dek: 'Amelior is MIBC’s series of expert-led sessions. Its aim is simple: close the gap between what students learn and what employers expect.',
      author: 'MIBC Editorial Team',
      date: '2026-11-20',
      image: 'photo-f202761611-960', imageAlt: 'A speaker in conversation on stage',
      tags: ['Amelior', 'Industry'],
      body: [
        { p: 'Most of what students learn about marketing and business arrives through textbooks and case studies. Amelior adds a different voice: people who do the work every day, speaking directly to students about how it really happens.' },
        { h: 'A bridge between theory and practice' },
        { p: 'Each Amelior session takes a practical theme, from selling to presenting yourself professionally, and asks a professional to show how it works in their world. The format leaves room for questions, because the most useful answers usually come from the questions students did not know they had.' },
        { q: 'A good session leaves students with one habit they can use on Monday morning.' },
        { h: 'Why it matters for the club' },
        { p: 'Amelior shapes the rest of the MIBC calendar too. Ideas that come up in sessions find their way into competition briefs and workshops, and the professionals who speak at Amelior often return as judges and mentors.' },
        { p: 'Upcoming sessions are announced on the Events page and on the club’s social channels.' }
      ]
    },
    {
      slug: 'how-a-business-case-is-judged',
      section: 'Guides',
      title: 'How an international business case is judged',
      dek: 'Strategic analysis, a clear recommendation and a confident defence. A guide to what judges look for at competitions like Innovade.',
      author: 'MIBC Events Team',
      date: '2026-11-12',
      image: 'photo-f202377417-960', imageAlt: 'Presenters and an audience in a conference room',
      tags: ['Innovade', 'Competitions', 'Guides'],
      body: [
        { p: 'Innovade, the club’s international business competition, asks teams to analyse a case, recommend a strategy and present it. Judging criteria differ from competition to competition, but most panels reward the same things.' },
        { h: '1. The problem is defined before it is solved' },
        { p: 'Strong teams state the real problem in one sentence before they propose anything. Judges notice quickly when a recommendation answers a different question from the one the case asked.' },
        { h: '2. Analysis leads somewhere' },
        { p: 'Frameworks are tools, not decoration. Every chart and every framework on a slide should push the audience towards the recommendation. If a piece of analysis does not change the decision, it can go in the appendix.' },
        { q: 'Judges remember the recommendation, not the number of frameworks.' },
        { h: '3. The recommendation is specific' },
        { p: 'A clear answer names what to do, in which market, in what order and with what risks. International cases add questions of entry mode, partners and local context, so the best teams show they have thought about the place, not just the plan.' },
        { h: '4. The defence is calm' },
        { p: 'Questions from judges are a chance to show depth. Teams that prepare likely questions in advance, and agree who answers what, come across as a team that owns its plan.' }
      ]
    },
    {
      slug: 'intra-ignite-enterprise-first',
      section: 'Features',
      title: 'Intra-Ignite: where NSU undergraduates try enterprise first',
      dek: 'The club’s competition for North South University undergraduates is often the first place students pitch an idea of their own.',
      author: 'MIBC Editorial Team',
      date: '2026-10-30',
      image: 'photo-f125372511-960', imageAlt: 'Students working together around laptops',
      tags: ['Intra-Ignite', 'Competitions'],
      body: [
        { p: 'Intra-Ignite exists to foster a culture of innovation and creative enterprise within North South University. It is open to NSU undergraduates, and for many of them it is the first time they turn an idea into something they have to defend in public.' },
        { h: 'A first stage, by design' },
        { p: 'Because it is an intra-university competition, Intra-Ignite can be a gentler starting point than a national case competition. Teams meet peers from across faculties, try roles they have not tried before and get feedback before they step onto a bigger stage.' },
        { q: 'The first pitch is the hardest one. Every pitch after it gets easier.' },
        { h: 'What participants take away' },
        { p: 'The lasting value is rarely the trophy. It is the experience of working to a deadline with a team, the confidence of presenting, and the feedback from people who read a lot of ideas.' },
        { p: 'Dates and details for the next edition will appear on the Events page.' }
      ]
    },
    {
      slug: 'think-internationally',
      section: 'Opinion',
      title: 'Marketing students should learn to think internationally',
      dek: 'Brands, audiences and careers cross borders. A student club is one of the best places to practise that before the stakes are real.',
      author: 'MIBC Editorial Team',
      date: '2026-10-18',
      image: 'photo-f148954824-960', imageAlt: 'A panel discussion in front of an audience',
      tags: ['Opinion', 'International business'],
      body: [
        { p: 'Every marketing decision now has an international side. Products are made in one country and sold in another; audiences discover brands through platforms with no borders; and graduates may work for companies whose markets they have never visited.' },
        { h: 'Context is a skill' },
        { p: 'Thinking internationally is not about memorising facts about other countries. It is the habit of asking what changes when the audience, the culture or the rules change, and what stays the same.' },
        { q: 'Envision beyond borders is not a slogan. It is a way of asking better questions.' },
        { h: 'Where a club helps' },
        { p: 'Case competitions with international briefs, sessions with professionals who work across markets and teams made of people with different backgrounds all train that habit. That is why the club builds its year around them.' }
      ]
    },
    {
      slug: 'presenting-to-industry-judges',
      section: 'Guides',
      title: 'Presenting to industry judges: a practical checklist',
      dek: 'Twelve minutes, one recommendation and a panel that has seen it all. How to prepare a presentation that holds up under questions.',
      author: 'MIBC Events Team',
      date: '2026-10-05',
      image: 'photo-f151126781-960', imageAlt: 'An audience listening to a presentation',
      tags: ['Guides', 'Presenting'],
      body: [
        { p: 'Every MIBC competition ends the same way: a team, a screen and a panel of judges. Preparation makes the difference between a plan that sounds good and a plan that survives questions.' },
        { h: 'Before the day' },
        { ul: ['Write the recommendation as one sentence and put it on the second slide.', 'Cut any slide you cannot explain in thirty seconds.', 'Rehearse with a timer, then rehearse again with someone asking hard questions.'] },
        { h: 'In the room' },
        { p: 'Speak to the judges, not to the screen. Hand over between speakers cleanly, and let one person keep time. If something goes wrong with the slides, keep talking: judges are listening for the thinking, not the transitions.' },
        { q: 'Clarity beats polish. A clear plan with simple slides wins over a confusing plan with beautiful ones.' },
        { h: 'Answering questions' },
        { p: 'Listen to the whole question, pause, and answer the question that was asked. It is fine to say what you would need to find out. Judges respect a team that knows the limits of its analysis.' }
      ]
    }
  ]
};

(() => {
  const J = window.JOURNAL, live = window.JOURNAL_LIVE;
  J.live = !!live;
  J.failed = !!live?.failed;
  if (live) { J.articles = live.articles; document.querySelector('.credits')?.remove(); } // The credits line is about the samples.
  // Stories open at /journal/<slug>, one level down, so links back need this in front.
  J.root = location.pathname.startsWith('/journal/') ? '/' : '';
  J.slug = J.root ? location.pathname.split('/')[2] : new URLSearchParams(location.search).get('s') || '';
  const words = a => a.body.map(b => b.p || b.h || b.q || (b.ul || []).join(' ')).join(' ').split(/\s+/).length;
  if (!live) J.articles.forEach((a, i) => { a.minutes = Math.max(2, Math.round(words(a) / 200)); a.reads = [9, 7, 6, 5, 4, 3][i] || 1; });
  // Published stories come in the order set on the Stories screen. Samples go newest first.
  J.ordered = live ? J.articles : [...J.articles].sort((a, b) => b.date.localeCompare(a.date));
  J.bySlug = s => J.articles.find(a => a.slug === s);
  J.fmt = d => new Date(d + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  J.url = a => live ? `/journal/${a.slug}` : `${J.root}article.html?s=${a.slug}`;
  J.img = (a, size = 960) => a.photo ?? `${J.root}a/photos/${a.image.replace(/-960$/, size === 960 ? '-960' : '-500')}.jpg`;
})();
