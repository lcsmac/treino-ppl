#!/usr/bin/env python3
"""Converte a aba PPL da planilha em docs/program.json e imprime o relatório de conferência.
Uso: python3 tools/convert.py planilha.xlsx docs/program.json [--no-adjust] [--no-60min]"""
import sys, re, json, hashlib, unicodedata, collections, datetime
import openpyxl

src, out = sys.argv[1], sys.argv[2]
sha = hashlib.sha256(open(src, 'rb').read()).hexdigest()
ws = openpyxl.load_workbook(src)['PPL']
V = lambda r, c: ws.cell(r, c).value
def link(r, c):
    h = ws.cell(r, c).hyperlink
    return h.target if h else None
def fill(r, c):
    f = ws.cell(r, c).fill
    return f.fgColor.rgb if f and f.fill_type else None
def slug(s):
    s = unicodedata.normalize('NFKD', s).encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z0-9]+', '-', s).strip('-')
def txt(v):
    return '' if v is None else str(v).strip()

errors = []
def check(cond, msg):
    if not cond: errors.append(msg)

general = {'title': txt(V(1, 1)), 'subtitle': txt(V(2, 1)), 'notes': txt(V(4, 1)), 'sections': []}
sec = None
for r in range(6, 22):
    a, d = V(r, 1), V(r, 4)
    if a and not d:
        sec = {'title': txt(a), 'items': []}; general['sections'].append(sec)
    elif a and d and sec is not None:
        sec['items'].append({'label': txt(a), 'text': txt(d)})

weeks, exercises = [], {}
week = workout = block = None
blocks = []
for r in range(22, ws.max_row + 1):
    a, b = V(r, 1), V(r, 2)
    if isinstance(a, str) and a.startswith('BLOCO'):
        block = {'title': a.strip(), 'text': txt(V(r + 1, 1))}; blocks.append(block); continue
    if isinstance(a, str) and re.fullmatch(r'Semana \d+', a.strip()):
        week = {'n': int(a.split()[1]), 'block': len(blocks), 'workouts': []}; weeks.append(week); workout = None; continue
    if isinstance(a, str) and a.startswith('Descanso'):
        if week and week['workouts']: week['workouts'][-1]['after'] = a.strip()
        workout = None; continue
    if isinstance(a, str) and re.match(r'(Pull|Push|Legs) [AB]', a):
        t = a.split('\n')[0].strip()
        workout = {'type': t, 'label': ' '.join(a.split()), 'lines': []}; week['workouts'].append(workout)
    if not (b and week and workout) or b == 'Exercício': continue
    cells = [(V(r, c), fill(r, c)) for c in range(7, 11)]
    sets, opt = V(r, 5), V(r, 19) or 0
    white = sum(1 for v, f in cells if f == '00FFFFFF')
    optc = sum(1 for v, f in cells if v == 'opcional')
    check(white == sets and optc == opt, f'linha {r}: células de série ({white}+{optc}) diferem de Séries Válidas/Opc. ({sets}+{opt})')
    check(V(r, 18) == week['n'], f'linha {r}: coluna Sem. difere da semana')
    reps = txt(V(r, 6))
    options = []
    for role, c in ((0, 2), (1, 14), (2, 15)):
        name = txt(V(r, c))
        if not name:
            check(role == 0, f'linha {r}: alternativa {role} vazia'); continue
        eid = slug(name)
        check(exercises.get(eid, name) == name, f'linha {r}: nomes diferentes com o mesmo id {eid}')
        exercises[eid] = name
        url = link(r, c)
        options.append({'ex': eid, 'url': url, 'link': None if not url else ('search' if 'search_query' in url else 'video')})
    pos = len(workout['lines']) + 1
    workout['lines'].append({
        'id': f"w{week['n']}-{slug(workout['type'])}-{pos}", 'pos': pos, 'row': r,
        'sets': sets, 'opt': opt, 'reps': reps,
        'unit': 's' if re.search(r'\d\s*s\b', reps) else 'reps', 'perSide': '/lado' in reps,
        'rpe1': txt(V(r, 11)), 'rpeL': txt(V(r, 12)), 'rest': txt(V(r, 13)), 'warm': txt(V(r, 4)),
        'tech': txt(V(r, 3)), 'notes': txt(V(r, 16)), 'muscle': txt(V(r, 17)), 'ss': None, 'options': options})

# superséries: coluna Descanso + vizinhança
pairs_per_week = collections.Counter()
for w in weeks:
    for wo in w['workouts']:
        L = wo['lines']; i = 0; g = 0
        while i < len(L):
            if L[i]['rest'].startswith('Supersérie'):
                ok = i + 1 < len(L) and L[i + 1]['rest'].startswith('Supersérie')
                check(ok, f"linha {L[i]['row']}: supersérie sem par vizinho")
                if ok:
                    g += 1; L[i]['ss'] = L[i + 1]['ss'] = g; pairs_per_week[w['n']] += 1; i += 2; continue
            i += 1
        names = [o['ex'] for l in L for o in l['options']]
        check(len(names) == len(set(names)), f"semana {w['n']} {wo['type']}: exercício repetido no mesmo treino")

lines = [l for w in weeks for wo in w['workouts'] for l in wo['lines']]
nopt = sum(len(l['options']) for l in lines)
links = collections.Counter(o['link'] for l in lines for o in l['options'])
rep = {
 'linhas': len(lines), 'semanas': len(weeks),
 'linhas_por_semana': sorted({sum(len(wo['lines']) for wo in w['workouts']) for w in weeks}),
 'treinos_por_semana': sorted({len(w['workouts']) for w in weeks}),
 'opcoes': nopt, 'exercicios': len(exercises), 'series_opcionais': sum(l['opt'] for l in lines),
 'semanas_com_opcional': sorted({w['n'] for w in weeks for wo in w['workouts'] for l in wo['lines'] if l['opt']}),
 'pares_superserie_por_semana': sorted(set(pairs_per_week.values())),
 'links_video': links['video'], 'links_busca': links['search'], 'sem_link': links[None],
 'por_tempo': sorted({exercises[l['options'][0]['ex']] for l in lines if l['unit'] == 's'}),
 'series_semana_1': sorted({l['sets'] for l in weeks[0]['workouts'] for l in l['lines']}) if weeks else [],
}
exp = {'linhas': 460, 'semanas': 10, 'linhas_por_semana': [46], 'treinos_por_semana': [6], 'opcoes': 1380,
       'exercicios': 104, 'series_opcionais': 24, 'semanas_com_opcional': [4, 5, 9, 10],
       'pares_superserie_por_semana': [7], 'sem_link': 0}
for k, v in exp.items():
    check(rep[k] == v, f'conferência: {k} = {rep[k]}, esperado {v}')
print('RELATÓRIO DE CONFERÊNCIA (planilha original)'); [print(f'  {k}: {v}') for k, v in rep.items()]
if errors:
    print('\nFALHOU:'); [print('  -', e) for e in errors]
    if '--force' not in sys.argv: sys.exit(1)
for l in lines: del l['row']

# ---------------------------------------------------------------------------
# AJUSTES PEDIDOS PELO LUCAS (18/11/2026), aplicados depois da importação fiel.
# A planilha continua intacta; cada linha mudada guarda o original em 'orig'.
#  1. Semana Push, Pull, Legs (descanso no domingo): notas que citavam dias foram corrigidas.
#  2. Bíceps: o Preacher sai do Legs A (quarta, colado no Pull A de terça) e vai para o Push A (segunda).
#  3. Panturrilha: sai do Pull A (terça) e do Push B (quinta) e vai para o Push A (segunda) e o Pull B (sexta),
#     ficando segunda, quarta, sexta e sábado.
#  4. Linhas que perderam o par de supersérie ficam avulsas, com o descanso padrão dos isolados da planilha.
# ---------------------------------------------------------------------------
changes = []
ADJUST = '--no-adjust' not in sys.argv
SS_RE = re.compile(r'^SUPERSÉRIE com .*?aumente o descanso do par\)\.\s*')
NOTE_FIXES = [
    ('(vem depois do RDL de domingo)', '(o RDL é só no sábado, 3 dias antes)'),
    ('complementa a neutra de segunda', 'complementa a neutra de terça'),
    ('mesma técnica de segunda', 'mesma técnica de terça'),
    ('2ª exposição semanal do bíceps', '1ª exposição semanal do bíceps (segunda)'),
    ('recuperação para a puxada de sexta', 'recuperação para a puxada de terça'),
    (' Panturrilha em supersérie com o tríceps (músculos independentes).', ''),
]
STD_REST = '1,5-3 min'

def is_name(line, name):
    return exercises[line['options'][0]['ex']] == name

if ADJUST:
    for w in weeks:
        wk = {x['type']: x for x in w['workouts']}
        pullA, pushA, legsA, pushB, pullB = wk['Pull A'], wk['Push A'], wk['Legs A'], wk['Push B'], wk['Pull B']
        take = lambda wo, pred: wo['lines'].pop(next(i for i, l in enumerate(wo['lines']) if pred(l)))
        calf_a = take(pullA, lambda l: is_name(l, 'Standing Calf Raise'))
        calf_b = take(pushB, lambda l: is_name(l, 'Standing Calf Raise'))
        preacher = take(legsA, lambda l: l['muscle'] == 'Bíceps')
        for wo, items in ((pushA, [preacher, calf_a]), (pullB, [calf_b])):
            check(wo['lines'][-1]['muscle'] == 'Antebraço', f"semana {w['n']} {wo['type']}: último exercício não é o de antebraço")
            last = wo['lines'].pop()
            wo['lines'].extend(items); wo['lines'].append(last)
        for item, src in ((preacher, 'Legs A'), (calf_a, 'Pull A'), (calf_b, 'Push B')):
            item['moved'] = src
    for w in weeks:
        for wo in w['workouts']:
            partners_lost = []
            for l in wo['lines']:
                orig = {'notes': l['notes'], 'rest': l['rest']}
                n = l['notes']
                had_ss = bool(SS_RE.match(n)) or l['rest'].startswith('Supersérie')
                # o par só continua se o parceiro citado ainda estiver vizinho
                m = re.match(r'^SUPERSÉRIE com (.+?) \(faça', n)
                if m:
                    names = [exercises[x['options'][0]['ex']] for x in wo['lines']]
                    i = wo['lines'].index(l)
                    near = [names[j] for j in (i - 1, i + 1) if 0 <= j < len(names)]
                    if m.group(1) in near:
                        had_ss = False  # par preservado: não mexe
                    else:
                        n = SS_RE.sub('', n)
                        l['rest'] = STD_REST
                for a, b in NOTE_FIXES: n = n.replace(a, b)
                if n != l['notes'] or l['rest'] != orig['rest'] or l.get('moved'):
                    if l.get('moved'):
                        l['rest'] = STD_REST if l['rest'].startswith('Supersérie') else l['rest']
                    l['notes'] = n; l['orig'] = orig
            for i, l in enumerate(wo['lines']): l['pos'] = i + 1
    g = general
    g['notes_original'] = g['notes']
    n = g['notes']
    rep_g = [
        ('Seg Pull A · Ter Push A · Qua Legs A · Qui DESCANSO · Sex Pull B · Sáb Push B · Dom Legs B. 2º descanso opcional após o Legs B (ciclo de 8 dias).',
         'Seg Push A · Ter Pull A · Qua Legs A · Qui Push B · Sex Pull B · Sáb Legs B · Dom DESCANSO (ordem e descanso escolhidos por você; a planilha original tinha descanso na quinta).'),
        ('bíceps (3x/semana: Seg, Qua, Sex), panturrilha (4x)', 'bíceps (3x/semana: Seg, Ter, Sex), panturrilha (4x: Seg, Qua, Sex, Sáb)'),
        ('(1) panturrilha de sábado para domingo: se o domingo cair em repetições ou carga, mova as 3 séries de sábado para a terça;',
         '(1) panturrilha de sexta para sábado: se o sábado cair em repetições ou carga, mova as 3 séries de sexta para a quinta;'),
    ]
    for a, b in rep_g:
        check(a in n, 'nota geral não encontrada: ' + a[:40]); n = n.replace(a, b)
    g['notes'] = n
    changes = [
      'Ordem da semana: Seg Push A · Ter Pull A · Qua Legs A · Qui Push B · Sex Pull B · Sáb Legs B · Dom descanso. O descanso de quinta e o descanso opcional da planilha deixaram de existir.',
      'Bíceps: a Preacher Curl (4 séries moderadas, sem falha) saiu do Legs A (quarta, colada no Pull A de terça) e foi para o Push A (segunda). Bíceps agora: segunda, terça e sexta, 14 séries, como antes.',
      'Panturrilha: a série da terça (Pull A) e a da quinta (Push B) foram para o Push A (segunda) e o Pull B (sexta). Panturrilha agora: segunda, quarta, sexta e sábado, 14 séries, como antes.',
      'Os exercícios movidos ficam antes do exercício de antebraço, que continua sendo o último do dia. Séries, repetições, RPE, técnicas e alternativas deles não mudaram.',
      'Supersérie: as linhas que perderam o par (Rear Delt Flye, elevação lateral do Legs A e extensão de tríceps do Push B) ficaram avulsas e as linhas movidas entram avulsas, todas com o descanso padrão dos isolados da planilha (1,5-3 min). Pares por semana: de 7 para 4.',
      'Notas corrigidas: referências a "RDL de domingo", "puxada de sexta", "de segunda", a nota geral de Divisão, Prioridades e o ponto de observação da panturrilha. A frase "SUPERSÉRIE com …" foi retirada das linhas que deixaram de ter par.',
    ]
    rep_adj = {'pares_superserie_por_semana': sorted({len({l['ss'] for wo in w['workouts'] for l in wo['lines'] if l['ss'] is not None and False}) for w in weeks})}
    # recalcula os pares
    pp = collections.Counter()
    for w in weeks:
        for wo in w['workouts']:
            L = wo['lines']; i = 0; gi = 0
            for l in L: l['ss'] = None
            while i < len(L):
                if L[i]['rest'].startswith('Supersérie') and i + 1 < len(L) and L[i + 1]['rest'].startswith('Supersérie'):
                    gi += 1; L[i]['ss'] = L[i + 1]['ss'] = gi; pp[w['n']] += 1; i += 2; continue
                check(not L[i]['rest'].startswith('Supersérie'), f"semana {w['n']} {wo['type']}: linha com descanso de supersérie sem par")
                i += 1
    bic = collections.Counter(); cal = collections.Counter()
    for w in weeks[1:2]:
        for wo in w['workouts']:
            for l in wo['lines']:
                if l['muscle'] == 'Bíceps': bic[wo['type']] += l['sets']
                if l['muscle'] == 'Panturrilha': cal[wo['type']] += l['sets']
    print('\nAJUSTES APLICADOS (semana 2)'); print('  pares por semana:', sorted(set(pp.values())))
    print('  bíceps por treino:', dict(bic), '= total', sum(bic.values())); print('  panturrilha por treino:', dict(cal), '= total', sum(cal.values()))
    check(sorted(set(pp.values())) == [4], 'após o ajuste esperava 4 pares por semana')
    check(sum(bic.values()) == 14 and sum(cal.values()) == 14, 'volume de bíceps/panturrilha mudou')
    check(set(bic) == {'Push A', 'Pull A', 'Pull B'} and set(cal) == {'Push A', 'Legs A', 'Pull B', 'Legs B'}, 'distribuição por treino inesperada')
    rep['ajustado'] = True
    if errors:
        print('\nFALHOU:'); [print('  -', e) for e in errors]; sys.exit(1)

# ---------------------------------------------------------------------------
# AJUSTE DE 60 MINUTOS (28/11/2026), pedido pelo Lucas: menos volume sem perder hipertrofia.
#  - 5 exercícios por treino, 2-3 séries cada, 14-15 séries por treino (semana 1 continua com 2 séries).
#  - Descanso: 2-3 min nos compostos e 60-90 s nos isolados. Aquecimento só no 1º exercício de cada grupo.
#  - Sem superséries (nada alterna sozinho) e sem séries opcionais.
#  - O id de cada linha não muda: registros já feitos continuam ligados às mesmas linhas.
#    Registros de linhas cortadas (ou de séries além das novas) ficam guardados, no backup e no CSV.
# ---------------------------------------------------------------------------
CUT60 = ADJUST and '--no-60min' not in sys.argv
# chave = id da linha sem o prefixo da semana (estável nas 10 semanas); valor = séries nas semanas 2-10
PLAN60 = {
    'Push A': {'push-a-1': 3, 'push-a-3': 3, 'push-a-4': 3, 'push-a-5': 3, 'legs-a-7': 3},
    'Pull A': {'pull-a-1': 3, 'pull-a-2': 3, 'pull-a-4': 2, 'pull-a-5': 3, 'pull-a-6': 3},
    'Legs A': {'legs-a-1': 3, 'legs-a-2': 3, 'legs-a-3': 3, 'legs-a-6': 3, 'legs-a-8': 3},
    'Push B': {'push-b-1': 3, 'push-b-2': 3, 'push-b-3': 3, 'push-b-4': 3, 'push-b-6': 2},
    'Pull B': {'pull-b-1': 3, 'pull-b-2': 3, 'pull-b-3': 3, 'pull-b-6': 3, 'push-b-5': 3},
    'Legs B': {'legs-b-1': 3, 'legs-b-2': 3, 'legs-b-3': 3, 'legs-b-5': 3, 'legs-b-7': 3},
}
COMPOUND60 = {'push-a-1', 'pull-a-1', 'pull-a-2', 'legs-a-1', 'pull-b-1', 'pull-b-2', 'push-b-1', 'legs-b-1', 'legs-b-2'}
REST_COMP, REST_ISO = '2-3 min', '60-90 s'
WARM_GROUP = {'Costas (dorsais)': 'costas', 'Costas (meio)': 'costas', 'Deltoide posterior': 'costas'}
NOTE_FIXES_60 = [
    ('Panturrilha em supersérie com o tríceps (músculos independentes). ', ''),
    ('4 séries', '3 séries'),
]
key60 = lambda l: l['id'].split('-', 1)[1]

def minutes60(wo):
    """Estimativa: 5 min de aquecimento geral, ~1,5 min por série de aquecimento, ~45 s por série de trabalho
    + o meio da faixa de descanso, 1 min de troca entre exercícios."""
    t = 5 + (len(wo['lines']) - 1)
    for l in wo['lines']:
        w = l['warm']; t += 1.5 * (max(int(x) for x in w.split('-')) if w != '0' else 0)
        t += l['sets'] * (0.75 + (2.5 if l['rest'] == REST_COMP else 1.25))
    return round(t)

if CUT60:
    removed = collections.Counter()
    for w in weeks:
        for wo in w['workouts']:
            plan = PLAN60[wo['type']]
            check(set(plan) <= {key60(l) for l in wo['lines']}, f"semana {w['n']} {wo['type']}: linha do plano de 60 min não encontrada")
            for l in wo['lines']:
                if key60(l) not in plan: removed[(wo['type'], exercises[l['options'][0]['ex']])] += 1
            wo['lines'] = [l for l in wo['lines'] if key60(l) in plan]
            seen = set()
            for i, l in enumerate(wo['lines']):
                k = key60(l)
                orig = l.get('orig') or {'notes': l['notes'], 'rest': l['rest']}
                orig.update({'sets': l['sets'], 'opt': l['opt'], 'warm': l['warm'], 'rpe1': l['rpe1']})
                l['orig'] = orig
                l['pos'] = i + 1
                l['sets'] = min(l['sets'], 2) if w['n'] == 1 else plan[k]
                l['opt'] = 0
                l['ss'] = None
                l['rest'] = REST_COMP if k in COMPOUND60 else REST_ISO
                g = WARM_GROUP.get(l['muscle'], l['muscle'])
                if g in seen: l['warm'] = '0'
                seen.add(g)
                if k == 'legs-b-1' and w['n'] > 1: l['rpe1'] = '~8'  # RDL: todas as séries a ~2 reps da falha, como diz a nota
                n = SS_RE.sub('', l['notes'])
                for a, b in NOTE_FIXES_60: n = n.replace(a, b)
                l['notes'] = n
    g = general
    n = g['notes']
    rep60 = [
        ('panturrilha (4x: Seg, Qua, Sex, Sáb)', 'panturrilha (3x: Qua, Sex, Sáb)'),
        ('core (4 dias; carries no Legs A)', 'core (2 dias: Sex e Sáb)'),
        ('• Superséries: exercícios marcados "SUPERSÉRIE com..." são feitos em pares (1 série de cada, alternando; 2 min depois do par). São músculos independentes; igualam o volume em menos tempo. Só nos isolados.',
         '• Duração: cada treino tem 5 exercícios e 14-15 séries, para caber em ~50-60 min com aquecimento. O que mais pesa para a hipertrofia é a proximidade da falha, não o número de séries.\n'
         '• Descanso: 2-3 min nos compostos e 60-90 s nos isolados.\n'
         '• Superséries: não há. Cada exercício é feito sozinho, com o descanso indicado.'),
        ('• Séries opcionais (células amarelas "opcional", semanas 4-5 e 9-10): só no exercício cuja carga ou repetições subiram nas 2 semanas anteriores E com boa recuperação. Progredir com as séries base também é um bom resultado: progresso não exige mais volume. Bíceps e panturrilha não têm série opcional (já em 14).',
         '• Séries opcionais: retiradas no ajuste de 60 min. Progrida pela carga e pelas repetições; progresso não exige mais volume.'),
        ('• Intensidade: séries iniciais com ~1-2 reps de reserva.', '• Intensidade: toda série de trabalho termina a 0-2 reps da falha (séries longe da falha foram as primeiras a sair). Séries iniciais com ~1-2 reps de reserva.'),
        ('; (3) superséries: se o desempenho de um dos dois cair, aumente o descanso do par.', '.'),
    ]
    for a, b in rep60:
        check(a in n, 'nota geral (60 min) não encontrada: ' + a[:50]); n = n.replace(a, b)
    g['notes'] = n
    for it in g['sections'][1]['items']:
        if it['label'] == 'Série opcional': it['text'] = 'Retirada no ajuste de 60 min.'
    for b in blocks:
        b['text'] = re.sub(r'\s*Semanas \d-\d+: série opcional se houve progresso\.', '', b['text']).strip()
    changes += [
        'Treinos de ~60 min (28/11/2026): 5 exercícios por treino, 2-3 séries cada, 14-15 séries por treino (eram 18-31). A semana 1 continua com 2 séries por exercício.',
        'Saíram: Machine Shoulder Press, Roman Chair Leg Raise, Cable Triceps Kickback e Standing Calf Raise do Push A; Wide-Grip Lat Pulldown e DB Wrist Curl do Pull A; Pallof Press, Machine Hip Abduction e Suitcase Carry do Legs A; Super-Stretch Reverse Pec Deck, DB Hammer Curl e Barbell Wrist Curl do Pull B; Barbell Reverse Wrist Curl do Push B; Leg Extension e Machine Hip Abduction do Legs B (e os equivalentes do bloco 2).',
        'Séries por semana (diretas): peito 12, costas 14, bíceps 9, deltoide lateral 9, tríceps 8, quadríceps 9, posteriores 9, panturrilha 9, abdômen 6, deltoide posterior 3. Ombro anterior, tríceps, bíceps e glúteos ainda recebem trabalho indireto dos compostos; antebraço só pela pegada.',
        'Descanso: 2-3 min nos compostos (antes 3-5 min no supino e no agachamento, 3-4 min no RDL) e 60-90 s nos isolados (antes 1,5-3 min). Aquecimento específico só no 1º exercício de cada grupo.',
        'Sem superséries e sem séries opcionais. Barbell RDL: todas as séries a ~2 reps da falha (RPE ~8), como a nota já pedia.',
        'Registros de exercícios ou séries que saíram continuam guardados no aparelho, no backup e no CSV, mas não aparecem mais na tela do treino.',
    ]
    vol = collections.Counter(); tot = {}
    for wo in weeks[1]['workouts']:
        tot[wo['type']] = (len(wo['lines']), sum(l['sets'] for l in wo['lines']), minutes60(wo))
        for l in wo['lines']: vol[l['muscle']] += l['sets']
    print('\nAJUSTE DE 60 MIN (semana 2)')
    print('  treinos (exercícios, séries, min estimados):', tot)
    print('  séries por músculo:', dict(vol))
    print('  linhas removidas por semana:', sum(removed.values()) // len(weeks))
    for w in weeks[1:]:
        for wo in w['workouts']:
            nl, ns = len(wo['lines']), sum(l['sets'] for l in wo['lines'])
            check(nl == 5 and 14 <= ns <= 16, f"semana {w['n']} {wo['type']}: {nl} exercícios e {ns} séries")
            check(all(2 <= l['sets'] <= 3 and l['opt'] == 0 and l['ss'] is None for l in wo['lines']), f"semana {w['n']} {wo['type']}: séries fora de 2-3")
            check(minutes60(wo) <= 60, f"semana {w['n']} {wo['type']}: estimativa acima de 60 min")
            check(not any('SUPERSÉRIE' in l['notes'] or 'supersérie' in l['notes'] for l in wo['lines']), f"semana {w['n']} {wo['type']}: nota ainda cita supersérie")
    rep['ajuste_60min'] = True
    if errors:
        print('\nFALHOU:'); [print('  -', e) for e in errors]; sys.exit(1)

prog = {'id': 'ppl-hibrido-' + sha[:8], 'name': general['title'], 'sourceFile': 'Programa_PPL_Hibrido (7).xlsx',
        'sha256': sha, 'adjusted': ADJUST, 'changes': changes, 'general': general, 'blocks': blocks, 'exercises': exercises, 'weeks': weeks, 'report': rep}
json.dump(prog, open(out, 'w'), ensure_ascii=False, separators=(',', ':'))
print('\nOK ->', out, prog['id'])
