const BLOCKED_WORDS = [
  'fuck',
  'shit',
  'bitch',
  'asshole',
  'bastard',
  'dick',
  'pussy',
  'cunt',
  'whore',
  'slut',
  'sexy',
  'porn',
  'nude',
  'nudes',
  'nigger',
  'nigga',
  'faggot',
  'retard',
  'kys',
];

// Maps symbol/number tricks (like Se%y, sh1t, @ss, f*ck) back to normal letters
const CHAR_MAP: Record<string, string> = {
  '@': 'a',
  '4': 'a',
  '8': 'b',
  '(': 'c',
  '3': 'e',
  '6': 'g',
  '9': 'g',
  '#': 'h',
  '!': 'i',
  '1': 'i',
  '|': 'i',
  '0': 'o',
  '5': 's',
  '$': 's',
  '%': 'x',
  '7': 't',
  '+': 't',
  '2': 'z',
};

function normalizeToken(word: string): string {
  const lower = word.toLowerCase();
  let mapped = '';

  for (const ch of lower) {
    if (CHAR_MAP[ch]) {
      mapped += CHAR_MAP[ch];
    } else if (/[a-z]/.test(ch)) {
      mapped += ch;
    }
    // Ignores wildcards like *, _, -, . inside words (e.g., f*u*c*k -> fuck)
  }

  // Collapse repeated letters (e.g., fuuuuck -> fuck, sexxxy -> sexy)
  return mapped.replace(/(.)\1{2,}/g, '$1$1');
}

export function containsProfanity(text: string): boolean {
  const tokens = text.split(/\s+/);
  for (const token of tokens) {
    // Skip URLs and @mentions so normal links/usernames don't false-trigger
    if (token.startsWith('http://') || token.startsWith('https://') || token.startsWith('@')) {
      continue;
    }
    const clean = normalizeToken(token);
    if (BLOCKED_WORDS.some((bad) => clean === bad || clean.includes(bad))) {
      return true;
    }
  }
  return false;
}

export function censorMessage(text: string): string {
  return text
    .split(/(\s+)/)
    .map((part) => {
      if (!part.trim() || part.startsWith('http://') || part.startsWith('https://') || part.startsWith('@')) {
        return part;
      }
      const clean = normalizeToken(part);
      const isBad = BLOCKED_WORDS.some((bad) => clean === bad || clean.includes(bad));
      if (isBad) {
        return '*'.repeat(Math.max(4, part.length));
      }
      return part;
    })
    .join('');
}
