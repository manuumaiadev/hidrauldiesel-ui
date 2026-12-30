// hd-demo.js — Modo visitante da vitrine.
// Quando a sessão entra pelo botão "Entrar como visitante", todas as chamadas da
// api (shared/hd-api.js) são respondidas aqui, com dados fictícios e sem servidor.
// Nada é salvo: o que o visitante muda vale só enquanto a página está aberta.
(function () {
  const TOKEN = 'demo-visitante';
  const isDemo = () => sessionStorage.getItem('hd_token') === TOKEN;

  const routes = [];
  const db = {};

  // Base comum a todos os módulos (tudo fictício).
  const base = {
    clientes: [
      { id: 1, nome: 'Transportadora Alfa Ltda',  tipoPessoa: 'J', documento: '11.111.111/0001-11', cidade: 'João Pessoa', uf: 'PB' },
      { id: 2, nome: 'João Carlos Souza',          tipoPessoa: 'F', documento: '111.111.111-11',     cidade: 'Cabedelo',    uf: 'PB' },
      { id: 3, nome: 'Laticínios Bom Gosto',       tipoPessoa: 'J', documento: '22.222.222/0001-22', cidade: 'Campina Grande', uf: 'PB' },
      { id: 4, nome: 'Construtora ViaRápida',      tipoPessoa: 'J', documento: '33.333.333/0001-33', cidade: 'Recife',      uf: 'PE' },
      { id: 5, nome: 'Frigorífico Central SA',     tipoPessoa: 'J', documento: '44.444.444/0001-44', cidade: 'Santa Rita',  uf: 'PB' },
      { id: 6, nome: 'Maria Fernanda Lima',        tipoPessoa: 'F', documento: '222.222.222-22',     cidade: 'João Pessoa', uf: 'PB' },
      { id: 7, nome: 'Logística Horizonte Ltda',   tipoPessoa: 'J', documento: '55.555.555/0001-55', cidade: 'Natal',       uf: 'RN' },
      { id: 8, nome: 'Distribuidora Sol Nascente', tipoPessoa: 'J', documento: '66.666.666/0001-66', cidade: 'Bayeux',      uf: 'PB' },
    ],
    mecanicos: [
      { id: 1, nome: 'Carlos Henrique' },
      { id: 2, nome: 'Rodrigo Marques' },
      { id: 3, nome: 'Fábio Almeida' },
      { id: 4, nome: 'Thiago Pereira' },
    ],
    // Funcionários 1–4 são os mecânicos acima; 5–7 são do escritório.
    funcionarios: [
      { id: 1, nome: 'Carlos Henrique', cargo: 'Mecânico' },
      { id: 2, nome: 'Rodrigo Marques', cargo: 'Mecânico' },
      { id: 3, nome: 'Fábio Almeida',   cargo: 'Mecânico' },
      { id: 4, nome: 'Thiago Pereira',  cargo: 'Auxiliar de mecânico' },
      { id: 5, nome: 'Ana Beatriz Costa', cargo: 'Auxiliar administrativo' },
      { id: 6, nome: 'Lucas Ferreira',    cargo: 'Vendedor' },
      { id: 7, nome: 'Patrícia Gomes',    cargo: 'Financeiro' },
    ],
    // OS 1–12 (ids 1–12, números OS-0001 a OS-0012) e orçamentos ORC-0013 a ORC-0019.
    empresa: { nome: 'Hidrauldiesel Truck Service', cnpj: '00.000.000/0001-00' },
  };

  const clone = (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v)));
  const nextId = (list) => (list || []).reduce((m, x) => Math.max(m, Number(x.id) || 0), 0) + 1;
  const hoje = () => new Date();
  // Data relativa a hoje, em ISO (yyyy-mm-dd). dias pode ser negativo.
  const pad = (n) => String(n).padStart(2, '0');
  const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const dia = (dias = 0) => { const d = hoje(); d.setDate(d.getDate() + dias); return iso(d); };
  const diaHora = (dias = 0, h = 9, m = 0) => { const d = hoje(); d.setDate(d.getDate() + dias); d.setHours(h, m, 0, 0); return d.toISOString(); };

  function route(method, pattern, handler) { routes.push({ method, pattern, handler }); }

  async function handle(method, endpoint, body) {
    const [path, qs] = endpoint.split('?');
    const query = Object.fromEntries(new URLSearchParams(qs || ''));
    await new Promise((r) => setTimeout(r, 120));
    for (const r of routes) {
      if (r.method !== method) continue;
      const m = path.match(r.pattern);
      if (!m) continue;
      const out = r.handler({ params: m.slice(1).map(decodeURIComponent), query, body: body || {}, db, base });
      if (method !== 'GET') aviso();
      return clone(out);
    }
    console.warn('[modo visitante] sem dados para', method, endpoint);
    if (method === 'GET') return [];
    aviso();
    return { ok: true, sucesso: true, mensagem: 'Modo visitante: nada foi salvo' };
  }

  let avisoTimer = null;
  function aviso(texto) {
    const el = document.getElementById('hd-demo-toast');
    if (!el) return;
    el.textContent = texto || 'Modo visitante: a mudança aparece aqui, mas nada é salvo.';
    el.style.opacity = '1';
    clearTimeout(avisoTimer);
    avisoTimer = setTimeout(() => { el.style.opacity = '0'; }, 2600);
  }

  window.HD_DEMO = { TOKEN, isDemo, route, handle, db, base, clone, nextId, dia, diaHora, aviso };
})();
// 10-os.js — Modo visitante: OS/orçamentos, Bling (clientes, serviços, peças,
// estoque), mecânicos, comissões, histórico, anexos, parcelas e consulta de placa.
// Tudo fictício. Roda depois do 00-core.js e guarda os dados em HD_DEMO.db.
(function () {
  const D = window.HD_DEMO;
  if (!D) return;
  const db = D.db;
  const base = D.base;

  // ── Helpers ─────────────────────────────────────────────
  const pad = (n) => String(n).padStart(4, '0');
  const norm = (s) => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const soDigitos = (s) => String(s || '').replace(/\D/g, '');
  const agoraISO = () => new Date().toISOString();
  const r2 = (v) => Math.round(Number(v || 0) * 100) / 100;
  const erro = (msg) => { throw new Error(msg); };
  const USUARIO_DEMO = 'Visitante';

  // ── Bling: clientes (base comum + alguns extras só desta lista) ──
  const contatos = {
    1: { telefone: '(83) 3000-0101', celular: '(83) 90000-0101', email: 'financeiro.alfa@exemplo.com' },
    2: { telefone: '',               celular: '(83) 90000-0102', email: 'joao.souza@exemplo.com' },
    3: { telefone: '(83) 3000-0103', celular: '(83) 90000-0103', email: 'frota@bomgosto.exemplo.com' },
    4: { telefone: '(81) 3000-0104', celular: '(81) 90000-0104', email: 'manutencao@viarapida.exemplo.com' },
    5: { telefone: '(83) 3000-0105', celular: '(83) 90000-0105', email: 'compras@frigocentral.exemplo.com' },
    6: { telefone: '',               celular: '(83) 90000-0106', email: 'maria.lima@exemplo.com' },
    7: { telefone: '(84) 3000-0107', celular: '(84) 90000-0107', email: 'oficina@horizonte.exemplo.com' },
    8: { telefone: '(83) 3000-0108', celular: '(83) 90000-0108', email: 'logistica@solnascente.exemplo.com' },
  };
  db.blingClientes = base.clientes.map((c) => ({
    id: c.id,
    nome: c.nome,
    codigo: 'CLI-' + pad(c.id),
    tipoPessoa: c.tipoPessoa,
    numeroDocumento: c.documento,
    situacao: 'A',
    cidade: c.cidade,
    uf: c.uf,
    ...(contatos[c.id] || {}),
  })).concat([
    { id: 9,  nome: 'Pedreira Serra Branca Ltda', codigo: 'CLI-0009', tipoPessoa: 'J', numeroDocumento: '77.777.777/0001-77', situacao: 'A', cidade: 'Conde', uf: 'PB', telefone: '(83) 3000-0109', celular: '', email: 'contato@serrabranca.exemplo.com' },
    { id: 10, nome: 'Antônio Ribeiro Neto',      codigo: 'CLI-0010', tipoPessoa: 'F', numeroDocumento: '333.333.333-33',     situacao: 'A', cidade: 'Mamanguape', uf: 'PB', telefone: '', celular: '(83) 90000-0110', email: 'antonio.ribeiro@exemplo.com' },
    { id: 11, nome: 'Usina Vale Verde SA',       codigo: 'CLI-0011', tipoPessoa: 'J', numeroDocumento: '88.888.888/0001-88', situacao: 'A', cidade: 'Sapé', uf: 'PB', telefone: '(83) 3000-0111', celular: '(83) 90000-0111', email: 'manutencao@valeverde.exemplo.com' },
    { id: 12, nome: 'Transportes Litoral Norte', codigo: 'CLI-0012', tipoPessoa: 'J', numeroDocumento: '99.999.999/0001-99', situacao: 'I', cidade: 'Rio Tinto', uf: 'PB', telefone: '(83) 3000-0112', celular: '', email: 'adm@litoralnorte.exemplo.com' },
    { id: 13, nome: 'Rafael Augusto Pinheiro',   codigo: 'CLI-0013', tipoPessoa: 'F', numeroDocumento: '444.444.444-44',     situacao: 'A', cidade: 'Guarabira', uf: 'PB', telefone: '', celular: '(83) 90000-0113', email: 'rafael.pinheiro@exemplo.com' },
    { id: 14, nome: 'Coleta Limpa Ambiental',    codigo: 'CLI-0014', tipoPessoa: 'J', numeroDocumento: '12.121.212/0001-12', situacao: 'A', cidade: 'João Pessoa', uf: 'PB', telefone: '(83) 3000-0114', celular: '(83) 90000-0114', email: 'frota@coletalimpa.exemplo.com' },
  ]);
  const clientePorId = (id) => db.blingClientes.find((c) => String(c.id) === String(id));

  // ── Bling: serviços (ids 101+) ──────────────────────────
  db.blingServicos = [
    ['SRV-001', 'Revisão de bomba injetora',                     1850, 'A'],
    ['SRV-002', 'Troca de embreagem (mão de obra)',              1200, 'A'],
    ['SRV-003', 'Recondicionamento de cilindro hidráulico',       980, 'A'],
    ['SRV-004', 'Teste e regulagem de bicos injetores',           650, 'A'],
    ['SRV-005', 'Revisão do sistema de freio a ar',               720, 'A'],
    ['SRV-006', 'Troca de óleo e filtros',                        280, 'A'],
    ['SRV-007', 'Reparo de bomba hidráulica',                    1400, 'A'],
    ['SRV-008', 'Retífica de cabeçote',                          2300, 'A'],
    ['SRV-009', 'Diagnóstico eletrônico (scanner)',               250, 'A'],
    ['SRV-010', 'Troca de mangueiras hidráulicas',                380, 'A'],
    ['SRV-011', 'Revisão de caixa de câmbio',                    2800, 'A'],
    ['SRV-012', 'Regulagem de válvulas do motor',                 540, 'A'],
    ['SRV-013', 'Revisão da direção hidráulica',                  890, 'A'],
    ['SRV-014', 'Instalação de tomada de força (PTO)',           1100, 'A'],
    ['SRV-015', 'Revisão de cubo de roda e rolamentos',           460, 'A'],
    ['SRV-016', 'Lavagem técnica de motor',                       150, 'I'],
  ].map(([codigo, nome, preco, situacao], i) => ({
    id: 101 + i, codigo, nome, preco, situacao, tipo: 'S', formato: 'S', unidade: 'SV',
  }));

  // ── Bling: peças/produtos com estoque (ids 201+) ────────
  db.blingPecas = [
    ['PCA-1001', 'Kit de embreagem 430 mm (platô, disco e rolamento)', 'UN', 3890,  2],
    ['PCA-1002', 'Filtro de óleo lubrificante',                         'UN',   89.9, 24],
    ['PCA-1003', 'Filtro de combustível separador de água',             'UN',  142,  11],
    ['PCA-1004', 'Bico injetor recondicionado',                         'UN',  780,   6],
    ['PCA-1005', 'Kit de vedação para cilindro hidráulico',             'UN',  265,   3],
    ['PCA-1006', 'Mangueira hidráulica 1/2" alta pressão',              'M',    68,  40],
    ['PCA-1007', 'Óleo hidráulico ISO 68',                              'L',    24.5, 180],
    ['PCA-1008', 'Óleo de motor 15W40 API CI-4',                        'L',    32.9, 120],
    ['PCA-1009', 'Lona de freio (jogo por eixo)',                       'UN',  410,   0],
    ['PCA-1010', 'Válvula relé de freio',                               'UN',  520,   1],
    ['PCA-1011', 'Bomba hidráulica de engrenagem',                      'UN', 2450,   1],
    ['PCA-1012', 'Junta do cabeçote',                                   'UN',  310,   4],
    ['PCA-1013', 'Rolamento de embreagem',                              'UN',  460,   5],
    ['PCA-1014', 'Terminal de direção',                                 'UN',  285,   8],
    ['PCA-1015', 'Cruzeta do cardã',                                    'UN',  195,   7],
    ['PCA-1016', 'Graxa para chassi',                                   'KG',   21,  35],
    ['PCA-1017', 'Retentor do cubo de roda',                            'UN',   74,   2],
    ['PCA-1018', 'Elemento filtrante de ar',                            'UN',  260,   9],
    ['PCA-1019', 'Engate rápido hidráulico',                            'UN',   95,   0],
  ].map(([codigo, nome, unidade, preco, saldo], i) => ({
    id: 201 + i, codigo, nome, unidade, preco, situacao: 'A', tipo: 'P', formato: 'S',
    estoque: { saldoVirtualTotal: saldo, saldoFisicoTotal: saldo },
  }));

  const servicoPorId = (id) => db.blingServicos.find((s) => String(s.id) === String(id));
  const pecaPorId = (id) => db.blingPecas.find((p) => String(p.id) === String(id));

  // ── Mecânicos (ids 1–4, mesmos nomes da base) ───────────
  const extrasMec = {
    1: { telefone: '(83) 90000-0201', percentual_comissao: 10 },
    2: { telefone: '(83) 90000-0202', percentual_comissao: 10 },
    3: { telefone: '(83) 90000-0203', percentual_comissao: 8 },
    4: { telefone: '(83) 90000-0204', percentual_comissao: 5 },
  };
  db.mecanicos = base.mecanicos.map((m) => ({
    id: m.id, nome: m.nome, ativo: true, criado_em: D.diaHora(-300 + m.id * 20, 8),
    ...(extrasMec[m.id] || { telefone: null, percentual_comissao: 0 }),
  }));
  const mecanicoPorId = (id) => db.mecanicos.find((m) => String(m.id) === String(id));

  // ── Veículos de exemplo (placas inventadas, prefixo DEM) ─
  const VEICULOS = [
    { placa: 'DEM1A11', modelo: 'Mercedes-Benz Atego 2426',   ano: '2019/2020', cor: 'Branca',   chassi: '9BMDEMO0000000001', motor: 'OM 926 LA' },
    { placa: 'DEM2B22', modelo: 'Volvo FH 540 6x4',           ano: '2021/2021', cor: 'Azul',     chassi: '9BVDEMO0000000002', motor: 'D13K 540' },
    { placa: 'DEM3C33', modelo: 'Scania R 450',               ano: '2018/2019', cor: 'Vermelha', chassi: '9BSDEMO0000000003', motor: 'DC13 450' },
    { placa: 'DEM4D44', modelo: 'VW Constellation 24.280',    ano: '2020/2021', cor: 'Branca',   chassi: '9BWDEMO0000000004', motor: 'MAN D08 36' },
    { placa: 'DEM5E55', modelo: 'Iveco Tector 240E28',        ano: '2017/2018', cor: 'Prata',    chassi: '93ZDEMO0000000005', motor: 'FPT NEF 6' },
    { placa: 'DEM6F66', modelo: 'Ford Cargo 2429',            ano: '2016/2017', cor: 'Branca',   chassi: '9BFDEMO0000000006', motor: 'Cummins ISL 290' },
    { placa: 'DEM7G77', modelo: 'Mercedes-Benz Axor 2544',    ano: '2015/2016', cor: 'Amarela',  chassi: '9BMDEMO0000000007', motor: 'OM 457 LA' },
    { placa: 'DEM8H88', modelo: 'DAF XF 480 FTS',             ano: '2022/2023', cor: 'Branca',   chassi: '98PDEMO0000000008', motor: 'PACCAR MX-13' },
    { placa: 'DEM9J99', modelo: 'VW Delivery 11.180',         ano: '2020/2020', cor: 'Branca',   chassi: '9BWDEMO0000000009', motor: 'Cummins ISF 3.8' },
    { placa: 'DEM0K10', modelo: 'Volvo VM 270 4x2',           ano: '2019/2019', cor: 'Verde',    chassi: '9BVDEMO0000000010', motor: 'D8K 270' },
    { placa: 'DEM1L21', modelo: 'Scania P 320 (caçamba)',     ano: '2014/2015', cor: 'Laranja',  chassi: '9BSDEMO0000000011', motor: 'DC09 320' },
    { placa: 'DEM2M32', modelo: 'Mercedes-Benz Accelo 1016',  ano: '2021/2022', cor: 'Branca',   chassi: '9BMDEMO0000000012', motor: 'OM 924 LA' },
  ];

  // ── Montagem dos itens das OS ───────────────────────────
  let itemSeq = 1;
  function itemServico(srvId, qtd, mecId, valor) {
    const s = servicoPorId(srvId);
    const m = mecanicoPorId(mecId);
    return {
      id: itemSeq++, descricao: s.nome, quantidade: qtd || 1, valor: valor != null ? valor : s.preco,
      mecanico_id: m ? m.id : null, mecanico_nome: m ? m.nome : null, bling_produto_id: s.id,
    };
  }
  function itemPeca(pecaId, qtd) {
    const p = pecaPorId(pecaId);
    return { id: itemSeq++, descricao: p.nome, quantidade: qtd || 1, valor_unit: p.preco, bling_produto_id: p.id };
  }

  // Recalcula os totais da OS a partir dos itens.
  function recalcular(os) {
    os.valor_servicos = r2((os.servicos || []).reduce((a, s) => a + Number(s.quantidade || 1) * Number(s.valor || 0), 0));
    os.valor_pecas = r2((os.pecas || []).reduce((a, p) => a + Number(p.quantidade || 1) * Number(p.valor_unit || 0), 0));
    os.valor_total = r2(os.valor_servicos + os.valor_pecas);
    return os;
  }

  // Preenche os dados do cliente na OS a partir do cadastro do Bling.
  function aplicarCliente(os, clienteId) {
    const c = clientePorId(clienteId);
    if (!c) return;
    os.cliente_id = c.id;
    os.cliente_nome = c.nome;
    os.cliente_cpf_cnpj = c.numeroDocumento;
    os.cliente_telefone = c.celular || c.telefone || null;
    os.cliente_email = c.email || null;
  }

  // Checklist do diagnóstico (rótulos iguais aos de orcamento/index.html).
  const CHECK_LABELS = ['Pastilha dianteira', 'Pastilha traseira', 'Disco dianteiro', 'Disco traseiro', 'Fluido de freio',
    'Cilindro mestre', 'Nível do óleo', 'Filtro de ar', 'Correia dentada', 'Velas de ignição',
    'Amortecedor diant.', 'Amortecedor tras.', 'Barra estabilizadora', 'Terminal de direção'];
  function checklist(marcas) {
    const out = {};
    CHECK_LABELS.forEach((l) => { out[l] = 'neutro'; });
    Object.assign(out, marcas || {});
    return out;
  }

  const ORDEM_STATUS = ['orcamento', 'enviada_cliente', 'aprovado', 'em_execucao', 'autorizada_faturamento', 'finalizada'];

  // Cria uma OS/orçamento de exemplo.
  function mkOS(id, o) {
    const v = VEICULOS[o.v];
    const ehOS = id <= 12;
    const os = {
      id,
      numero: ehOS ? 'OS-' + pad(id) : 'ORC-' + pad(id),
      numero_os: ehOS ? 'OS-' + pad(id) : null,
      status: o.status,
      tipo_item: 'veiculo',
      placa: v.placa, modelo: v.modelo, ano: v.ano, cor: v.cor, chassi: v.chassi, motor: v.motor,
      km_atual: o.km || '', frota: o.frota || '',
      queixa: o.queixa || '', obs_tecnica: o.obs || '',
      num_pedido_compra: o.pc || null, num_pedido_servico: o.ps || null,
      servicos: (o.s || []).map((x) => itemServico(x[0], x[1], x[2], x[3])),
      pecas: (o.p || []).map((x) => itemPeca(x[0], x[1])),
      checklist: checklist(o.check),
      criado_em: D.diaHora(o.dias, o.h || 9, o.m || 0),
      atualizado_em: D.diaHora(Math.min(0, o.dias + (o.dur || 1)), o.dias + (o.dur || 1) >= 0 ? 11 : 16, 30),
      aprovado_em: null, finalizado_em: null, faturado: false, data_faturamento: null,
      criado_por: 'Administrador',
    };
    aplicarCliente(os, o.cli);
    const idx = ORDEM_STATUS.indexOf(o.status);
    if (idx >= 2) os.aprovado_em = D.diaHora(o.dias + 1, 10);
    if (o.status === 'finalizada') {
      os.finalizado_em = D.diaHora(Math.min(0, o.dias + (o.dur || 3)), o.dur === 0 ? 11 : 17);
      os.faturado = true;
      os.data_faturamento = os.finalizado_em.slice(0, 10);
    }
    return recalcular(os);
  }

  // OS 1–12 (viraram OS) e orçamentos 13–19.
  db.os = [
    mkOS(1, { cli: 1, v: 0, status: 'finalizada', dias: -41, dur: 4, km: '312.450', frota: 'A-17', pc: 'PC-48120', ps: 'PS-48121',
      queixa: 'Motor falhando em subida e fumaça preta na aceleração.',
      obs: 'Bomba injetora com desgaste nos elementos. Bicos com gotejamento.',
      s: [[101, 1, 1], [104, 1, 2], [109, 1, 1]], p: [[204, 2], [203, 1], [202, 1]],
      check: { 'Nível do óleo': 'atencao', 'Filtro de ar': 'ok' } }),
    mkOS(2, { cli: 3, v: 3, status: 'finalizada', dias: -34, dur: 3, km: '198.700', frota: 'BG-03',
      queixa: 'Embreagem patinando com carga.',
      obs: 'Disco no limite e platô com mola fadigada. Trocado o kit completo.',
      s: [[102, 1, 2], [106, 1, 4]], p: [[201, 1], [213, 1], [208, 32], [202, 1]],
      check: { 'Nível do óleo': 'ok' } }),
    mkOS(3, { cli: 5, v: 1, status: 'finalizada', dias: -28, dur: 2, km: '421.300', frota: 'FC-11', pc: 'PC-7731',
      queixa: 'Vazamento no cilindro hidráulico do baú refrigerado (plataforma).',
      obs: 'Haste riscada. Recondicionado o cilindro e trocadas as vedações.',
      s: [[103, 2, 3], [110, 1, 3]], p: [[205, 2], [206, 6], [207, 20]] }),
    mkOS(4, { cli: 2, v: 8, status: 'cancelada', dias: -25, km: '154.020',
      queixa: 'Barulho na caixa de câmbio ao trocar a 3ª marcha.',
      obs: 'Cliente aprovou e depois desistiu; levou o caminhão para outra cidade.',
      s: [[111, 1, 1]], p: [[208, 8]] }),
    mkOS(5, { cli: 4, v: 4, status: 'finalizada', dias: -21, dur: 5, km: '276.880', frota: 'VR-22', pc: 'PC-2025-118', ps: 'PS-2025-119',
      queixa: 'Superaquecimento e perda de compressão em um cilindro.',
      obs: 'Junta do cabeçote queimada. Cabeçote enviado para retífica.',
      s: [[108, 1, 1], [112, 1, 1], [106, 1, 4]], p: [[212, 1], [208, 18], [202, 1], [218, 1]],
      check: { 'Nível do óleo': 'critico', 'Correia dentada': 'atencao' } }),
    mkOS(6, { cli: 7, v: 2, status: 'finalizada', dias: -16, dur: 2, km: '388.150', frota: 'LH-05',
      queixa: 'Freio puxando para a direita e demora para encher o ar.',
      obs: 'Válvula relé travando. Lonas do eixo dianteiro trocadas.',
      s: [[105, 1, 2], [115, 2, 4]], p: [[210, 1], [209, 1], [217, 2], [216, 2]],
      check: { 'Fluido de freio': 'ok', 'Pastilha dianteira': 'critico' } }),
    mkOS(7, { cli: 9, v: 10, status: 'autorizada_faturamento', dias: -11, dur: 4, km: '512.900', frota: 'SB-02', pc: 'PC-0941',
      queixa: 'Caçamba demorando para subir e bomba fazendo ruído.',
      obs: 'Bomba de engrenagem com folga. Substituída. Mangueiras ressecadas trocadas.',
      s: [[107, 1, 3], [110, 1, 3]], p: [[211, 1], [206, 8], [207, 40], [219, 2]] }),
    mkOS(8, { cli: 11, v: 6, status: 'autorizada_faturamento', dias: -8, dur: 3, km: '640.210', frota: 'UV-31', ps: 'PS-3310',
      queixa: 'Direção pesada e com folga.',
      obs: 'Terminais com folga e caixa de direção com vazamento leve.',
      s: [[113, 1, 2], [109, 1, 1]], p: [[214, 2], [207, 6]],
      check: { 'Terminal de direção': 'critico', 'Barra estabilizadora': 'atencao' } }),
    mkOS(9, { cli: 1, v: 5, status: 'em_execucao', dias: -5, km: '355.480', frota: 'A-09',
      queixa: 'Revisão preventiva de 350 mil km.',
      obs: 'Em andamento: troca de óleo feita; aguardando chegada das cruzetas.',
      s: [[106, 1, 4], [112, 1, 1], [115, 2, 2]], p: [[202, 1], [203, 1], [208, 22], [215, 2]] }),
    mkOS(10, { cli: 14, v: 11, status: 'em_execucao', dias: -3, km: '88.340', frota: 'CL-14',
      queixa: 'Instalar tomada de força para o compactador.',
      s: [[114, 1, 3]], p: [[206, 4], [219, 2], [207, 10]] }),
    mkOS(11, { cli: 8, v: 9, status: 'aprovado', dias: -2, km: '143.560', frota: 'SN-07', pc: 'PC-55602',
      queixa: 'Luz de injeção acesa e perda de força.',
      obs: 'Scanner indicou falha no bico do cilindro 3.',
      s: [[109, 1, 1], [104, 1, 1]], p: [[204, 1], [203, 1]] }),
    mkOS(12, { cli: 6, v: 7, status: 'finalizada', dias: 0, dur: 0, h: 8, m: 15, km: '97.110',
      queixa: 'Troca de óleo e filtros.',
      s: [[106, 1, 4]], p: [[202, 1], [203, 1], [218, 1], [208, 28]] }),
    // Orçamentos
    mkOS(13, { cli: 3, v: 0, status: 'enviada_cliente', dias: -6, km: '201.300', frota: 'BG-07',
      queixa: 'Câmbio arranhando nas marchas mais altas.',
      s: [[111, 1, 2], [109, 1, 1]], p: [[208, 10]] }),
    mkOS(14, { cli: 5, v: 1, status: 'enviada_cliente', dias: -4, km: '425.900', frota: 'FC-12',
      queixa: 'Revisão do sistema de freios e cubos.',
      s: [[105, 1, 2], [115, 4, 4]], p: [[209, 2], [217, 4], [216, 3]] }),
    mkOS(15, { cli: 10, v: 8, status: 'orcamento', dias: -3, km: '160.400',
      queixa: 'Vazamento de óleo hidráulico no guincho.',
      s: [[103, 1, 3], [110, 1, 3]], p: [[205, 1], [206, 3]] }),
    mkOS(16, { cli: 13, v: 4, status: 'cancelada', dias: -2, km: '280.010',
      queixa: 'Orçamento para retífica de cabeçote.',
      obs: 'Cliente recusou o orçamento.',
      s: [[108, 1, 1]], p: [[212, 1]] }),
    mkOS(17, { cli: 7, v: 2, status: 'enviada_cliente', dias: -1, km: '391.020', frota: 'LH-06',
      queixa: 'Revisão de bomba injetora e bicos.',
      s: [[101, 1, 1], [104, 1, 1]], p: [[204, 6], [203, 1]] }),
    mkOS(18, { cli: 4, v: 3, status: 'orcamento', dias: -1, h: 14, km: '204.770', frota: 'VR-30',
      queixa: 'Embreagem dura e trepidando na saída.',
      s: [[102, 1, 2]], p: [[201, 1], [213, 1]] }),
    mkOS(19, { cli: 11, v: 6, status: 'orcamento', dias: 0, h: 10, m: 40, km: '641.050', frota: 'UV-32',
      queixa: 'Instalação de tomada de força e revisão hidráulica.',
      s: [[114, 1, 3], [107, 1, 3]], p: [[206, 6], [207, 30]] }),
  ];
  const osPorId = (id) => db.os.find((o) => String(o.id) === String(id));

  // ── Parcelas de pagamento (por OS) ──────────────────────
  db.parcelas = {};
  function seedParcelas(osId, condicao, dias, forma) {
    const os = osPorId(osId);
    const baseData = new Date((os.finalizado_em || os.atualizado_em || os.criado_em));
    const valor = r2(os.valor_total / dias.length);
    db.parcelas[osId] = {
      condicao_pagamento: condicao,
      categoria_pagamento: os.valor_pecas > 0 && os.valor_servicos > 0 ? 'Misto' : (os.valor_pecas > 0 ? 'Peças e insumos' : 'Serviços'),
      parcelas: dias.map((d, i) => {
        const dt = new Date(baseData); dt.setDate(dt.getDate() + d);
        // Ajusta a última parcela para fechar o total.
        const v = i === dias.length - 1 ? r2(os.valor_total - valor * (dias.length - 1)) : valor;
        return { id: osId * 10 + i + 1, numero: i + 1, dias: d, data_vencimento: dt.toISOString().slice(0, 10), valor: v, forma, observacao: '' };
      }),
    };
  }
  seedParcelas(1, '30/60/90', [30, 60, 90], 'Boleto');
  seedParcelas(2, '28 dias', [28], 'Boleto');
  seedParcelas(3, '30/60', [30, 60], 'Boleto');
  seedParcelas(5, '30/60/90', [30, 60, 90], 'Boleto');
  seedParcelas(6, 'À vista', [0], 'PIX');
  seedParcelas(7, '30/60', [30, 60], 'Boleto');
  seedParcelas(8, '28/56', [28, 56], 'Transferência');
  seedParcelas(12, 'À vista', [0], 'Cartão de Débito');

  // ── Anexos (sem fotos: não há imagens na vitrine) ───────
  db.anexos = [];

  // ── Histórico ───────────────────────────────────────────
  db.historico = [];
  let histSeq = 1;
  function registrar(acao, tabela, registroId, antes, depois, quando, usuario) {
    db.historico.push({
      id: histSeq++, acao, tabela, registro_id: registroId,
      usuario_nome: usuario || USUARIO_DEMO,
      dados_anteriores: antes || null, dados_novos: depois || null,
      criado_em: quando || agoraISO(),
    });
  }
  // Histórico inicial, coerente com as OS acima.
  db.mecanicos.forEach((m) => registrar('CRIOU', 'mecanicos', m.id, null,
    { nome: m.nome, percentual_comissao: m.percentual_comissao }, m.criado_em, 'Administrador'));
  db.os.forEach((os) => {
    registrar('CRIOU', 'ordens_servico', os.id, null,
      { numero: os.numero, cliente_nome: os.cliente_nome, placa: os.placa, valor_total: os.valor_total }, os.criado_em, 'Administrador');
    const fim = ORDEM_STATUS.indexOf(os.status);
    const passos = os.status === 'cancelada' ? ['orcamento', 'cancelada'] : ORDEM_STATUS.slice(0, fim + 1);
    for (let i = 1; i < passos.length; i++) {
      const t = new Date(os.criado_em); t.setHours(t.getHours() + i * 20);
      if (t > new Date()) t.setTime(Date.now() - (passos.length - i) * 60000);
      registrar('ALTEROU_STATUS', 'ordens_servico', os.id, { status: passos[i - 1] }, { status: passos[i] },
        t.toISOString(), passos[i] === 'em_execucao' ? 'João Mecânico' : 'Administrador');
    }
  });
  registrar('EDITOU', 'ordens_servico', 9, { obs_tecnica: '' }, { obs_tecnica: osPorId(9).obs_tecnica }, D.diaHora(-1, 15, 20), 'João Mecânico');
  registrar('EDITOU', 'mecanicos', 3, { percentual_comissao: 7 }, { percentual_comissao: 8 }, D.diaHora(-12, 11), 'Administrador');

  // ── Comissões (calculadas a partir das OS) ──────────────
  const STATUS_COMISSAO = ['autorizada_faturamento', 'finalizada'];
  function comissoes() {
    const out = [];
    let seq = 1;
    db.os.filter((o) => STATUS_COMISSAO.includes(o.status)).forEach((os) => {
      (os.servicos || []).forEach((s) => {
        const m = mecanicoPorId(s.mecanico_id);
        if (!m) return;
        const valorServico = r2(Number(s.quantidade || 1) * Number(s.valor || 0));
        out.push({
          id: seq++, mecanico_id: m.id, mecanico_nome: m.nome,
          os_id: os.id, os_numero: os.numero_os || os.numero, cliente_nome: os.cliente_nome,
          servico: s.descricao, valor_servico: valorServico,
          percentual: Number(m.percentual_comissao || 0),
          valor_comissao: r2(valorServico * Number(m.percentual_comissao || 0) / 100),
          status: os.status === 'finalizada' ? 'liberada' : 'pendente',
          criado_em: os.finalizado_em || os.atualizado_em || os.criado_em,
        });
      });
    });
    return out;
  }
  function mecanicoComTotais(m) {
    const minhas = comissoes().filter((c) => c.mecanico_id === m.id);
    return {
      ...m,
      total_comissoes: r2(minhas.reduce((a, c) => a + c.valor_comissao, 0)),
      total_os: new Set(minhas.map((c) => c.os_id)).size,
    };
  }

  // ── Normalização do que a tela de orçamento envia ───────
  // A tela manda { cliente_*, veiculo: {placa, modelo, ano, cor, chassi, motor}, servicos, pecas, ... }.
  function aplicarPayload(os, dados, antigo) {
    const d = dados || {};
    if ('cliente_id' in d || 'cliente_nome' in d) {
      const c = d.cliente_id ? clientePorId(d.cliente_id) : null;
      os.cliente_id = c ? c.id : (d.cliente_id || null);
      os.cliente_nome = d.cliente_nome || (c && c.nome) || '';
      os.cliente_cpf_cnpj = d.cliente_cpf_cnpj || (c && c.numeroDocumento) || null;
      os.cliente_telefone = d.cliente_telefone || (c && (c.celular || c.telefone)) || null;
      os.cliente_email = d.cliente_email || (c && c.email) || null;
    }
    const v = d.veiculo || {};
    ['placa', 'modelo', 'ano', 'cor', 'chassi', 'motor'].forEach((k) => {
      const val = v[k] != null ? v[k] : d[k];
      if (val !== undefined) os[k] = (val === '—' ? '' : val);
    });
    ['queixa', 'obs_tecnica', 'km_atual', 'frota', 'num_pedido_compra', 'num_pedido_servico', 'checklist'].forEach((k) => {
      if (d[k] !== undefined) os[k] = d[k];
    });
    if (Array.isArray(d.servicos)) {
      const antigos = (antigo && antigo.servicos) || [];
      os.servicos = d.servicos.map((s) => {
        // A tela não reenvia o mecânico; mantém o do item antigo com a mesma descrição.
        const velho = antigos.find((a) => a.descricao === s.descricao);
        const mecId = s.mecanico_id || (velho && velho.mecanico_id) || null;
        const m = mecanicoPorId(mecId);
        return {
          id: itemSeq++, descricao: s.descricao || '', quantidade: Number(s.quantidade || 1), valor: Number(s.valor || 0),
          mecanico_id: m ? m.id : null, mecanico_nome: m ? m.nome : null,
          bling_produto_id: s.bling_produto_id ? Number(s.bling_produto_id) || s.bling_produto_id : null,
        };
      });
    }
    if (Array.isArray(d.pecas)) {
      os.pecas = d.pecas.map((p) => ({
        id: itemSeq++, descricao: p.descricao || '', quantidade: Number(p.quantidade || 1), valor_unit: Number(p.valor_unit || 0),
        bling_produto_id: p.bling_produto_id ? Number(p.bling_produto_id) || p.bling_produto_id : null,
      }));
    }
    os.atualizado_em = agoraISO();
    return recalcular(os);
  }

  // Muda o status, marcando datas e o número de OS quando o orçamento é aprovado.
  function mudarStatus(os, status) {
    const antes = os.status;
    os.status = status;
    os.atualizado_em = agoraISO();
    const idx = ORDEM_STATUS.indexOf(status);
    if (idx >= 2 && !os.numero_os) os.numero_os = 'OS-' + pad(os.id);
    if (idx >= 2 && !os.aprovado_em) os.aprovado_em = agoraISO();
    if (status === 'finalizada' && !os.finalizado_em) os.finalizado_em = agoraISO();
    registrar('ALTEROU_STATUS', 'ordens_servico', os.id, { status: antes }, { status });
    return os;
  }

  // ════════════════════════════════════════════════════════
  // Rotas — OS / orçamentos
  // ════════════════════════════════════════════════════════

  // lista-os espera um ARRAY de OS (campos: id, numero, numero_os, status, cliente_nome,
  // modelo, ano, placa, criado_em, valor_total).
  D.route('GET', /^\/os$/, ({ query }) => {
    let lista = db.os.slice();
    if (query.status) lista = lista.filter((o) => o.status === query.status);
    if (query.cliente_id) lista = lista.filter((o) => String(o.cliente_id) === String(query.cliente_id));
    return lista.sort((a, b) => String(b.criado_em).localeCompare(String(a.criado_em)));
  });

  D.route('GET', /^\/os\/numero\/(.+)$/, ({ params }) => {
    const alvo = norm(params[0]).replace(/^#/, '');
    const dig = soDigitos(alvo);
    const os = db.os.find((o) => norm(o.numero) === alvo || norm(o.numero_os) === alvo)
      || (dig && db.os.find((o) => soDigitos(o.numero_os) === dig.padStart(4, '0') || soDigitos(o.numero) === dig.padStart(4, '0')));
    return os || erro('OS não encontrada');
  });

  D.route('GET', /^\/os\/(\d+)$/, ({ params }) => osPorId(params[0]) || erro('OS não encontrada'));

  D.route('POST', /^\/os$/, ({ body }) => {
    const id = D.nextId(db.os);
    const os = {
      id, numero: 'ORC-' + pad(id), numero_os: null, status: 'orcamento', tipo_item: 'veiculo',
      placa: '', modelo: '', ano: '', cor: '', chassi: '', motor: '', km_atual: '', frota: '',
      queixa: '', obs_tecnica: '', num_pedido_compra: null, num_pedido_servico: null,
      servicos: [], pecas: [], checklist: {},
      cliente_id: null, cliente_nome: '', cliente_cpf_cnpj: null, cliente_telefone: null, cliente_email: null,
      criado_em: agoraISO(), atualizado_em: agoraISO(), aprovado_em: null, finalizado_em: null,
      faturado: false, data_faturamento: null, criado_por: USUARIO_DEMO,
    };
    aplicarPayload(os, body, null);
    db.os.push(os);
    registrar('CRIOU', 'ordens_servico', os.id, null,
      { numero: os.numero, cliente_nome: os.cliente_nome, placa: os.placa, valor_total: os.valor_total });
    return os;
  });

  D.route('PUT', /^\/os\/(\d+)$/, ({ params, body }) => {
    const os = osPorId(params[0]) || erro('OS não encontrada');
    const antigo = D.clone(os);
    aplicarPayload(os, body, antigo);
    registrar('EDITOU', 'ordens_servico', os.id,
      { valor_total: antigo.valor_total, servicos: antigo.servicos.length, pecas: antigo.pecas.length },
      { valor_total: os.valor_total, servicos: os.servicos.length, pecas: os.pecas.length });
    return os;
  });

  D.route('PATCH', /^\/os\/(\d+)\/status$/, ({ params, body }) => {
    const os = osPorId(params[0]) || erro('OS não encontrada');
    const st = body.status;
    if (!ORDEM_STATUS.includes(st) && st !== 'cancelada') erro('Status inválido');
    return mudarStatus(os, st);
  });

  D.route('POST', /^\/os\/(\d+)\/faturar$/, ({ params }) => {
    const os = osPorId(params[0]) || erro('OS não encontrada');
    if (os.status !== 'finalizada') mudarStatus(os, 'finalizada');
    os.faturado = true;
    os.data_faturamento = D.dia(0);
    return { sucesso: true, mensagem: 'Modo visitante: OS marcada como faturada (nenhuma nota foi emitida).', id: os.id, numero: os.numero_os || os.numero, os };
  });

  D.route('DELETE', /^\/os\/(\d+)$/, ({ params }) => {
    const i = db.os.findIndex((o) => String(o.id) === String(params[0]));
    if (i < 0) erro('OS não encontrada');
    const [removida] = db.os.splice(i, 1);
    delete db.parcelas[removida.id];
    db.anexos = db.anexos.filter((a) => String(a.os_id) !== String(removida.id));
    registrar('EDITOU', 'ordens_servico', removida.id, { numero: removida.numero, status: removida.status }, { excluida: true });
    return { sucesso: true, mensagem: 'OS excluída' };
  });

  // Parcelas: a tela espera { condicao_pagamento, categoria_pagamento, parcelas: [...] }.
  D.route('GET', /^\/os\/(\d+)\/parcelas$/, ({ params }) =>
    db.parcelas[params[0]] || { condicao_pagamento: '', categoria_pagamento: '', parcelas: [] });

  D.route('POST', /^\/os\/(\d+)\/parcelas$/, ({ params, body }) => {
    const id = Number(params[0]);
    db.parcelas[id] = {
      condicao_pagamento: body.condicao_pagamento || '',
      categoria_pagamento: body.categoria_pagamento || '',
      parcelas: (body.parcelas || []).map((p, i) => ({
        id: id * 10 + i + 1, numero: i + 1,
        dias: p.dias != null ? p.dias : null,
        data_vencimento: p.data_vencimento || null,
        valor: Number(p.valor || 0), forma: p.forma || '', observacao: p.observacao || '',
      })),
    };
    return { sucesso: true, ...db.parcelas[id] };
  });

  // ── Anexos (fotos) ──────────────────────────────────────
  // Lista vazia: a vitrine não tem imagens (hd-orcamento.js monta a URL em localhost).
  D.route('GET', /^\/anexos\/(\d+)$/, ({ params }) =>
    db.anexos.filter((a) => String(a.os_id) === String(params[0])));

  D.route('DELETE', /^\/anexos\/(\d+)$/, ({ params }) => {
    db.anexos = db.anexos.filter((a) => String(a.id) !== String(params[0]));
    return { sucesso: true };
  });

  // ── Histórico ───────────────────────────────────────────
  // Espera ARRAY de { criado_em, usuario_nome, acao, tabela, registro_id, dados_anteriores, dados_novos }.
  D.route('GET', /^\/historico$/, ({ query }) => {
    let lista = db.historico.slice();
    if (query.acao) lista = lista.filter((h) => h.acao === query.acao);
    if (query.usuario) lista = lista.filter((h) => h.usuario_nome === query.usuario);
    if (query.tabela) lista = lista.filter((h) => h.tabela === query.tabela);
    if (query.data_inicio) lista = lista.filter((h) => String(h.criado_em).slice(0, 10) >= query.data_inicio);
    if (query.data_fim) lista = lista.filter((h) => String(h.criado_em).slice(0, 10) <= query.data_fim);
    if (query.busca) {
      const t = norm(query.busca);
      lista = lista.filter((h) => norm(JSON.stringify(h)).includes(t));
    }
    return lista.sort((a, b) => String(b.criado_em).localeCompare(String(a.criado_em)));
  });

  // ── Mecânicos e comissões ───────────────────────────────
  // mecanicos espera ARRAY de { id, nome, telefone, percentual_comissao, total_comissoes, ativo }.
  D.route('GET', /^\/mecanicos$/, () => db.mecanicos.map(mecanicoComTotais));

  D.route('GET', /^\/mecanicos\/(\d+)$/, ({ params }) => {
    const m = mecanicoPorId(params[0]) || erro('Mecânico não encontrado');
    return { ...mecanicoComTotais(m), comissoes: comissoes().filter((c) => c.mecanico_id === m.id) };
  });

  D.route('POST', /^\/mecanicos$/, ({ body }) => {
    if (!body.nome) erro('O nome é obrigatório');
    const m = {
      id: D.nextId(db.mecanicos), nome: body.nome, telefone: body.telefone || null,
      percentual_comissao: Number(body.percentual_comissao || 0), ativo: true, criado_em: agoraISO(),
    };
    db.mecanicos.push(m);
    registrar('CRIOU', 'mecanicos', m.id, null, { nome: m.nome, percentual_comissao: m.percentual_comissao });
    return mecanicoComTotais(m);
  });

  D.route('PATCH', /^\/mecanicos\/(\d+)$/, ({ params, body }) => {
    const m = mecanicoPorId(params[0]) || erro('Mecânico não encontrado');
    const antes = { nome: m.nome, telefone: m.telefone, percentual_comissao: m.percentual_comissao };
    ['nome', 'telefone', 'ativo'].forEach((k) => { if (body[k] !== undefined) m[k] = body[k]; });
    if (body.percentual_comissao !== undefined) m.percentual_comissao = Number(body.percentual_comissao || 0);
    registrar('EDITOU', 'mecanicos', m.id, antes, { nome: m.nome, telefone: m.telefone, percentual_comissao: m.percentual_comissao });
    return mecanicoComTotais(m);
  });

  D.route('GET', /^\/comissoes$/, ({ query }) => {
    let lista = comissoes();
    if (query.mecanico_id) lista = lista.filter((c) => String(c.mecanico_id) === String(query.mecanico_id));
    return lista.sort((a, b) => String(b.criado_em).localeCompare(String(a.criado_em)));
  });

  // ════════════════════════════════════════════════════════
  // Rotas — Bling (formato dos campos igual ao da API v3 do Bling)
  // ════════════════════════════════════════════════════════

  // Busca por nome, código ou documento (sem acento, sem diferença de maiúsculas).
  function filtrarPorTexto(lista, q, campos) {
    const t = norm(q).trim();
    if (!t) return lista;
    const dig = soDigitos(q);
    return lista.filter((x) => campos.some((c) => norm(x[c]).includes(t))
      || (dig.length >= 3 && soDigitos(x.numeroDocumento).includes(dig)));
  }

  // Clientes: ARRAY de { id, nome, tipoPessoa 'F'|'J', numeroDocumento, situacao 'A'|'I', telefone, celular, email }.
  D.route('GET', /^\/bling\/clientes$/, ({ query }) =>
    filtrarPorTexto(db.blingClientes, query.q, ['nome', 'codigo', 'numeroDocumento'])
      .slice().sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')));

  D.route('POST', /^\/bling\/clientes$/, ({ body }) => {
    if (!body.nome) erro('Nome é obrigatório');
    const doc = body.cpf_cnpj || '';
    const id = D.nextId(db.blingClientes);
    const pj = body.tipo === 'PJ' || soDigitos(doc).length > 11;
    const end = body.endereco || null;
    const c = {
      id, nome: body.nome, codigo: 'CLI-' + pad(id), tipoPessoa: pj ? 'J' : 'F',
      numeroDocumento: doc, situacao: 'A', telefone: body.telefone || '', celular: body.celular || '',
      email: body.email || '', ie: body.rg_ie || '',
      cidade: end ? end.cidade : '', uf: end ? end.estado : '', endereco: end,
    };
    db.blingClientes.push(c);
    return { id: c.id, data: { id: c.id }, ...c };
  });

  // Serviços: ARRAY de { id, codigo, nome, preco, situacao }.
  D.route('GET', /^\/bling\/servicos$/, ({ query }) =>
    filtrarPorTexto(db.blingServicos, query.q, ['nome', 'codigo']));

  D.route('POST', /^\/bling\/servicos$/, ({ body }) => {
    if (!body.nome) erro('Nome é obrigatório');
    const id = D.nextId(db.blingServicos);
    const s = {
      id, codigo: body.codigo || 'SRV-' + String(id - 100).padStart(3, '0'), nome: body.nome,
      preco: Number(body.valor || 0), situacao: 'A', tipo: 'S', formato: 'S', unidade: 'SV',
    };
    db.blingServicos.push(s);
    return { id: s.id, data: { id: s.id } };
  });

  // Peças: ARRAY de { id, codigo, nome, unidade, preco, estoque: { saldoVirtualTotal } }.
  D.route('GET', /^\/bling\/pecas$/, ({ query }) =>
    filtrarPorTexto(db.blingPecas, query.q, ['nome', 'codigo']));

  D.route('POST', /^\/bling\/pecas$/, ({ body }) => {
    if (!body.nome) erro('Nome é obrigatório');
    const id = D.nextId(db.blingPecas);
    const p = {
      id, codigo: body.codigo || 'PCA-' + (1000 + id - 200), nome: body.nome, unidade: body.unidade || 'UN',
      preco: Number(body.valor || 0), situacao: 'A', tipo: 'P', formato: 'S',
      estoque: { saldoVirtualTotal: 0, saldoFisicoTotal: 0 },
    };
    db.blingPecas.push(p);
    return { id: p.id, data: { id: p.id } };
  });

  // Produtos (peças + serviços juntos).
  D.route('GET', /^\/bling\/produtos$/, ({ query }) =>
    filtrarPorTexto(db.blingPecas.concat(db.blingServicos), query.q, ['nome', 'codigo']));

  // Estoque de um produto (formato parecido com o /estoques/saldos do Bling).
  D.route('GET', /^\/bling\/estoque\/(\d+)$/, ({ params }) => {
    const p = pecaPorId(params[0]) || erro('Produto não encontrado');
    const saldo = { produto: { id: p.id, codigo: p.codigo }, saldoFisicoTotal: p.estoque.saldoFisicoTotal, saldoVirtualTotal: p.estoque.saldoVirtualTotal };
    return { ...saldo, data: [saldo] };
  });

  // Autorização OAuth do Bling: desligada no modo visitante.
  D.route('GET', /^\/bling\/autorizar$/, () =>
    ({ url: null, autorizado: true, mensagem: 'Modo visitante: integração com o Bling simulada.' }));

  // ── Consulta de placa (Detran) ──────────────────────────
  // A tela lê modelo/name, anoModelo/ano e cor. Placas conhecidas devolvem o veículo
  // da OS; qualquer outra placa válida devolve um caminhão fictício (sempre o mesmo para a mesma placa).
  const MODELOS_FICTICIOS = [
    ['Mercedes-Benz Atego 1719', 'Branca'], ['Volvo FM 370', 'Prata'], ['Scania G 410', 'Azul'],
    ['VW Constellation 17.190', 'Branca'], ['Iveco Hi-Way 440', 'Vermelha'], ['Ford Cargo 1119', 'Branca'],
  ];
  D.route('GET', /^\/detran\/([A-Za-z0-9-]+)$/, ({ params }) => {
    const placa = params[0].replace(/[^A-Za-z0-9]/g, '').toUpperCase();
    if (placa.length < 7) erro('Veículo não encontrado');
    const conhecido = VEICULOS.find((v) => v.placa === placa)
      || db.os.find((o) => (o.placa || '').toUpperCase() === placa && o.modelo);
    if (conhecido) {
      const ano = String(conhecido.ano || '');
      return { placa, modelo: conhecido.modelo, anoModelo: ano.split('/').pop() || ano, ano, cor: conhecido.cor, chassi: conhecido.chassi || '', motor: conhecido.motor || '', municipio: 'João Pessoa', uf: 'PB' };
    }
    const h = [...placa].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7);
    const [modelo, cor] = MODELOS_FICTICIOS[h % MODELOS_FICTICIOS.length];
    const anoModelo = String(2012 + (h % 12));
    return { placa, modelo, anoModelo, ano: anoModelo, cor, municipio: 'João Pessoa', uf: 'PB' };
  });
})();
// 20-financeiro.js — Modo visitante: faturamentos, vencimentos, contas a receber,
// anexos/envios de faturamento e configurações. Tudo fictício e só em memória.
// Roda depois do 00-core.js. Os dados são montados na primeira chamada (lazy),
// para aproveitar o cliente de cada OS se o módulo de OS já tiver preenchido D.db.os.
(function () {
  const D = window.HD_DEMO;
  if (!D) return;

  // ── Helpers ────────────────────────────────────────────────────────────────
  const hojeISO = () => D.dia(0);
  // Soma n dias a uma data ISO (yyyy-mm-dd).
  const somaDias = (iso, n) => {
    const d = new Date(iso + 'T12:00:00');
    d.setDate(d.getDate() + n);
    return d.toISOString().slice(0, 10);
  };
  // Data dentro do mês corrente: pos 0 = dia 1, pos 1 = hoje.
  // Assim o filtro padrão da tela (do dia 1 até hoje) sempre mostra esses registros.
  const noMes = (pos) => {
    const diaMes = new Date().getDate();
    return D.dia(-Math.round((diaMes - 1) * (1 - pos)));
  };
  const r2 = (v) => Math.round(v * 100) / 100;
  const pad2 = (n) => String(n).padStart(2, '0');
  // "28/12/2026 14:32" — formato que o histórico de envios exibe pronto.
  const fmtDataHora = (iso, h, m) => {
    const d = new Date(iso + 'T12:00:00');
    return `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()} ${pad2(h)}:${pad2(m)}`;
  };
  const txt = (v) => (v == null ? '' : String(v)).toLowerCase();

  // Contatos fictícios por cliente (base.clientes ids 1–8).
  const CONTATOS = {
    1: { email: 'financeiro.alfa@exemplo.com',      tel: '(83) 90000-0001' },
    2: { email: 'joao.souza@exemplo.com',           tel: '(83) 90000-0002' },
    3: { email: 'contas.bomgosto@exemplo.com',      tel: '(83) 90000-0003' },
    4: { email: 'pagar.viarapida@exemplo.com',      tel: '(83) 90000-0004' },
    5: { email: 'financeiro.frigocentral@exemplo.com', tel: '(83) 90000-0005' },
    6: { email: 'maria.lima@exemplo.com',           tel: '(83) 90000-0006' },
    7: { email: 'cp.horizonte@exemplo.com',         tel: '(83) 90000-0007' },
    8: { email: 'adm.solnascente@exemplo.com',      tel: '(83) 90000-0008' },
  };

  // Cliente padrão de cada OS (usado se o módulo de OS não informar outro).
  const CLIENTE_DA_OS_PADRAO = { 1: 1, 2: 3, 3: 4, 4: 2, 5: 5, 6: 7, 7: 8, 8: 6, 9: 1, 10: 3, 11: 5, 12: 4 };

  // Lê a OS do módulo de OS, se já existir em memória (array ou objeto).
  function osDoModulo(osId) {
    const os = D.db.os;
    if (!os) return null;
    const lista = Array.isArray(os) ? os : (Array.isArray(os.lista) ? os.lista : Object.values(os));
    return lista.find((o) => o && Number(o.id) === Number(osId)) || null;
  }

  function clienteDaOS(osId) {
    const clientes = D.base.clientes;
    const os = osDoModulo(osId);
    if (os) {
      const porId = clientes.find((c) => c.id === Number(os.cliente_id));
      if (porId) return porId;
      const nome = os.cliente_nome || (os.cliente && os.cliente.nome);
      const porNome = nome && clientes.find((c) => txt(c.nome) === txt(nome));
      if (porNome) return porNome;
    }
    return clientes.find((c) => c.id === CLIENTE_DA_OS_PADRAO[osId]) || clientes[0];
  }

  function numeroDaOS(osId) {
    const os = osDoModulo(osId);
    return (os && (os.numero_os || os.numero)) || `OS-${String(osId).padStart(4, '0')}`;
  }

  // Acha a OS pelo número (para ligar um faturamento novo/editado a uma OS).
  function osIdPorNumero(numero) {
    if (!numero) return null;
    const os = D.db.os;
    if (os) {
      const lista = Array.isArray(os) ? os : Object.values(os);
      const achou = lista.find((o) => o && (txt(o.numero_os) === txt(numero) || txt(o.numero) === txt(numero)));
      if (achou) return achou.id;
    }
    const m = /^OS-0*(\d{1,2})$/i.exec(String(numero).trim());
    return m && Number(m[1]) >= 1 && Number(m[1]) <= 12 ? Number(m[1]) : null;
  }

  // ── Semente ────────────────────────────────────────────────────────────────
  // quando: { mes: 0..1 } (dentro do mês corrente) ou { dias: -n } (meses anteriores) ou null (NF pendente).
  // parcelas: lista de { prazo (dias após o faturamento), pago }.
  const SEMENTE = [
    // Mês corrente — ligados às OS 1–12
    { os: 1,  quando: { mes: 0.05 }, status: 'enviado',          serv: 4850,   peca: 7320.40, pedS: '4500018821', pedP: '4500018822', forma: 'Boleto',        cond: '15 dias',  parcelas: [{ prazo: 15, pago: true }], canal: 'E-mail' },
    { os: 2,  quando: { mes: 0.15 }, status: 'enviado',          serv: 2380,   peca: 0,                                             forma: 'Boleto',        cond: '28 dias',  parcelas: [{ prazo: 28 }],             canal: 'WhatsApp' },
    { os: 3,  quando: { mes: 0.22 }, status: 'cobranca_emitida', serv: 6900,   peca: 12450.75, pedS: '7700031540', pedP: '7700031541', forma: 'Boleto',       cond: '30/60/90', parcelas: [{ prazo: 30 }, { prazo: 60 }, { prazo: 90 }] },
    { os: 4,  quando: { mes: 0.30 }, status: 'enviado',          serv: 1250,   peca: 890.50,                                        forma: 'PIX',           cond: 'À vista',  parcelas: [{ prazo: 0, pago: true }],  canal: 'WhatsApp' },
    { os: 5,  quando: { mes: 0.40 }, status: 'nf_emitida',       serv: 3600,   peca: 5280,    pedS: '4100009934',                   forma: 'Transferência', cond: '30 dias',  parcelas: [{ prazo: 30 }] },
    { os: 6,  quando: { mes: 0.50 }, status: 'enviado',          serv: 8200,   peca: 15630.20, pedS: '3300045120', pedP: '3300045121', forma: 'Boleto',       cond: '30/60',    parcelas: [{ prazo: 30 }, { prazo: 60 }], canal: 'E-mail' },
    { os: 7,  quando: { mes: 0.60 }, status: 'cobranca_emitida', serv: 2950,   peca: 4120,                                          forma: 'Boleto',        cond: '21 dias',  parcelas: [{ prazo: 21 }] },
    { os: 8,  quando: { mes: 0.08 }, status: 'nf_emitida',       serv: 980,    peca: 0,                                             forma: 'PIX',           cond: '7 dias',   parcelas: [{ prazo: 7 }] },
    { os: 9,  quando: { mes: 0.85 }, status: 'nf_emitida',       serv: 5400,   peca: 9870,    pedS: '4500019107', pedP: '4500019108', forma: 'Boleto',        cond: '28 dias',  parcelas: [] },
    { os: 10, quando: null,          status: 'autorizado',       serv: 3150,   peca: 2240,                                          forma: 'Boleto',        cond: '28 dias',  parcelas: [] },
    { os: 11, quando: null,          status: 'autorizado',       serv: 7800,   peca: 0,       pedS: '4100010211',                   forma: 'Transferência', cond: '30 dias',  parcelas: [] },
    { os: 12, quando: null,          status: 'autorizado',       serv: 4300,   peca: 6710.90, pedS: '7700031988', pedP: '7700031989', forma: 'Boleto',        cond: '30/60',    parcelas: [] },
    // Mês corrente — sem OS no sistema (importados do Bling)
    { cli: 4, quando: { mes: 0.25 }, status: 'cancelado',        serv: 1900,   peca: 0,       pedS: '7700031602',                   forma: 'Boleto',        cond: '28 dias',  parcelas: [], obs: 'Cancelado a pedido do cliente: serviço refeito em garantia.' },
    { cli: 7, quando: { mes: 0.55 }, status: 'rejeitado',        serv: 0,      peca: 3480,                 pedP: '3300045177',     forma: 'Boleto',        cond: '30 dias',  parcelas: [], obs: 'NF-e rejeitada: pedido de compra divergente, aguardando novo pedido.' },
    // Meses anteriores — rendem vencidos, pagos e a vencer no Contas a Receber
    { cli: 1, quando: { dias: -55 }, status: 'enviado',          serv: 3700,   peca: 6240,    pedS: '4500017702', pedP: '4500017703', forma: 'Boleto',        cond: '15/30',    parcelas: [{ prazo: 15, pago: true }, { prazo: 30 }], canal: 'E-mail' },
    { cli: 4, quando: { dias: -40 }, status: 'enviado',          serv: 5150,   peca: 8930.60, pedS: '7700030877',                   forma: 'Boleto',        cond: '28 dias',  parcelas: [{ prazo: 28 }],             canal: 'E-mail' },
    { cli: 8, quando: { dias: -33 }, status: 'enviado',          serv: 1680,   peca: 2350,                                          forma: 'PIX',           cond: '15 dias',  parcelas: [{ prazo: 15, pago: true }], canal: 'WhatsApp' },
    { cli: 7, quando: { dias: -36 }, status: 'cobranca_emitida', serv: 9600,   peca: 21340,   pedS: '3300044310', pedP: '3300044311', forma: 'Boleto',        cond: '30/60/90', parcelas: [{ prazo: 30 }, { prazo: 60 }, { prazo: 90 }] },
  ];

  function semear() {
    const fats = [];
    const envios = {};
    let vencId = 0;
    let envioId = 0;

    // NFs numeradas em ordem de data (as mais antigas com números menores).
    const comData = SEMENTE.map((s, i) => ({ s, i, data: s.quando ? (s.quando.mes != null ? noMes(s.quando.mes) : D.dia(s.quando.dias)) : null }));
    const ordemNF = comData.filter((x) => x.data && x.s.status !== 'autorizado').sort((a, b) => a.data.localeCompare(b.data));
    const nfs = {}; const nfp = {};
    let proxNfs = 1471, proxNfp = 3304;
    ordemNF.forEach((x) => {
      if (x.s.serv > 0) nfs[x.i] = String(proxNfs++);
      if (x.s.peca > 0) nfp[x.i] = String(proxNfp++);
    });

    comData.forEach(({ s, i, data }) => {
      const id = i + 1;
      const cli = s.os ? clienteDaOS(s.os) : D.base.clientes.find((c) => c.id === s.cli);
      const contato = CONTATOS[cli.id] || {};
      const total = r2(s.serv + s.peca);
      const qtd = s.parcelas.length || 1;
      const valParc = r2(total / qtd);
      const hoje = hojeISO();

      const vencimentos = s.parcelas.map((p, k) => {
        const dv = somaDias(data, p.prazo);
        // a última parcela absorve os centavos da divisão
        const valor = k === s.parcelas.length - 1 ? r2(total - valParc * (s.parcelas.length - 1)) : valParc;
        return {
          id: ++vencId,
          faturamento_id: id,
          parcela: k + 1,
          data_vencimento: dv,
          valor,
          pago: !!p.pago,
          data_pagamento: p.pago ? (dv < hoje ? dv : hoje) : null,
        };
      });

      const osNumero = s.os ? numeroDaOS(s.os) : null;
      const temServ = s.serv > 0, temPeca = s.peca > 0;
      const categoria = temServ && temPeca ? 'Misto' : temPeca ? 'Venda de Peças' : 'Venda de Serviços';
      const enviou = s.status === 'enviado';

      const f = {
        id,
        os_id: s.os || null,
        os_numero: osNumero,
        cliente_nome: cli.nome,
        cliente_cnpj: cli.documento,
        cliente_email: enviou && s.canal === 'E-mail' ? contato.email : null,
        cliente_telefone: enviou && s.canal === 'WhatsApp' ? contato.tel : null,
        data_faturamento: data,
        status: s.status,
        nf_servico: nfs[i] || null,
        pedido_servico: s.pedS || null,
        valor_servico: s.serv,
        // Sem OS no sistema, a observação da nota vem pronta; com OS, a tela gera a partir da OS.
        obs_nfs: !s.os && temServ ? `PEDIDO DE SERVIÇO: ${s.pedS || '—'}\nSERVIÇOS REALIZADOS:\n1. Revisão do sistema hidráulico - ${s.serv.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}` : null,
        nf_peca: nfp[i] || null,
        pedido_peca: s.pedP || null,
        valor_peca: s.peca,
        obs_nf: !s.os && temPeca ? `PEDIDO DE COMPRA: ${s.pedP || '—'}` : null,
        valor_total: total,
        qtd_parcelas: qtd,
        valor_parcela: valParc,
        banco: 'Banco Exemplo',
        forma_pagamento: s.forma,
        condicao_pagamento: s.cond,
        categoria,
        obs_pagamento: enviou ? s.canal : null,
        observacoes: s.obs || (!s.os ? 'Importado do Bling (anterior ao sistema).' : null),
        criado_em: (data || hojeISO()) + 'T09:00:00.000Z',
        vencimentos,
      };
      fats.push(f);

      // Histórico de envios para os faturamentos já enviados.
      if (enviou) {
        const docs = [];
        const ref = (osNumero || 'OS').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
        if (f.nf_servico) docs.push(`OS${ref}-NFS${f.nf_servico}.pdf`);
        if (f.nf_peca) docs.push(`OS${ref}-NF${f.nf_peca}.pdf`);
        if (s.forma === 'Boleto') docs.push(`OS${ref}-BOLETO.pdf`);
        const diaEnvio = somaDias(data, 1) > hojeISO() ? data : somaDias(data, 1);
        envios[id] = [{
          id: ++envioId,
          faturamento_id: id,
          canal: s.canal,
          destinatarios: s.canal === 'E-mail' ? contato.email : contato.tel,
          assunto: s.canal === 'E-mail' ? [osNumero ? `OS ${osNumero}` : '', 'NOTAS FISCAIS E BOLETOS', cli.nome.toUpperCase()].filter(Boolean).join(' - ') : null,
          documentos: s.canal === 'E-mail' ? docs.join(', ') : null,
          enviado_em: diaEnvio,
          enviado_em_fmt: fmtDataHora(diaEnvio, 10, 15 + (id % 40)),
          enviado_por: 'Patrícia Gomes',
        }];
      }
    });

    D.db.faturamentos = fats;
    D.db.enviosFaturamento = envios;     // { [faturamento_id]: [envio] }
    if (!D.db.anexosFaturamento) D.db.anexosFaturamento = {}; // { [faturamento_id]: [anexo] } — começa vazio
  }

  // Garante os dados (também usado por outros módulos, ex.: dashboard).
  function fats() {
    if (!D.db.faturamentos) semear();
    return D.db.faturamentos;
  }
  D.garantirFaturamentos = fats;

  const acharFat = (id) => fats().find((f) => f.id === Number(id));
  const todosVencimentos = () => fats().flatMap((f) => (f.vencimentos || []).map((v) => ({ v, f })));

  // Recria a lista de vencimentos a partir do corpo enviado pela tela,
  // reaproveitando os ids pela posição (para o Contas a Receber não "pular").
  function aplicarVencimentos(f, lista) {
    const antigos = f.vencimentos || [];
    let prox = todosVencimentos().reduce((m, x) => Math.max(m, x.v.id), 0);
    f.vencimentos = (lista || []).filter((v) => v && v.data_vencimento).map((v, k) => ({
      id: antigos[k] ? antigos[k].id : ++prox,
      faturamento_id: f.id,
      parcela: k + 1,
      data_vencimento: String(v.data_vencimento).slice(0, 10),
      valor: r2(parseFloat(v.valor) || 0),
      pago: !!v.pago,
      data_pagamento: v.pago ? ((antigos[k] && antigos[k].data_pagamento) || hojeISO()) : null,
    }));
    f.qtd_parcelas = f.vencimentos.length || 1;
  }

  const CAMPOS = ['os_numero', 'cliente_nome', 'cliente_cnpj', 'data_faturamento', 'status', 'nf_servico', 'pedido_servico',
    'valor_servico', 'obs_nfs', 'nf_peca', 'pedido_peca', 'valor_peca', 'obs_nf', 'valor_total', 'qtd_parcelas',
    'valor_parcela', 'banco', 'forma_pagamento', 'condicao_pagamento', 'categoria', 'obs_pagamento', 'observacoes'];
  const NUMERICOS = ['valor_servico', 'valor_peca', 'valor_total', 'valor_parcela', 'qtd_parcelas'];

  function aplicarCampos(f, body) {
    CAMPOS.forEach((k) => {
      if (body[k] === undefined) return;
      f[k] = NUMERICOS.includes(k) ? (parseFloat(body[k]) || 0) : (body[k] === '' ? null : body[k]);
    });
    if (f.data_faturamento) f.data_faturamento = String(f.data_faturamento).slice(0, 10);
    if (body.os_numero !== undefined) f.os_id = osIdPorNumero(f.os_numero);
    if (Array.isArray(body.vencimentos)) aplicarVencimentos(f, body.vencimentos);
  }

  // ── Faturamentos ───────────────────────────────────────────────────────────
  // GET /faturamento?data_inicio&data_fim&status&cliente&os_numero&nf_servico&pedido_servico&nf_peca&pedido_peca
  // Devolve { faturamentos: [...] }, cada um com vencimentos[]. NF pendente (sem data) entra em qualquer período.
  D.route('GET', /^\/faturamento$/, ({ query: q }) => {
    const contem = ['os_numero', 'nf_servico', 'pedido_servico', 'nf_peca', 'pedido_peca'];
    const lista = fats().filter((f) => {
      const d = f.data_faturamento;
      if (d && q.data_inicio && d < q.data_inicio) return false;
      if (d && q.data_fim && d > q.data_fim) return false;
      if (q.status && f.status !== q.status) return false;
      if (q.cliente && !txt(f.cliente_nome).includes(txt(q.cliente)) && !txt(f.cliente_cnpj).includes(txt(q.cliente))) return false;
      for (const c of contem) if (q[c] && !txt(f[c]).includes(txt(q[c]))) return false;
      return true;
    });
    return { faturamentos: lista, total: lista.length };
  });

  // POST /faturamento — cria (o modal "Novo Faturamento").
  D.route('POST', /^\/faturamento$/, ({ body }) => {
    const lista = fats();
    const f = {
      id: D.nextId(lista), os_id: null, os_numero: null, cliente_nome: null, cliente_cnpj: null,
      cliente_email: null, cliente_telefone: null, data_faturamento: null, status: 'autorizado',
      nf_servico: null, pedido_servico: null, valor_servico: 0, obs_nfs: null, nf_peca: null, pedido_peca: null,
      valor_peca: 0, obs_nf: null, valor_total: 0, qtd_parcelas: 1, valor_parcela: 0, banco: null,
      forma_pagamento: null, condicao_pagamento: null, categoria: 'Venda de Serviços', obs_pagamento: null,
      observacoes: null, criado_em: D.diaHora(0, new Date().getHours(), new Date().getMinutes()), vencimentos: [],
    };
    aplicarCampos(f, body);
    if (!f.valor_total) f.valor_total = r2((f.valor_servico || 0) + (f.valor_peca || 0));
    lista.push(f);
    return f;
  });

  // Rotas de lote antes das de id (os padrões já não se cruzam, mas fica explícito).
  // PATCH /faturamento/lote/status { ids, status } → { atualizados }
  D.route('PATCH', /^\/faturamento\/lote\/status$/, ({ body }) => {
    const ids = (body.ids || []).map(Number);
    let n = 0;
    fats().forEach((f) => {
      if (!ids.includes(f.id)) return;
      f.status = body.status;
      if (body.status !== 'autorizado' && !f.data_faturamento && ['nf_emitida', 'cobranca_emitida', 'enviado'].includes(body.status)) f.data_faturamento = hojeISO();
      n++;
    });
    return { ok: true, atualizados: n };
  });

  // DELETE /faturamento/lote { ids } → { excluidos, os_excluidas }
  // Na vitrine a OS vinculada NÃO é apagada (é de outro módulo), por isso os_excluidas = 0.
  D.route('DELETE', /^\/faturamento\/lote$/, ({ body }) => {
    const ids = (body.ids || []).map(Number);
    const antes = fats().length;
    D.db.faturamentos = fats().filter((f) => !ids.includes(f.id));
    return { ok: true, excluidos: antes - D.db.faturamentos.length, os_excluidas: 0 };
  });

  // PATCH /faturamento/vencimento/:id/pagar — marca uma parcela como paga.
  D.route('PATCH', /^\/faturamento\/vencimento\/(\d+)\/pagar$/, ({ params }) => {
    const x = todosVencimentos().find((y) => y.v.id === Number(params[0]));
    if (x) { x.v.pago = true; x.v.data_pagamento = hojeISO(); }
    return { ok: true, vencimento: x ? x.v : null };
  });

  // POST /faturamento/gerar-os-retroativo — no servidor cria OS para faturamentos antigos; aqui não cria nada.
  D.route('POST', /^\/faturamento\/gerar-os-retroativo$/, () => ({ ok: true, criadas: 0, mensagem: 'Modo visitante: nenhuma OS foi criada.' }));

  // PATCH /faturamento/:id/status { status }
  D.route('PATCH', /^\/faturamento\/(\d+)\/status$/, ({ params, body }) => {
    const f = acharFat(params[0]);
    if (!f) throw new Error('Faturamento não encontrado');
    f.status = body.status;
    if (!f.data_faturamento && ['nf_emitida', 'cobranca_emitida', 'enviado'].includes(body.status)) f.data_faturamento = hojeISO();
    return f;
  });

  // PATCH /faturamento/:id — a tela manda o registro inteiro (com vencimentos).
  D.route('PATCH', /^\/faturamento\/(\d+)$/, ({ params, body }) => {
    const f = acharFat(params[0]);
    if (!f) throw new Error('Faturamento não encontrado');
    aplicarCampos(f, body);
    return f;
  });

  // DELETE /faturamento/:id
  D.route('DELETE', /^\/faturamento\/(\d+)$/, ({ params }) => {
    const id = Number(params[0]);
    D.db.faturamentos = fats().filter((f) => f.id !== id);
    return { ok: true, excluido: id };
  });

  // ── Anexos e envios do faturamento ─────────────────────────────────────────
  // Anexos começam vazios. Formato esperado pela tela, caso a sessão principal
  // trate o upload: { id, faturamento_id, tipo_doc, nome_original, parcela_idx }.
  const anexosDe = (fatId) => {
    fats();
    const m = D.db.anexosFaturamento || (D.db.anexosFaturamento = {});
    return m[Number(fatId)] || (m[Number(fatId)] = []);
  };

  D.route('GET', /^\/faturamento\/(\d+)\/anexos$/, ({ params }) => anexosDe(params[0]));

  D.route('DELETE', /^\/faturamento\/(\d+)\/anexos\/(\d+)$/, ({ params }) => {
    const lista = anexosDe(params[0]);
    const i = lista.findIndex((a) => a.id === Number(params[1]));
    if (i >= 0) lista.splice(i, 1);
    return { ok: true };
  });

  // GET /faturamento/:id/envios → [{ canal, destinatarios, assunto, documentos ("a.pdf, b.pdf"), enviado_em_fmt, enviado_por }]
  D.route('GET', /^\/faturamento\/(\d+)\/envios$/, ({ params }) => {
    fats();
    return (D.db.enviosFaturamento[Number(params[0])] || []).slice().reverse();
  });

  // POST /faturamento/:id/registrar-envio { canal, destinatarios, observacoes } → { ok, cliente_telefone_salvo }
  D.route('POST', /^\/faturamento\/(\d+)\/registrar-envio$/, ({ params, body }) => {
    const id = Number(params[0]);
    fats();
    const lista = D.db.enviosFaturamento[id] || (D.db.enviosFaturamento[id] = []);
    const agora = new Date();
    const todos = Object.values(D.db.enviosFaturamento).flat();
    lista.push({
      id: D.nextId(todos), faturamento_id: id, canal: body.canal || 'WhatsApp',
      destinatarios: body.destinatarios || null, assunto: null, documentos: null,
      enviado_em: hojeISO(), enviado_em_fmt: fmtDataHora(hojeISO(), agora.getHours(), agora.getMinutes()),
      enviado_por: 'Visitante', observacoes: body.observacoes || null,
    });
    const f = acharFat(id);
    const tel = body.canal === 'WhatsApp' ? (body.destinatarios || null) : null;
    if (f && tel) {
      // como no servidor: o telefone fica salvo em todos os faturamentos do mesmo cliente
      fats().forEach((x) => { if (f.cliente_cnpj ? x.cliente_cnpj === f.cliente_cnpj : x.id === id) x.cliente_telefone = tel; });
    }
    return { ok: true, cliente_telefone_salvo: tel };
  });

  // POST /bling/sincronizar-faturamento — nada novo para importar na vitrine.
  D.route('POST', /^\/bling\/sincronizar-faturamento$/, () => ({ ok: true, novos: 0, ja_existentes: fats().length, erros: 0 }));

  // ── Contas a receber ───────────────────────────────────────────────────────
  // GET /contas-receber?data_inicio&data_fim&status(pendente|vencido|pago)&cliente
  // Uma linha por vencimento (parcela). Cancelados e rejeitados ficam de fora.
  D.route('GET', /^\/contas-receber$/, ({ query: q }) => {
    const hoje = hojeISO();
    const linhas = todosVencimentos()
      .filter(({ f }) => !['cancelado', 'rejeitado'].includes(f.status))
      .map(({ v, f }) => ({
        id: v.id,
        faturamento_id: f.id,
        parcela: v.parcela,
        qtd_parcelas: (f.vencimentos || []).length,
        data_vencimento: v.data_vencimento,
        valor: v.valor,
        pago: v.pago,
        data_pagamento: v.data_pagamento,
        situacao: v.pago ? 'pago' : (v.data_vencimento < hoje ? 'vencido' : 'pendente'),
        os_id: f.os_id,
        os_numero: f.os_numero,
        cliente_nome: f.cliente_nome,
        cliente_cnpj: f.cliente_cnpj,
        nf_servico: f.nf_servico,
        nf_peca: f.nf_peca,
        forma_pagamento: f.forma_pagamento,
        banco: f.banco,
        status_faturamento: f.status,
      }))
      .filter((l) => {
        if (q.data_inicio && l.data_vencimento < q.data_inicio) return false;
        if (q.data_fim && l.data_vencimento > q.data_fim) return false;
        if (q.status && l.situacao !== q.status) return false;
        if (q.cliente && !txt(l.cliente_nome).includes(txt(q.cliente))) return false;
        return true;
      })
      .sort((a, b) => a.data_vencimento.localeCompare(b.data_vencimento));

    const soma = (sit) => r2(linhas.filter((l) => l.situacao === sit).reduce((a, l) => a + l.valor, 0));
    const totais = {
      total_vencido: soma('vencido'),
      total_pendente: soma('pendente'),
      total_recebido: soma('pago'),
    };
    totais.total_a_receber = r2(totais.total_vencido + totais.total_pendente);
    return { vencimentos: linhas, totais };
  });

  // PATCH /contas-receber/:id/pagar e /reverter (id = id do vencimento)
  D.route('PATCH', /^\/contas-receber\/(\d+)\/pagar$/, ({ params }) => {
    const x = todosVencimentos().find((y) => y.v.id === Number(params[0]));
    if (x) { x.v.pago = true; x.v.data_pagamento = hojeISO(); }
    return { ok: true };
  });
  D.route('PATCH', /^\/contas-receber\/(\d+)\/reverter$/, ({ params }) => {
    const x = todosVencimentos().find((y) => y.v.id === Number(params[0]));
    if (x) { x.v.pago = false; x.v.data_pagamento = null; }
    return { ok: true };
  });

  // ── Configurações ──────────────────────────────────────────────────────────
  // Formato: { empresa: { chave: { valor } }, banco: {...}, email_comercial: {...}, email_financeiro: {...} }
  // Tudo fictício; senhas de app vazias.
  function configs() {
    if (D.db.configuracoes) return D.db.configuracoes;
    const emp = D.base.empresa || {};
    const grupo = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { valor: v }]));
    D.db.configuracoes = {
      empresa: grupo({
        empresa_nome: emp.nome || 'Hidrauldiesel Truck Service',
        empresa_cnpj: emp.cnpj || '00.000.000/0001-00',
        empresa_endereco: 'Rua Exemplo, 100, Distrito Industrial',
        empresa_cidade: 'João Pessoa — PB',
        empresa_site: 'www.exemplo.com',
        empresa_whatsapp_comercial: '(83) 90000-0000',
        empresa_email_comercial: 'comercial@exemplo.com',
        setor_comercial_equipe: 'Equipe Comercial',
        setor_comercial_telefones: '(83) 90000-0010 / (83) 90000-0011',
        empresa_whatsapp_financeiro: '(83) 90000-0020',
        empresa_email_financeiro: 'financeiro@exemplo.com',
        setor_financeiro_equipe: 'Equipe Financeira',
        setor_financeiro_telefones: '(83) 90000-0021',
      }),
      banco: grupo({
        banco_titular: emp.nome || 'Hidrauldiesel Truck Service',
        banco_nome: 'Banco Exemplo',
        banco_agencia: '0000',
        banco_conta: '00000-0',
        banco_pix: '00.000.000/0001-00',
      }),
      email_comercial: grupo({
        email_comercial_remetente: 'Hidrauldiesel Comercial',
        email_comercial_user: 'comercial@exemplo.com',
        email_comercial_pass: '',
        email_comercial_host: 'smtp.exemplo.com',
        email_comercial_port: '587',
        email_comercial_secure: 'false',
      }),
      email_financeiro: grupo({
        email_financeiro_remetente: 'Hidrauldiesel Financeiro',
        email_financeiro_user: 'financeiro@exemplo.com',
        email_financeiro_pass: '',
        email_financeiro_host: 'smtp.exemplo.com',
        email_financeiro_port: '587',
        email_financeiro_secure: 'false',
      }),
    };
    return D.db.configuracoes;
  }

  D.route('GET', /^\/configuracoes$/, () => configs());

  // PUT /configuracoes — a tela manda chaves soltas; cada uma vai para o seu grupo.
  D.route('PUT', /^\/configuracoes$/, ({ body }) => {
    const cfg = configs();
    Object.entries(body || {}).forEach(([k, v]) => {
      const g = k.startsWith('banco_') ? 'banco'
        : k.startsWith('email_comercial_') ? 'email_comercial'
        : k.startsWith('email_financeiro_') ? 'email_financeiro'
        : 'empresa';
      (cfg[g] || (cfg[g] = {}))[k] = { valor: v == null ? '' : String(v) };
    });
    return { ok: true, mensagem: 'Modo visitante: nada foi salvo' };
  });

  // POST /configuracoes/testar-email — sem servidor de e-mail na vitrine: devolve erro explicativo
  // (a tela mostra a mensagem no lugar de "SMTP autenticado", que seria falso).
  D.route('POST', /^\/configuracoes\/testar-email$/, () => {
    throw new Error('Modo visitante: o envio de e-mail fica desligado nesta demonstração.');
  });

  // POST /email/enviar-cobranca (versão JSON) — nada é enviado.
  D.route('POST', /^\/email\/enviar-cobranca$/, () => ({ ok: true, sucesso: true, mensagem: 'Modo visitante: nenhum e-mail foi enviado.' }));
})();
// 30-pessoal.js — Modo visitante: funcionários, modal do funcionário, folha,
// vale-transporte, vale-alimentação, ponto e comissionamento de vendedores.
// Tudo fictício. Roda depois do 00-core.js (usa window.HD_DEMO).
// Não registra /mecanicos, /os nem /bling/* (são de outro módulo).
(function () {
  const D = window.HD_DEMO;
  const db = D.db;

  // ── Helpers de data (horário local, para não pular dia por causa do UTC) ──
  const pad = (n) => String(n).padStart(2, '0');
  const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const HOJE = iso(new Date());
  const addDias = (s, n) => { const d = new Date(s + 'T12:00:00'); d.setDate(d.getDate() + n); return iso(d); };
  const br = (s) => { if (!s) return null; const [a, m, d] = String(s).slice(0, 10).split('-'); return `${d}/${m}/${a}`; };
  const diaSemana = (s) => new Date(s + 'T12:00:00').getDay();
  const ehUtil = (s) => { const w = diaSemana(s); return w !== 0 && w !== 6; };
  const diasNoMes = (ano, mes) => new Date(ano, mes, 0).getDate();
  const dataMes = (ano, mes, dia) => `${ano}-${pad(mes)}-${pad(dia)}`;
  const mesAnterior = (ano, mes) => (mes === 1 ? { ano: ano - 1, mes: 12 } : { ano, mes: mes - 1 });
  const num = (v) => Number(v) || 0;
  const r2 = (v) => Math.round(num(v) * 100) / 100;
  const naoEncontrado = (msg) => { throw new Error(msg); };

  // n-ésimo dia útil do mês (1 = primeiro), ou null se não existir
  function diaUtil(ano, mes, n) {
    let c = 0;
    for (let d = 1; d <= diasNoMes(ano, mes); d++) {
      const s = dataMes(ano, mes, d);
      if (ehUtil(s) && ++c === n) return s;
    }
    return null;
  }

  // Últimos n meses terminando no mês atual: [{ano, mes}] em ordem crescente
  function ultimosMeses(n) {
    const h = new Date();
    const out = [];
    for (let i = n - 1; i >= 0; i--) {
      const d = new Date(h.getFullYear(), h.getMonth() - i, 1);
      out.push({ ano: d.getFullYear(), mes: d.getMonth() + 1 });
    }
    return out;
  }

  // ── Funcionários (ids e nomes vêm de D.base.funcionarios) ────────────────
  // salario_oficial só existe para CLT; informal recebe tudo no adicional.
  // percentual_inss é o valor fixo de INSS em R$ (é assim que o modal usa).
  // mecanico_id liga ao cadastro de mecânicos (comissionamento usa).
  const extras = {
    1: { tipo: 'clt',      cargo_tipo: 'mecanico',   cargo: 'Mecânico Diesel',        salario_oficial: 2200, salario_adicional: 1300, percentual_inss: 176, percentual_comissao: 5, vale_transporte: 45, vale_alimentacao: 60, data_admissao: '2021-03-15', mecanico_id: 1 },
    2: { tipo: 'clt',      cargo_tipo: 'mecanico',   cargo: 'Mecânico',               salario_oficial: 2000, salario_adicional: 1000, percentual_inss: 160, percentual_comissao: 5, vale_transporte: 45, vale_alimentacao: 60, data_admissao: '2022-08-01', mecanico_id: 2 },
    3: { tipo: 'informal', cargo_tipo: 'mecanico',   cargo: 'Mecânico Hidráulico',    salario_oficial: 0,    salario_adicional: 2800, percentual_inss: 0,   percentual_comissao: 4, vale_transporte: 40, vale_alimentacao: 60, data_admissao: '2023-05-10', mecanico_id: 3 },
    4: { tipo: 'informal', cargo_tipo: 'mecanico',   cargo: 'Auxiliar de mecânico',   salario_oficial: 0,    salario_adicional: 1700, percentual_inss: 0,   percentual_comissao: 2, vale_transporte: 40, vale_alimentacao: 50, data_admissao: '2025-06-02', mecanico_id: 4 },
    5: { tipo: 'clt',      cargo_tipo: 'outro',      cargo: 'Auxiliar administrativo', salario_oficial: 1700, salario_adicional: 300,  percentual_inss: 136, percentual_comissao: 0, vale_transporte: 40, vale_alimentacao: 50, data_admissao: '2024-02-05' },
    6: { tipo: 'clt',      cargo_tipo: 'vendedor',   cargo: 'Vendedor',               salario_oficial: 1800, salario_adicional: 700,  percentual_inss: 144, percentual_comissao: 3, vale_transporte: 45, vale_alimentacao: 50, data_admissao: '2023-11-20' },
    7: { tipo: 'clt',      cargo_tipo: 'financeiro', cargo: 'Financeiro',             salario_oficial: 2600, salario_adicional: 900,  percentual_inss: 208, percentual_comissao: 0, vale_transporte: 0,  vale_alimentacao: 60, data_admissao: '2020-09-01' },
  };
  db.funcionarios = D.base.funcionarios.map((f) => Object.assign(
    { status: 'ativo', comentario_importante: null, mecanico_id: null, excluido: false },
    { id: f.id, nome: f.nome, cargo: f.cargo },
    extras[f.id] || { tipo: 'informal', cargo_tipo: 'outro', salario_oficial: 0, salario_adicional: 1600, percentual_inss: 0, percentual_comissao: 0, vale_transporte: 0, vale_alimentacao: 0, data_admissao: '2024-01-10' }
  ));

  const getFunc = (id) => db.funcionarios.find((f) => String(f.id) === String(id));
  const funcsAtivos = () => db.funcionarios.filter((f) => !f.excluido && f.status !== 'inativo');
  const porNome = (a, b) => String(a.nome || a.funcionario_nome).localeCompare(String(b.nome || b.funcionario_nome), 'pt-BR');

  // ── Ponto: só guardamos o que não é "presente" (a tela assume presente) ───
  // chave `${funcionario_id}_${yyyy-mm-dd}` → { status, justificativa }
  db.ponto = {};
  function marcarPonto(fid, data, status, justificativa) {
    if (!data || data > HOJE || !ehUtil(data)) return;
    db.ponto[`${fid}_${data}`] = { status, justificativa: justificativa || null };
  }
  (function seedPonto() {
    const [m0, m1, m2, m3] = ultimosMeses(4).reverse(); // m0 = mês atual
    // mês atual
    marcarPonto(2, diaUtil(m0.ano, m0.mes, 8), 'falta');
    marcarPonto(4, diaUtil(m0.ano, m0.mes, 4), 'meia_falta');
    marcarPonto(3, diaUtil(m0.ano, m0.mes, 12), 'falta_justificada', 'Atestado médico');
    marcarPonto(5, diaUtil(m0.ano, m0.mes, 17), 'falta_justificada', 'Consulta com declaração');
    // mês anterior
    marcarPonto(4, diaUtil(m1.ano, m1.mes, 6), 'falta');
    marcarPonto(2, diaUtil(m1.ano, m1.mes, 10), 'meia_falta');
    marcarPonto(3, diaUtil(m1.ano, m1.mes, 14), 'falta');
    // dois meses atrás
    marcarPonto(1, diaUtil(m2.ano, m2.mes, 3), 'meia_falta');
    marcarPonto(4, diaUtil(m2.ano, m2.mes, 9), 'falta');
    marcarPonto(4, diaUtil(m2.ano, m2.mes, 10), 'falta');
    // três meses atrás
    marcarPonto(5, diaUtil(m3.ano, m3.mes, 7), 'falta');
  })();

  const statusPonto = (fid, data) => (db.ponto[`${fid}_${data}`] || {}).status || 'presente';

  // Mesma regra da tela de ponto (DSR): falta isolada = 2 dias, corrida = 1,
  // meia falta = 1, justificada = 0.
  function diasDesconto(fid, ano, mes) {
    const n = diasNoMes(ano, mes);
    const faltas = [];
    for (let d = 1; d <= n; d++) { const s = dataMes(ano, mes, d); if (statusPonto(fid, s) === 'falta') faltas.push(s); }
    const adj = (a, b) => { const diff = Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 86400000); return diff === 1 || (diff === 3 && diaSemana(a) === 5); };
    let total = 0;
    for (let d = 1; d <= n; d++) {
      const s = dataMes(ano, mes, d);
      const st = statusPonto(fid, s);
      if (st === 'meia_falta') total += 1;
      else if (st === 'falta') {
        const i = faltas.indexOf(s);
        const corrida = (i > 0 && adj(faltas[i - 1], s)) || (i < faltas.length - 1 && adj(s, faltas[i + 1]));
        total += corrida ? 1 : 2;
      }
    }
    return total;
  }
  function faltasDoMes(fid, ano, mes) {
    const out = [];
    for (let d = 1; d <= diasNoMes(ano, mes); d++) {
      const s = dataMes(ano, mes, d);
      const st = statusPonto(fid, s);
      if (st === 'falta' || st === 'meia_falta') out.push({ data: br(s), status: st });
    }
    return out;
  }

  // ── Datas de folha (dias 05 e 20 dos últimos 6 meses, até hoje) ───────────
  const datasFolha = [];
  ultimosMeses(6).forEach(({ ano, mes }) => {
    [5, 20].forEach((d) => { const s = dataMes(ano, mes, d); if (s <= HOJE) datasFolha.push(s); });
  });
  // Próximas quinzenas depois de hoje (para adiantamentos pendentes)
  const proximas = [];
  (function () {
    const h = new Date();
    for (let i = 0; proximas.length < 2 && i < 3; i++) {
      const d = new Date(h.getFullYear(), h.getMonth() + i, 1);
      [5, 20].forEach((dd) => { const s = dataMes(d.getFullYear(), d.getMonth() + 1, dd); if (s > HOJE && proximas.length < 2) proximas.push(s); });
    }
  })();
  const nF = datasFolha.length;
  const folhaAt = (k) => datasFolha[Math.max(0, nF - k)]; // k=1 → mais recente

  // ── Adiantamentos ─────────────────────────────────────────────────────────
  // desconto_em vem no formato dd/mm/aaaa (é o que o modal grava e mostra).
  db.adiantamentos = [];
  function addAdiant(funcionario_id, data, valor, desconto_em_iso, observacoes) {
    db.adiantamentos.push({
      id: D.nextId(db.adiantamentos), funcionario_id, data, valor: r2(valor),
      desconto_em: br(desconto_em_iso), descontado: false, observacoes: observacoes || null,
    });
  }
  (function seedAdiant() {
    // Empréstimo do Fábio em 3 parcelas (2 já descontadas, 1 pendente)
    const dataEmp = addDias(folhaAt(2), -4);
    addAdiant(3, dataEmp, 200, folhaAt(2), 'Empréstimo — Parcela 1/3');
    addAdiant(3, dataEmp, 200, folhaAt(1), 'Empréstimo — Parcela 2/3');
    addAdiant(3, dataEmp, 200, proximas[0], 'Empréstimo — Parcela 3/3');
    getFunc(3).comentario_importante = `Empréstimo de R$ 600 em 3x — última parcela em ${br(proximas[0])}`;
    addAdiant(1, addDias(folhaAt(1), -6), 300, folhaAt(1), 'Vale em dinheiro');
    addAdiant(2, addDias(folhaAt(5), -3), 250, folhaAt(5), null);
    addAdiant(4, addDias(HOJE, -2), 150, proximas[0], 'Adiantamento');
    addAdiant(6, addDias(folhaAt(3), -5), 400, folhaAt(3), 'Antecipação de comissão');
  })();

  // ── Folha de pagamento ────────────────────────────────────────────────────
  // db.folhas = [{ data_pagamento, tipo: 'mensal' (dia 05) | 'quinzena' (dia 20), lancamentos }]
  // Dia 20 = metade do bruto; dia 05 = metade − INSS − faltas do mês anterior.
  db.folhas = [];
  let _lancSeq = 1;
  const DESC = ['desconto_inss', 'desconto_faltas', 'desconto_adiantamento', 'outros_descontos'];
  const PROV = ['salario_oficial', 'salario_adicional', 'outros_acrescimos'];
  const somaDesc = (l) => r2(DESC.reduce((a, k) => a + num(l[k]), 0));
  const calcPago = (l) => r2(PROV.reduce((a, k) => a + num(l[k]), 0) - somaDesc(l));

  function novoLanc(func, dp, tipo) {
    const of = num(func.salario_oficial), ad = num(func.salario_adicional);
    const dpBr = br(dp);
    const adts = db.adiantamentos.filter((a) => String(a.funcionario_id) === String(func.id) && a.desconto_em === dpBr);
    adts.forEach((a) => { a.descontado = true; });
    let desconto_inss = 0, desconto_faltas = 0, dias_falta = [];
    if (tipo === 'mensal') {
      const [ano, mes] = dp.split('-').map(Number);
      const ref = mesAnterior(ano, mes);
      desconto_inss = r2(func.percentual_inss);
      dias_falta = faltasDoMes(func.id, ref.ano, ref.mes);
      desconto_faltas = r2(((of + ad) / 30) * diasDesconto(func.id, ref.ano, ref.mes));
    }
    const l = {
      id: _lancSeq++, funcionario_id: func.id, funcionario_nome: func.nome, tipo, tipo_contrato: func.tipo,
      salario_oficial: r2(of / 2), salario_adicional: r2(ad / 2), outros_acrescimos: 0,
      desconto_inss, desconto_faltas,
      desconto_adiantamento: r2(adts.reduce((a, x) => a + num(x.valor), 0)),
      outros_descontos: 0, dias_falta,
      adiantamentos_detalhes: adts.map((a) => ({ data: br(a.data), valor: a.valor, observacoes: a.observacoes })),
      observacoes: null,
    };
    l.valor_pago = calcPago(l);
    return l;
  }

  function desmarcarAdiant(dp, fid) {
    const dpBr = br(dp);
    db.adiantamentos.forEach((a) => {
      if (a.desconto_em === dpBr && (fid == null || String(a.funcionario_id) === String(fid))) a.descontado = false;
    });
  }

  function gerarFolha(dp, tipo) {
    const existente = db.folhas.find((f) => f.data_pagamento === dp);
    if (existente) { desmarcarAdiant(dp); db.folhas = db.folhas.filter((f) => f !== existente); }
    const folha = { data_pagamento: dp, tipo, lancamentos: funcsAtivos().sort(porNome).map((f) => novoLanc(f, dp, tipo)) };
    db.folhas.push(folha);
    db.folhas.sort((a, b) => b.data_pagamento.localeCompare(a.data_pagamento));
    return folha;
  }

  function detalheFolha(folha) {
    const funcionarios = folha.lancamentos.slice().sort(porNome).map((l) => Object.assign({}, l, {
      comentario_importante: (getFunc(l.funcionario_id) || {}).comentario_importante || null,
    }));
    const total_pago = r2(funcionarios.reduce((a, l) => a + num(l.valor_pago), 0));
    const total_descontos = r2(funcionarios.reduce((a, l) => a + somaDesc(l), 0));
    return { data_pagamento: folha.data_pagamento, tipo: folha.tipo, funcionarios, totais: { total_pago, total_descontos, total_bruto: r2(total_pago + total_descontos) } };
  }

  const achaFolha = (dp) => db.folhas.find((f) => f.data_pagamento === String(dp).slice(0, 10)) || naoEncontrado('Folha não encontrada');
  const achaLanc = (id) => {
    for (const f of db.folhas) { const l = f.lancamentos.find((x) => String(x.id) === String(id)); if (l) return { folha: f, lanc: l }; }
    return naoEncontrado('Lançamento não encontrado');
  };

  // Folhas já pagas (seed), em ordem cronológica para os adiantamentos baterem
  datasFolha.forEach((dp) => gerarFolha(dp, dp.endsWith('-05') ? 'mensal' : 'quinzena'));
  // Um toque de realismo: hora extra do Carlos na folha mais recente do dia 05
  (function () {
    const f05 = db.folhas.find((f) => f.tipo === 'mensal');
    const l = f05 && f05.lancamentos.find((x) => x.funcionario_id === 1);
    if (l) { l.outros_acrescimos = 150; l.observacoes = 'Hora extra — serviço no sábado'; l.valor_pago = calcPago(l); }
  })();

  // ── Vale-transporte e vale-alimentação (semanais, pagos na segunda) ───────
  // Desconto: VT/VA ÷ 5 por falta (integral) na semana anterior.
  db.valesVT = [];
  db.valesVA = [];
  function linhasVale(campo, dp) {
    const semana = [];
    for (let i = 7; i >= 1; i--) { const s = addDias(dp, -i); if (ehUtil(s)) semana.push(s); }
    return funcsAtivos().filter((f) => num(f[campo]) > 0).sort(porNome).map((f) => {
      const vale = num(f[campo]);
      const dias = semana.filter((s) => statusPonto(f.id, s) === 'falta').length;
      const desconto = r2((vale / 5) * dias);
      return { funcionario_id: f.id, funcionario_nome: f.nome, vale_original: vale, dias_desconto: dias, desconto, valor_pago: r2(vale - desconto) };
    });
  }
  function gerarVale(lista, campo, dp) {
    const idx = lista.findIndex((v) => v.data_pagamento === dp);
    if (idx !== -1) lista.splice(idx, 1);
    const v = { data_pagamento: dp, funcionarios: linhasVale(campo, dp) };
    lista.push(v);
    lista.sort((a, b) => b.data_pagamento.localeCompare(a.data_pagamento));
    return v;
  }
  const detalheVale = (v) => ({ data_pagamento: v.data_pagamento, funcionarios: v.funcionarios, total_pago: r2(v.funcionarios.reduce((a, f) => a + num(f.valor_pago), 0)) });
  const resumoVale = (v) => ({ data_pagamento: v.data_pagamento, qtd_funcionarios: v.funcionarios.length, total_pago: detalheVale(v).total_pago });
  (function seedVales() {
    let seg = HOJE;
    while (diaSemana(seg) !== 1) seg = addDias(seg, -1);
    for (let i = 25; i >= 0; i--) { // ~6 meses de vales semanais
      const dp = addDias(seg, -7 * i);
      gerarVale(db.valesVT, 'vale_transporte', dp);
      gerarVale(db.valesVA, 'vale_alimentacao', dp);
    }
  })();
  const achaVale = (lista, dp, nome) => lista.find((v) => v.data_pagamento === String(dp).slice(0, 10)) || naoEncontrado(`${nome} não encontrado para esta data`);

  // ── Férias, 13º e rescisões ───────────────────────────────────────────────
  db.ferias = [];
  db.decimos = [];
  db.rescisoes = [];
  (function seedFeriasDecimo() {
    const salario = (id) => num(getFunc(id).salario_oficial) + num(getFunc(id).salario_adicional);
    const ini1 = addDias(HOJE, -170);
    db.ferias.push({ id: 1, funcionario_id: 1, data_pagamento: addDias(ini1, -2), valor: r2(salario(1) * 4 / 3), data_inicio: ini1, data_fim: addDias(ini1, 29), observacoes: 'Férias 30 dias + 1/3' });
    const ini2 = addDias(HOJE, -95);
    db.ferias.push({ id: 2, funcionario_id: 7, data_pagamento: addDias(ini2, -2), valor: r2(salario(7) * 4 / 3 / 2), data_inicio: ini2, data_fim: addDias(ini2, 14), observacoes: '15 dias (1º período)' });
    db.ferias.push({ id: 3, funcionario_id: 2, data_pagamento: addDias(HOJE, -300), valor: r2(salario(2) * 4 / 3), data_inicio: null, data_fim: null, observacoes: 'Férias vendidas (abono)' });

    // 13º: 1ª parcela no fim de novembro, 2ª em 18/12 do último ciclo fechado
    const h = new Date();
    const Y = h.getMonth() === 11 ? h.getFullYear() : h.getFullYear() - 1;
    let id = 1;
    [1, 2, 5, 6, 7].forEach((fid) => {
      const metade = r2(salario(fid) / 2);
      [[`${Y}-11-28`, '1ª parcela'], [`${Y}-12-18`, '2ª parcela']].forEach(([dt, obs]) => {
        if (dt <= HOJE) db.decimos.push({ id: id++, funcionario_id: fid, ano: Y, data_pagamento: dt, valor: metade, observacoes: obs });
      });
    });
    if (`${Y}-12-18` <= HOJE) db.decimos.push({ id: id++, funcionario_id: 3, ano: Y, data_pagamento: `${Y}-12-18`, valor: r2(salario(3) / 2), observacoes: 'Pagamento combinado (metade)' });
  })();

  // ── Vendedor: empresas vinculadas e comissão ──────────────────────────────
  const nomeCliente = (id) => ((D.base.clientes || []).find((c) => String(c.id) === String(id)) || {}).nome || `Cliente ${id}`;
  db.empresasVendedor = [1, 4, 7].map((cid, i) => ({ id: i + 1, funcionario_id: 6, cliente_id: cid, cliente_nome: nomeCliente(cid) }));
  // OS de reserva, caso o módulo de OS não tenha OS finalizadas desses clientes.
  const OS_RESERVA = [
    { numero: 'OS-0002', cliente_id: 1, valor_total: 4850.0 },
    { numero: 'OS-0005', cliente_id: 4, valor_total: 7320.0 },
    { numero: 'OS-0009', cliente_id: 7, valor_total: 3180.5 },
    { numero: 'OS-0011', cliente_id: 1, valor_total: 2640.0 },
  ];
  function osDosClientes(clienteIds) {
    const ids = clienteIds.map(String);
    const lista = Array.isArray(db.os) ? db.os : [];
    const daOS = lista
      .filter((o) => ids.includes(String(o.cliente_id)) && /finaliz|fatur|conclu|entreg|pag/i.test(String(o.status || '')))
      .map((o) => ({ numero: o.numero || `OS-${pad(o.id).padStart(4, '0')}`, cliente_id: o.cliente_id, cliente_nome: o.cliente_nome || nomeCliente(o.cliente_id), valor_total: num(o.valor_total != null ? o.valor_total : (o.total != null ? o.total : o.valor)) }))
      .filter((o) => o.valor_total > 0);
    if (daOS.length) return daOS;
    return OS_RESERVA.filter((o) => ids.includes(String(o.cliente_id))).map((o) => Object.assign({ cliente_nome: nomeCliente(o.cliente_id) }, o));
  }

  // ── Resumo de pagamentos de um funcionário (aba Histórico do modal) ───────
  function resumoPagamentos(fid, de, ate) {
    const dentro = (d) => (!de || d >= de) && (!ate || d <= ate);
    const L = [];
    db.folhas.forEach((f) => f.lancamentos.forEach((l) => {
      if (String(l.funcionario_id) === String(fid)) L.push({ data: f.data_pagamento, categoria: 'Folha de Pagamento', subtipo: f.tipo === 'mensal' ? 'dia 05' : 'dia 20', valor: l.valor_pago, observacoes: l.observacoes });
    }));
    db.valesVT.forEach((v) => v.funcionarios.forEach((x) => { if (String(x.funcionario_id) === String(fid)) L.push({ data: v.data_pagamento, categoria: 'Vale Transporte', subtipo: null, valor: x.valor_pago, observacoes: x.dias_desconto ? `${x.dias_desconto} falta(s) descontada(s)` : null }); }));
    db.valesVA.forEach((v) => v.funcionarios.forEach((x) => { if (String(x.funcionario_id) === String(fid)) L.push({ data: v.data_pagamento, categoria: 'Vale Alimentação', subtipo: null, valor: x.valor_pago, observacoes: null }); }));
    db.adiantamentos.forEach((a) => { if (String(a.funcionario_id) === String(fid)) L.push({ data: a.data, categoria: 'Adiantamento', subtipo: a.descontado ? 'descontado' : 'pendente', valor: a.valor, observacoes: a.observacoes }); });
    db.decimos.forEach((d) => { if (String(d.funcionario_id) === String(fid)) L.push({ data: d.data_pagamento, categoria: '13º Salário', subtipo: String(d.ano), valor: d.valor, observacoes: d.observacoes }); });
    db.ferias.forEach((f) => { if (String(f.funcionario_id) === String(fid)) L.push({ data: f.data_pagamento, categoria: 'Férias', subtipo: null, valor: f.valor, observacoes: f.observacoes }); });
    db.rescisoes.forEach((r) => { if (String(r.funcionario_id) === String(fid)) L.push({ data: r.data_pagamento, categoria: 'Rescisão', subtipo: r.pagamento_parcial ? 'parcial' : 'completa', valor: r.valor_pago, observacoes: r.observacoes }); });
    const lancamentos = L.filter((l) => l.data && dentro(String(l.data).slice(0, 10)) && num(l.valor) > 0)
      .sort((a, b) => String(b.data).localeCompare(String(a.data)));
    const totais = {};
    lancamentos.forEach((l) => { totais[l.categoria] = r2((totais[l.categoria] || 0) + num(l.valor)); });
    return { lancamentos, totais, total_geral: r2(lancamentos.reduce((a, l) => a + num(l.valor), 0)) };
  }

  // Normaliza o corpo de criar/atualizar funcionário
  const CAMPOS_NUM = ['salario_oficial', 'salario_adicional', 'vale_transporte', 'vale_alimentacao', 'percentual_inss', 'percentual_comissao'];
  function limparFunc(body) {
    const out = {};
    Object.keys(body || {}).forEach((k) => { if (k !== 'id') out[k] = CAMPOS_NUM.includes(k) ? num(body[k]) : body[k]; });
    return out;
  }

  // ════════════════════════════════════════════════════════════════════════
  // ROTAS — fixas antes das genéricas (a primeira que casa vence)
  // ════════════════════════════════════════════════════════════════════════

  // ── Funcionários: rotas fixas ─────────────────────────────────────────────
  D.route('POST', /^\/funcionarios\/adiantamento$/, ({ body }) => {
    const f = getFunc(body.funcionario_id) || naoEncontrado('Funcionário não encontrado');
    const a = { id: D.nextId(db.adiantamentos), funcionario_id: f.id, data: String(body.data || HOJE).slice(0, 10), valor: r2(body.valor), desconto_em: body.desconto_em || null, descontado: false, observacoes: body.observacoes || null };
    db.adiantamentos.push(a);
    return a;
  });
  D.route('PATCH', /^\/funcionarios\/adiantamento\/(\d+)$/, ({ params, body }) => {
    const a = db.adiantamentos.find((x) => String(x.id) === params[0]) || naoEncontrado('Adiantamento não encontrado');
    if (body.data) a.data = String(body.data).slice(0, 10);
    if (body.valor != null) a.valor = r2(body.valor);
    if (body.desconto_em !== undefined) a.desconto_em = body.desconto_em || null;
    if (body.observacoes !== undefined) a.observacoes = body.observacoes || null;
    return a;
  });
  D.route('DELETE', /^\/funcionarios\/adiantamento\/(\d+)$/, ({ params }) => {
    db.adiantamentos = db.adiantamentos.filter((x) => String(x.id) !== params[0]);
    return { ok: true };
  });
  D.route('POST', /^\/funcionarios\/ferias$/, ({ body }) => {
    const f = getFunc(body.funcionario_id) || naoEncontrado('Funcionário não encontrado');
    const r = { id: D.nextId(db.ferias), funcionario_id: f.id, data_pagamento: String(body.data_pagamento).slice(0, 10), valor: r2(body.valor), data_inicio: body.data_inicio || null, data_fim: body.data_fim || null, observacoes: body.observacoes || null };
    db.ferias.push(r);
    return r;
  });
  D.route('POST', /^\/funcionarios\/decimo$/, ({ body }) => {
    const f = getFunc(body.funcionario_id) || naoEncontrado('Funcionário não encontrado');
    const r = { id: D.nextId(db.decimos), funcionario_id: f.id, ano: Number(body.ano) || new Date().getFullYear(), data_pagamento: String(body.data_pagamento).slice(0, 10), valor: r2(body.valor), observacoes: body.observacoes || null };
    db.decimos.push(r);
    return r;
  });
  D.route('POST', /^\/funcionarios\/rescisao$/, ({ body }) => {
    const f = getFunc(body.funcionario_id) || naoEncontrado('Funcionário não encontrado');
    const total = r2(['valor_saldo', 'valor_ferias_prop', 'valor_decimo_terceiro', 'valor_fgts', 'outros_valores'].reduce((a, k) => a + num(body[k]), 0));
    const parcial = !!body.pagamento_parcial;
    const r = Object.assign({}, body, {
      id: D.nextId(db.rescisoes), funcionario_id: f.id, total,
      valor_pago: parcial ? r2(body.valor_pago_agora) : total,
      data_pagamento: String((parcial ? body.data_pagamento_parcial : body.data_rescisao) || HOJE).slice(0, 10),
    });
    db.rescisoes.push(r);
    if (body.marcar_inativo) f.status = 'inativo';
    return { ok: true, rescisao: r, saldo_restante: r2(total - r.valor_pago) };
  });
  D.route('POST', /^\/funcionarios\/vendedor\/empresa$/, ({ body }) => {
    const f = getFunc(body.funcionario_id) || naoEncontrado('Funcionário não encontrado');
    const ja = db.empresasVendedor.find((e) => String(e.funcionario_id) === String(f.id) && String(e.cliente_id) === String(body.cliente_id));
    if (ja) return ja;
    const e = { id: D.nextId(db.empresasVendedor), funcionario_id: f.id, cliente_id: Number(body.cliente_id) || body.cliente_id, cliente_nome: body.cliente_nome || nomeCliente(body.cliente_id) };
    db.empresasVendedor.push(e);
    return e;
  });

  // ── Funcionários: lista e CRUD ────────────────────────────────────────────
  D.route('GET', /^\/funcionarios$/, () => db.funcionarios.filter((f) => !f.excluido).sort(porNome));
  D.route('POST', /^\/funcionarios$/, ({ body }) => {
    const f = Object.assign(
      { tipo: 'informal', cargo: null, cargo_tipo: 'outro', status: 'ativo', salario_oficial: 0, salario_adicional: 0, vale_transporte: 0, vale_alimentacao: 0, percentual_inss: 0, percentual_comissao: 0, data_admissao: null, comentario_importante: null, mecanico_id: null, excluido: false },
      limparFunc(body),
      { id: D.nextId(db.funcionarios) }
    );
    db.funcionarios.push(f);
    return f;
  });

  // ── Funcionários: rotas por id ────────────────────────────────────────────
  D.route('GET', /^\/funcionarios\/(\d+)\/adiantamentos$/, ({ params }) =>
    db.adiantamentos.filter((a) => String(a.funcionario_id) === params[0])
      .sort((a, b) => b.data.localeCompare(a.data) || b.id - a.id));
  D.route('GET', /^\/funcionarios\/(\d+)\/ferias$/, ({ params }) =>
    db.ferias.filter((f) => String(f.funcionario_id) === params[0])
      .sort((a, b) => b.data_pagamento.localeCompare(a.data_pagamento))
      // A aba de férias mostra as datas como vêm; entregamos já em dd/mm/aaaa.
      .map((f) => Object.assign({}, f, { data_pagamento: br(f.data_pagamento), data_inicio: br(f.data_inicio), data_fim: br(f.data_fim) })));
  D.route('GET', /^\/funcionarios\/(\d+)\/decimos$/, ({ params, query }) =>
    db.decimos.filter((d) => String(d.funcionario_id) === params[0] && (!query.ano || String(d.ano) === String(query.ano)))
      .sort((a, b) => b.data_pagamento.localeCompare(a.data_pagamento)));
  D.route('GET', /^\/funcionarios\/(\d+)\/resumo$/, ({ params, query }) => resumoPagamentos(params[0], query.de, query.ate));
  D.route('GET', /^\/funcionarios\/(\d+)\/empresas$/, ({ params }) =>
    db.empresasVendedor.filter((e) => String(e.funcionario_id) === params[0]));
  D.route('GET', /^\/funcionarios\/(\d+)\/comissao-vendedor$/, ({ params }) => {
    const f = getFunc(params[0]) || naoEncontrado('Funcionário não encontrado');
    const pct = num(f.percentual_comissao);
    const ids = db.empresasVendedor.filter((e) => String(e.funcionario_id) === params[0]).map((e) => e.cliente_id);
    const comissoes = osDosClientes(ids)
      .map((o) => ({ numero: o.numero, cliente_id: o.cliente_id, cliente_nome: o.cliente_nome, valor_total: r2(o.valor_total), percentual: pct, valor_comissao: r2(o.valor_total * pct / 100) }))
      .sort((a, b) => String(b.numero).localeCompare(String(a.numero)));
    return { funcionario_id: f.id, percentual: pct, comissoes, total: r2(comissoes.reduce((a, c) => a + c.valor_comissao, 0)) };
  });
  D.route('PATCH', /^\/funcionarios\/(\d+)$/, ({ params, body }) => {
    const f = getFunc(params[0]) || naoEncontrado('Funcionário não encontrado');
    Object.assign(f, limparFunc(body));
    return f;
  });
  D.route('DELETE', /^\/funcionarios\/(\d+)$/, ({ params }) => {
    const f = getFunc(params[0]) || naoEncontrado('Funcionário não encontrado');
    f.status = 'inativo';
    f.excluido = true; // some da lista, como no sistema real
    return { ok: true };
  });

  // ── Vale-transporte ───────────────────────────────────────────────────────
  D.route('GET', /^\/vale-transporte\/resumo-mensal$/, ({ query }) => {
    const n = Math.max(1, Number(query.meses) || 6);
    return ultimosMeses(n).map(({ ano, mes }) => {
      const chave = `${ano}-${pad(mes)}`;
      const soma = (lista) => r2(lista.filter((v) => v.data_pagamento.startsWith(chave)).reduce((a, v) => a + detalheVale(v).total_pago, 0));
      return { mes: chave, total_vt: soma(db.valesVT), total_va: soma(db.valesVA) };
    });
  });
  D.route('POST', /^\/vale-transporte\/gerar$/, ({ body }) =>
    detalheVale(gerarVale(db.valesVT, 'vale_transporte', String(body.data_pagamento || HOJE).slice(0, 10))));
  D.route('GET', /^\/vale-transporte$/, () => db.valesVT.map(resumoVale));
  D.route('GET', /^\/vale-transporte\/([^/]+)$/, ({ params }) => detalheVale(achaVale(db.valesVT, params[0], 'Vale transporte')));
  D.route('DELETE', /^\/vale-transporte\/([^/]+)$/, ({ params }) => {
    db.valesVT = db.valesVT.filter((v) => v.data_pagamento !== params[0].slice(0, 10));
    return { ok: true };
  });

  // ── Vale-alimentação ──────────────────────────────────────────────────────
  D.route('POST', /^\/vale-alimentacao\/gerar$/, ({ body }) =>
    detalheVale(gerarVale(db.valesVA, 'vale_alimentacao', String(body.data_pagamento || HOJE).slice(0, 10))));
  D.route('GET', /^\/vale-alimentacao$/, () => db.valesVA.map(resumoVale));
  D.route('GET', /^\/vale-alimentacao\/([^/]+)$/, ({ params }) => detalheVale(achaVale(db.valesVA, params[0], 'Vale alimentação')));
  D.route('DELETE', /^\/vale-alimentacao\/([^/]+)$/, ({ params }) => {
    db.valesVA = db.valesVA.filter((v) => v.data_pagamento !== params[0].slice(0, 10));
    return { ok: true };
  });

  // ── Ponto ─────────────────────────────────────────────────────────────────
  // Formato que a tela espera: { funcionarios, ponto: {chave: status}, justificativas: {chave: texto} }
  D.route('GET', /^\/ponto\/(\d{1,2})\/(\d{4})$/, ({ params }) => {
    const mes = Number(params[0]), ano = Number(params[1]);
    const prefixo = `${ano}-${pad(mes)}-`;
    const ponto = {}, justificativas = {};
    Object.keys(db.ponto).forEach((k) => {
      if (!k.split('_')[1].startsWith(prefixo)) return;
      ponto[k] = db.ponto[k].status;
      if (db.ponto[k].justificativa) justificativas[k] = db.ponto[k].justificativa;
    });
    return { mes, ano, funcionarios: funcsAtivos().sort(porNome), ponto, justificativas };
  });
  D.route('POST', /^\/ponto$/, ({ body }) => {
    const k = `${body.funcionario_id}_${String(body.data).slice(0, 10)}`;
    if (!body.status || body.status === 'presente') delete db.ponto[k];
    else db.ponto[k] = { status: body.status, justificativa: body.justificativa || null };
    return { ok: true, funcionario_id: Number(body.funcionario_id), data: body.data, status: body.status || 'presente' };
  });

  // ── Folha de pagamento ────────────────────────────────────────────────────
  D.route('GET', /^\/folha\/resumo-mensal$/, ({ query }) => {
    const n = Math.max(1, Number(query.meses) || 6);
    return ultimosMeses(n).map(({ ano, mes }) => {
      const chave = `${ano}-${pad(mes)}`;
      const out = { mes: chave, d05_clt: 0, d05_informal: 0, d20_clt: 0, d20_informal: 0 };
      db.folhas.filter((f) => f.data_pagamento.startsWith(chave)).forEach((f) => {
        const pre = f.tipo === 'mensal' ? 'd05' : 'd20';
        f.lancamentos.forEach((l) => {
          const tipo = (getFunc(l.funcionario_id) || {}).tipo || l.tipo_contrato;
          const k = `${pre}_${tipo === 'clt' ? 'clt' : 'informal'}`;
          out[k] = r2(out[k] + num(l.valor_pago));
        });
      });
      return out;
    });
  });
  D.route('POST', /^\/folha\/gerar-dia05$/, ({ body }) =>
    detalheFolha(gerarFolha(dataMes(Number(body.ano), Number(body.mes), 5), 'mensal')));
  D.route('POST', /^\/folha\/gerar-dia20$/, ({ body }) =>
    detalheFolha(gerarFolha(dataMes(Number(body.ano), Number(body.mes), 20), 'quinzena')));
  D.route('PATCH', /^\/folha\/lancamento\/(\d+)$/, ({ params, body }) => {
    const { lanc } = achaLanc(params[0]);
    PROV.concat(DESC).forEach((k) => { if (body[k] !== undefined) lanc[k] = r2(body[k]); });
    if (body.observacoes !== undefined) lanc.observacoes = body.observacoes || null;
    lanc.valor_pago = calcPago(lanc);
    return lanc;
  });
  D.route('DELETE', /^\/folha\/lancamento\/(\d+)$/, ({ params }) => {
    const { folha, lanc } = achaLanc(params[0]);
    desmarcarAdiant(folha.data_pagamento, lanc.funcionario_id);
    folha.lancamentos = folha.lancamentos.filter((l) => l !== lanc);
    return { ok: true };
  });
  D.route('GET', /^\/folha$/, () => db.folhas.map((f) => ({
    data_pagamento: f.data_pagamento, tipo: f.tipo, qtd_funcionarios: f.lancamentos.length, total_pago: detalheFolha(f).totais.total_pago,
  })));
  D.route('POST', /^\/folha\/([^/]+)\/funcionario$/, ({ params, body }) => {
    const folha = achaFolha(params[0]);
    const f = getFunc(body.funcionario_id) || naoEncontrado('Funcionário não encontrado');
    if (folha.lancamentos.some((l) => String(l.funcionario_id) === String(f.id))) return naoEncontrado('Funcionário já está nesta folha');
    const l = novoLanc(f, folha.data_pagamento, folha.tipo);
    folha.lancamentos.push(l);
    return l;
  });
  D.route('GET', /^\/folha\/([^/]+)$/, ({ params }) => detalheFolha(achaFolha(params[0])));
  D.route('DELETE', /^\/folha\/([^/]+)$/, ({ params }) => {
    const dp = params[0].slice(0, 10);
    desmarcarAdiant(dp);
    db.folhas = db.folhas.filter((f) => f.data_pagamento !== dp);
    return { ok: true };
  });
})();
// Ganchos do modo visitante: chamadas com arquivo (FormData), aviso fixo na tela e saída.
(function () {
  const D = window.HD_DEMO;
  if (!D.isDemo() || !window.api) return;

  const recusar = (msg) => () => Promise.reject(new Error(msg || 'Modo visitante: envio de arquivos fica desligado nesta demonstração.'));
  Object.assign(window.api, {
    uploadFoto: recusar(),
    importarPdfBling: recusar(),
    uploadAnexoFaturamento: recusar(),
    enviarEmailComAnexos: recusar('Modo visitante: o envio de e-mail fica desligado nesta demonstração.'),
    baixarAnexoFaturamento: () => Promise.resolve(new Response(new Blob(['Arquivo de demonstração']), { status: 200 })),
    urlAnexoFaturamento: () => '#',
  });

  function montarAviso() {
    if (document.getElementById('hd-demo-faixa')) return;
    const css = document.createElement('style');
    css.textContent = `
      #hd-demo-faixa { position: fixed; right: 16px; bottom: 16px; z-index: 99999; display: flex; align-items: center; gap: 10px;
        background: #1B2D5B; color: #fff; font: 500 12px/1.3 system-ui, -apple-system, 'Segoe UI', sans-serif;
        padding: 9px 12px; border-radius: 10px; box-shadow: 0 6px 20px rgba(0,0,0,.18); }
      #hd-demo-faixa b { color: #FCA5A5; font-weight: 600; }
      #hd-demo-faixa small { display: block; margin-top: 2px; font-size: 11px; font-weight: 400; color: rgba(255,255,255,.7); }
      #hd-demo-faixa button { background: rgba(255,255,255,.14); color: #fff; border: 0; border-radius: 6px; padding: 5px 9px; cursor: pointer; font: inherit; }
      #hd-demo-faixa button:hover { background: rgba(255,255,255,.24); }
      #hd-demo-toast { position: fixed; left: 50%; bottom: 70px; transform: translateX(-50%); z-index: 99999; opacity: 0; transition: opacity .25s;
        background: #111827; color: #fff; font: 500 13px/1.3 system-ui, -apple-system, 'Segoe UI', sans-serif; padding: 10px 14px; border-radius: 8px; pointer-events: none; }
    `;
    document.head.appendChild(css);
    const faixa = document.createElement('div');
    faixa.id = 'hd-demo-faixa';
    faixa.innerHTML = '<span><b>Prévia da interface</b> com dados fictícios · nada é salvo<small>O sistema em uso hoje tem mais telas e recursos.</small></span><button type="button">Sair</button>';
    faixa.querySelector('button').addEventListener('click', () => { sessionStorage.clear(); window.location.replace('../login/'); });
    const toast = document.createElement('div');
    toast.id = 'hd-demo-toast';
    document.body.appendChild(faixa);
    document.body.appendChild(toast);
  }
  if (document.body) montarAviso(); else document.addEventListener('DOMContentLoaded', montarAviso);
})();
