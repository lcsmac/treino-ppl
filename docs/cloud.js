// Backup automático num repositório privado do GitHub (API de conteúdos). Sem dependências; testado em tests/cloud.test.mjs.
export const FILE = 'treino-backup.json';
const API = 'https://api.github.com';

/** Aceita "dono/repositorio" ou o endereço do repositório. */
export function parseRepo(text) {
  // Tolera o que o teclado do iPhone costuma inserir: espaços (inclusive invisíveis), barras parecidas, @, aspas e pontuação no fim.
  let t = String(text || '').normalize('NFKC')
    .replace(/[\s\u200B-\u200D\u2060\uFEFF]+/g, '')
    .replace(/[\u2044\u2215\u29F8\uFF0F]/g, '/')
    .replace(/[‐-―−]/g, '-')
    .replace(/^["'“”‘’<(]+|["'“”‘’>).,;:]+$/g, '')
    .replace(/^@/, '');
  t = t.replace(/^(?:https?:)?\/\/(?:www\.)?github\.com\//i, '').replace(/^(?:www\.)?github\.com\//i, '');
  t = t.split(/[?#]/)[0].replace(/\/+$/, '').replace(/\.git$/i, '');
  const parts = t.split('/').filter(Boolean);
  if (parts.length < 2) return null;
  const [owner, repo] = parts;
  if (!/^[A-Za-z0-9-]{1,39}$/.test(owner) || !/^[A-Za-z0-9._-]{1,100}$/.test(repo)) return null;
  return { owner, repo };
}

export function b64(text) {
  const bytes = new TextEncoder().encode(text);
  let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

/** Identifica o conteúdo do backup sem a data de criação, para não enviar o mesmo backup duas vezes. */
export function fingerprint(text) {
  const t = text.replace(/"createdAt":"[^"]*",?/, '');
  let h = 2166136261; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(36) + ':' + t.length;
}

function headers(token, raw) {
  return { Authorization: `Bearer ${token}`, Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
}
const url = cfg => `${API}/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}/contents/${FILE}`;

export function errorText(status) {
  if (status === 0) return 'Sem conexão. O envio será tentado de novo.';
  if (status === 401) return 'Token inválido ou expirado. Gere um novo token no GitHub e cole aqui.';
  if (status === 403 || status === 404) return 'O token não tem acesso a esse repositório, ou o nome do repositório está errado.';
  if (status === 409 || status === 422) return 'O arquivo mudou no GitHub durante o envio. Tente de novo.';
  return `O GitHub respondeu com erro ${status}.`;
}

async function call(fetchFn, u, opts) {
  try { return await fetchFn(u, { cache: 'no-store', ...opts }); } catch { return { ok: false, status: 0, json: async () => ({}), text: async () => '' }; }
}

/** Envia o texto do backup; cria o arquivo ou substitui o anterior (o histórico fica nos commits). */
export async function push(cfg, text, fetchFn = fetch) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const g = await call(fetchFn, url(cfg), { headers: headers(cfg.token) });
    if (!g.ok && g.status !== 404) return { ok: false, status: g.status, error: errorText(g.status) };
    const sha = g.ok ? (await g.json()).sha : undefined;
    const body = { message: `Backup do treino ${new Date().toISOString().slice(0, 16).replace('T', ' ')}`, content: b64(text) };
    if (sha) body.sha = sha;
    const p = await call(fetchFn, url(cfg), { method: 'PUT', headers: { ...headers(cfg.token), 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (p.ok) return { ok: true, status: p.status };
    if ((p.status === 409 || p.status === 422) && attempt === 0) continue;
    return { ok: false, status: p.status, error: errorText(p.status) };
  }
}

/** Lê o backup guardado no GitHub (texto) ou null se ainda não existe. */
export async function pull(cfg, fetchFn = fetch) {
  const r = await call(fetchFn, url(cfg), { headers: headers(cfg.token, true) });
  if (r.status === 404) return { ok: true, text: null };
  if (!r.ok) return { ok: false, status: r.status, error: errorText(r.status) };
  return { ok: true, text: await r.text() };
}
