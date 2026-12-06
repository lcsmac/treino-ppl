import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../docs/cloud.js';

const cfg = { owner: 'lcsmac', repo: 'treino-backup', token: 'tok' };
function fake(routes) {
  const calls = [];
  const f = async (u, o = {}) => {
    calls.push({ u, method: o.method || 'GET', body: o.body ? JSON.parse(o.body) : null, headers: o.headers });
    const r = routes.shift();
    if (r === 'offline') throw new TypeError('Failed to fetch');
    return { ok: r.status < 300, status: r.status, json: async () => r.json || {}, text: async () => r.text || '' };
  };
  f.calls = calls; return f;
}

test('parseRepo aceita dono/repo e endereço', () => {
  assert.deepEqual(C.parseRepo('lcsmac/treino-backup'), { owner: 'lcsmac', repo: 'treino-backup' });
  assert.deepEqual(C.parseRepo(' https://github.com/lcsmac/treino-backup.git/ '), { owner: 'lcsmac', repo: 'treino-backup' });
  assert.equal(C.parseRepo('treino-backup'), null);
  for (const x of ['lcsmac / treino-backup', 'Lcsmac/treino-backup ', '\u200Blcsmac/treino-backup\u200B', 'lcsmac\u2215treino-backup', 'lcsmac\uFF0Ftreino-backup', '"lcsmac/treino-backup".',
    'github.com/lcsmac/treino-backup', 'https://github.com/lcsmac/treino-backup/tree/main', '@lcsmac/treino-backup', 'lcsmac/treino\u2011backup', 'lcsmac/treino\u00A0-backup'])
    assert.deepEqual(C.parseRepo(x), { owner: x.startsWith('Lc') ? 'Lcsmac' : 'lcsmac', repo: 'treino-backup' }, JSON.stringify(x));
});
test('b64 com acentos', () => {
  assert.equal(Buffer.from(C.b64('Série ção'), 'base64').toString('utf8'), 'Série ção');
});
test('fingerprint ignora a data de criação', () => {
  const a = '{"format":"x","createdAt":"2026-01-01T00:00","logs":[1]}', b = '{"format":"x","createdAt":"2026-02-02T00:00","logs":[1]}';
  assert.equal(C.fingerprint(a), C.fingerprint(b));
  assert.notEqual(C.fingerprint(a), C.fingerprint(b.replace('[1]', '[2]')));
});
test('push cria o arquivo quando não existe', async () => {
  const f = fake([{ status: 404 }, { status: 201 }]);
  const r = await C.push(cfg, '{"a":1}', f);
  assert.equal(r.ok, true);
  assert.equal(f.calls[1].method, 'PUT'); assert.equal(f.calls[1].body.sha, undefined);
  assert.match(f.calls[1].u, /repos\/lcsmac\/treino-backup\/contents\/treino-backup\.json$/);
  assert.equal(f.calls[1].headers.Authorization, 'Bearer tok');
});
test('push substitui usando o sha atual e tenta de novo em conflito', async () => {
  const f = fake([{ status: 200, json: { sha: 's1' } }, { status: 409 }, { status: 200, json: { sha: 's2' } }, { status: 200 }]);
  const r = await C.push(cfg, '{}', f);
  assert.equal(r.ok, true); assert.equal(f.calls[3].body.sha, 's2');
});
test('push explica token inválido e falta de conexão', async () => {
  assert.match((await C.push(cfg, '{}', fake([{ status: 401 }]))).error, /Token inválido/);
  const off = await C.push(cfg, '{}', fake(['offline']));
  assert.deepEqual([off.ok, off.status], [false, 0]); assert.match(off.error, /Sem conexão/);
  assert.match((await C.push(cfg, '{}', fake([{ status: 404 }, { status: 404 }]))).error, /não tem acesso/);
});
test('pull lê o texto ou indica que não existe', async () => {
  assert.deepEqual(await C.pull(cfg, fake([{ status: 200, text: '{"x":1}' }])), { ok: true, text: '{"x":1}' });
  assert.deepEqual(await C.pull(cfg, fake([{ status: 404 }])), { ok: true, text: null });
});
