"""Plano de 10 semanas pedido pelo Lucas em 04-05/12/2026 (substitui a prescrição da planilha).
Cada treino é uma lista de vagas; cada vaga tem a versão do bloco 1 (semanas 1-5) e, se mudar, a do bloco 2 (6-10).
k = chave da linha da planilha quando o exercício principal e as alternativas são os mesmos (mantém o id e os registros);
sem k, a linha é nova e ganha um id próprio (tag)."""

C, I = 'c', 'i'   # composto (descanso 2-3 min) / isolado (60-90 s)
F, LLP, NA = 'Falha', 'Parciais no alongamento (estender a série)', 'N/A'

def L(tag, ex, s, reps, m, note, k=None, kind=I, rpe=('~8-9', '~9'), tech=NA, new=False, warm='1', alts=None):
    # alts: troca as alternativas de uma linha da planilha (k), mantendo o exercício principal e o id
    return dict(tag=tag, ex=ex, s=s, reps=reps, m=m, note=note, k=k, kind=kind, rpe=rpe, tech=tech, new=new, warm=warm, alts=alts)

ROT = L('rot-ext', ['Cable External Rotation', 'Band External Rotation', 'Side-Lying DB External Rotation'], 2, '12-15', 'Manguito rotador',
        'Prevenção para o beach tennis: fortalece o manguito, que freia o braço no saque e no smash. Carga leve, sem falha: o objetivo é resistência, não carga. Fica no fim do treino para não cansar o ombro antes dos supinos.',
        rpe=('~7', '~8'), new=True, warm='0')
ROT90 = L('rot-ext-90', ['Cable External Rotation at 90°', 'Band External Rotation at 90°', 'Seated DB External Rotation at 90°'], 2, '12-15', 'Manguito rotador',
          'Prevenção para o beach tennis: a mesma rotação de segunda, mas com o braço na altura do ombro, que é a posição do saque. Carga bem leve, sem falha. Sem polia livre: alternativa 2, com halter e o cotovelo apoiado no joelho.',
          rpe=('~7', '~8'), new=True, warm='0')
# panturrilha em pé (peso nos ombros) trocada pela do leg press em 06/12/2026, para proteger a lombar
PANT = lambda s, note: L('pant-legpress', ['Leg Press Calf Press', 'Donkey Calf Raise', 'Single-Leg Calf Raise'], s, '10-15', 'Panturrilha', note, rpe=('~8-9', '10'), tech=F)
CALF = 'Joelho estendido: é a posição que mais cresce o gastrocnêmio (Kinoshita 2023). Pausa de 1-2 s embaixo, amplitude completa. Última série até a falha.'

PLAN = {
 'Push A': [
  # 08/12/2026: supino inclinado com barra no banco fixo de 45° no lugar do inclinado baixo (sem Smith nem máquina inclinada nas academias dele)
  (L('supino-incl-45', ['Incline Barbell Bench Press', 'Incline DB Press', 'Low Incline Barbell Bench Press'], 4, '6-8', 'Peitoral', 'COMPOSTO FIXO nas 10 semanas (mede o progresso). Banco fixo de 45°: peito superior com um pouco mais de deltoide anterior que o banco baixo. Pegada um pouco mais larga que os ombros e escápulas presas no banco. Pare com ~1 rep de reserva.', kind=C, rpe=('~8', '~9'), warm='2-3'), None),
  (L('', None, 4, '10-12', 'Peitoral', 'Segundo estímulo de peito do dia, com tensão no alongamento e pouco custo para o ombro.', k='push-a-3', alts=['Flat DB Press', 'DB Flye']),
   L('crucifixo-halt', ['DB Flye', 'Pec Deck', 'Flat DB Press'], 4, '10-12', 'Peitoral', 'Bloco 2: crucifixo com halteres no banco reto, com o peito bem alongado embaixo (entrou no lugar do crucifixo no cabo, que pedia levar banco até a polia). Desça só até onde o ombro fica confortável.')),
  (L('lateral', ['DB Lateral Raise', 'Machine Lateral Raise', 'High-Cable Lateral Raise'], 3, '12-15', 'Deltoide lateral', '1ª das 3 exposições semanais do deltoide lateral. Halteres: tradicional e equivalente em ganho. Última série até a falha.', rpe=('~8-9', '10'), tech=F),
   L('', None, 3, '12-15', 'Deltoide lateral', 'Bloco 2: no cabo a tensão começa já embaixo, com o deltoide alongado. Última série com parciais no alongamento.', k='push-a-4', rpe=('~8-9', '10'), tech=LLP)),
  # 08/12/2026: a extensão acima da cabeça continua a principal (cresceu mais o tríceps, Maeo 2023); testa e extensão com halter são as alternativas sem polia
  (L('', None, 3, '10-12', 'Tríceps', 'Primeiro tríceps da semana. Braço acima da cabeça alonga a cabeça longa e cresceu mais que o tríceps na polia em estudo direto (Maeo 2023). Um pé à frente e abdômen firme, sem arquear a lombar. Polias ocupadas: alternativa 1 (com halter, também acima da cabeça) ou 2 (testa).', k='push-a-5', alts=['Seated DB Overhead Triceps Extension', 'EZ-Bar Skull Crusher']),
   L('', None, 3, '10-12', 'Tríceps', 'Bloco 2: mesma extensão acima da cabeça, agora com a corda (punho mais livre). Um pé à frente e abdômen firme, sem arquear a lombar. Polias ocupadas: alternativa 1 (com halter, também acima da cabeça) ou 2 (testa).', k='push-a-5', alts=['Seated DB Overhead Triceps Extension', 'EZ-Bar Skull Crusher'])),
  (L('', None, 3, '10-12', 'Bíceps', '1ª das 3 exposições semanais do bíceps (prioridade). No banco Scott o bíceps trabalha forte na parte alongada. Pare com ~1 rep de reserva: amanhã tem puxada.', k='legs-a-7'),
   L('', None, 3, '10-12', 'Bíceps', 'Bloco 2: Scott com barra EZ no lugar da máquina. Extensão completa e controlada; ~1 rep de reserva.', k='legs-a-7')),
  (PANT(3, '1ª das 4 exposições semanais da panturrilha (prioridade). No leg press, sem o peso nos ombros comprimindo a coluna (troca para proteger a lombar). ' + CALF), None),
  (L('crunch-maq', ['Machine Crunch', 'Cable Crunch', 'Weighted Decline Crunch'], 3, '10-15', 'Abdômen', '1ª das 3 sessões do reto abdominal (seg, qua, sex). Na máquina, a carga sobe fácil e a trajetória é fixa. Enrole o tronco levando as costelas à pelve, segure 1 s e volte devagar até alongar. Última série até a falha.', rpe=('~8-9', '10'), tech=F, warm='0'), None),
  (ROT, None),
 ],
 'Pull A': [
  (L('barra-neutra', ['Neutral-Grip Pull-Up', 'Assisted Wide-Grip Pull-Up', 'Wide-Grip Pull-Up'], 2, '6-10', 'Costas (dorsais)', 'Barra livre no começo do dia: dorsal com pegada, core e controle da escápula, úteis para o beach tennis. Pegada neutra porque a de sexta é aberta. Mais de 10 reps: pendure carga. Menos de 6: use a barra assistida.', kind=C, warm='2'), None),
  (L('', None, 3, '8-10', 'Costas (dorsais)', 'COMPOSTO FIXO nas 10 semanas. Vem depois da barra: a carga fica um pouco menor que antes, mas a ordem é sempre a mesma, então a comparação continua valendo. Descida de 2-3 s.', k='pull-a-1', kind=C, warm='1', alts=['Machine Pulldown', 'Wide-Grip Lat Pulldown']), None),
  (L('', None, 3, '8-10', 'Costas (meio)', 'COMPOSTO FIXO. Peito apoiado: remada pesada sem cansar a lombar.', k='pull-a-2', kind=C), None),
  (L('rosca-incl', ['Incline DB Stretch Curl', 'Bayesian Cable Curl', 'DB Preacher Curl'], 3, '10-12', 'Bíceps', '2ª exposição do bíceps, com o braço atrás do tronco (bíceps alongado). Última série até a falha.', rpe=('~8-9', '10'), tech=F),
   L('', None, 3, '12-15', 'Bíceps', 'Bloco 2: mesmo estímulo com o bíceps alongado, agora no cabo (tensão constante). Braço mais fraco primeiro. Última série até a falha.', k='pull-a-5', rpe=('~8-9', '10'), tech=F, alts=['DB Preacher Curl', 'Incline DB Stretch Curl'])),
  (L('', None, 3, '12-15', 'Deltoide posterior', 'Deltoide posterior: equilibra o ombro contra o volume de supino e ajuda a frear o braço no saque.', k='pull-a-6'),
   L('rev-peck', ['Reverse Pec Deck', 'Cable Reverse Flye', '1-Arm 45° Cable Rear Delt Flye'], 3, '12-15', 'Deltoide posterior', 'Bloco 2: mesma função do crucifixo inverso no cabo, na máquina.')),
  (L('lateral', ['DB Lateral Raise', 'Machine Lateral Raise', 'Single-Arm Cable Lateral Raise'], 3, '12-15', 'Deltoide lateral', '2ª exposição do deltoide lateral (veio da quarta para dar lugar à abdutora). Última série até a falha.', rpe=('~8-9', '10'), tech=F),
   L('lateral-maq', ['Machine Lateral Raise', 'DB Lateral Raise', 'Single-Arm Cable Lateral Raise'], 3, '12-15', 'Deltoide lateral', 'Bloco 2: máquina, com trajetória fixa e fácil de progredir. Última série até a falha.', rpe=('~8-9', '10'), tech=F)),
  (L('pallof', ['Pallof Press', 'Half-Kneeling Pallof Press', 'Plank Shoulder Tap'], 3, '10-12/lado', 'Abdômen', 'Core para o beach tennis: treina o tronco a resistir à rotação, o que protege a lombar nas batidas. Entrou no lugar do abdominal na polia.', new=True, warm='0'), None),
  (L('', None, 2, '12-20', 'Antebraço', 'Prevenção para o beach tennis: flexores do punho, que seguram a raquete no impacto. Sem falha.', k='pull-a-8', new=True, warm='0', alts=['Barbell Wrist Curl', 'Behind-the-Back Barbell Wrist Curl']),
   L('punho-barra', ['Barbell Wrist Curl', 'DB Wrist Curl', 'Behind-the-Back Barbell Wrist Curl'], 2, '12-20', 'Antebraço', 'Bloco 2: mesma rosca punho, com barra (no lugar da do cabo, que pedia banco na polia). Flexores do punho, que seguram a raquete no impacto. Sem falha.', warm='0')),
 ],
 'Legs A': [
  (L('belt-squat', ['Belt Squat', 'Hack Squat', 'Leg Press'], 3, '8-10', 'Quadríceps', 'COMPOSTO FIXO e PRIMEIRO do dia (entrou no lugar do agachamento no Smith para proteger a lombar). O cinto no quadril tira a carga da coluna. Desça fundo com o tronco ereto, até onde a pelve não enrola. ~1-2 reps de reserva. Sem belt squat: hack, com as costas coladas no encosto.', kind=C, rpe=('~8', '~9'), warm='2-3'), None),
  (L('', None, 4, '8-10', 'Posterior de coxa', '4 séries. Sentada cresceu mais os posteriores que a deitada (Maeo 2021). Última série com parciais no alongamento.', k='legs-a-2', rpe=('~8-9', '10'), tech=LLP), None),
  (L('', None, 3, '10-12', 'Quadríceps', 'Encosto reclinado: alonga o reto femoral, que o agachamento quase não trabalha.', k='legs-a-3', warm='0'), None),
  (L('', None, 3, '12-15', 'Glúteos', 'Glúteo médio: estabiliza quadril e joelho nos deslocamentos laterais do beach tennis.', k='legs-a-5', new=True), None),
  (PANT(4, '2ª exposição da panturrilha, com 4 séries, no leg press para poupar a lombar. ' + CALF), None),
  (L('dead-bug', ['Weighted Dead Bug', 'Dead Bug', 'Band-Resisted Dead Bug'], 3, '8-12/lado', 'Abdômen', 'Core anti-extensão (entrou no lugar da elevação de pernas, que puxa a lombar pelo flexor do quadril). Faz o papel do curl-up do McGill: o abdômen segura a lombar colada no chão enquanto braço e perna se movem. Progrida com anilha nas mãos ou elástico nos pés. Enquanto a lombar doer, pare 2-3 reps antes da falha.', rpe=('~7-8', '~8'), warm='0'), None),
  # 08/12/2026: reto abdominal com flexão e carga (a lombar não dói nos abdominais), para ele crescer como os outros músculos
  (L('crunch-polia', ['Cable Crunch', 'Machine Crunch', 'Weighted Decline Crunch'], 4, '10-15', 'Abdômen', '2ª sessão do reto abdominal (seg, qua, sex), com carga: é a flexão do tronco que faz ele crescer, o que o dead bug não faz. Ajoelhado, quadril parado, enrole a coluna levando as costelas em direção à pelve e volte até alongar o abdômen. Última série até a falha. Se a lombar reclamar, encurte a amplitude.', rpe=('~8-9', '10'), tech=F, warm='0'), None),
 ],
 'Push B': [
  (L('', None, 4, '8-10', 'Peitoral', 'COMPOSTO FIXO. Banco a 15-30°: peito superior, num ângulo diferente do supino de segunda. ~1 rep de reserva com halteres.', k='push-b-1', kind=C, warm='2-3', alts=['Low Incline Barbell Bench Press', 'Incline DB Press']), None),
  (L('', None, 4, '10-12', 'Peitoral', 'Crucifixo inclinado: alonga o peito superior. Amplitude confortável, sem forçar o ombro embaixo.', k='push-b-2'), None),
  (L('lateral', ['DB Lateral Raise', 'Machine Lateral Raise', 'Meadows Incline DB Lateral Raise'], 3, '12-15', 'Deltoide lateral', '3ª exposição do deltoide lateral. Última série até a falha.', rpe=('~8-9', '10'), tech=F),
   L('lateral-cabo', ['Single-Arm Cable Lateral Raise', 'DB Lateral Raise', 'Machine Lateral Raise'], 3, '12-15', 'Deltoide lateral', 'Bloco 2: unilateral no cabo, com tensão desde o início do movimento. Última série até a falha.', rpe=('~8-9', '10'), tech=F)),
  (L('testa', ['EZ-Bar Skull Crusher', 'DB Skull Crusher', 'Katana Triceps Extension'], 3, '10-12', 'Tríceps', 'Tríceps testa: tradicional e equivalente ao Katana. Desça a barra para trás da cabeça, o que alonga a cabeça longa.'), None),
  (L('', None, 3, '12-15', 'Tríceps', 'Fecha o tríceps com pouco estresse no cotovelo. Cabeças lateral e medial.', k='push-b-6', warm='0', alts=['Triceps Pressdown (Rope)', 'DB Triceps Kickback']),
   L('', None, 3, '12-15', 'Tríceps', 'Bloco 2: unilateral, para igualar os dois braços. Braço mais fraco primeiro.', k='push-b-6', warm='0')),
  (ROT90, None),
  (L('', None, 2, '12-20', 'Antebraço', 'Prevenção para o beach tennis: extensores do punho, onde aparece o "cotovelo de tenista". Sem falha.', k='push-b-7', new=True, warm='0', alts=['DB Reverse Wrist Curl', 'EZ-Bar Reverse Wrist Curl']),
   L('', None, 2, '12-20', 'Antebraço', 'Bloco 2: mesma rosca punho inversa, sentado com o antebraço apoiado. Sem falha.', k='push-b-7', warm='0')),
 ],
 'Pull B': [
  (L('', None, 3, '8-10', 'Costas (dorsais)', 'COMPOSTO FIXO e PRIMEIRO do dia. Mais de 10 reps: adicione carga. Menos de 6: use a alternativa na máquina.', k='pull-b-1', kind=C, warm='2'), None),
  (L('', None, 3, '8-10', 'Costas (meio)', 'COMPOSTO FIXO. Peito apoiado no banco inclinado: remada pesada sem lombar.', k='pull-b-2', kind=C), None),
  (L('rosca-ez', ['EZ-Bar Curl', 'EZ-Bar Cable Curl', 'DB Curl'], 3, '8-12', 'Bíceps', '3ª exposição do bíceps e a rosca mais pesada da semana. Sem balançar o tronco, para poupar a lombar. Última série até a falha.', rpe=('~8-9', '10'), tech=F),
   L('', None, 3, '10-12', 'Bíceps', 'Bloco 2: rosca no cabo com barra reta (supinação máxima, tensão constante). Última série até a falha.', k='pull-b-3', rpe=('~8-9', '10'), tech=F)),
  (L('', None, 2, '10-12', 'Bíceps', 'Braquial e braquiorradial: dão espessura ao braço e fortalecem o antebraço. Última série até a falha.', k='pull-b-5', rpe=('~8-9', '10'), tech=F, warm='0'),
   L('', None, 2, '10-12', 'Bíceps', 'Bloco 2: martelo na corda, com tensão constante. Última série até a falha.', k='pull-b-5', rpe=('~8-9', '10'), tech=F, warm='0')),
  (L('face-pull', ['Rope Face Pull', 'Reverse Pec Deck', 'Cable Reverse Flye'], 2, '12-15', 'Deltoide posterior', 'Prevenção para o beach tennis: deltoide posterior, manguito e os músculos que giram a escápula para cima, que dão espaço ao ombro quando o braço sobe. Sem falha.', new=True, warm='0'), None),
  (L('pant-sentada', ['Seated Calf Raise', 'Seated DB Calf Raise', 'Standing Calf Raise'], 3, '10-15', 'Panturrilha', '3ª exposição da panturrilha. Joelho dobrado passa o trabalho para o sóleo, que protege o tendão de Aquiles nas arrancadas na areia. Pausa de 1-2 s embaixo. Última série até a falha.', rpe=('~8-9', '10'), tech=F, new=True), None),
  (L('', None, 3, '30-40 s/lado', 'Abdômen', 'Core anti-inclinação: carregue um halter pesado em uma mão só, andando com o tronco reto. Completa a prancha lateral de domingo com carga de verdade e ainda fortalece a pegada. Pare antes de o tronco tombar para o lado do peso.', k='legs-a-9', rpe=('~7-8', '~8'), new=True, warm='0'), None),
  (L('crunch-declinado', ['Weighted Decline Crunch', 'Machine Crunch', 'Cable Crunch'], 3, '10-15', 'Abdômen', '3ª sessão do reto abdominal (seg, qua, sex). Banco declinado com anilha no peito: sem polia, que na sexta vive ocupada. Suba só até ~45° e desça sem encostar as costas. Passou de 15 reps: anilha mais pesada. Última série até a falha.', rpe=('~8-9', '10'), tech=F, warm='0'), None),
  (L('punho-inv', ['DB Reverse Wrist Curl', 'EZ-Bar Reverse Wrist Curl', 'Barbell Reverse Wrist Curl'], 2, '12-20', 'Antebraço', 'Prevenção para o beach tennis: 2ª sessão dos extensores do punho na semana. Sem falha.', new=True, warm='0'),
   L('punho-inv-barra', ['Barbell Reverse Wrist Curl', 'DB Reverse Wrist Curl', 'EZ-Bar Reverse Wrist Curl'], 2, '12-20', 'Antebraço', 'Bloco 2: mesma rosca punho inversa, com barra (no lugar da do cabo, que pedia banco na polia). Sem falha.', warm='0')),
 ],
 'Legs B': [
  (L('', None, 4, '10-12', 'Quadríceps', '4 séries. COMPOSTO FIXO e PRIMEIRO do dia. Pés no meio da plataforma; desça só até onde o quadril não descola do encosto. Se a pelve enrolar, a lombar dobra sob carga.', k='legs-b-2', kind=C, rpe=('~8', '~9'), warm='2-3'), None),
  (L('hip-thrust', ['Machine Hip Thrust', 'Barbell Hip Thrust', 'Glute Bridge'], 3, '8-12', 'Glúteos', 'COMPOSTO FIXO (entrou no lugar do RDL para proteger a lombar). Glúteo forte com a coluna apoiada. Queixo para baixo e costelas fechadas: a força sai do quadril, sem arquear a lombar no alto. Quando a dor passar, dá para incluir 2x12-15 de extensão a 45° só com o peso do corpo, ou voltar o RDL leve com halteres.', kind=C, rpe=('~8', '~9'), warm='2'), None),
  (L('', None, 4, '10-12', 'Posterior de coxa', '4 séries. Segundo estímulo dos posteriores na semana; com o quadril estendido, complementa a flexora sentada.', k='legs-b-3', warm='0'), None),
  (L('', None, 3, '12-15', 'Quadríceps', 'Completa o quadríceps (reto femoral) depois do leg press.', k='legs-b-4', warm='0'), None),
  (L('', None, 2, '12-15', 'Glúteos', '2ª sessão do glúteo médio na semana: estabilidade de quadril e joelho para o beach tennis.', k='legs-b-6', warm='0'), None),
  (L('', None, 4, '10-15', 'Panturrilha', '4ª exposição da panturrilha, com 4 séries, na mesma máquina do leg press. Joelho estendido. Última série com parciais no alongamento.', k='legs-b-7', rpe=('~8-9', '10'), tech=LLP), None),
  (L('prancha-lat', ['Side Plank', 'Weighted Side Plank', 'Feet-Elevated Side Plank'], 3, '30-45 s/lado', 'Abdômen', 'Core anti-inclinação (entrou no lugar da roda abdominal, que arqueia a lombar no fim da série). É a prancha lateral do McGill: fortalece oblíquos e quadrado lombar, que estabilizam a coluna. Passou de 45 s com folga: anilha no quadril ou pés elevados. Pare antes de tremer ou o quadril cair.', rpe=('~7-8', '~8'), warm='0'), None),
 ],
}

GENERAL_NOTES = """NOTAS DO PROGRAMA (plano de 10 semanas de 05/12/2026)

• Divisão: Seg Push A · Ter Pull A · Qua Legs A · Qui Push B · Sex Pull B · Sáb Legs B · Dom DESCANSO.
• Objetivo: hipertrofia com foco em braço e panturrilha, core forte e prevenção de lesões para a volta ao beach tennis. Treinos de até 70 min; o sábado (Legs B) vai a ~75 min, porque nesse dia não há aeróbico.
• Séries diretas por semana: bíceps 11 (3 dias), tríceps 9, panturrilha 14 (4 dias), peito 16, costas 14, quadríceps 13, posteriores 8, glúteo (hip thrust) 3, deltoide lateral 9, deltoide posterior 5, core 22 (6 dias; 10 delas de abdominal com carga, seg/qua/sex), glúteo médio 5, manguito rotador 4, punho 6.
• Blocos: semanas 1-5 (bloco 1) e 6-10 (bloco 2). Os COMPOSTOS FIXOS são os mesmos nas 10 semanas, para medir o progresso. Na semana 6 trocam alguns isolados, já com as séries completas.
• Semana 1: não há semana de introdução. Só os exercícios novos para você (rotação externa, face pull, rosca punho, Pallof, abdutora, panturrilha sentada) começam com 2 séries leves, a 2-3 reps da falha.
• Intensidade: toda série de trabalho termina a 0-2 reps da falha. Última série até a falha só em roscas, elevações laterais e panturrilhas. Compostos param com 1-2 reps de reserva. Manguito e punho: carga leve, sem falha.
• Descanso: 2-3 min nos compostos e 60-90 s nos isolados. Sem superséries: cada exercício é feito sozinho.
• Mobilidade (07/12/2026): antes do 1º exercício, ~8 min, fora do tempo do treino. Base diária (coluna, pescoço, postura com prancha invertida, quadril e tornozelo) mais 3 movimentos do dia. Depois do treino, alongamento opcional de ~5 min.
• Aquecimento: séries de aproximação só no 1º exercício de cada grupo muscular.
• Progressão: dupla progressão. Ao atingir o topo da faixa de reps em todas as séries com o RPE indicado, aumente a carga 2-5% na sessão seguinte.
• Deload: não há deload fixo. Faça 1 semana com metade das séries e RPE ~7 se a carga ou as repetições caírem em 2 sessões seguidas do mesmo composto, ou se surgirem dor persistente, sono ruim ou cansaço fora do normal. Depois da semana 10, faça uma semana leve antes de recomeçar.
• Lombar (06/12/2026): sem carga axial pesada na coluna. Agachamento no Smith → belt squat, RDL → hip thrust, panturrilha em pé → no leg press, elevação de pernas → dead bug, roda abdominal → prancha lateral, e suitcase carry na sexta. O core cobre o Big 3 do McGill ao longo da semana (Pallof, dead bug, suitcase carry, prancha lateral). Enquanto houver dor, pare o core 2-3 reps antes da falha. Se a dor piorar, irradiar para a perna ou persistir, procure um médico ou fisioterapeuta.
• Beach tennis: volte aos poucos, com sessões curtas nas primeiras semanas. O jogo também conta como carga para ombro, punho e panturrilha; se sentir esses pontos, use o deload.
• Monitoramento: peso em jejum 3-7x/semana (use a MÉDIA semanal); circunferências (braço, panturrilha, coxa, tórax, ombros, cintura) e fotos a cada 4 semanas."""

CHANGES = [
  'Plano novo de 10 semanas (05/12/2026), pedido por você: substitui a prescrição da planilha. Ordem da semana mantida: Seg Push A · Ter Pull A · Qua Legs A · Qui Push B · Sex Pull B · Sáb Legs B · Dom descanso.',
  'Treinos de até 70 min, com 6 ou 7 exercícios e 18 a 23 séries; o sábado (Legs B) vai a ~75 min. Descanso de 2-3 min nos compostos e 60-90 s nos isolados. Sem superséries e sem séries opcionais.',
  'Foco em braço (bíceps 11 séries, tríceps 9), panturrilha (14 séries em 4 dias) e core (9 séries em 3 dias). Peito com 12 séries, costas com 14 (barra fixa nos dois dias de puxar), quadríceps com 13 e posteriores com 11.',
  'Prevenção para o beach tennis: rotação externa de ombro (seg e qui), face pull (sex), rosca punho (ter) e punho inversa (qui e sex), Pallof press (ter), abdutora (qua e sáb) e panturrilha sentada (sex).',
  'Saíram: desenvolvimento na máquina, kickback, puxada aberta, pulldown com braço reto, suitcase carry e o abdominal na polia.',
  'Trocas por exercícios tradicionais equivalentes: elevação lateral com halteres, tríceps testa, rosca direta com barra EZ e rosca inclinada com halteres. No bloco 2 (semanas 6-10) parte dos isolados muda.',
  'Sem semana de introdução: a semana 1 já tem as séries completas, menos nos exercícios novos para você, que começam com 2 séries.',
  'Cada exercício e cada alternativa agora tem a descrição de como fazer, no botão "Como fazer".',
  'Proteção da lombar (06/12/2026), pedida por você: agachamento no Smith → belt squat, RDL com barra → hip thrust (o leg press passa a ser o 1º do sábado), panturrilha em pé (Push A e Legs A) → no leg press, elevação de pernas → dead bug com carga, roda abdominal → prancha lateral, e suitcase carry (3 séries) na Pull B. Core: 12 séries em 4 dias. Notas de execução no leg press, no tríceps acima da cabeça e na rosca com barra EZ.',
  'Mobilidade (07/12/2026), pedida por você: lista para marcar antes do 1º exercício (pescoço, postura com prancha invertida, coluna, quadril, tornozelo e 3 movimentos do dia), cada item com o "Como fazer". Depois do último exercício aparece o alongamento opcional. Não conta no tempo do treino.',
  'Academias (08/12/2026), pedido seu: o 1º do Push A passa a ser o supino inclinado com barra no banco de 45°. Saíram o supino inclinado no Smith, o supino inclinado na máquina e tudo que pedia levar banco até a polia: crucifixo no cabo sentado (bloco 2 do Push A → crucifixo com halteres), rosca Bayesian sentada, rosca punho e punho inversa no cabo (bloco 2 da terça e da sexta → com barra). As alternativas foram trocadas por halteres e barra.',
  'Peito (08/12/2026), pedido seu: de 12 para 16 séries por semana (4 séries em cada exercício de peito), dentro do teto de 70 min.',
  'Semana 6 e polias (08/12/2026), pedido seu: os isolados que entram no bloco 2 já começam com as séries completas. Todo exercício tem pelo menos uma opção sem polia (Pallof → prancha com toque no ombro; rotação externa a 90° → com halter; tríceps na polia → coice com halter). No Push A, o tríceps acima da cabeça no cabo continua o principal (é o que mais cresce o tríceps) e ganhou como alternativas a extensão acima da cabeça com halter e o tríceps testa.',
  'Abdominal (08/12/2026), pedido seu: reto abdominal com carga em 3 sessões espaçadas, 10 séries por semana: na máquina na segunda (3), na polia na quarta (4) e declinado com anilha na sexta (3), sempre com a última série até a falha. Os exercícios de estabilidade (Pallof, dead bug, suitcase carry, prancha lateral) continuam. Core: 22 séries. Segunda e sexta passam de 70 min (~77 e ~75).',
  'Registros antigos continuam guardados no aparelho, no backup e no CSV. Os de exercícios que saíram ou mudaram de dia não aparecem mais na tela do treino.',
]
