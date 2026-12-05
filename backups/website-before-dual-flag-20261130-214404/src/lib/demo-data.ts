/**
 * DEMONSTRATION DATA — FICTIONAL.
 * Every name, result, payment and statistic here is invented for the
 * Board of Trustees demonstration (1 December 2026). None of it is a real SDK record.
 * It lives only in code — it is never written to the database.
 */
export const DEMO_NOTICE = 'Demonstration data — fictional, not real SDK records';

export const demoEvents = [
  { id: 'ev1', title: 'Winter Social & Taster Session', date: '2026-12-12', time: '10:00', venue: 'Larkhall Circuit', type: 'Social', spaces: 24, booked: 17, status: 'Open' },
  { id: 'ev2', title: '2027 Championship — Round 1', date: '2027-01-23', time: '09:30', venue: 'Larkhall Circuit', type: 'Championship', spaces: 20, booked: 12, status: 'Open' },
  { id: 'ev3', title: 'Junior Practice Morning (14–17)', date: '2027-02-06', time: '09:00', venue: 'Larkhall Circuit', type: 'Practice', spaces: 12, booked: 5, status: 'Open' },
  { id: 'ev4', title: '2027 Championship — Round 2', date: '2027-02-27', time: '09:30', venue: 'Larkhall Circuit', type: 'Championship', spaces: 20, booked: 3, status: 'Draft' },
  { id: 'ev5', title: 'Annual General Meeting', date: '2027-03-13', time: '14:00', venue: 'Online (video, BSL)', type: 'Meeting', spaces: 0, booked: 0, status: 'Planned' },
];

export const demoAnnouncements = [
  { id: 'an1', date: '2026-11-28', title: '2027 membership applications now open', body: 'Apply online through the new Member Portal. Sign in with Discord, then complete your application.', tag: 'Membership' },
  { id: 'an2', date: '2026-11-20', title: 'Winter Social confirmed for 12 December', body: 'A relaxed taster session for new and returning drivers. BSL-friendly briefing with written instructions.', tag: 'Events' },
  { id: 'an3', date: '2026-11-09', title: 'New SDK website in development', body: 'The Board has reviewed early designs for the SDK Platform, including the member and staff portals.', tag: 'Club news' },
];

export const demoStandings = [
  { pos: 1, driver: 'Alex Morrison', team: 'Saltire Racing', points: 186, wins: 3, podiums: 6 },
  { pos: 2, driver: 'Jamie Fraser', team: 'Highland Thunder', points: 171, wins: 2, podiums: 5 },
  { pos: 3, driver: 'Kirsty McLeod', team: 'Saltire Racing', points: 158, wins: 1, podiums: 5 },
  { pos: 4, driver: 'Callum Reid', team: 'Clyde Apex', points: 142, wins: 1, podiums: 3 },
  { pos: 5, driver: 'Eilidh Grant', team: 'Highland Thunder', points: 129, wins: 0, podiums: 3 },
  { pos: 6, driver: 'Ross Duncan', team: 'Clyde Apex', points: 117, wins: 0, podiums: 2 },
  { pos: 7, driver: 'Morven Stewart', team: 'Forth Flyers', points: 98, wins: 0, podiums: 1 },
  { pos: 8, driver: 'Lewis Campbell', team: 'Forth Flyers', points: 86, wins: 0, podiums: 0 },
];

export const demoTeamStandings = [
  { pos: 1, team: 'Saltire Racing', points: 344 },
  { pos: 2, team: 'Highland Thunder', points: 300 },
  { pos: 3, team: 'Clyde Apex', points: 259 },
  { pos: 4, team: 'Forth Flyers', points: 184 },
];

export const demoMyResults = [
  { event: '2026 Round 6', date: '2026-10-17', qualified: 4, finished: 3, bestLap: '41.208', points: 26 },
  { event: '2026 Round 5', date: '2026-09-19', qualified: 6, finished: 5, bestLap: '41.552', points: 20 },
  { event: '2026 Round 4', date: '2026-08-22', qualified: 3, finished: 2, bestLap: '41.097', points: 30 },
  { event: '2026 Round 3', date: '2026-07-18', qualified: 7, finished: 6, bestLap: '41.903', points: 18 },
];

export const demoMyStats = { races: 14, wins: 1, podiums: 4, bestLap: '41.097', attendance: '86%', championshipPos: 4 };

export const demoApplications = [
  { id: 'APP-0142', name: 'Fiona Mackay', category: 'Adult', submitted: '2026-11-27', status: 'Application Submitted', discord: 'Verified' },
  { id: 'APP-0141', name: 'Euan Robertson', category: 'Junior (14–17)', submitted: '2026-11-25', status: 'Under Review', discord: 'Verified' },
  { id: 'APP-0139', name: 'Sarah Thomson', category: 'Adult', submitted: '2026-11-22', status: 'Awaiting Payment', discord: 'Verified' },
  { id: 'APP-0137', name: 'Daniel Paterson', category: 'Adult', submitted: '2026-11-18', status: 'Under Review', discord: 'Not in server' },
];

export const demoMembers = [
  { id: 'SDK-00012', name: 'Alex Morrison', category: 'Adult', status: 'Active Member', payment: 'Paid', expires: '2027-03-31' },
  { id: 'SDK-00015', name: 'Kirsty McLeod', category: 'Adult', status: 'Active Member', payment: 'Paid', expires: '2027-03-31' },
  { id: 'SDK-00021', name: 'Callum Reid', category: 'Adult', status: 'Awaiting Payment', payment: 'Outstanding', expires: '—' },
  { id: 'SDK-00024', name: 'Ruaridh Bell', category: 'Junior', status: 'Active Member', payment: 'Paid', expires: '2027-03-31' },
  { id: 'SDK-00027', name: 'Morven Stewart', category: 'Adult', status: 'Expired', payment: 'Lapsed', expires: '2026-10-31' },
  { id: 'SDK-00030', name: 'Lewis Campbell', category: 'Adult', status: 'Active Member', payment: 'Paid', expires: '2027-03-31' },
];

export const demoStaff = [
  { name: 'Demo Trustee A', roles: ['Chairperson', 'Board of Trustees'] },
  { name: 'Demo Trustee B', roles: ['Treasurer', 'Board of Trustees'] },
  { name: 'Demo Officer C', roles: ['Secretary'] },
  { name: 'Demo Officer D', roles: ['Fixture & Event Officer', 'SDK Member'] },
  { name: 'Demo Officer E', roles: ['Safeguarding Officer'] },
];

export const demoStats = {
  activeMembers: 38,
  juniorMembers: 6,
  pendingApplications: 4,
  upcomingEvents: 4,
  outstandingPayments: 3,
  discordMembers: 112,
  membershipTrend: [
    { label: 'Jun', value: 21 },
    { label: 'Jul', value: 24 },
    { label: 'Aug', value: 27 },
    { label: 'Sep', value: 31 },
    { label: 'Oct', value: 34 },
    { label: 'Nov', value: 38 },
  ],
};

export const demoMeetings = [
  { date: '2026-12-01', title: 'Board of Trustees — December meeting', status: 'Today', minutes: 'Pending' },
  { date: '2026-11-03', title: 'Board of Trustees — November meeting', status: 'Held', minutes: 'Approved' },
  { date: '2026-10-06', title: 'Board of Trustees — October meeting', status: 'Held', minutes: 'Approved' },
];

export const demoDecisions = [
  { ref: 'D-2026-14', title: 'Approve development of the SDK Website & Member Portal', type: 'Trustee vote', result: 'Open', votes: '— / —' },
  { ref: 'D-2026-13', title: 'Adopt 2027 race calendar (draft)', type: 'Trustee vote', result: 'Carried', votes: '5 for / 0 against' },
  { ref: 'D-2026-12', title: 'Preferred kit supplier consultation', type: 'Non-binding consultation', result: 'Closed', votes: '27 responses' },
];

export const demoFinance = [
  { label: 'Membership income (season)', value: '£1,140' },
  { label: 'Event fees collected', value: '£2,385' },
  { label: 'Outstanding payments', value: '£180' },
  { label: 'Circuit booking costs', value: '£2,960' },
];

export const demoAudit = [
  { time: '2026-11-30 15:42', actor: 'Demo Officer C', action: 'membership.status_changed', target: 'APP-0139', detail: 'Under Review → Awaiting Payment' },
  { time: '2026-11-30 14:10', actor: 'Demo Trustee A', action: 'decision.opened', target: 'D-2026-14', detail: 'Trustee vote opened' },
  { time: '2026-11-29 19:05', actor: 'Demo Officer D', action: 'event.published', target: 'ev1', detail: 'Winter Social published' },
];

export const demoDocuments = [
  { title: 'SDK Code of Conduct', updated: '2026-09-01', audience: 'All members' },
  { title: 'Safeguarding Policy', updated: '2026-09-01', audience: 'All members' },
  { title: 'Junior Member Guidance (14–17)', updated: '2026-09-01', audience: 'Juniors & guardians' },
  { title: 'Race Day Briefing — written version', updated: '2026-10-10', audience: 'Drivers' },
  { title: 'Privacy Notice', updated: '2026-11-01', audience: 'Everyone' },
];

export const demoTeams = [
  { name: 'Saltire Racing', captain: 'Alex Morrison', drivers: 4 },
  { name: 'Highland Thunder', captain: 'Jamie Fraser', drivers: 4 },
  { name: 'Clyde Apex', captain: 'Callum Reid', drivers: 3 },
  { name: 'Forth Flyers', captain: 'Morven Stewart', drivers: 3 },
];

export const demoNotifications = [
  { id: 'n1', title: 'Winter Social on 12 December', body: 'Registration is open. 7 spaces left.', time: '2 hours ago' },
  { id: 'n2', title: 'Complete your membership application', body: 'Signing in does not make you a member yet.', time: 'Today' },
  { id: 'n3', title: 'Round 6 results published', body: 'Championship standings updated.', time: '6 weeks ago' },
];

/* ── League stats (DEMO) ──
 * Points = championship points. DNS = Did Not Start. DNF = Did Not Finish.
 * Attended = rounds the driver attended out of the rounds held so far.
 */
export const DEMO_ROUNDS_HELD = 6;
export const demoLeagueStats = [
  { driver: 'Alex Morrison', team: 'Saltire Racing', points: 186, starts: 6, dns: 0, dnf: 0, attended: 6 },
  { driver: 'Jamie Fraser', team: 'Highland Thunder', points: 171, starts: 6, dns: 0, dnf: 1, attended: 6 },
  { driver: 'Kirsty McLeod', team: 'Saltire Racing', points: 158, starts: 5, dns: 1, dnf: 0, attended: 6 },
  { driver: 'Callum Reid', team: 'Clyde Apex', points: 142, starts: 5, dns: 0, dnf: 1, attended: 5 },
  { driver: 'Eilidh Grant', team: 'Highland Thunder', points: 129, starts: 5, dns: 0, dnf: 0, attended: 5 },
  { driver: 'Ross Duncan', team: 'Clyde Apex', points: 117, starts: 4, dns: 1, dnf: 1, attended: 5 },
  { driver: 'Morven Stewart', team: 'Forth Flyers', points: 98, starts: 4, dns: 0, dnf: 2, attended: 4 },
  { driver: 'Lewis Campbell', team: 'Forth Flyers', points: 86, starts: 3, dns: 1, dnf: 0, attended: 4 },
];

/* ── Events with status (DEMO) ── */
export type EventStatus = 'upcoming' | 'postponed' | 'cancelled';
export const demoEventList: { id: string; title: string; date: string; time: string; venue: string; type: string; status: EventStatus; note?: string; newDate?: string }[] = [
  { id: 'e1', title: 'Winter Social & Taster Session', date: '2026-12-12', time: '10:00 – 13:00', venue: 'Larkhall Circuit', type: 'Social', status: 'upcoming' },
  { id: 'e2', title: '2027 Championship — Round 1', date: '2027-01-23', time: '09:30 – 16:00', venue: 'Larkhall Circuit', type: 'Championship', status: 'upcoming' },
  { id: 'e3', title: 'Junior Practice Morning (14–17)', date: '2027-02-06', time: '09:00 – 12:00', venue: 'Larkhall Circuit', type: 'Practice', status: 'upcoming' },
  { id: 'e4', title: 'Annual General Meeting', date: '2027-03-13', time: '14:00 – 16:00', venue: 'Online (video, BSL)', type: 'Meeting', status: 'upcoming' },
  { id: 'e5', title: 'Christmas Endurance Race', date: '2026-12-19', time: '10:00 – 15:00', venue: 'Larkhall Circuit', type: 'Race', status: 'postponed', note: 'Circuit availability. New date to be confirmed.', },
  { id: 'e6', title: 'Night Sprint Practice', date: '2026-11-21', time: '18:00 – 21:00', venue: 'Larkhall Circuit', type: 'Practice', status: 'postponed', note: 'Moved because of weather.', newDate: '2027-01-09' },
  { id: 'e7', title: 'Autumn Team Relay', date: '2026-11-07', time: '10:00 – 14:00', venue: 'Larkhall Circuit', type: 'Race', status: 'cancelled', note: 'Not enough drivers registered. Entry fees refunded.' },
];
