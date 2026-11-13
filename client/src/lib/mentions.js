function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Splits comment text into plain strings and { mention } parts for highlighting.
 * Follows the same matching rules as server/src/lib/mentions.js.
 */
export function splitMentions(body, members) {
  const firstNameCounts = new Map();
  for (const member of members) {
    const first = member.name.split(/\s+/)[0].toLowerCase();
    firstNameCounts.set(first, (firstNameCounts.get(first) ?? 0) + 1);
  }

  const aliases = new Set();
  for (const member of members) {
    aliases.add(member.name.toLowerCase());
    const first = member.name.split(/\s+/)[0].toLowerCase();
    if (firstNameCounts.get(first) === 1) aliases.add(first);
  }
  if (aliases.size === 0) return [body];

  const names = [...aliases].sort((a, b) => b.length - a.length).map(escapeRegex);
  const pattern = new RegExp(`(^|[^\\w@])(@(?:${names.join('|')}))(?!\\w)`, 'gi');

  const parts = [];
  let cursor = 0;
  for (const match of body.matchAll(pattern)) {
    const start = match.index + match[1].length;
    if (start > cursor) parts.push(body.slice(cursor, start));
    parts.push({ mention: match[2] });
    cursor = start + match[2].length;
  }
  if (cursor < body.length) parts.push(body.slice(cursor));
  return parts;
}
