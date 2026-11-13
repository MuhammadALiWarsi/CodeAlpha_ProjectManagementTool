function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Finds the project members @-mentioned in a comment. A member matches by full
 * name, or by first name when no other member shares it. Longer names are tried
 * first so "@Ann Lee" is never read as "@Ann".
 *
 * client/src/lib/mentions.js applies the same rules to highlight mentions.
 */
export function findMentionedUserIds(body, members) {
  const firstNameCounts = new Map();
  for (const member of members) {
    const first = member.name.split(/\s+/)[0].toLowerCase();
    firstNameCounts.set(first, (firstNameCounts.get(first) ?? 0) + 1);
  }

  const aliases = new Map();
  for (const member of members) {
    aliases.set(member.name.toLowerCase(), member.id);
    const first = member.name.split(/\s+/)[0].toLowerCase();
    if (firstNameCounts.get(first) === 1) aliases.set(first, member.id);
  }
  if (aliases.size === 0) return [];

  const names = [...aliases.keys()].sort((a, b) => b.length - a.length).map(escapeRegex);
  const pattern = new RegExp(`(?:^|[^\\w@])@(${names.join('|')})(?!\\w)`, 'gi');

  const ids = new Set();
  for (const match of body.matchAll(pattern)) {
    ids.add(aliases.get(match[1].toLowerCase()));
  }
  return [...ids];
}
