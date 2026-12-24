'use strict';

const EMAIL_RE = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
const UID_RE = /^[a-zA-Z0-9_-]{1,128}$/;

const parseAllowlist = (raw) => {
  const emails = new Set();
  const uids = new Set();
  if (typeof raw !== 'string' || !raw.trim()) {
    return { emails, uids, configured: false };
  }

  for (const part of raw.split(/[,\s]+/)) {
    const value = part.trim();
    if (!value) continue;
    if (value.includes('@')) {
      const email = value.toLowerCase();
      if (EMAIL_RE.test(email)) emails.add(email);
      continue;
    }
    if (UID_RE.test(value)) uids.add(value);
  }

  return {
    emails,
    uids,
    configured: emails.size > 0 || uids.size > 0,
  };
};

const resolveAllowlist = (raw) => {
  if (raw === undefined || raw === null) {
    return parseAllowlist('');
  }
  return parseAllowlist(raw);
};

const isAllowlisted = (allowlist, identity) => {
  if (!allowlist || !allowlist.configured || !identity) return false;
  if (identity.uid && allowlist.uids.has(identity.uid)) return true;
  const email = typeof identity.email === 'string' ? identity.email.trim().toLowerCase() : '';
  if (email && identity.emailVerified !== false && allowlist.emails.has(email)) return true;
  return false;
};

module.exports = {
  parseAllowlist,
  resolveAllowlist,
  isAllowlisted,
};
