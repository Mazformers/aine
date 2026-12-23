// Screens are addressed by the part of the address after #.
const SIMPLE = new Set(['today', 'board', 'new', 'closed', 'waitlist']);

export function parseRoute(hash) {
  const [name, id] = String(hash || '').replace(/^#/, '').split('/');
  if (name === 'client' && id) return { name: 'client', id: decodeURIComponent(id) };
  if (name === 'market') return { name: 'market', tab: ['matrix', 'changes', 'products', 'competitors'].includes(id) ? id : 'matrix' };
  if (SIMPLE.has(name)) return { name };
  return { name: 'today' };
}

export const href = (name, id) => (id ? `#${name}/${encodeURIComponent(id)}` : `#${name}`);
