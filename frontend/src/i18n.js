import copy from './interface.json';
let language = 'hi-IN';
try { if (typeof window !== 'undefined') language = localStorage.getItem('practice-language') || language; } catch {}
export function setInterfaceLanguage(code) { language = code || 'hi-IN'; }
export function tr(source) {
  if (typeof source !== 'string') return source;
  return copy[source.replace(/\s+/g, ' ').trim()]?.[language] || source;
}
