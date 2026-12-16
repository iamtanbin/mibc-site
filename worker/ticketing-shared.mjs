import { fixPhone, parseTeamSheet } from './campaigns/teams.mjs';
// Shared by the Worker and the local ticket scripts. Uses only Web Crypto, so it
// runs unchanged in Cloudflare Workers and in Node 20 or later.

// QR alphanumeric mode only stores 0-9, A-Z and a few symbols. Twelve characters
// from this 32 letter alphabet (no 0, 1, I or O) give 60 random bits and still
// fit a version 1 QR code at high error correction, which phones decode fastest.
export const TOKEN_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
export const TOKEN_LENGTH = 12;
export const TOKEN_PATTERN = /^[2-9A-HJ-NP-Z]{12}$/;

export function createToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(TOKEN_LENGTH));
  let token = '';
  for (const byte of bytes) token += TOKEN_ALPHABET[byte & 31];
  return token;
}

export function normalizeToken(value) {
  const token = String(value ?? '').trim().toUpperCase();
  return TOKEN_PATTERN.test(token) ? token : null;
}

const PBKDF2_ITERATIONS = 100000; // The maximum Cloudflare Workers allow.

function toBase64Url(bytes) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(text) {
  const binary = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(binary, char => char.charCodeAt(0));
}

async function derive(password, salt, iterations) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256);
  return new Uint8Array(bits);
}

export async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await derive(password, salt, PBKDF2_ITERATIONS);
  return `pbkdf2_sha256$${PBKDF2_ITERATIONS}$${toBase64Url(salt)}$${toBase64Url(hash)}`;
}

export async function verifyPassword(password, stored) {
  const [scheme, iterations, salt, expected] = String(stored).split('$');
  if (scheme !== 'pbkdf2_sha256' || !salt || !expected) return false;
  const actual = await derive(password, fromBase64Url(salt), Number(iterations));
  const wanted = fromBase64Url(expected);
  if (actual.length !== wanted.length) return false;
  let difference = 0;
  for (let index = 0; index < actual.length; index += 1) difference |= actual[index] ^ wanted[index];
  return difference === 0;
}

export async function sha256Hex(text) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('');
}

export function randomHex(byteLength = 32) {
  return [...crypto.getRandomValues(new Uint8Array(byteLength))].map(byte => byte.toString(16).padStart(2, '0')).join('');
}

// Small RFC 4180 parser: quoted fields, escaped quotes, commas and newlines.
export function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  const input = String(text).replace(/^﻿/, '');
  for (let index = 0; index < input.length; index += 1) {
    const char = input[index];
    if (quoted) {
      if (char === '"' && input[index + 1] === '"') { field += '"'; index += 1; }
      else if (char === '"') quoted = false;
      else field += char;
    } else if (char === '"') quoted = true;
    else if (char === ',') { row.push(field); field = ''; }
    else if (char === '\n' || char === '\r') {
      if (char === '\r' && input[index + 1] === '\n') index += 1;
      row.push(field); rows.push(row); row = []; field = '';
    } else field += char;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows.filter(cells => cells.some(cell => cell.trim() !== ''));
}

export function cleanAttendee(input) {
  const name = String(input?.name ?? '').replace(/\s+/g, ' ').trim().slice(0, 120);
  const studentId = String(input?.studentId ?? '').replace(/\s+/g, '').slice(0, 40) || null;
  const email = String(input?.email ?? '').trim().toLowerCase().slice(0, 160) || null;
  const phone = String(input?.phone ?? '').replace(/[^0-9+\-() ]/g, '').replace(/\s+/g, ' ').trim().slice(0, 30) || null;
  const team = String(input?.team ?? '').replace(/\s+/g, ' ').trim().slice(0, 80) || null;
  if (!name) return { error: 'Name is required' };
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: `Email looks wrong for ${name}` };
  return { attendee: { name, studentId, email, phone, team } };
}

// A team sheet has one row per team with repeated member columns (the Google
// Forms export). It becomes one row per person; the first member is the leader.
function teamSheetRows(text, header) {
  const labels = header.map(cell => cell.trim().toLowerCase().replace(/[^a-z]/g, ''));
  const names = labels.filter(label => /(^(full)?name|name$)/.test(label) && !/(team|institut|universit|school|college|user|nick|company|organi[sz])/.test(label));
  if (names.length < 2 || !labels.some(label => label.startsWith('teamname') || label === 'team')) return null;
  return parseTeamSheet(text).flatMap(team => team.members.map((member, index) => ({
    line: team.row * 100 + index,
    label: `Row ${team.row}, member ${index + 1}`,
    cells: { name: member.name, studentId: member.studentId, email: member.email, phone: member.phone, team: team.team },
    leader: index === 0,
  })));
}

// Finds Name, ID and Email columns by header, in any order. Serial number
// columns and anything else are ignored, so exported sheets work as they are.
export function attendeesFromCsv(text, fixes = {}) {
  const [header, ...body] = parseCsv(text);
  if (!header) return { attendees: [], invalid: [], error: 'The file is empty' };
  const labels = header.map(cell => cell.trim().toLowerCase().replace(/[^a-z]/g, ''));
  const nameColumn = labels.findIndex(label => ['name', 'fullname', 'studentname', 'attendeename'].includes(label));
  const idColumn = labels.findIndex(label => ['id', 'studentid', 'nsuid', 'idno', 'idnumber'].includes(label));
  const emailColumn = labels.findIndex(label => label.includes('mail'));
  const phoneColumn = labels.findIndex(label => ['phone', 'phonenumber', 'mobile', 'mobilenumber', 'contact', 'contactnumber', 'whatsapp', 'cell'].includes(label));
  const teamColumn = labels.findIndex(label => ['team', 'teamname', 'group', 'groupname'].includes(label));
  let members;
  try { members = teamSheetRows(text, header); } catch (problem) { return { attendees: [], invalid: [], error: problem.message }; }
  if (!members && nameColumn < 0) return { attendees: [], invalid: [], error: 'Add a Name column header to the CSV' };
  const attendees = [];
  const invalid = [];
  const rows = members ?? body.map((cells, index) => ({
    line: index + 2,
    cells: {
      name: cells[nameColumn],
      studentId: idColumn >= 0 ? cells[idColumn] : '',
      email: emailColumn >= 0 ? cells[emailColumn] : '',
      phone: phoneColumn >= 0 ? fixPhone(cells[phoneColumn] ?? '') : '',
      team: teamColumn >= 0 ? cells[teamColumn] : '',
    },
  }));
  // In a one-person-per-row sheet the first person listed in a team leads it.
  const led = new Set();
  rows.forEach(({ line, label, cells, leader }) => {
    // The organizer can correct a row from the preview. Their text replaces the file's cell for that row number.
    const fix = fixes?.[line] ?? null;
    const raw = Object.fromEntries(Object.entries(cells).map(([key, value]) => [key, fix && typeof fix[key] === 'string' ? fix[key] : value ?? '']));
    const result = cleanAttendee(raw);
    const where = label ? { line, label } : { line };
    if (result.error) return invalid.push({ ...where, reason: result.error, row: raw });
    const { team } = result.attendee;
    const leads = Boolean(team) && (members ? leader : !led.has(team.toLowerCase()));
    if (team) led.add(team.toLowerCase());
    attendees.push({ ...result.attendee, leader: leads ? 1 : 0, ...where });
  });
  if (members) return { attendees, invalid, columns: { name: true, email: true, phone: true, team: true, studentId: true } };
  const columns = { name: true, email: emailColumn >= 0, phone: phoneColumn >= 0, team: teamColumn >= 0, studentId: idColumn >= 0 };
  return { attendees, invalid, columns };
}
