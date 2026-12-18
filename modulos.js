const VERSAO_APP = '2026-12-18-ne-re-2';
const C = ['Conforme', 'Não conforme', 'N/A'];
const TELAS = {
  mangueira: ['Inspeção de mangueira', [['ID_mangueira', 'Mangueira', 'mangueiras'],
    ['Unioes_e_vedacao', 'Uniões e vedação', C], ['Carcaca_sem_desgaste', 'Carcaça sem desgaste', C],
    ['Sem_manchas_quimicas', 'Sem manchas químicas', C], ['Abrigo', 'Abrigo', C],
    ['Esguicho_e_chave', 'Esguicho e chave', C], ['Comprimento_medido_m', 'Comprimento medido (m)', 'n'],
    ['Observacao', 'Observação', 't']]],
  ocorrencia: ['Registrar ocorrência', [['Setor', 'Setor', 't'], ['Tipo', 'Tipo de ocorrência', 't'],
    ['Gravidade', 'Gravidade', ['Baixa', 'Média', 'Alta']], ['Descricao', 'Descrição', 't'],
    ['Acao_tomada', 'Ação tomada', 't']]],
  estoque: ['Movimentar estoque', [['ID_item', 'Item', 'itens'],
    ['Movimento', 'Movimento', ['Entrada', 'Saída']], ['Quantidade', 'Quantidade', 'n']]],
  viatura: ['Checagem de viatura', [['ID_viatura', 'Viatura', 'viaturas'], ['Km', 'Km atual', 'n'],
    ['Condicao', 'Condição geral', C], ['Observacao', 'Observação', 't']]]
};

function menu() {
  v.innerHTML = '<button class="main" data-m="ext">Extintores e pesagem de CO2</button>' +
    Object.entries(TELAS).map(([k, t]) => `<button class="main" data-m="${k}">${t[0]}</button>`).join('') +
    '<button class="main" data-m="mnt">Manutenção e troca</button><button class="main" data-m="ler">Ler QR (qualquer equipamento)</button><button class="main" data-m="cad">Cadastros</button><button class="main" data-m="qr">Etiquetas QR</button>' +
    '<button id="a">Atualizar e enviar</button><button id="g">Configurações</button>' +
    `<p><small>Versão do app: ${VERSAO_APP}</small></p>`;
  v.querySelectorAll('[data-m]').forEach(b =>
    b.onclick = () => {
      const k = b.dataset.m;
      if (k === 'ext') lista();
      else if (k === 'ler') escanear().then(t => {
        if (!t) return;
        const r = resolverCodigo(t);
        if (r) abrirResolvido(r); else { aviso = 'Código não encontrado: ' + t; estado(); }
      });
      else if (k === 'cad') telaCadastros();
      else if (k === 'mnt') telaManutencao();
      else if (k === 'qr') location.href = 'qr.html';
      else formulario(k);
    });
  $('a').onclick = sincronizar;
  $('g').onclick = config;
}

function formulario(modulo, escolhido) {
  const [titulo, campos] = TELAS[modulo], cad = get('cad', {});
  v.innerHTML = `<h2>${titulo}</h2>` + campos.map(([nome, rotulo, tipo]) => {
    let controle;
    if (tipo === 't') controle = `<textarea id="${nome}" rows="2" maxlength="500"></textarea>`;
    else if (tipo === 'n') controle = `<input id="${nome}" inputmode="decimal">`;
    else {
      const ops = Array.isArray(tipo) ? tipo.map(o => [o, o]) : cad[tipo] || [];
      controle = `<select id="${nome}"><option value="">Escolha</option>${ops.map(([id, t]) =>
        `<option value="${esc(id)}"${id === escolhido ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
    }
    return `<label>${rotulo}${controle}</label>`;
  }).join('') +
    (modulo === 'ocorrencia' ? '<label>Foto (opcional)<input id="ft" type="file" accept="image/*" capture="environment"></label>' : '') +
    '<p id="m" role="alert"></p><button class="main" id="s">Salvar</button><button id="x">Menu</button>';
  $('x').onclick = menu;
  $('s').onclick = async () => {
    const valores = Object.fromEntries(campos.map(([n]) => [n, $(n).value.trim()]));
    const falta = campos.find(([n]) => !valores[n] && !['Observacao', 'Acao_tomada'].includes(n));
    const m = $('m');
    if (falta) return m.textContent = 'Preencha: ' + falta[1];
    $('s').disabled = true;
    const d = { id: crypto.randomUUID(), modulo, dataHora: new Date().toISOString(),
      idBombeiro: cfg.bombeiro, campos: valores };
    try {
      const arq = $('ft')?.files[0];
      if (arq) d.foto = await comprimir(arq);
      await fila('readwrite', s => s.put(d));
    } catch (e) {
      $('s').disabled = false;
      return m.textContent = 'Não foi possível salvar no aparelho.';
    }
    m.textContent = 'Salvo no aparelho.';
    await sincronizar();
    const pendente = await fila('readonly', s => s.get(d.id));
    m.textContent = pendente ? 'Salvo. Aguardando envio.' : 'Enviado para a planilha.';
  };
}

const OPC_TIPO = ['Água', 'PQS BC', 'PQS ABC', 'CO2', 'Espuma', 'Classe K'];
const CAD = {
  extintor: ['Extintor', true, [['ID_proprio', 'Prefixo (ABT) ou número próprio (ABT-12) - opcional', 't?'], ['Numero_cilindro', 'Nº do cilindro', 't?'], ['Codigo_etiqueta', 'Código da etiqueta/QR existente', 't?'], ['Setor', 'Setor', 't'],
    ['Local_exato', 'Local exato', 't'], ['Tipo', 'Tipo', OPC_TIPO], ['Capacidade', 'Capacidade (ex.: 6 kg)', 't'],
    ['Validade_recarga', 'Validade da recarga', 'd'],
    ['Ano_proximo_teste_hidrostatico', 'Ano do próximo teste hidrostático', 'n'],
    ['Peso_vazio_kg', 'Peso vazio timbrado (kg, só CO2)', 'n?'],
    ['Peso_cheio_kg', 'Peso cheio timbrado (kg, só CO2)', 'n?']]],
  mangueira: ['Mangueira', true, [['ID_proprio', 'Prefixo (ABT) ou número próprio (ABT-12) - opcional', 't?'], ['Setor', 'Setor', 't'], ['Abrigo', 'Abrigo', 't'], ['Codigo_etiqueta', 'Código da etiqueta/QR existente', 't?'],
    ['Tipo', 'Tipo', ['1', '2', '3', '4', '5']], ['Diametro_pol', 'Diâmetro (pol)', ['1 1/2', '2 1/2']],
    ['Comprimento_m', 'Comprimento (m)', 'n'], ['Proximo_teste', 'Próximo teste hidrostático', 'd']]],
  viatura: ['Viatura', true, [['ID_proprio', 'Prefixo (ABT) ou número próprio (ABT-12) - opcional', 't?'], ['Placa', 'Placa', 't'], ['Codigo_etiqueta', 'Código da etiqueta/QR existente', 't?'], ['Modelo', 'Modelo', 't'],
    ['Km_atual', 'Km atual', 'n'], ['Proxima_revisao', 'Próxima revisão', 'd?']]],
  item: ['Item de estoque', false, [['Item', 'Item', 't'], ['Unidade', 'Unidade (un, cx...)', 't'],
    ['Estoque_minimo', 'Estoque mínimo', 'n']]],
  bombeiro: ['Bombeiro', false, [['Nome', 'Nome', 't'], ['Registro_NE', 'Registro NE', 't'], ['Registro_RE', 'Registro RE', 't'], ['Email', 'E-mail', 't?'], ['Turno', 'Turno', 't?']]]
};

function telaCadastros() {
  v.innerHTML = '<h2>Cadastros</h2>' + Object.entries(CAD).map(([k, c]) =>
    `<button class="main" data-c="${k}">Novo: ${c[0]}</button>`).join('') +
    '<button data-c="vincular">Vincular etiqueta/QR existente</button><button id="x">Menu</button>';
  v.querySelectorAll('[data-c]').forEach(b => b.onclick = () => b.dataset.c === 'vincular' ? telaVincular() : formCadastro(b.dataset.c));
  $('x').onclick = menu;
}

function formCadastro(ent) {
  const [titulo, etiqueta, campos] = CAD[ent];
  if (ent === 'bombeiro' && !get('cad', {}).capacidades?.registro_ne_re) {
    v.innerHTML = `<h2>Cadastro bloqueado</h2><p>O servidor ainda não está na versão que grava Registro NE e RE
      (ou o app ainda não sincronizou). Para não gravar o bombeiro incompleto, o cadastro foi bloqueado.</p>
      <p>No Apps Script: salve todos os arquivos e use Implantar &gt; Gerenciar implantações &gt; lápis &gt;
      Nova versão. Depois toque em Atualizar e enviar.</p><button class="main" id="a2">Atualizar e enviar</button><button id="x">Voltar</button>`;
    $('a2').onclick = async () => { await sincronizar(); formCadastro(ent); };
    $('x').onclick = telaCadastros;
    return;
  }
  v.innerHTML = `<h2>Novo: ${titulo}</h2>` + campos.map(([nome, rotulo, tipo]) => {
    const t = typeof tipo === 'string' ? tipo.replace('?', '') : tipo;
    const opc = typeof tipo === 'string' && tipo.endsWith('?') ? ' (opcional)' : '';
    const ctl = Array.isArray(t)
      ? `<select id="${nome}"><option value="">Escolha</option>${t.map(o => `<option>${esc(o)}</option>`).join('')}</select>`
      : `<input id="${nome}" ${t === 'd' ? 'type="date"' : t === 'n' ? 'inputmode="decimal"' : ''}>`;
    return `<label>${rotulo}${opc}${ctl}</label>`;
  }).join('') + '<p id="m" role="alert"></p><button class="main" id="s">Cadastrar</button><button id="x">Voltar</button>';
  $('x').onclick = telaCadastros;
  botaoCamera('Codigo_etiqueta');
  $('s').onclick = async () => {
    const m = $('m'), dados = {};
    for (const [nome, rotulo, tipo] of campos) {
      dados[nome] = $(nome).value.trim();
      if (!dados[nome] && !(typeof tipo === 'string' && tipo.endsWith('?'))) return m.textContent = 'Preencha: ' + rotulo;
    }
    if (!navigator.onLine) return m.textContent = 'O cadastro precisa de internet.';
    $('s').disabled = true;
    m.textContent = 'Cadastrando...';
    try {
      const r = await api({ acao: 'cadastrar', dados: { token: crypto.randomUUID(), entidade: ent,
        idBombeiro: cfg.bombeiro, campos: dados } });
      if (!r.ok) throw new Error(r.erro);
      let conf = '';
      if (ent === 'bombeiro') {
        const g = r.gravados_ne_re;
        if (!g || String(g.NE) !== dados.Registro_NE || String(g.RE) !== dados.Registro_RE) {
          throw new Error(r.id + ' foi criado, mas o servidor NÃO confirmou NE e RE. Preencha os dois na planilha e publique Nova versão no Apps Script.');
        }
        conf = `<p>Gravado: NE ${esc(g.NE)}, RE ${esc(g.RE)}</p>`;
      }
      v.innerHTML = `<h2>${titulo} cadastrado</h2><p style="font-size:1.4rem;font-weight:700">${esc(r.id)}</p>${conf}` +
        (etiqueta ? `<button class="main" id="q">Gerar etiqueta QR</button>` : '') +
        '<button id="o">Cadastrar outro</button><button id="x">Menu</button>';
      if (etiqueta) $('q').onclick = () => { location.href = 'qr.html?ids=' + encodeURIComponent(r.id); };
      $('o').onclick = () => formCadastro(ent);
      $('x').onclick = menu;
      sincronizar();
    } catch (e) {
      $('s').disabled = false;
      m.textContent = 'Não cadastrado: ' + e.message;
    }
  };
}

/** Câmera em tela cheia, sem apagar o formulário. Devolve o texto lido ou null. */
function escanear() {
  return new Promise(async resolver => {
    if (!navigator.mediaDevices?.getUserMedia || !('BarcodeDetector' in window)) {
      alert('Este navegador não lê QR pela câmera. Digite o código.');
      return resolver(null);
    }
    const tela = document.createElement('div');
    tela.style.cssText = 'position:fixed;inset:0;background:#000;z-index:9;padding:12px';
    tela.innerHTML = '<video playsinline autoplay style="width:100%;border-radius:12px"></video><p style="color:#fff">Aponte para o QR Code.</p><button id="cancela">Cancelar</button>';
    document.body.append(tela);
    let fim = false, stream = null, timer = null;
    const sair = valor => { fim = true; clearInterval(timer); stream?.getTracks().forEach(t => t.stop()); tela.remove(); resolver(valor); };
    tela.querySelector('#cancela').onclick = () => sair(null);
    try {
      const det = new BarcodeDetector({ formats: ['qr_code'] });
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
      if (fim) return sair(null);
      const video = tela.querySelector('video');
      video.srcObject = stream;
      await video.play();
      timer = setInterval(async () => {
        const c = await det.detect(video).catch(() => []);
        if (!fim && c.length) sair((c[0].rawValue || '').trim());
      }, 400);
    } catch (e) { alert('Não foi possível abrir a câmera: ' + e.message); sair(null); }
  });
}

function botaoCamera(idCampo) {
  const campo = $(idCampo);
  if (!campo) return;
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = 'Ler com a câmera';
  b.onclick = async () => { const t = await escanear(); if (t) campo.value = t; };
  campo.after(b);
}

function telaVincular() {
  const cad = get('cad', {}), ext = get('ext', []);
  const lista = {
    extintor: ext.map(e => [e.ID, e.ID + ', ' + e.Setor]),
    mangueira: cad.mangueiras || [], viatura: cad.viaturas || []
  };
  v.innerHTML = `<h2>Vincular etiqueta existente</h2>
  <p>Use quando o equipamento já tem QR ou número de fábrica e você quer manter essa etiqueta.</p>
  <label>Tipo<select id="tp"><option value="extintor">Extintor</option><option value="mangueira">Mangueira</option><option value="viatura">Viatura</option></select></label>
  <label>Equipamento<select id="eq"></select></label>
  <label>Código da etiqueta<input id="cd" autocomplete="off"></label>
  <p id="m" role="alert"></p><button class="main" id="s">Vincular</button><button id="x">Voltar</button>`;
  const preencher = () => $('eq').innerHTML = '<option value="">Escolha</option>' +
    lista[$('tp').value].map(([id, t]) => `<option value="${esc(id)}">${esc(t)}</option>`).join('');
  $('tp').onchange = preencher;
  preencher();
  botaoCamera('cd');
  $('x').onclick = telaCadastros;
  $('s').onclick = async () => {
    const m = $('m'), codigo = $('cd').value.trim(), id = $('eq').value;
    if (!id || !codigo) return m.textContent = 'Escolha o equipamento e informe o código.';
    if (!navigator.onLine) return m.textContent = 'Precisa de internet.';
    $('s').disabled = true;
    try {
      const r = await api({ acao: 'vincular', dados: { entidade: $('tp').value, id, codigo,
        idBombeiro: cfg.bombeiro } });
      if (!r.ok) throw new Error(r.erro);
      m.textContent = 'Vinculado: ' + codigo + ' → ' + id + '. Toque em Atualizar e enviar.';
      await sincronizar();
    } catch (e) { m.textContent = 'Não vinculado: ' + e.message; }
    $('s').disabled = false;
  };
}

/** Descobre qual equipamento um código (ID, URL ?id= ou etiqueta existente) representa. */
function resolverCodigo(raw) {
  let c = String(raw).trim();
  try { const u = new URL(c); c = u.searchParams.get('id') || c; } catch (e) {}
  const alvo = c.toUpperCase(), cad = get('cad', {});
  const achado = (cad.codigos || []).find(x => String(x[0]).toUpperCase() === alvo || String(x[0]).toUpperCase() === String(raw).trim().toUpperCase());
  const id = achado ? achado[1] : alvo;
  const e = get('ext', []).find(x => String(x.ID).toUpperCase() === id);
  if (e) return { tipo: 'ext', ext: e };
  if ((cad.mangueiras || []).some(m => m[0] === id)) return { tipo: 'mangueira', id };
  if ((cad.viaturas || []).some(m => m[0] === id)) return { tipo: 'viatura', id };
  return null;
}
function abrirResolvido(r) { r.tipo === 'ext' ? inspecao(r.ext) : formulario(r.tipo, r.id); }

const MOTIVOS_MNT = ['Vencimento da recarga', 'Teste hidrostático', 'Defeito', 'Mau funcionamento',
  'Reprovado na pesagem', 'Dano ou vazamento', 'Outro'];
const opcoes = (ops, vazio) => `<option value="">${vazio || 'Escolha'}</option>` +
  ops.map(([id, t]) => `<option value="${esc(id)}">${esc(t)}</option>`).join('');

function telaManutencao() {
  v.innerHTML = '<h2>Manutenção e troca</h2><button class="main" id="e">Enviar para manutenção / trocar</button>' +
    '<button class="main" id="r">Registrar retorno</button><button id="x">Menu</button>';
  $('e').onclick = formEnvio;
  $('r').onclick = formRetorno;
  $('x').onclick = menu;
}

async function enviarOnline(acao, dados, m, botao) {
  if (!navigator.onLine) { m.textContent = 'Precisa de internet.'; return null; }
  botao.disabled = true;
  m.textContent = 'Registrando...';
  try {
    const r = await api({ acao, dados: { token: crypto.randomUUID(), idBombeiro: cfg.bombeiro, ...dados } });
    if (!r.ok) throw new Error(r.erro);
    return r;
  } catch (e) {
    botao.disabled = false;
    m.textContent = 'Não registrado: ' + e.message;
    return null;
  }
}

function formEnvio() {
  const cad = get('cad', {}), res = cad.reservas || {};
  const eq = { extintor: get('ext', []).map(e => [e.ID, e.ID + ', ' + e.Setor + ', ' + e.Local_exato]),
    mangueira: cad.mangueiras || [] };
  v.innerHTML = `<h2>Enviar para manutenção</h2>
  <label>Tipo<select id="tp"><option value="extintor">Extintor</option><option value="mangueira">Mangueira</option></select></label>
  <label>Equipamento<select id="eqp"></select></label>
  <label>Motivo<select id="mo">${opcoes(MOTIVOS_MNT.map(x => [x, x]))}</select></label>
  <label>Fornecedor ou destino<input id="fo"></label>
  <label>Nº da OS ou nota (opcional)<input id="os"></label>
  <label>Reserva instalada no lugar (opcional)<select id="rs"></select></label>
  <label>Previsão de retorno (opcional)<input id="pv" type="date"></label>
  <label>Observação (opcional)<textarea id="ob" rows="2" maxlength="500"></textarea></label>
  <p id="m" role="alert"></p><button class="main" id="s">Registrar envio</button><button id="x">Voltar</button>`;
  const montar = () => {
    $('eqp').innerHTML = opcoes(eq[$('tp').value]);
    $('rs').innerHTML = opcoes(res[$('tp').value] || [], 'Sem reserva');
  };
  $('tp').onchange = montar;
  montar();
  $('x').onclick = telaManutencao;
  $('s').onclick = async () => {
    const m = $('m');
    if (!$('eqp').value || !$('mo').value || !$('fo').value.trim()) {
      return m.textContent = 'Escolha o equipamento, o motivo e informe o fornecedor.';
    }
    const r = await enviarOnline('manutencao', { tipo: $('tp').value, id: $('eqp').value, motivo: $('mo').value,
      fornecedor: $('fo').value.trim(), os: $('os').value.trim(), reserva: $('rs').value,
      previsao: $('pv').value, observacao: $('ob').value.trim() }, m, $('s'));
    if (!r) return;
    m.textContent = 'Registrado como ' + r.id + '. O equipamento saiu de serviço.';
    sincronizar();
  };
}

function formRetorno() {
  const abertos = get('cad', {}).manutencoes || [];
  v.innerHTML = `<h2>Registrar retorno</h2>
  <label>Envio em aberto<select id="rg">${opcoes(abertos)}</select></label>
  <label>Resultado<select id="rs"><option>Retornou aprovado</option><option>Baixado (condenado)</option></select></label>
  <label>Nova validade (recarga ou teste)<input id="nv" type="date"></label>
  <label>Ano do próximo teste hidrostático (extintor, opcional)<input id="th" inputmode="numeric"></label>
  <label>Observação (opcional)<textarea id="ob" rows="2" maxlength="500"></textarea></label>
  <p id="m" role="alert"></p><button class="main" id="s">Registrar retorno</button><button id="x">Voltar</button>`;
  $('x').onclick = telaManutencao;
  $('s').onclick = async () => {
    const m = $('m'), baixa = $('rs').value.startsWith('Baixado');
    if (!$('rg').value) return m.textContent = 'Escolha o envio.';
    if (!baixa && !$('nv').value) return m.textContent = 'Informe a nova validade.';
    const r = await enviarOnline('retorno', { idRegistro: $('rg').value, resultado: $('rs').value,
      novaValidade: $('nv').value, novoTH: $('th').value.trim(), observacao: $('ob').value.trim() }, m, $('s'));
    if (!r) return;
    m.textContent = 'Retorno registrado.';
    sincronizar();
  };
}
