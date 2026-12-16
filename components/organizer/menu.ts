// One menu for every organizer tool. Add new tools here.
export const ORGANIZER_MENU = [
  { href: '/organizer/', label: 'Home', about: 'All organizer tools in one place.' },
  { href: '/ticketmanagement/#scan', label: 'Check-in', about: 'Scan tickets at the door.' },
  { href: '/ticketmanagement/#event', label: 'Events and tickets', about: 'Set up an event and manage who is registered.' },
  { href: '/ticketmanagement/#mail', label: 'Ticket emails', about: 'Send QR tickets to registered people. Super admins only.', superOnly: true },
  { href: '/admin/#emails', label: 'Info emails', about: 'Briefings and announcements. Super admins only.', superOnly: true },
  { href: '/admin/#lists', label: 'Team lists', about: 'The people in each team.' },
  { href: '/casemanagement/', label: 'Case files', about: 'Upload cases and copy their links.' },
  { href: '/ticketmanagement/#support', label: 'Help desk', about: 'Answer chats from the website.' },
];
