const entityMap = {
  amp: '&',
  apos: "'",
  gt: '>',
  lt: '<',
  nbsp: ' ',
  quot: '"'
};

function decodeEntities(value) {
  return value
    .replace(/&#x([0-9a-f]+);?/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&#(\d+);?/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&([a-z]+);/gi, (whole, name) => entityMap[name.toLowerCase()] ?? whole);
}

export function htmlToMarkdown(input = '') {
  return decodeEntities(String(input)
    .replace(/<iframe\b[^>]*>[\s\S]*?<\/iframe\s*>/gi, '')
    .replace(/<img\b[^>]*(?:src\s*=\s*["']\.\.\/Figures\/[^"']*["'])[^>]*\/?>/gi, '')
    .replace(/<img\b[^>]*>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<pre\b[^>]*>/gi, '\n```\n')
    .replace(/<\/pre\s*>/gi, '\n```\n')
    .replace(/<\/(p|div|section|article|h[1-6]|pre|blockquote)>/gi, '\n\n')
    .replace(/<(h[1-6])\b[^>]*>/gi, (_, tag) => `${'#'.repeat(Number(tag[1]))} `)
    .replace(/<(strong|b)\b[^>]*>([\s\S]*?)<\/\1>/gi, '**$2**')
    .replace(/<(em|i)\b[^>]*>([\s\S]*?)<\/\1>/gi, '*$2*')
    .replace(/<code\b[^>]*>([\s\S]*?)<\/code>/gi, '`$1`')
    .replace(/<li\b[^>]*>/gi, '\n- ')
    .replace(/<\/li\s*>/gi, '')
    .replace(/<a\b[^>]*>([\s\S]*?)<\/a>/gi, '$1')
    .replace(/<[^>]+>/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim());
}
