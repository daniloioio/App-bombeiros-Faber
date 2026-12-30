const VERSAO_APP = '2026-12-30-galeria-17';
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
    ['Movimento', 'Movimento', ['Entrada', 'Saída']], ['Quantidade', 'Quantidade', 'n']]]
};

function menu() {
  v.innerHTML = '<div class="grade"><button class="main" data-m="ext">Extintores e pesagem de CO2</button>' +
    Object.entries(TELAS).map(([k, t]) => `<button class="main" data-m="${k}">${t[0]}</button>`).join('') +
    '<button class="main" data-m="acn">Plano de chamada (acionar brigada)</button><button class="main" data-m="trn">Relatório de turno</button><button class="main" data-m="chk">Checklist da viatura</button><button class="main" data-m="pci">Inspeções PCI</button><button class="main" data-m="uso">Controle de uso de veículos</button><button class="main" data-m="mnt">Manutenção e troca</button><button class="main" data-m="ocl">Ocorrências registradas</button><button class="main" data-m="ram">Ramais internos</button><button class="main" data-m="ler">Ler QR (qualquer equipamento)</button><button class="main" data-m="cad">Cadastros</button><button class="main" data-m="qr">Etiquetas QR</button></div>' +
    '<button id="a" style="margin-top:14px">Atualizar e enviar</button><button id="g">Configurações</button>' +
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
      else if (k === 'trn') { if ((get('cad', {}).capacidades || {}).turno) telaTurno(); else { aviso = 'O servidor ainda não tem o relatório de turno. Publique a nova versão do Apps Script.'; estado(); } }
      else if (k === 'acn') { if ((get('cad', {}).capacidades || {}).acionamento) telaAcionamento(); else { aviso = 'O servidor ainda não tem o plano de chamada. Publique a nova versão do Apps Script.'; estado(); } }
      else if (k === 'chk') telaChecklist();
      else if (k === 'pci') telaPCI();
      else if (k === 'uso') telaUso();
      else if (k === 'mnt') telaManutencao();
      else if (k === 'ram') telaRamais();
      else if (k === 'ocl') { if ((get('cad', {}).capacidades || {}).ocorrencia) telaOcorrenciasLista(); else { aviso = 'O servidor ainda não tem as ocorrências novas. Publique a nova versão do Apps Script.'; estado(); } }
      else if (k === 'qr') location.href = 'qr.html';
      else formulario(k);
    });
  $('a').onclick = sincronizar;
  $('g').onclick = config;
}

function formulario(modulo, escolhido) {
  if (modulo === 'ocorrencia' && (get('cad', {}).capacidades || {}).ocorrencia) return telaOcorrencia();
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
    (modulo === 'ocorrencia' ? '<label>Foto (opcional)<input id="ft" type="file" accept="image/*"></label>' : '') +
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

const OPC_TIPO = ['Água', 'PQS BC', 'PQS ABC', 'CO2', 'Espuma', 'Classe D', 'Classe K'];
const CAD = {
  extintor: ['Extintor', true, [['ID_proprio', 'Nº do extintor (o número pintado no aparelho, ex.: 100 ou 63-A)', 't?'], ['Numero_cilindro', 'Nº do cilindro', 't?'], ['Codigo_etiqueta', 'Código da etiqueta/QR existente', 't?'], ['Setor', 'Setor', 't'],
    ['Local_exato', 'Local exato', 't'], ['Tipo', 'Tipo', OPC_TIPO], ['Capacidade', 'Capacidade (ex.: 6 kg)', 't'],
    ['Validade_recarga', 'Validade da recarga', 'd'],
    ['Ano_proximo_teste_hidrostatico', 'Ano do próximo teste hidrostático', 'n'],
    ['Peso_vazio_kg', 'Peso vazio timbrado (kg, só CO2)', 'n?'],
    ['Peso_cheio_kg', 'Peso cheio timbrado (kg, só CO2)', 'n?']]],
  mangueira: ['Mangueira', true, [['ID_proprio', 'Prefixo (ABT) ou número próprio (ABT-12) - opcional', 't?'], ['Setor', 'Setor', 't'], ['Abrigo', 'Abrigo', 't'], ['Codigo_etiqueta', 'Código da etiqueta/QR existente', 't?'],
    ['Tipo', 'Tipo', ['1', '2', '3', '4', '5']], ['Diametro_pol', 'Diâmetro (pol)', ['1 1/2', '2 1/2']],
    ['Comprimento_m', 'Comprimento (m)', 'n'], ['Proximo_teste', 'Próximo teste hidrostático', 'd']]],
  viatura: ['Viatura', true, [['ID_proprio', 'Prefixo (ABT) ou número próprio (ABT-12) - opcional', 't?'], ['Placa', 'Placa', 't'], ['Codigo_etiqueta', 'Código da etiqueta/QR existente', 't?'], ['Modelo', 'Modelo', 't'],
    ['Setor', 'Setor (ex.: Enfermaria, SEG / Bombeiros)', 't?'], ['Tipo_checklist', 'Tipo de checklist', ['Ambulância', 'Caminhão AB']],
    ['Km_atual', 'Km atual', 'n'], ['Proxima_revisao', 'Próxima revisão', 'd?']]],
  item: ['Item de estoque', false, [['Item', 'Item', 't'], ['Unidade', 'Unidade (un, cx...)', 't'],
    ['Estoque_minimo', 'Estoque mínimo', 'n']]],
  bombeiro: ['Bombeiro', false, [['Nome', 'Nome', 't'], ['Registro_NE', 'Registro NE', 't'], ['Registro_RE', 'Registro RE', 't'], ['Email', 'E-mail', 't?'], ['Turno', 'Turno', 't?']]]
};

/** Administrador: vê todos os cadastros novos. Sem a lista do servidor (versão antiga) ou sem nenhum Admin ainda, todos podem. */
function souAdmin() {
  const c = get('cad', {});
  if (!Array.isArray(c.admins)) return true;
  return !!c.adminInicial || c.admins.includes(cfg.bombeiro);
}

function telaCadastros() {
  const c = get('cad', {}), adm = souAdmin();
  v.innerHTML = '<h2>Cadastros</h2>' +
    (adm && c.adminInicial ? '<p role="alert" style="border:2px solid var(--warn);border-radius:10px;padding:10px">Nenhum administrador definido: por enquanto todos têm acesso total. Toque em "Administradores" para escolher quem administra.</p>' : '') +
    (adm ? Object.entries(CAD).map(([k, x]) => `<button class="main" data-c="${k}">Novo: ${x[0]}</button>`).join('') +
      '<button class="main" data-c="usuario">Novo: Usuário do controle de uso</button><button class="main" data-c="admins">Administradores</button>' : '') +
    '<button data-c="pin">Redefinir PIN de usuário</button>' +
    '<button class="main" data-c="locais">Locais com QR (inspeção de 1º nível)</button><button data-c="vincular">Vincular etiqueta/QR existente</button>' +
    (adm ? '' : '<p><small>Cadastros novos (extintor, mangueira, viatura, item, bombeiro e usuário) são feitos por um administrador da brigada.</small></p>') +
    '<button id="x">Menu</button>';
  v.querySelectorAll('[data-c]').forEach(b => b.onclick = () => ({ vincular: telaVincular, usuario: formUsuario, pin: formRedefinirPin, locais: telaLocais, admins: telaAdmins }[b.dataset.c] ||
    (() => formCadastro(b.dataset.c)))());
  $('x').onclick = menu;
}

function telaAdmins() {
  const c = get('cad', {}), admins = c.admins || [], lista = c.bombeiros || [];
  v.innerHTML = `<h2>Administradores</h2><p><small>Só administradores criam extintores, mangueiras, viaturas, itens, bombeiros e usuários, e definem quem é administrador. Pelo menos um administrador precisa existir.</small></p>
  <div id="al">${lista.map(([id, nome]) => `<p style="margin:10px 0"><b>${esc(nome || id)}</b> <small>(${esc(id)})</small>${admins.includes(id) ? ' <b style="color:var(--ok)">administrador</b>' : ''}<br>
    <button data-id="${esc(id)}" data-adm="${admins.includes(id) ? 0 : 1}">${admins.includes(id) ? 'Remover administrador' : 'Tornar administrador'}</button></p>`).join('')}</div>
  <p id="m" role="alert"></p><button id="x">Voltar</button>`;
  $('x').onclick = telaCadastros;
  v.querySelectorAll('#al [data-id]').forEach(b => b.onclick = async () => {
    const r = await enviarOnline('admin', { idAlvo: b.dataset.id, admin: b.dataset.adm === '1' }, $('m'), b);
    if (!r) return;
    await sincronizar();
    telaAdmins();
  });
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

/** Equipamento digitado em qualquer um dos seus números. Devolve [{id, rotulo}] (0, 1 ou vários). */
function acharEquip(tp, texto) {
  if (tp === 'extintor') return acharExtTodos(texto).map(o => ({ id: o.e.ID, rotulo: rotuloBusca(o, texto) }));
  const u = normBusca(texto);
  if (!u) return [];
  const lista = (get('cad', {})[{ mangueira: 'mangueiras', viatura: 'viaturas', pci: 'pci_pontos' }[tp]]) || [];
  const exato = lista.filter(([id]) => normBusca(id) === u);
  const ach = exato.length ? exato : lista.filter(([, t]) => String(t).split(/,\s*/).some(p => normBusca(p) === u));
  return ach.map(([id, t]) => ({ id, rotulo: t }));
}

function telaVincular() {
  v.innerHTML = `<h2>Vincular etiqueta existente</h2>
  <p>Use quando o equipamento já tem QR ou número de fábrica e você quer manter essa etiqueta.</p>
  <label>Tipo<select id="tp"><option value="extintor">Extintor</option><option value="mangueira">Mangueira</option><option value="viatura">Viatura</option><option value="pci">Ponto PCI (botoeira, gerador, bombas)</option></select></label>
  <label>Equipamento (ID, nº, nº do cilindro ou placa)<input id="eq" list="dle" autocomplete="off" placeholder="Digite e escolha na lista"></label><datalist id="dle"></datalist>
  <label>Código da etiqueta<input id="cd" autocomplete="off"></label>
  <p id="m" role="alert"></p><button class="main" id="s">Vincular</button><button id="x">Voltar</button>`;
  const preencher = () => {
    const tp = $('tp').value, cad = get('cad', {});
    $('eq').value = '';
    $('dle').innerHTML = tp === 'extintor' ? opcoesExt() :
      (cad[{ mangueira: 'mangueiras', viatura: 'viaturas', pci: 'pci_pontos' }[tp]] || []).map(([id, t]) => `<option value="${esc(id)}">${esc(t)}</option>`).join('');
  };
  $('tp').onchange = preencher;
  preencher();
  botaoCamera('cd');
  $('x').onclick = telaCadastros;
  $('s').onclick = async () => {
    const m = $('m'), codigo = $('cd').value.trim(), digitado = $('eq').value.trim();
    if (!digitado || !codigo) return m.textContent = 'Informe o equipamento e o código.';
    const cand = acharEquip($('tp').value, digitado);
    if (!cand.length) return m.textContent = 'Equipamento não encontrado. Confira o número ou toque em Atualizar e enviar.';
    if (cand.length > 1) return pedirEscolha(m, digitado, cand, $('eq'));
    const id = cand[0].id;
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
  const lista = get('ext', []);
  const e = lista.find(x => String(x.ID).toUpperCase() === id) ||
    lista.find(x => { const p = String(x.ID_proprio || '').trim().toUpperCase(); return p && p !== 'S/N' && p === alvo; });
  if (e) return { tipo: 'ext', ext: e };
  if ((cad.mangueiras || []).some(m => m[0] === id)) return { tipo: 'mangueira', id };
  if ((cad.viaturas || []).some(m => m[0] === id)) return { tipo: 'viatura', id };
  const L = (cad.locais || []).find(x => String(x[0]).toUpperCase() === alvo);
  if (L) return { tipo: 'local', loc: L };
  for (const t of ((cad.pci || {}).tipos || [])) {
    const p = t.pontos.find(x => String(x[0]).toUpperCase() === id || String(x[0]).toUpperCase() === alvo);
    if (p) return { tipo: 'pci', t, ponto: p };
  }
  return null;
}
function abrirResolvido(r) {
  if (r.tipo === 'ext') inspecao(r.ext);
  else if (r.tipo === 'local') abrirLocal(r.loc);
  else if (r.tipo === 'viatura') checklistViatura(r.id);
  else if (r.tipo === 'pci') rodadaPCI(Object.assign({}, r.t, { pontos: [r.ponto] }));
  else formulario(r.tipo, r.id);
}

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

function formEnvio(pre) {
  const cad = get('cad', {}), res = cad.reservas || {};
  const eq = { extintor: get('ext', []).map(e => [e.ID, e.ID + ', ' + e.Setor + ', ' + e.Local_exato]),
    mangueira: cad.mangueiras || [], viatura: cad.viaturas || [], pci: cad.pci_pontos || [] };
  v.innerHTML = `<h2>Enviar para manutenção</h2>
  <label>Tipo<select id="tp"><option value="extintor">Extintor</option><option value="mangueira">Mangueira</option><option value="viatura">Viatura</option><option value="pci">Ponto PCI (botoeira, gerador, bombas)</option></select></label>
  <label>Equipamento<select id="eqp"></select></label>
  <label>Motivo<select id="mo">${opcoes(MOTIVOS_MNT.map(x => [x, x]))}</select></label>
  <label>Fornecedor ou destino<input id="fo"></label>
  <label>Nº da OS ou nota (opcional)<input id="os"></label>
  <div id="dv" hidden class="alerta atencao"><b>Não há reserva equivalente em estoque.</b> Só nesse caso é permitido instalar outra especificação.
    <label style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="dvc" style="width:auto;margin:0"> Instalar mesmo assim outra especificação (desvio)</label></div>
  <label>Reserva instalada no lugar (opcional)<select id="rs"></select></label>
  <p id="dvw" role="alert" class="alerta pare" hidden></p>
  <label>Previsão de retorno (opcional)<input id="pv" type="date"></label>
  <label>Observação (opcional)<textarea id="ob" rows="2" maxlength="500"></textarea></label>
  <p id="m" role="alert"></p><button class="main" id="s">Registrar envio</button><button id="x">Voltar</button>`;
  const reservas = () => {
    const tp = $('tp').value;
    let lista = res[tp] || [], aviso = '', semEquiv = false;
    if (tp === 'extintor' && $('eqp').value) {
      const e = acharExt($('eqp').value), [t, c] = e ? exigenciaDeExt(e) : ['', ''];
      if (t) {
        const eqv = r => atendeExigencia(t, c, { Tipo: r[2], Capacidade: r[3] }), valida = r => !dataVencida(r[4]);
        const boas = lista.filter(r => eqv(r) && valida(r));
        if (boas.length) { lista = boas; aviso = 'Só aparecem reservas de ' + (t + ' ' + c).trim() + ' com recarga em dia.'; }
        else {
          semEquiv = true;
          lista = $('dvc').checked ? lista.map(r => [r[0], r[1] + (eqv(r) ? ' (recarga vencida)' : ' (ESPECIFICAÇÃO DIFERENTE: ' + (r[2] + ' ' + r[3]).trim() + ')'), r[2], r[3], r[4]])
            .sort((x, y) => x[1].includes('(') - y[1].includes('(')) : [];
          aviso = 'Sem reserva equivalente com recarga em dia: ' + (t + ' ' + c).trim() + '.';
        }
      }
    }
    $('dv').hidden = !semEquiv || !(res[tp] || []).length;
    if (!semEquiv) $('dvc').checked = false;
    $('rs').innerHTML = opcoes(lista, lista.length ? 'Sem reserva' : (semEquiv ? 'Sem reserva (nenhuma equivalente)' : 'Sem reserva'));
    $('rs').title = aviso;
    avisoDesvio();
  };
  const avisoDesvio = () => {
    const w = $('dvw'), e = $('tp').value === 'extintor' ? acharExt($('eqp').value) : null, r = ((res.extintor || []).find(x => x[0] === $('rs').value));
    w.hidden = true;
    if (!$('dvc').checked || !e || !r) return;
    const [t, c] = exigenciaDeExt(e);
    if (atendeExigencia(t, c, { Tipo: r[2], Capacidade: r[3] })) return;
    w.hidden = false;
    w.textContent = 'ATENÇÃO: você está FORA DA ESPECIFICAÇÃO. Este ponto exige ' + (t + ' ' + c).trim() + ' e você vai instalar ' + (r[2] + ' ' + r[3]).trim() +
      '. Isso contraria a carga de incêndio definida pela engenharia de segurança. O desvio fica registrado em seu nome (' + cfg.bombeiro + ') e aparece no painel da Segurança do trabalho.';
  };
  const montar = () => {
    $('eqp').innerHTML = opcoes(eq[$('tp').value]);
    reservas();
  };
  $('tp').onchange = montar;
  $('eqp').onchange = reservas; $('dvc').onchange = reservas; $('rs').onchange = avisoDesvio;
  montar();
  if (pre) {
    $('tp').value = pre.tipo; montar();
    $('eqp').value = pre.id; reservas(); $('mo').value = pre.motivo || '';
    if (pre.reserva) $('rs').value = pre.reserva;
    if (pre.obs) $('ob').value = pre.obs;
  }
  $('x').onclick = telaManutencao;
  $('s').onclick = async () => {
    const m = $('m');
    if (!$('eqp').value || !$('mo').value || !$('fo').value.trim()) {
      return m.textContent = 'Escolha o equipamento, o motivo e informe o fornecedor.';
    }
    const r = await enviarOnline('manutencao', { tipo: $('tp').value, id: $('eqp').value, motivo: $('mo').value,
      fornecedor: $('fo').value.trim(), os: $('os').value.trim(), reserva: $('rs').value, foraEspecificacao: !$('dv').hidden && $('dvc').checked,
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
  <label>Nova validade (recarga ou teste; em branco para ponto PCI)<input id="nv" type="date"></label>
  <label>Ano do próximo teste hidrostático (extintor, opcional)<input id="th" inputmode="numeric"></label>
  <label>Observação (opcional)<textarea id="ob" rows="2" maxlength="500"></textarea></label>
  <p id="m" role="alert"></p><button class="main" id="s">Registrar retorno</button><button id="x">Voltar</button>`;
  $('x').onclick = telaManutencao;
  $('s').onclick = async () => {
    const m = $('m'), baixa = $('rs').value.startsWith('Baixado');
    if (!$('rg').value) return m.textContent = 'Escolha o envio.';
    const r = await enviarOnline('retorno', { idRegistro: $('rg').value, resultado: $('rs').value,
      novaValidade: $('nv').value, novoTH: $('th').value.trim(), observacao: $('ob').value.trim() }, m, $('s'));
    if (!r) return;
    m.textContent = 'Retorno registrado.';
    sincronizar();
  };
}


// ---------- Checklist diário das viaturas ----------
function acaoDe(d) {
  if (d.modulo === 'checklist_viatura') return 'checklist';
  if (d.modulo === 'pci') return 'pci';
  if (d.modulo === 'ocorrencia' && d.campos && d.campos.Categoria !== undefined) return 'ocorrencia';
  return d.modulo ? 'registrar' : 'peso' in d ? 'pesar' : 'inspecionar';
}

function telaChecklist() {
  const cad = get('cad', {}), tipos = cad.viatura_tipo || {}, itens = cad.checklist || {};
  const lista = (cad.viaturas || []).filter(([id]) => tipos[id] && (itens[tipos[id]] || []).length);
  if (!(cad.capacidades || {}).checklist) {
    aviso = 'O servidor ainda não tem o checklist. Publique a nova versão do Apps Script e use Atualizar e enviar.'; return estado();
  }
  const nomesTipos = Object.keys(itens);
  const comTipo = (cad.viaturas || []).filter(([id]) => tipos[id]);
  let motivo = 'Nenhuma viatura pronta.';
  if (!nomesTipos.length) motivo = 'A planilha não tem os itens do checklist. No Google Planilhas, use o menu Brigada > Configurar checklist das viaturas, depois toque em Atualizar e enviar.';
  else if (!(cad.viaturas || []).length) motivo = 'Nenhuma viatura em serviço cadastrada. Veja a aba Viaturas (coluna Ativo e Situação).';
  else if (!comTipo.length) motivo = 'Nenhuma viatura tem Tipo_checklist. Na aba Viaturas, preencha a coluna com um destes textos exatos: ' + nomesTipos.join(' ou ') + '. Depois toque em Atualizar e enviar.';
  else motivo = 'O tipo escrito na planilha (' + [...new Set(comTipo.map(([id]) => tipos[id]))].join(', ') + ') não bate com os tipos de Checklist_Itens (' + nomesTipos.join(', ') + ').';
  v.innerHTML = '<h2>Checklist diário da viatura</h2>' + (lista.length
    ? lista.map(([id, t]) => `<button class="main" data-v="${esc(id)}">${esc(t)} (${esc(tipos[id])})</button>`).join('')
    : '<p>' + esc(motivo) + '</p>') +
    '<button id="x">Menu</button>';
  v.querySelectorAll('[data-v]').forEach(b => b.onclick = () => checklistViatura(b.dataset.v));
  $('x').onclick = menu;
}

function checklistViatura(idViatura) {
  const cad = get('cad', {}), tipo = (cad.viatura_tipo || {})[idViatura], itens = (cad.checklist || {})[tipo] || [];
  if (!tipo || !itens.length) { aviso = 'Viatura sem checklist configurado: ' + idViatura; return estado(); }
  const nome = ((cad.viaturas || []).find(x => x[0] === idViatura) || [idViatura, idViatura])[1];
  const resp = {};
  v.innerHTML = `<h2>${esc(nome)}</h2><p><small>${esc(tipo)}. Itens com PARE: se irregulares, o equipamento deve ir IMEDIATAMENTE para manutenção.</small></p>
  <p id="prog" role="status"></p>` + itens.map(([n, desc, grupo]) => `
  <fieldset data-n="${n}" class="${grupo === 'PARE' ? 'pare' : ''}">
    <legend>${n}${grupo === 'PARE' ? ' <strong class="tag-pare">PARE</strong>' : ''}</legend>
    <div>${esc(desc)}</div>
    <button type="button" data-r="R">Regular</button> <button type="button" data-r="I">Irregular</button>
    <div class="det" hidden>
      <label>O que está errado<textarea rows="2" maxlength="300"></textarea></label>
      <label>Foto (obrigatória)<input type="file" accept="image/*" capture="environment"></label>
    </div></fieldset>`).join('') +
    `<button type="button" id="todos">Marcar os que faltam como Regular</button>
    <label>Observação geral (opcional)<textarea id="og" rows="2" maxlength="300"></textarea></label>
    <p id="m" role="alert"></p><button class="main" id="s">Salvar checklist</button><button id="x">Voltar</button>`;
  const pintar = f => {
    const r = resp[f.dataset.n];
    f.querySelectorAll('[data-r]').forEach(b => {
      const on = b.dataset.r === r;
      b.style.fontWeight = on ? '700' : '400';
      b.style.background = on ? (r === 'I' ? '#a3212d' : '#1f7a4a') : '';
      b.style.color = on ? '#fff' : '';
    });
    f.querySelector('.det').hidden = r !== 'I';
  };
  const progresso = () => $('prog').textContent = Object.keys(resp).length + ' de ' + itens.length + ' itens respondidos';
  v.querySelectorAll('fieldset').forEach(f => f.querySelectorAll('[data-r]').forEach(b => b.onclick = () => {
    resp[f.dataset.n] = b.dataset.r; pintar(f); progresso();
  }));
  $('todos').onclick = () => {
    v.querySelectorAll('fieldset').forEach(f => { if (!resp[f.dataset.n]) { resp[f.dataset.n] = 'R'; pintar(f); } });
    progresso();
  };
  progresso();
  $('x').onclick = telaChecklist;
  $('s').onclick = async () => {
    const m = $('m'), respostas = [];
    for (const [n, desc, grupo] of itens) {
      const r = resp[n], f = v.querySelector(`fieldset[data-n="${n}"]`);
      if (!r) { f.scrollIntoView(); return m.textContent = 'Responda o item ' + n + '.'; }
      if (r === 'R') { respostas.push({ n, r }); continue; }
      const obs = f.querySelector('textarea').value.trim(), arq = f.querySelector('input').files[0];
      if (!obs) { f.scrollIntoView(); return m.textContent = 'Item ' + n + ': descreva o problema.'; }
      if (!arq) { f.scrollIntoView(); return m.textContent = 'Item ' + n + ': tire a foto.'; }
      respostas.push({ n, r, obs, foto: arq });
    }
    $('s').disabled = true;
    m.textContent = 'Salvando...';
    const irregulares = respostas.filter(x => x.r === 'I').map(x => x.n);
    const pare = irregulares.filter(n => (itens.find(i => i[0] === n) || [])[2] === 'PARE');
    try {
      for (const x of respostas) if (x.foto) x.foto = await comprimir(x.foto);
      const d = { id: crypto.randomUUID(), modulo: 'checklist_viatura', dataHora: new Date().toISOString(),
        idViatura, idBombeiro: cfg.bombeiro, respostas, observacao: $('og').value.trim() };
      await fila('readwrite', s => s.put(d));
      await sincronizar();
      const pendente = await fila('readonly', s => s.get(d.id));
      resultadoChecklist(idViatura, nome, irregulares, pare, !!pendente);
    } catch (e) {
      $('s').disabled = false;
      m.textContent = 'Não foi possível salvar no aparelho: ' + (e.message || e);
    }
  };
}

function resultadoChecklist(idViatura, nome, irregulares, pare, pendente) {
  const envio = pendente ? 'Salvo no aparelho. Será enviado quando houver sinal.' : 'Enviado para a planilha.';
  v.innerHTML = `<h2>${esc(nome)}</h2><p>${envio}</p>` + (pare.length
    ? `<div role="alert" class="alerta pare">
        <strong>PARE: item(ns) ${pare.join(', ')} irregular(es).</strong><br>
        Encaminhe a viatura IMEDIATAMENTE para manutenção e avise o líder.</div>
       <button class="main" id="mn">Enviar a viatura para manutenção agora</button>`
    : irregulares.length
      ? `<div role="alert" class="alerta atencao">
          <strong>ATENÇÃO: item(ns) ${irregulares.join(', ')} irregular(es).</strong><br>
          Comunique ao líder e encaminhe para manutenção na primeira oportunidade.</div>`
      : '<p><strong>Tudo regular.</strong></p>') + '<button id="x">Menu</button>';
  if (pare.length) $('mn').onclick = () => formEnvio({ tipo: 'viatura', id: idViatura, motivo: 'Defeito',
    obs: 'Checklist diário: item(ns) PARE ' + pare.join(', ') });
  $('x').onclick = menu;
}

// ---------- Controle de uso de veículos (identificação por PIN) ----------
let sessaoUso = null;   // só na memória: {usuario, pin}; some ao fechar o app

async function usoChamar(op, extra, m, botao) {
  if (!navigator.onLine) { m.textContent = 'Precisa de internet.'; return null; }
  if (botao) botao.disabled = true;
  m.textContent = 'Aguarde...';
  try {
    const r = await api({ acao: 'uso', dados: { op, token: crypto.randomUUID(), ...(sessaoUso || {}), ...extra } });
    if (!r.ok) throw new Error(r.erro);
    return r;
  } catch (e) {
    if (botao) botao.disabled = false;
    m.textContent = 'Não registrado: ' + e.message;
    return null;
  }
}

async function telaUso() {
  sessaoUso = null;
  if (!(get('cad', {}).capacidades || {}).uso) {
    aviso = 'O servidor ainda não tem o controle de uso. Publique a nova versão do Apps Script e use Atualizar e enviar.'; return estado();
  }
  v.innerHTML = '<h2>Controle de uso de veículos</h2><p id="m" role="status">Carregando usuários...</p>';
  const r = await usoChamar('usuarios', {}, $('m'));
  if (!r) { v.insertAdjacentHTML('beforeend', '<button id="x">Menu</button>'); $('x').onclick = menu; return; }
  v.innerHTML = `<h2>Controle de uso de veículos</h2>
  <label>Seu nome<select id="us">${opcoes(r.usuarios, 'Escolha')}</select></label>
  <label>PIN<input id="pn" type="password" inputmode="numeric" maxlength="6" autocomplete="off"></label>
  <p id="m" role="alert"></p><button class="main" id="s">Entrar</button><button id="x">Menu</button>`;
  $('x').onclick = menu;
  $('s').onclick = async () => {
    if (!$('us').value || !$('pn').value) return $('m').textContent = 'Escolha o nome e digite o PIN.';
    sessaoUso = { usuario: $('us').value, pin: $('pn').value };
    const l = await usoChamar('login', {}, $('m'), $('s'));
    if (!l) { sessaoUso = null; $('pn').value = ''; return; }
    painelUso(l);
  };
}

const ROTULO_VISTO = { portaria_saida: 'Dar visto da portaria (saída)', portaria_retorno: 'Dar visto da portaria (retorno)',
  transporte: 'Dar visto do transporte', sco: 'Dar visto do SCO' };
const PERFIL_VISTO = { portaria_saida: 'Portaria', portaria_retorno: 'Portaria', transporte: 'Transporte', sco: 'SCO' };

function painelUso(l, mensagem) {
  const u = l.usuario, ehCondutor = u.perfis.includes('Condutor');
  const card = t => `<div class="cartao${t.defeito ? ' defeito' : ''}">
    <strong>${esc(t.id)}</strong> ${esc(t.viatura)} ${esc(t.placa)}<br>
    ${esc(t.condutor)} para ${esc(t.destino)} (${esc(t.motivo)})<br>
    Saída ${esc(t.saida)}, km ${esc(t.kmSaida)}${t.retornado ? '. Retorno ' + esc(t.retorno) + ', km ' + esc(t.kmRetorno) : ''}<br>
    <em>${esc(t.status)}</em>${t.defeito ? ' <strong class="tag-pare">VEÍCULO COM DEFEITO</strong>' : ''}
    ${ehCondutor && !t.retornado && t.condutorId === u.id ? `<br><button class="main" data-ret="${esc(t.id)}">Registrar retorno</button>` : ''}
    ${t.pend.filter(k => u.perfis.includes(PERFIL_VISTO[k]) && (k === 'portaria_saida' || t.retornado))
      .map(k => `<br><button class="main" data-vi="${k}|${esc(t.id)}">${ROTULO_VISTO[k]}</button>`).join('')}
    </div>`;
  v.innerHTML = `<h2>${esc(u.nome)}</h2><p><small>Perfil: ${esc(u.perfis.join(', '))}</small></p>` +
    (ehCondutor ? '<button class="main" id="ns">Nova saída de veículo</button>' : '') +
    '<h3>Em aberto</h3>' + (l.abertos.length ? l.abertos.map(card).join('') : '<p>Nada em aberto.</p>') +
    '<p id="m" role="alert"></p><button id="at">Atualizar lista</button><button id="tp">Trocar meu PIN</button><button id="sx">Sair</button>';
  if (mensagem) $('m').textContent = mensagem;
  const recarregar = async () => { const n = await usoChamar('login', {}, $('m')); if (n) painelUso(n); };
  if (ehCondutor) $('ns').onclick = () => formSaidaUso(l);
  v.querySelectorAll('[data-ret]').forEach(b => b.onclick = () => formRetornoUso(l, l.abertos.find(t => t.id === b.dataset.ret)));
  v.querySelectorAll('[data-vi]').forEach(b => b.onclick = async () => {
    const [k, id] = b.dataset.vi.split('|');
    if (!confirm(ROTULO_VISTO[k] + ' em ' + id + '?')) return;
    const r = await usoChamar('visto_' + k, { idRegistro: id }, $('m'), b);
    if (!r) return;
    const n = await usoChamar('login', {}, $('m'));
    if (n) painelUso(n, 'Visto registrado em ' + id + '.');
  });
  $('at').onclick = recarregar;
  $('tp').onclick = () => formTrocarPin(l);
  $('sx').onclick = () => { sessaoUso = null; menu(); };
}

function formSaidaUso(l) {
  v.innerHTML = `<h2>Nova saída</h2>
  <label>Veículo<select id="vt">${opcoes(l.viaturas)}</select></label>
  <label>Destino / localidade<input id="de" maxlength="120"></label>
  <label>Motivo<input id="mo" maxlength="120"></label>
  <label>Seção<input id="se" maxlength="80" value="${esc(l.usuario.setor)}"></label>
  <label>Acompanhante(s) (opcional)<input id="ac" maxlength="120"></label>
  <label>Mercadorias a serem retiradas / outros (opcional)<input id="me" maxlength="200"></label>
  <label>Km de saída<input id="km" inputmode="decimal"></label>
  <p id="m" role="alert"></p><button class="main" id="s">Registrar saída</button><button id="x">Voltar</button>`;
  $('x').onclick = () => painelUso(l);
  $('s').onclick = async () => {
    const m = $('m');
    if (!$('vt').value || !$('de').value.trim() || !$('mo').value.trim() || !$('km').value.trim()) {
      return m.textContent = 'Escolha o veículo e preencha destino, motivo e km.';
    }
    const r = await usoChamar('saida', { idViatura: $('vt').value, destino: $('de').value, motivo: $('mo').value, secao: $('se').value,
      acompanhantes: $('ac').value, mercadorias: $('me').value, kmSaida: $('km').value }, m, $('s'));
    if (!r) return;
    const n = await usoChamar('login', {}, m);
    if (n) painelUso(n, 'Saída registrada: ' + r.id + '. A portaria dá o visto na saída.');
  };
}

function formRetornoUso(l, t) {
  v.innerHTML = `<h2>Retorno de ${esc(t.id)}</h2><p>${esc(t.viatura)} ${esc(t.placa)}. Km de saída: ${esc(t.kmSaida)}.</p>
  <label>Km de retorno<input id="km" inputmode="decimal"></label>
  <label><input type="checkbox" id="df"> Veículo com defeito</label>
  <label id="dl" hidden>Descreva o defeito<textarea id="dt" rows="3" maxlength="300"></textarea></label>
  <p id="m" role="alert"></p><button class="main" id="s">Registrar retorno</button><button id="x">Voltar</button>`;
  $('df').onchange = () => $('dl').hidden = !$('df').checked;
  $('x').onclick = () => painelUso(l);
  $('s').onclick = async () => {
    const m = $('m');
    if (!$('km').value.trim()) return m.textContent = 'Informe o km de retorno.';
    const defeito = $('df').checked;
    const r = await usoChamar('retorno', { idRegistro: t.id, kmRetorno: $('km').value, defeito, defeitoTexto: $('dt').value }, m, $('s'));
    if (!r) return;
    const n = await usoChamar('login', {}, m);
    if (n) painelUso(n, r.defeito ? 'Retorno registrado. A brigada foi avisada do defeito e fará o checklist da viatura.' : 'Retorno registrado.');
  };
}

function formTrocarPin(l) {
  v.innerHTML = `<h2>Trocar meu PIN</h2><label>Novo PIN (4 a 6 números)<input id="np" type="password" inputmode="numeric" maxlength="6" autocomplete="off"></label>
  <p id="m" role="alert"></p><button class="main" id="s">Trocar</button><button id="x">Voltar</button>`;
  $('x').onclick = () => painelUso(l);
  $('s').onclick = async () => {
    const m = $('m'), novo = $('np').value.trim();
    if (!/^\d{4,6}$/.test(novo)) return m.textContent = 'Use de 4 a 6 números.';
    const r = await usoChamar('trocar_pin', { novoPin: novo }, m, $('s'));
    if (!r) return;
    sessaoUso.pin = novo;
    m.textContent = 'PIN trocado.';
  };
}

function formUsuario() {
  v.innerHTML = `<h2>Novo usuário do controle de uso</h2>
  <label>Nome<input id="nm" maxlength="80"></label>
  <label>Matrícula<input id="mt" maxlength="20"></label>
  <label>Seção / setor<input id="st" maxlength="80"></label>
  <fieldset><legend>Perfil (pode marcar mais de um)</legend>
  ${['Condutor', 'Portaria', 'Transporte', 'SCO', 'Brigada'].map(p => `<label><input type="checkbox" class="pf" value="${p}"> ${p}</label>`).join('')}</fieldset>
  <label>PIN inicial (4 a 6 números)<input id="pn" type="password" inputmode="numeric" maxlength="6" autocomplete="off"></label>
  <p id="m" role="alert"></p><button class="main" id="s">Cadastrar</button><button id="x">Voltar</button>`;
  $('x').onclick = telaCadastros;
  $('s').onclick = async () => {
    const m = $('m'), perfis = [...v.querySelectorAll('.pf:checked')].map(c => c.value);
    if (!$('nm').value.trim() || !$('mt').value.trim() || !perfis.length || !/^\d{4,6}$/.test($('pn').value)) {
      return m.textContent = 'Preencha nome, matrícula, escolha um perfil e um PIN de 4 a 6 números.';
    }
    const r = await enviarOnline('usuario', { op: 'cadastrar', campos: { Nome: $('nm').value, Matricula: $('mt').value,
      Setor: $('st').value, Perfil: perfis.join(','), PIN: $('pn').value } }, m, $('s'));
    if (r) { m.textContent = 'Usuário cadastrado: ' + r.id + '. Entregue o PIN pessoalmente e peça para trocá-lo.'; $('pn').value = ''; }
  };
}

async function formRedefinirPin() {
  v.innerHTML = '<h2>Redefinir PIN</h2><p id="m" role="status">Carregando...</p>';
  const r = await usoChamar('usuarios', {}, $('m'));
  if (!r) { v.insertAdjacentHTML('beforeend', '<button id="x">Voltar</button>'); $('x').onclick = telaCadastros; return; }
  v.innerHTML = `<h2>Redefinir PIN</h2><label>Usuário<select id="us">${opcoes(r.usuarios)}</select></label>
  <label>Novo PIN (4 a 6 números)<input id="pn" type="password" inputmode="numeric" maxlength="6" autocomplete="off"></label>
  <p id="m" role="alert"></p><button class="main" id="s">Redefinir</button><button id="x">Voltar</button>`;
  $('x').onclick = telaCadastros;
  $('s').onclick = async () => {
    const m = $('m');
    if (!$('us').value || !/^\d{4,6}$/.test($('pn').value)) return m.textContent = 'Escolha o usuário e um PIN de 4 a 6 números.';
    const x = await enviarOnline('usuario', { op: 'redefinir_pin', idUsuario: $('us').value, pin: $('pn').value }, m, $('s'));
    if (x) { m.textContent = 'PIN redefinido.'; $('pn').value = ''; }
  };
}

// ---------- Inspeções PCI (gerador, botoeiras do alarme, casa de bombas, outros) ----------
function telaPCI() {
  const cad = get('cad', {}), tipos = (cad.pci || {}).tipos || [];
  if (!(cad.capacidades || {}).pci) {
    aviso = 'O servidor ainda não tem as inspeções PCI. Publique a nova versão do Apps Script e use Atualizar e enviar.'; return estado();
  }
  // Agrupa por sistema (botoeiras, hidrantes, pranchas, gerador e bombas) e, dentro de cada um, ALA-1 antes de ALA-2
  const GRUPOS_PCI = [['Alarme de incêndio', /^Botoeira/], ['Hidrantes e abrigos de mangueiras', /^Hidrantes/], ['Pranchas rígidas', /^Prancha/],
    ['Gerador e casa de bombas', /^(Gerador|Casa de bombas)/]];
  const rotuloPci = t => t === 'Botoeira de alarme' ? 'Botoeiras de alarme ALA-1' : t;
  const ala = t => (/ALA-(\d)/.exec(rotuloPci(t)) || [0, 9])[1];
  const idx = tipos.map((t, i) => i);
  const gr = GRUPOS_PCI.map(([nome, re]) => [nome, idx.filter(i => re.test(tipos[i].tipo))]);
  const outros = idx.filter(i => !GRUPOS_PCI.some(([, re]) => re.test(tipos[i].tipo)));
  if (outros.length) gr.push(['Outras inspeções', outros]);
  const bloco = ([nome, is]) => {
    if (!is.length) return '';
    is.sort((a, b) => ala(tipos[a].tipo) - ala(tipos[b].tipo) || a - b);
    const tot = is.reduce((s, i) => s + tipos[i].pontos.length, 0), fe = is.reduce((s, i) => s + tipos[i].pontos.filter(p => p[6]).length, 0);
    return `<h3 style="margin:18px 0 6px">${esc(nome)} <small>(${fe} de ${tot} no período)</small></h3>` + is.map(i => {
      const t = tipos[i], feitos = t.pontos.filter(p => p[6]).length;
      return `<button class="main" data-i="${i}">${esc(rotuloPci(t.tipo))}${t.frequencia === 'Semanal' ? ' (semanal)' : ''}<br><small>${feitos} de ${t.pontos.length} inspecionados ${t.frequencia === 'Semanal' ? 'nesta semana' : 'no mês'}</small></button>`;
    }).join('');
  };
  v.innerHTML = '<h2>Inspeções PCI</h2>' + (tipos.length ? gr.map(bloco).join('') : '<p>Nenhum tipo configurado. Na planilha, use Brigada > Configurar inspeções PCI e depois toque em Atualizar e enviar.</p>') +
    '<button id="x">Menu</button>';
  v.querySelectorAll('[data-i]').forEach(b => b.onclick = () => rodadaPCI(tipos[Number(b.dataset.i)]));
  $('x').onclick = menu;
}

function rodadaPCI(t) {
  const resp = {};   // resp[idPonto][n] = 'S' | 'N' | 'NA'
  const unico = t.pontos.length === 1;
  v.innerHTML = `<h2>${esc(t.tipo)}</h2>` + (t.aviso ? `<div class="alerta atencao">${esc(t.aviso)}</div>` : '') +
    (t.pedeTecnico ? '<label>Técnico de manutenção que acompanha<input id="tc" maxlength="80"></label>' : '') +
    '<p id="prog" role="status"></p>' + (t.pontos.length > 8 ? `<div class="cartao"><label>Filtrar por número ou local<input id="flt" type="search" autocomplete="off" placeholder="ex.: DEX, COS, 24"></label>
      <label><input type="checkbox" id="ocf"> Ocultar o que já foi feito ${t.frequencia === 'Semanal' ? 'nesta semana' : 'neste mês'}</label>
      <small>Esta inspeção pode ser feita em vários dias e por mais de um bombeiro. Salve só os pontos que você fez; os outros ficam para depois.</small></div>` : '') + t.pontos.map(p => `
    <section class="cartao" data-p="${esc(p[0])}">
      <h3>${esc(p[1])}</h3><small>${esc(p[0])}${p[3] ? ' · ' + esc(p[3]) : ''}${p[4] ? ' · ' + esc(p[4]) : ''}${p[5] === 'Em manutenção' ? ' · EM MANUTENÇÃO' : ''}${p[6] ? ' · já feito ' + (t.frequencia === 'Semanal' ? 'nesta semana' : 'neste mês') : ''}</small>
      <div><button type="button" data-tudo>${unico ? 'Marcar o que falta como S' : 'Tudo conforme (S)'}</button>
      ${unico ? '' : '<button type="button" data-det>Detalhar</button>'}</div>
      <p class="st vazio"></p>
      <div class="det" ${unico ? '' : 'hidden'}>
        ${t.itens.map(([n, desc]) => `<fieldset data-n="${n}"><legend>${n}</legend><div>${esc(desc)}</div>
          <button type="button" data-r="S">S</button> <button type="button" data-r="N">N</button> <button type="button" data-r="NA">NA</button>
          <div class="nd" hidden><label>O que está errado<textarea rows="2" maxlength="300"></textarea></label>
          <label>Foto (obrigatória)<input type="file" accept="image/*" capture="environment"></label></div></fieldset>`).join('')}
        ${t.medicoes.map(([n, rot, fmt]) => `<label>${esc(rot)}<input data-med="${n}" data-fmt="${fmt}" ${fmt === 'hora' ? 'type="time"' : 'inputmode="' + (fmt === 'duracao' ? 'numeric' : fmt === 'numero' ? 'decimal' : 'text') + '" autocomplete="off"'} ${fmt === 'duracao' ? 'placeholder="MM:SS"' : fmt === 'horimetro' ? 'placeholder="HH:MM ou número"' : ''}></label>`).join('')}
      </div></section>`).join('') +
    `<label>Observação geral (opcional)<textarea id="og" rows="2" maxlength="300"></textarea></label>
    <p id="m" role="alert"></p><button class="main" id="s">Salvar inspeção</button><button id="x">Voltar</button>`;

  // Tempo MM:SS: teclado numérico, e os dois pontos entram sozinhos (digite 0009 e vira 00:09).
  v.querySelectorAll('[data-fmt=duracao]').forEach(el => el.addEventListener('input', () => {
    const d = el.value.replace(/\D/g, '').slice(0, 5);
    el.value = d.length > 2 ? d.slice(0, -2) + ':' + d.slice(-2) : d;
  }));
  const sec = id => v.querySelector(`section[data-p="${id}"]`);
  const completo = id => {
    const r = resp[id] || {};
    const faltam = t.itens.filter(([n, , ob]) => ob && !r[n]).length;
    return { faltam, ok: faltam === 0 };
  };
  const pintar = id => {
    const s = sec(id), r = resp[id] || {};
    s.querySelectorAll('fieldset').forEach(f => {
      const x = r[f.dataset.n];
      f.querySelectorAll('[data-r]').forEach(b => {
        const on = b.dataset.r === x;
        b.style.background = on ? (x === 'N' ? '#a3212d' : x === 'NA' ? '#4a5878' : '#1f7a4a') : '';
        b.style.color = on ? '#fff' : '';
        b.style.fontWeight = on ? '700' : '';
      });
      f.querySelector('.nd').hidden = x !== 'N';
    });
    const c = completo(id), tocou = Object.keys(r).length > 0;
    s.querySelector('.st').textContent = !tocou ? 'Ainda não inspecionado' : c.ok ? 'Itens completos' : c.faltam + ' item(ns) sem resposta';
  };
  const progresso = () => {
    const feitos = t.pontos.filter(p => completo(p[0]).ok && Object.keys(resp[p[0]] || {}).length).length;
    $('prog').textContent = feitos + ' de ' + t.pontos.length + ' pontos completos';
  };
  t.pontos.forEach(p => { resp[p[0]] = {}; });
  v.querySelectorAll('section').forEach(s => {
    const id = s.dataset.p;
    s.querySelector('[data-tudo]').onclick = () => {
      t.itens.forEach(([n]) => { if (!resp[id][n]) resp[id][n] = 'S'; });
      pintar(id); progresso();
    };
    const det = s.querySelector('[data-det]');
    if (det) det.onclick = () => { const d = s.querySelector('.det'); d.hidden = !d.hidden; };
    s.querySelectorAll('fieldset').forEach(f => f.querySelectorAll('[data-r]').forEach(b => b.onclick = () => {
      resp[id][f.dataset.n] = b.dataset.r; pintar(id); progresso();
    }));
    pintar(id);
  });
  progresso();
  const filtrar = () => {
    const q = (($('flt') || {}).value || '').trim().toLowerCase(), oc = !!($('ocf') || {}).checked;
    t.pontos.forEach(p => { sec(p[0]).hidden = (oc && !!p[6]) || (!!q && !(String(p[0]) + ' ' + p[1] + ' ' + (p[2] || '') + ' ' + (p[3] || '')).toLowerCase().includes(q)); });
  };
  if ($('flt')) { $('flt').oninput = filtrar; $('ocf').onchange = filtrar; $('ocf').checked = t.pontos.some(p => p[6]); filtrar(); }
  $('x').onclick = telaPCI;

  $('s').onclick = async () => {
    const m = $('m'), pontos = [];
    const tecnico = t.pedeTecnico ? $('tc').value.trim() : '';
    if (t.pedeTecnico && !tecnico) return m.textContent = 'Informe o nome do técnico de manutenção.';
    for (const p of t.pontos) {
      const id = p[0], r = resp[id], s = sec(id);
      if (!Object.keys(r).length) continue;                     // ponto não tocado: fica de fora
      const c = completo(id);
      if (!c.ok) { s.scrollIntoView(); s.querySelector('.det').hidden = false; return m.textContent = p[1] + ' (' + id + '): faltam ' + c.faltam + ' item(ns).'; }
      const respostas = [];
      for (const [n] of t.itens) {
        const f = s.querySelector(`fieldset[data-n="${n}"]`);
        if (r[n] !== 'N') { respostas.push({ n, r: r[n] }); continue; }
        const obs = f.querySelector('textarea').value.trim(), arq = f.querySelector('input').files[0];
        if (!obs) { s.querySelector('.det').hidden = false; f.scrollIntoView(); return m.textContent = id + ' item ' + n + ': descreva o problema.'; }
        if (!arq) { s.querySelector('.det').hidden = false; f.scrollIntoView(); return m.textContent = id + ' item ' + n + ': tire a foto.'; }
        respostas.push({ n, r: 'N', obs, foto: arq });
      }
      const medicoes = [];
      for (const [n, rot, fmt, obrig] of t.medicoes) {
        const val = s.querySelector(`[data-med="${n}"]`).value.trim();
        if (!val && obrig) { s.querySelector('.det').hidden = false; return m.textContent = id + ': preencha "' + rot + '".'; }
        const fm = s.querySelector(`[data-med="${n}"]`).dataset.fmt, F = FORMATOS_PCI_APP[fm];
        if (val && F && !F[0].test(val)) { s.querySelector('.det').hidden = false; return m.textContent = id + ': "' + rot + '" deve ser ' + F[1] + '.'; }
        if (val) medicoes.push({ n, valor: val });
      }
      pontos.push({ idPonto: id, respostas, medicoes });
    }
    if (!pontos.length) return m.textContent = 'Responda os itens de pelo menos um ponto.';
    $('s').disabled = true;
    m.textContent = 'Salvando...';
    try {
      for (const p of pontos) for (const x of p.respostas) if (x.foto) x.foto = await comprimir(x.foto);
      const d = { id: crypto.randomUUID(), modulo: 'pci', dataHora: new Date().toISOString(), idBombeiro: cfg.bombeiro,
        tipo: t.tipo, tecnico, observacao: $('og').value.trim(), pontos };
      await fila('readwrite', s => s.put(d));
      await sincronizar();
      const pendente = await fila('readonly', s => s.get(d.id));
      pontos.forEach(p => { const q = t.pontos.find(y => y[0] === p.idPonto); if (q) q[6] = true; });
      resultadoPCI(t, pontos.map(p => ({ id: p.idPonto, ns: p.respostas.filter(x => x.r === 'N').map(x => x.n) })), !!pendente);
    } catch (e) {
      $('s').disabled = false;
      m.textContent = 'Não foi possível salvar no aparelho: ' + (e.message || e);
    }
  };
}

function resultadoPCI(t, lista, pendente) {
  const nome = id => (t.pontos.find(p => p[0] === id) || [id, id])[1];
  const comN = lista.filter(x => x.ns.length);
  v.innerHTML = `<h2>${esc(t.tipo)}</h2><p>${pendente ? 'Salvo no aparelho. Será enviado quando houver sinal.' : 'Enviado para a planilha.'}
    ${lista.length} ponto(s) registrado(s).</p>` + (comN.length
    ? `<div role="alert" class="alerta pare"><strong>Não conformidade (N): ação imediata, acionar a manutenção técnica.</strong>
       ${comN.map(x => `<br>${esc(nome(x.id))} (${esc(x.id)}): item(ns) ${x.ns.join(', ')}`).join('')}</div>
       ${comN.map(x => `<button class="main" data-mn="${esc(x.id)}">Enviar ${esc(x.id)} para manutenção</button>`).join('')}`
    : '<p><strong>Tudo conforme.</strong></p>') +
    (lista.length < t.pontos.length ? `<p class="vazio">Faltam ${t.pontos.length - lista.length} ponto(s) neste tipo. Você pode inspecioná-los depois.</p>` : '') +
    ((t.tipo === 'Gerador de emergência' || /^Prancha rígida/.test(t.tipo) || /^Hidrantes e abrigos/.test(t.tipo) || /^Botoeiras? de alarme/.test(t.tipo) || t.tipo === 'Casa de bombas') && !pendente ? '<button class="main" id="gpdf">Gerar PDF do check list do mês</button><p id="gm" role="alert"></p>' : '') +
    (t.pontos.some(p => !p[6]) ? '<button class="main" id="cont">Continuar inspecionando (faltam ' + t.pontos.filter(p => !p[6]).length + ')</button>' : '') +
    '<button id="x">Menu</button>';
  if ($('cont')) $('cont').onclick = () => rodadaPCI(t);
  if ($('gpdf')) $('gpdf').onclick = async () => {
    const r = await enviarOnline('pci_pdf', { tipo: t.tipo }, $('gm'), $('gpdf'));
    if (!r) return;
    $('gpdf').disabled = false;
    $('gm').innerHTML = r.links.length ? r.links.map(l => `<a href="${esc(l)}" target="_blank" rel="noopener noreferrer">Abrir PDF</a>`).join('<br>') : 'Nenhuma inspeção registrada neste mês.';
  };
  v.querySelectorAll('[data-mn]').forEach(b => b.onclick = () => {
    const x = comN.find(y => y.id === b.dataset.mn);
    formEnvio({ tipo: 'pci', id: x.id, motivo: 'Defeito', obs: t.tipo + ': item(ns) N ' + x.ns.join(', ') });
  });
  $('x').onclick = menu;
}


// ---------- Locais com QR fixo + geolocalização ----------
const RAIO_LOCAL_M = 100;
function capturarPosicao() {
  return new Promise((ok, erro) => {
    if (!navigator.geolocation) return erro('o aparelho não tem GPS');
    navigator.geolocation.getCurrentPosition(
      p => ok({ lat: p.coords.latitude, lng: p.coords.longitude, precisao: Math.round(p.coords.accuracy || 0) }),
      e => erro(e.code === 1 ? 'permissão de localização negada' : e.code === 3 ? 'demorou demais' : 'sem sinal de GPS'),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
  });
}
function distM(a, b, c, d) {
  const R = 6371000, r = x => x * Math.PI / 180;
  const h = Math.sin(r(c - a) / 2) ** 2 + Math.cos(r(a)) * Math.cos(r(c)) * Math.sin(r(d - b) / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(h)));
}
function mostrarConferencia(el, p, loc) {
  if (loc.lat == null || loc.lng == null) { el.textContent = 'Este local ainda não tem coordenadas cadastradas.'; el.style.color = '#ffc83d'; return; }
  const d = distM(p.lat, p.lng, loc.lat, loc.lng), limite = Math.max(RAIO_LOCAL_M, p.precisao);
  if (d <= limite) { el.textContent = 'Localização confirmada: a ' + d + ' m do ponto cadastrado.'; el.style.color = '#2fbf71'; }
  else { el.textContent = 'ATENÇÃO: você está a ' + d + ' m do ponto cadastrado. Confirme se é o local certo. A inspeção será marcada "fora do local".'; el.style.color = '#ff5a67'; }
}
const FORMATOS_PCI_APP = {
  hora: [/^([01]\d|2[0-3]):[0-5]\d$/, 'hora no formato HH:MM'],
  duracao: [/^\d{1,3}:[0-5]\d$/, 'tempo no formato MM:SS (ex.: 00:45)'],
  horimetro: [/^\d{1,7}(:[0-5]\d|[.,]\d{1,2})?$/, 'horímetro como HH:MM ou número'],
  numero: [/^\d{1,7}([.,]\d{1,3})?$/, 'número'],
  texto: [/^.{1,80}$/, 'texto de até 80 letras'] };
const localDe = L => ({ id: L[0], nome: L[1], setor: L[2], idExt: L[3], lat: L[4], lng: L[5], ref: L[6], tipo: L[7] || '', cap: L[8] || '' });

// Carga de incêndio: o tipo e a capacidade do local são da engenharia de segurança. A brigada só instala equivalente.
const normTipoEq = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, '');
const numCap = c => { const x = String(c || '').replace(',', '.').match(/\d+(\.\d+)?/); return x ? Number(x[0]) : null; };
function atendeExigencia(tipo, cap, eq) {
  const t = normTipoEq(tipo);
  if (!t) return true;
  if (t !== normTipoEq(eq.Tipo)) return false;
  const c = numCap(cap);
  return c === null ? true : c === numCap(eq.Capacidade);
}

/** [tipo, capacidade] que vale para este extintor: a do local onde ele está ou a dele mesmo. */
function exigenciaDeExt(e) {
  const L = (get('cad', {}).locais || []).find(x => x[3] === String(e.ID));
  return L && L[7] ? [L[7], L[8]] : [e.Tipo || '', e.Capacidade || ''];
}
const dataVencida = iso => { const d = new Date(iso); return !isNaN(d) && d < new Date(new Date().toDateString()); };
// Datas de validade vêm da planilha como meia-noite (GMT ou Brasília): o dia certo é o dia em UTC
const fmtData = iso => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString('pt-BR', { timeZone: 'UTC' }); };

// Pesagem de CO2 aprovada renova a validade por 1 ano, só até 60 dias antes do vencimento e nunca depois de vencida
const JANELA_RENOVACAO_DIAS = 60;
function regraValidadePesagem(validadeIso, quando) {
  const d = new Date(validadeIso);
  if (isNaN(d)) return { acao: 'sem_data' };
  const v = d.toISOString().slice(0, 10), p2 = n => String(n).padStart(2, '0');
  const h = quando.getFullYear() + '-' + p2(quando.getMonth() + 1) + '-' + p2(quando.getDate());
  const num = t => { const [a, m, dd] = t.split('-').map(Number); return Date.UTC(a, m - 1, dd) / 864e5; };
  const falta = num(v) - num(h);
  if (falta < 0) return { acao: 'atrasada', anterior: v, dias: -falta };
  if (falta > JANELA_RENOVACAO_DIAS) return { acao: 'cedo', anterior: v, dias: falta };
  const [a, mm, dd] = v.split('-').map(Number), ult = (ano, mes) => new Date(Date.UTC(ano, mes, 0)).getUTCDate();
  const dn = dd === ult(a, mm) ? ult(a + 1, mm) : Math.min(dd, ult(a + 1, mm));
  return { acao: 'renovada', anterior: v, nova: (a + 1) + '-' + p2(mm) + '-' + p2(dn), dias: falta };
}
const dmyIso = t => t.split('-').reverse().join('/');

/** Procura reserva equivalente (mesmo tipo e capacidade, recarga em dia) e oferece a substituição. */
function blocoTroca(e, intro, motivo) {
  const [t, c] = exigenciaDeExt(e), exig = (t + ' ' + c).trim();
  const equiv = ((get('cad', {}).reservas || {}).extintor || [])
    .filter(r => atendeExigencia(t, c, { Tipo: r[2], Capacidade: r[3] }) && !dataVencida(r[4]));
  const html = `<div role="alert" class="alerta pare" id="venc">${intro}<br>` +
    (equiv.length
      ? `Reserva equivalente em estoque (${esc(exig)}): <b>${equiv.slice(0, 4).map(r => esc(r[0])).join(', ')}</b>.<br><button class="main" id="subst">Substituir agora por reserva equivalente</button>`
      : `Não há reserva equivalente em estoque${exig ? ' (' + esc(exig) + ')' : ''}. Você pode instalar outra, mas isso foge da especificação definida pela Segurança do trabalho e ficará registrado como desvio em seu nome.<br><button id="subst">Enviar para manutenção / substituir</button>`) + '</div>';
  return { html, ligar() { const b = $('subst'); if (b) b.onclick = () => formEnvio({ tipo: 'extintor', id: e.ID, motivo, reserva: equiv[0] && equiv[0][0] }); } };
}

/** Extintor vencido (recarga ou teste hidrostático): o app procura reserva equivalente e oferece a substituição. */
function blocoVencido(e) {
  const motivos = [];
  const dias = Math.ceil((new Date(e.Validade_recarga) - Date.now()) / 864e5);
  if (!isNaN(dias) && dias < 0) motivos.push('a recarga venceu em ' + fmtData(e.Validade_recarga) + ' (há ' + (-dias) + ' dia(s))');
  const th = Number(e.Ano_proximo_teste_hidrostatico);
  if (th > 2000 && th < new Date().getFullYear()) motivos.push('o teste hidrostático era de ' + th);
  if (!motivos.length) return { html: '', ligar() {} };
  return blocoTroca(e, '<b>VENCIDO:</b> ' + esc(motivos.join('; ')) + '.', motivos[0].startsWith('a recarga') ? 'Vencimento da recarga' : 'Teste hidrostático');
}

/** Alterar a data de validade da carga: só com justificativa, que fica registrada com o nome de quem alterou. */
function formValidade(e, voltar) {
  const cap = (get('cad', {}).capacidades || {}).validade;
  if (!cap) {
    v.innerHTML = '<h2>Alterar validade</h2><p>O servidor ainda não tem este módulo. Publique a nova versão do Apps Script e toque em Atualizar e enviar.</p><button id="x">Voltar</button>';
    $('x').onclick = voltar; return;
  }
  v.innerHTML = `<h2>Alterar validade: extintor nº ${esc(numeroDe(e))}</h2>
  <p>${esc((e.Tipo || '') + ' ' + (e.Capacidade || ''))} · ${esc(e.Local_exato)}<br>Validade atual: <b>${esc(fmtData(e.Validade_recarga)) || 'sem data'}</b></p>
  <label>Nova data de validade<input id="nd" type="date"></label>
  <label>Motivo da alteração (obrigatório)<textarea id="mt" rows="3" maxlength="300" placeholder="Ex.: recarga feita em 12/12/2026, nota fiscal 1234"></textarea></label>
  <p>A alteração fica registrada: seu nome, data e hora, validade anterior, validade nova e o motivo.</p>
  <p id="m" role="alert"></p><button class="main" id="s">Registrar alteração</button><button id="x">Voltar</button>`;
  $('x').onclick = voltar;
  $('s').onclick = async () => {
    const m = $('m'), nd = $('nd').value, mt = $('mt').value.trim().replace(/\s+/g, ' ');
    if (!nd) return m.textContent = 'Informe a nova data de validade.';
    if (mt.length < 10) return m.textContent = 'Justifique o motivo (mínimo de 10 letras).';
    const r = await enviarOnline('validade', { idExtintor: e.ID, novaValidade: nd, motivo: mt }, m, $('s'));
    if (!r) return;
    await sincronizar();
    v.innerHTML = `<h2>Validade alterada</h2><p>Extintor nº ${esc(numeroDe(e))}: ${esc(dmyIso(r.anterior || '')) || 'sem data'} → <b>${esc(dmyIso(r.nova))}</b>.<br>Registrado em seu nome, com o motivo informado.</p><button class="main" id="ok">Continuar</button>`;
    $('ok').onclick = lista;
  };
}

// Local criado da lista de extintores nasce sem GPS: a primeira inspeção feita no ponto pode registrar a posição.
function ofertarPosicao(el, p, loc) {
  const b = document.createElement('button');
  b.textContent = 'Registrar a posição deste local agora (estou no ponto do QR)';
  el.after(b);
  b.onclick = async () => {
    const msg = document.createElement('p'); msg.setAttribute('role', 'alert'); b.after(msg);
    const r = await enviarOnline('local', { op: 'posicao', id: loc.id, lat: p.lat, lng: p.lng, precisao: p.precisao }, msg, b);
    if (!r) return;
    loc.lat = p.lat; loc.lng = p.lng; b.remove(); msg.remove();
    el.textContent = 'Posição do local registrada (±' + p.precisao + ' m).'; el.style.color = '#2fbf71';
    sincronizar();
  };
}

function abrirLocal(L) {
  const loc = localDe(L), e = get('ext', []).find(x => String(x.ID) === loc.idExt);
  if (e) return inspecao(e, loc);
  v.innerHTML = `<h2>${esc(loc.nome)}</h2>` + (loc.idExt
    ? `<div role="alert" class="alerta atencao">O extintor ${esc(loc.idExt)} deste local não está em serviço (ou a lista do aparelho está desatualizada). Toque em Atualizar e enviar. Se ele foi trocado, vincule o extintor que está no local agora.</div>`
    : '<div role="alert" class="alerta atencao">Este local ainda não tem extintor vinculado.</div>') +
    '<button class="main" id="vl">Vincular extintor a este local</button><button id="at">Atualizar e enviar</button><button id="x">Menu</button>';
  $('vl').onclick = () => formVincularLocal(L);
  $('at').onclick = async () => { await sincronizar(); const n = (get('cad', {}).locais || []).find(x => x[0] === loc.id); abrirLocal(n || L); };
  $('x').onclick = menu;
}

function telaLocais() {
  const cad = get('cad', {});
  if (!(cad.capacidades || {}).local) {
    v.innerHTML = '<h2>Locais com QR</h2><p>O servidor ainda não tem este módulo. Publique a nova versão do Apps Script, rode Brigada > Configurar locais com QR e toque em Atualizar e enviar.</p><button class="main" id="a">Atualizar e enviar</button><button id="x">Voltar</button>';
    $('a').onclick = async () => { await sincronizar(); telaLocais(); };
    $('x').onclick = telaCadastros; return;
  }
  const ls = cad.locais || [];
  const norm = t => String(t == null ? '' : t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const exts = get('ext', []), semGps = ls.filter(L => L[4] == null).length;
  v.innerHTML = `<h2>Locais com QR</h2><button class="main" id="n">Novo local</button>
  <input id="busca" type="search" placeholder="Buscar local (nome, setor, número do extintor)" autocomplete="off">
  <p id="cont" role="status"></p><div id="ls"></div><p><a id="todas" href="#">Etiquetas QR dos locais da busca</a></p><button id="x">Voltar</button>`;
  $('n').onclick = formNovoLocal; $('x').onclick = telaCadastros;
  const LIM = 30;
  const desenhar = () => {
    const q = norm($('busca').value.trim());
    const todos = ls.filter(L => { const e = exts.find(x => String(x.ID) === L[3]) || {};
      return !q || norm(L[0] + ' ' + L[1] + ' ' + L[2] + ' ' + L[3] + ' ' + (e.ID_proprio || '')).includes(q); });
    const mostrar = todos.slice(0, q ? 100 : LIM);
    $('cont').textContent = ls.length ? (mostrar.length < todos.length ? 'Mostrando ' + mostrar.length + ' de ' + todos.length + '. Use a busca. ' : todos.length + ' local(is). ') +
      (semGps ? semGps + ' ainda sem posição GPS (registre na primeira inspeção no local).' : '') : '';
    $('ls').innerHTML = mostrar.map(L => { const l = localDe(L), e = exts.find(x => String(x.ID) === l.idExt);
      return `<section class="cartao"><h3>${esc(l.nome)}</h3><small>${esc(l.id)}${l.setor ? ' · ' + esc(l.setor) : ''}</small>
      <p>Extintor: ${l.idExt ? '<b>nº ' + esc(e ? numeroDe(e) : l.idExt) + '</b> (' + esc(l.idExt) + ')' : '<b>nenhum</b>'}<br>
      ${l.tipo ? 'Exigido: <b>' + esc((l.tipo + ' ' + l.cap).trim()) + '</b> (Segurança do trabalho)<br>' : ''}Posição: ${l.lat != null ? 'registrada' : '<b>sem coordenadas</b>'}</p>
      <button data-a="ins" data-i="${esc(l.id)}">Inspecionar</button> <button data-a="vin" data-i="${esc(l.id)}">Trocar extintor</button>
      <button data-a="pos" data-i="${esc(l.id)}">Atualizar posição (estou no local)</button>
      <a href="qr.html?ids=${encodeURIComponent(l.id)}"><button type="button">Etiqueta QR</button></a></section>`; }).join('') ||
      (ls.length ? '<p class="vazio">Nenhum local encontrado.</p>' : '<p class="vazio">Nenhum local cadastrado. No Sheets: Brigada > Criar locais a partir dos extintores.</p>');
    $('todas').href = 'qr.html?ids=' + encodeURIComponent(todos.slice(0, 200).map(x => x[0]).join(','));
    v.querySelectorAll('[data-a]').forEach(bt => bt.onclick = () => {
      const L = ls.find(x => x[0] === bt.dataset.i);
      if (bt.dataset.a === 'ins') abrirLocal(L); else if (bt.dataset.a === 'vin') formVincularLocal(L); else atualizarPosicao(L);
    });
  };
  $('busca').oninput = desenhar; desenhar();
}

/** Busca de extintor por qualquer número: ID, nº pintado no aparelho, nº do cilindro ou código da etiqueta. */
const normBusca = t => String(t == null ? '' : t).trim().toUpperCase().replace(/\s+/g, '').replace(/^0+(?=\d)/, '');
const CAMPOS_BUSCA = [['ID', 'ID'], ['ID_proprio', 'nº'], ['Numero_cilindro', 'cilindro'], ['Codigo_etiqueta', 'etiqueta']];
function acharExtTodos(t) {
  const u = normBusca(t);
  if (!u || u === 'S/N') return [];
  const out = [];
  get('ext', []).forEach(e => {
    const por = CAMPOS_BUSCA.filter(([c]) => { const x = normBusca(e[c]); return x && x !== 'S/N' && x === u; }).map(([, r]) => r);
    if (por.length) out.push({ e, por });
  });
  const exato = out.filter(o => o.por.includes('ID'));     // digitou o ID completo (EXT-009): esse vence
  return exato.length ? exato : out;
}
/** Só devolve quando há um único extintor; se houver mais de um, quem chama usa pedirEscolha. */
const acharExt = t => { const r = acharExtTodos(t); return r.length === 1 ? r[0].e : undefined; };
const rotuloBusca = (o, termo) => o.e.ID + ' · ' + o.por.join(' e ') + ' ' + termo + ' · ' + (o.e.Setor || '') + ', ' + (o.e.Local_exato || '');
/** O número digitado pode ser o nº de um extintor e o cilindro de outro (ocorre na sua planilha): não adivinha, pede para escolher. */
function pedirEscolha(m, termo, itens, campo) {
  m.textContent = 'O número ' + termo + ' aparece em mais de um equipamento. Toque no certo:';
  itens.forEach(it => {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = it.rotulo;
    b.onclick = () => { campo.value = it.id; m.textContent = 'Escolhido: ' + it.id + '. Toque no botão para continuar.'; };
    m.append(b);
  });
}
const opcoesExt = filtro => get('ext', []).filter(e => !filtro || filtro(e)).flatMap(e => {
  const rot = `${e.ID} · nº ${numeroDe(e)}${e.Numero_cilindro ? ' · cilindro ' + e.Numero_cilindro : ''} · ${e.Setor}, ${e.Local_exato}`;
  const valores = [e.ID_proprio || e.ID]; if (e.Numero_cilindro) valores.push(e.Numero_cilindro);
  return valores.map(x => `<option value="${esc(x)}">${esc(rot)}</option>`);
}).join('');
const listaExt = filtro => '<datalist id="dl">' + opcoesExt(filtro) + '</datalist>';

function formNovoLocal() {
  let pos = null;
  v.innerHTML = `<h2>Novo local com QR</h2>
  <label>Nome do local<input id="nm" maxlength="80" placeholder="Ex.: Corredor do almoxarifado"></label>
  <label>Setor<input id="st" maxlength="60"></label>
  <label>Referência (opcional)<input id="rf" maxlength="120" placeholder="Ex.: coluna C4, ao lado da porta"></label>
  <label>Extintor deste local (nº do aparelho, nº do cilindro ou ID)<input id="ex" list="dl" autocomplete="off" placeholder="Ex.: 42, 25923 ou EXT-042"></label>${listaExt()}
  <button class="main" id="gp">Capturar localização (fique no ponto do QR)</button>
  <p id="pp" role="status">Localização ainda não capturada.</p>
  <p id="m" role="alert"></p><button class="main" id="s">Salvar local</button><button id="x">Voltar</button>`;
  $('x').onclick = telaLocais;
  $('gp').onclick = async () => {
    $('pp').textContent = 'Obtendo localização, aguarde até 15 segundos...';
    try {
      pos = await capturarPosicao();
      $('pp').textContent = 'Capturada: ' + pos.lat.toFixed(6) + ', ' + pos.lng.toFixed(6) + '. Precisão ±' + pos.precisao + ' m.' +
        (pos.precisao > 50 ? ' Precisão baixa: se puder, vá para perto de uma janela ou área aberta e capture de novo.' : '');
      $('pp').style.color = pos.precisao > 50 ? '#ffc83d' : '#2fbf71';
    } catch (e) { pos = null; $('pp').textContent = 'Não foi possível: ' + e + '. Tente de novo.'; $('pp').style.color = '#ff5a67'; }
  };
  $('s').onclick = async () => {
    const m = $('m'), nome = $('nm').value.trim(), ex = $('ex').value.trim().toUpperCase();
    if (!nome) return m.textContent = 'Informe o nome do local.';
    if (!ex) return m.textContent = 'Informe o número do extintor.';
    const cand = acharExtTodos(ex);
    if (!cand.length) return m.textContent = 'Extintor não encontrado (nº, cilindro, ID ou etiqueta) na lista de extintores em serviço. Atualize e tente de novo.';
    if (cand.length > 1) return pedirEscolha(m, ex, cand.map(o => ({ id: o.e.ID, rotulo: rotuloBusca(o, ex) })), $('ex'));
    if (!pos) return m.textContent = 'Capture a localização no ponto do QR.';
    const r = await enviarOnline('local', { op: 'cadastrar', nome, setor: $('st').value.trim(), referencia: $('rf').value.trim(),
      idExtintor: cand[0].e.ID, lat: pos.lat, lng: pos.lng, precisao: pos.precisao }, m, $('s'));
    if (!r) return;
    await sincronizar();
    v.innerHTML = `<h2>Local ${esc(r.id)} cadastrado</h2><p>Imprima a etiqueta QR e cole no local. Ela vale para o local: se o extintor for trocado, o QR continua o mesmo.</p>
    <a href="qr.html?ids=${encodeURIComponent(r.id)}"><button class="main" type="button">Gerar etiqueta QR ${esc(r.id)}</button></a>
    <button class="main" id="o">Cadastrar outro local</button><button id="x">Voltar</button>`;
    $('o').onclick = formNovoLocal; $('x').onclick = telaLocais;
  };
}

function formVincularLocal(L) {
  const l = localDe(L);
  const exig = (l.tipo + ' ' + l.cap).trim();
  v.innerHTML = `<h2>Trocar extintor: ${esc(l.nome)}</h2><p>Extintor atual: ${esc(l.idExt) || 'nenhum'}</p>
  ${exig ? `<p>Este local exige <b>${esc(exig)}</b>, definido pela Segurança do trabalho. Só aparecem extintores equivalentes.</p>` : ''}
  <label>Extintor que está no local agora (nº do aparelho, nº do cilindro ou ID)<input id="ex" list="dl" autocomplete="off"></label>${listaExt(e => atendeExigencia(l.tipo, l.cap, e))}
  <label>Motivo<input id="mo" maxlength="80" placeholder="Ex.: troca por reserva"></label>
  <p id="m" role="alert"></p><button class="main" id="s">Salvar</button><button id="x">Voltar</button>`;
  $('x').onclick = telaLocais;
  $('s').onclick = async () => {
    const ex = $('ex').value.trim().toUpperCase(), cand = acharExtTodos(ex);
    if (!cand.length) return $('m').textContent = 'Extintor não encontrado (nº, cilindro, ID ou etiqueta) na lista de extintores em serviço.';
    if (cand.length > 1) return pedirEscolha($('m'), ex, cand.map(o => ({ id: o.e.ID, rotulo: rotuloBusca(o, ex) })), $('ex'));
    const e = cand[0].e;
    if (!atendeExigencia(l.tipo, l.cap, e)) return $('m').textContent = 'Este local exige ' + exig + '. O extintor ' + e.ID + ' é ' + ((e.Tipo || '') + ' ' + (e.Capacidade || '')).trim() + '. Procure a Segurança do trabalho.';
    const r = await enviarOnline('local', { op: 'vincular', id: l.id, idExtintor: e.ID, motivo: $('mo').value.trim() }, $('m'), $('s'));
    if (!r) return;
    await sincronizar(); telaLocais();
  };
}

async function atualizarPosicao(L) {
  const l = localDe(L);
  v.innerHTML = `<h2>Atualizar posição</h2><p>${esc(l.nome)}. Fique no ponto exato do QR.</p><p id="pp" role="status">Obtendo localização...</p><p id="m" role="alert"></p><button class="main" id="s" disabled>Gravar esta posição</button><button id="x">Voltar</button>`;
  $('x').onclick = telaLocais;
  let pos;
  try { pos = await capturarPosicao(); $('pp').textContent = pos.lat.toFixed(6) + ', ' + pos.lng.toFixed(6) + '. Precisão ±' + pos.precisao + ' m.'; $('s').disabled = false; }
  catch (e) { $('pp').textContent = 'Não foi possível: ' + e; return; }
  $('s').onclick = async () => {
    const r = await enviarOnline('local', { op: 'posicao', id: l.id, lat: pos.lat, lng: pos.lng, precisao: pos.precisao }, $('m'), $('s'));
    if (!r) return; await sincronizar(); telaLocais();
  };
}


// ---------- Ocorrências: categorias, vínculo automático pelo N.E, PDF, e-mail, WhatsApp, ver e editar ----------
const SOCORROS_APP = ['SAMU', 'Táxi', 'Ambulância da fábrica', 'Não precisou de ajuda externa'];
const ANIMAIS_APP = ['Aranha', 'Escorpião', 'Cobra', 'Abelhas ou vespas', 'Outro'];
const VINC_COLAB = 'Colaborador Faber-Castell', VINC_TERC = 'Terceiros';
const soDig = t => String(t || '').replace(/\D/g, '');
const vinculoDe = ne => { const d = soDig(ne); return !d ? '' : /^[69]/.test(d) ? VINC_TERC : VINC_COLAB; };   // regra da fábrica
const linkWa = (tel, msg) => 'https://wa.me/' + soDig(tel) + '?text=' + encodeURIComponent(msg);
const semAcento = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const casaSetor = (a, b) => { const x = semAcento(a), y = semAcento(b); return x.length >= 3 && y.length >= 3 && (x.includes(y) || y.includes(x)); };

function validarOcApp(c, modelo) {
  if (!c.Categoria) return 'Escolha a categoria';
  if (!c.Setor) return 'Informe o setor';
  if (!c.Gravidade) return 'Escolha a gravidade';
  const pessoa = () => {
    const ne = soDig(c.Numero_NE), vin = vinculoDe(ne);
    if (ne.length < 3 || ne.length > 10) return 'Informe o N.E da pessoa (só números)';
    if (!c.Nome_pessoa || c.Nome_pessoa.length < 3) return 'Informe o nome da pessoa';
    if (vin === VINC_COLAB && !c.Centro_custo) return 'Informe o centro de custo';
    if (vin === VINC_TERC) {
      if (!c.Empresa_contratante) return 'Informe o nome da empresa contratante';
    }
    if (!c.Sintomas) return 'Descreva os sintomas';
    if (!c.Socorro.length) return 'Marque como foi o socorro';
    if (c.Socorro.includes('Táxi')) {
      if (!c.Local_saida_taxi) return 'Informe o local de saída do táxi';
      if (!c.Destino_taxi) return 'Informe o destino do táxi';
    }
    return '';
  };
  if (modelo === 'Animal') {
    if (!c.Animal) return 'Informe o animal';
    if (!c.Local_captura) return 'Informe o local exato da captura';
    if (!c.Houve_acidente) return 'Informe se houve acidente';
    if (!c.Descricao) return 'Descreva o ocorrido';
    if (!c.Acao_tomada) return 'Informe a ação tomada';
    if (!c.Destino_animal) return 'Informe o destino do animal';
    return c.Houve_acidente === 'Sim' ? pessoa() : '';
  }
  if (!c.Descricao) return 'Descreva o ocorrido';
  if (modelo === 'Clínico') {
    if (!c.Acao_tomada) return 'Informe a ação tomada';
    return pessoa();
  }
  return '';
}

function msgOcorrencia(c) {
  const nomes = Object.fromEntries(get('cad', {}).bombeiros || []);
  const L = ['*OCORRÊNCIA ' + c.Gravidade.toUpperCase() + '* | ' + c.Categoria, 'Setor: ' + c.Setor,
    'Data: ' + new Date().toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }), 'Registrado por: ' + (nomes[cfg.bombeiro] || cfg.bombeiro)];
  if (c.Animal) L.push('Animal: ' + (c.Animal === 'Outro' && c.AnimalOutro ? c.AnimalOutro : c.Animal), 'Local: ' + c.Local_captura, 'Houve acidente: ' + c.Houve_acidente);
  if (c.Nome_pessoa) {
    const vin = vinculoDe(c.Numero_NE);
    L.push('', 'Pessoa: ' + c.Nome_pessoa + ' (' + vin + ')', 'N.E: ' + soDig(c.Numero_NE));
    if (vin === VINC_COLAB) L.push('Centro de custo: ' + c.Centro_custo);
    else L.push('Contratante: ' + c.Empresa_contratante);
    L.push('Sintomas: ' + c.Sintomas, 'Socorro: ' + c.Socorro.join(', '));
  }
  L.push('', 'Ocorrido: ' + c.Descricao);
  if (c.Acao_tomada) L.push('Ação tomada: ' + c.Acao_tomada);
  if (c.Destino_animal) L.push('Destino do animal: ' + c.Destino_animal);
  return L.join('\n');
}

function msgTaxi(c) {
  const agora = new Date(), nomes = Object.fromEntries(get('cad', {}).bombeiros || []), terc = vinculoDe(c.Numero_NE) === VINC_TERC;
  return ['*SOLICITAÇÃO DE TÁXI*', 'Nome do solicitante: ' + (nomes[cfg.bombeiro] || cfg.bombeiro),
    'Passageiro: ' + c.Nome_pessoa + (terc ? ' (terceiros, ' + c.Empresa_contratante + ')' : ''), 'NE: ' + soDig(c.Numero_NE),
    'Setor: ' + c.Setor, 'Centro de custo: ' + (c.Centro_custo || '-'), 'Data do serviço: ' + agora.toLocaleDateString('pt-BR'),
    'Horário: ' + agora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }), 'Local de saída: ' + c.Local_saida_taxi,
    'Destino: ' + c.Destino_taxi, 'Motivo da solicitação: ' + c.Categoria + ': ' + c.Sintomas].join('\n');
}

function ramaisDoSetor(texto) {
  const r = ((get('cad', {}).ocorrencias || {}).ramais) || [];
  return r.filter(([s]) => casaSetor(s, texto));
}
const htmlRamais = linhas => linhas.map(([s, t, r, n]) => `<div>${esc(s)} · turno ${esc(t)} · ${esc(r)} · <b>${esc(n)}</b></div>`).join('');

function telaRamais(filtro) {
  const todos = ((get('cad', {}).ocorrencias || {}).ramais) || [];
  v.innerHTML = `<h2>Ramais internos</h2><label>Buscar (setor, nome ou ramal)<input id="rq" value="${esc(filtro || '')}" autocomplete="off"></label><div id="rl"></div><button id="x">Voltar</button>`;
  const desenha = () => {
    const q = semAcento($('rq').value), ls = todos.filter(l => !q || semAcento(l.join(' ')).includes(q));
    const grupos = {};
    ls.forEach(l => (grupos[l[0]] = grupos[l[0]] || []).push(l));
    $('rl').innerHTML = !todos.length ? '<p>Lista de ramais ainda não carregada. Use "Atualizar e enviar" com internet.</p>' : !ls.length ? '<p>Nada encontrado.</p>'
      : Object.entries(grupos).map(([s, l]) => `<h3>${esc(s)}</h3>` + l.map(([, t, r, n]) => `<p style="margin:4px 0">Turno ${esc(t)} · ${esc(r)} · <b>${esc(n)}</b></p>`).join('')).join('');
  };
  $('rq').oninput = desenha; desenha();
  $('x').onclick = menu;
}

function telaOcorrencia(edit) {
  const cad = get('cad', {}), oc = cad.ocorrencias || { categorias: [], contatosSetor: [], setores: [], centros: [], ramais: [] };
  const cats = oc.categorias.map(([id, nome, modelo, resp, email, tel]) => ({ id, nome, modelo, resp, email, tel }))
    .concat([{ id: 'OUTRAS', nome: 'Outras ocorrências', modelo: 'Geral' }]);
  if (edit && !cats.some(c => c.nome === edit.campos.Categoria)) cats.push({ id: 'X', nome: edit.campos.Categoria, modelo: edit.modelo });
  const op = a => a.map(t => `<option value="${esc(t)}">${esc(t)}</option>`).join('');
  v.innerHTML = `<h2>${edit ? 'Editar ocorrência ' + esc(edit.protocolo) : 'Registrar ocorrência'}</h2>
  ${edit ? '' : '<button id="oc_lista" type="button">Ver ocorrências registradas</button><button id="oc_ram" type="button">Ramais internos</button>'}
  <label>Categoria<select id="oc_cat"><option value="">Escolha</option>${cats.map((c, i) => `<option value="${i}">${esc(c.nome)}</option>`).join('')}</select></label>
  <p id="oc_resp"><small></small></p>
  ${edit ? '' : '<button id="oc_nc" type="button">+ Nova categoria (exige responsável, e-mail e telefone)</button>'}
  <label>Setor<input id="oc_setor" list="oc_ds" maxlength="80" autocomplete="off"></label>
  <datalist id="oc_ds">${(oc.setores || []).map(s => `<option value="${esc(s)}">`).join('')}</datalist>
  <p id="oc_sc"><small></small></p><div id="oc_ram2"><small></small></div>
  <label>Gravidade<select id="oc_grav"><option value="">Escolha</option><option>Baixa</option><option>Média</option><option>Alta</option></select></label>
  <div id="oc_animal" hidden>
    <label>Animal<select id="oc_ani"><option value="">Escolha</option>${op(ANIMAIS_APP)}</select></label>
    <label id="oc_lout" hidden>Qual animal?<input id="oc_aout" maxlength="60"></label>
    <label>Local exato da captura<input id="oc_loc" maxlength="120"></label>
    <label>Houve acidente (picada, ferroada, ataque)?<select id="oc_hac"><option value="">Escolha</option><option>Sim</option><option>Não</option></select></label>
    <label>Destino do animal (soltura, entregue a quem...)<input id="oc_dest" maxlength="120"></label>
  </div>
  <div id="oc_pessoa" hidden>
    <h3>Pessoa atendida</h3>
    <label>N.E<input id="oc_ne" inputmode="numeric" maxlength="10" autocomplete="off"></label>
    <p id="oc_vtag"><small></small></p>
    <label>Nome<input id="oc_nome" maxlength="120"></label>
    <label><span id="oc_lcc">Centro de custo</span><input id="oc_cc" list="oc_dcc" maxlength="80" autocomplete="off"></label>
    <datalist id="oc_dcc">${(oc.centros || []).map(([s, c]) => `<option value="${esc(c)}">${esc(s)}</option>`).join('')}</datalist>
    <div id="oc_terc" hidden><label>Empresa contratante<input id="oc_emp" maxlength="120"></label></div>
    <label>Sintomas<textarea id="oc_sint" rows="2" maxlength="500"></textarea></label>
    <fieldset id="oc_so"><legend>Socorro</legend>${SOCORROS_APP.map(s => `<label style="display:flex;align-items:center;gap:12px;margin:8px 0;font-size:16px"><input type="checkbox" class="oc_so" style="width:24px;height:24px;flex:none;margin:0" value="${esc(s)}"><span>${esc(s)}</span></label>`).join('')}</fieldset>
    <div id="oc_taxi" hidden><h3>Solicitação de táxi</h3>
      <label>Local de saída<input id="oc_saida" maxlength="120"></label>
      <label>Destino (hospital, clínica...)<input id="oc_dtx" maxlength="120"></label>
      <p><small>O e-mail segue o formulário "Solicitação de táxi": solicitante, passageiro, NE, setor, centro de custo, data, horário, saída, destino e motivo.</small></p></div>
  </div>
  <label><span id="oc_ldesc">Descrição</span><textarea id="oc_desc" rows="3" maxlength="500"></textarea></label>
  <label>Ação tomada<textarea id="oc_acao" rows="2" maxlength="500"></textarea></label>
  ${edit ? '<label>Motivo da alteração (obrigatório, fica registrado)<textarea id="oc_mot" rows="2" maxlength="300"></textarea></label>'
    : '<label>Foto (opcional)<input id="ft" type="file" accept="image/*"></label>'}
  <p id="m" role="alert"></p><button class="main" id="s">${edit ? 'Salvar alterações' : 'Salvar e gerar formulário'}</button><button id="x">${edit ? 'Cancelar' : 'Menu'}</button>`;
  $('x').onclick = edit ? () => telaOcorrenciaDetalhe(edit.id) : menu;
  const sel = () => cats[+$('oc_cat').value] || null;
  const modelo = () => (sel() || {}).modelo || '';
  const mostraPessoa = () => modelo() === 'Clínico' || (modelo() === 'Animal' && $('oc_hac').value === 'Sim');
  let tocouGrav = !!edit;
  const contatoSetor = () => (oc.contatosSetor || []).find(c => semAcento(c[0]) === semAcento($('oc_setor').value));
  const desenhar = () => {
    const c = sel();
    $('oc_resp').firstChild.textContent = !c ? '' : c.resp ? `Avisa por e-mail e WhatsApp: ${c.resp}.` : 'Esta categoria não tem responsável cadastrado: nenhum aviso automático.';
    $('oc_animal').hidden = modelo() !== 'Animal';
    $('oc_pessoa').hidden = !mostraPessoa();
    const vin = vinculoDe($('oc_ne').value);
    $('oc_vtag').firstChild.textContent = !vin ? 'Digite o N.E: começando com 6 ou 9 é Terceiros; com 1 ou outro número, Colaborador Faber-Castell.' : 'Vínculo: ' + vin;
    $('oc_terc').hidden = vin !== VINC_TERC;
    $('oc_lcc').textContent = vin === VINC_TERC ? 'Centro de custo (opcional)' : 'Centro de custo';
    $('oc_lout').hidden = $('oc_ani').value !== 'Outro';
    $('oc_ldesc').textContent = modelo() === 'Geral' || !modelo() ? 'Descrição' : 'O ocorrido';
    const sc = contatoSetor(), st = $('oc_setor').value.trim();
    $('oc_sc').innerHTML = !st ? '' : sc ? `<small>Responsável do setor: ${esc(sc[1] || sc[2])} (também recebe o aviso).</small>`
      : `<small>Setor sem responsável cadastrado. <a href="#" id="oc_ns">Cadastrar agora</a></small>`;
    if ($('oc_ns')) $('oc_ns').onclick = e => { e.preventDefault(); formContatoSetor(st); };
    const rl = st ? ramaisDoSetor(st).slice(0, 8) : [];
    $('oc_ram2').innerHTML = rl.length ? '<small><b>Ramais do setor</b></small>' + '<small>' + htmlRamais(rl) + '</small>' : '';
    const cc = (oc.centros || []).find(([s]) => casaSetor(s, st));
    if (!edit && cc && !$('oc_cc').value && mostraPessoa()) $('oc_cc').value = cc[1];
    const so = [...v.querySelectorAll('.oc_so:checked')].map(x => x.value);
    $('oc_taxi').hidden = !so.includes('Táxi');
    if (so.includes('Táxi') && !$('oc_saida').value) $('oc_saida').value = $('oc_setor').value.trim();
    if (!tocouGrav && (so.includes('SAMU') || $('oc_hac').value === 'Sim')) $('oc_grav').value = 'Alta';
  };
  ['oc_cat', 'oc_ani', 'oc_hac'].forEach(i => $(i).onchange = desenhar);
  ['oc_setor', 'oc_ne'].forEach(i => $(i).oninput = desenhar);
  $('oc_grav').onchange = () => { tocouGrav = true; };
  v.querySelectorAll('.oc_so').forEach(cx => cx.onchange = () => {
    if (cx.checked) v.querySelectorAll('.oc_so').forEach(o => {
      if (o !== cx && ((cx.value.startsWith('Não precisou')) || o.value.startsWith('Não precisou'))) o.checked = false;
    });
    desenhar();
  });
  if (!edit) {
    $('oc_nc').onclick = () => formCategoriaOc();
    $('oc_lista').onclick = telaOcorrenciasLista;
    $('oc_ram').onclick = () => telaRamais();
  } else {
    const k = edit.campos, set = (id, x) => { $(id).value = x || ''; };
    $('oc_cat').value = String(cats.findIndex(c => c.nome === k.Categoria)); $('oc_cat').disabled = true;
    set('oc_setor', k.Setor); set('oc_grav', k.Gravidade); set('oc_desc', k.Descricao); set('oc_acao', k.Acao_tomada); set('oc_ani', k.Animal); set('oc_aout', k.AnimalOutro);
    set('oc_loc', k.Local_captura); set('oc_hac', k.Houve_acidente); set('oc_dest', k.Destino_animal); set('oc_ne', k.Numero_NE); set('oc_nome', k.Nome_pessoa);
    set('oc_cc', k.Centro_custo); set('oc_emp', k.Empresa_contratante); set('oc_sint', k.Sintomas);
    set('oc_saida', k.Local_saida_taxi); set('oc_dtx', k.Destino_taxi);
    v.querySelectorAll('.oc_so').forEach(cx => { cx.checked = (k.Socorro || []).includes(cx.value); });
  }
  desenhar();

  $('s').onclick = async () => {
    const m = $('m'), c0 = sel(), val = id => $(id).value.trim();
    if (!c0) return m.textContent = 'Escolha a categoria';
    const c = { Categoria: c0.nome, Setor: val('oc_setor'), Gravidade: $('oc_grav').value, Descricao: val('oc_desc'), Acao_tomada: val('oc_acao'),
      Animal: $('oc_ani').value, AnimalOutro: val('oc_aout'), Local_captura: val('oc_loc'), Houve_acidente: $('oc_hac').value, Destino_animal: val('oc_dest'),
      Numero_NE: soDig($('oc_ne').value), Nome_pessoa: val('oc_nome'), Centro_custo: val('oc_cc'), Empresa_contratante: val('oc_emp'),
      Sintomas: val('oc_sint'), Local_saida_taxi: val('oc_saida'), Destino_taxi: val('oc_dtx'),
      Socorro: [...v.querySelectorAll('.oc_so:checked')].map(x => x.value) };
    if (!mostraPessoa()) Object.assign(c, { Numero_NE: '', Nome_pessoa: '', Centro_custo: '', Empresa_contratante: '', Sintomas: '', Socorro: [] });
    if (!c.Socorro.includes('Táxi')) { c.Local_saida_taxi = ''; c.Destino_taxi = ''; }
    c.Vinculo = vinculoDe(c.Numero_NE);
    const erro = validarOcApp(c, modelo());
    if (erro) return m.textContent = erro;
    if (edit) {
      const motivo = val('oc_mot');
      if (motivo.length < 5) return m.textContent = 'Justifique a alteração (mínimo de 5 letras)';
      const r = await enviarOnline('ocorrencia_cad', { op: 'editar', id: edit.id, campos: c, motivo }, m, $('s'));
      if (r) telaOcorrenciaDetalhe(edit.id);
      return;
    }
    $('s').disabled = true;
    const d = { id: crypto.randomUUID(), modulo: 'ocorrencia', dataHora: new Date().toISOString(), idBombeiro: cfg.bombeiro, campos: c };
    try {
      const arq = $('ft')?.files[0];
      if (arq) d.foto = await comprimir(arq);
      await fila('readwrite', st => st.put(d));
    } catch (e) { $('s').disabled = false; return m.textContent = 'Não foi possível salvar no aparelho.'; }
    m.textContent = 'Salvo no aparelho. Enviando...';
    await sincronizar();
    const pendente = await fila('readonly', st => st.get(d.id));
    resultadoOc(c, modelo(), c0, contatoSetor(), !!pendente);
  };
}

function resultadoOc(c, modelo, cat, sc, pendente) {
  const msg = msgOcorrencia(c);
  const alvos = [];
  if (cat.resp) alvos.push([cat.resp, cat.tel, 'responsável pela categoria']);
  if (sc && sc[3]) alvos.push([sc[1] || sc[0], sc[3], 'responsável do setor ' + sc[0]]);
  const taxi = ((get('cad', {}).ocorrencias || {}).taxi) || null, querTaxi = c.Socorro.includes('Táxi');
  const btn = 'display:block;text-align:center;margin:6px 0;padding:14px;border-radius:12px;background:#1f9d55;color:#fff;text-decoration:none';
  v.innerHTML = `<h2>Ocorrência ${pendente ? 'salva no aparelho' : 'registrada'}</h2>
  <p>${pendente ? 'Sem confirmação do servidor ainda. Na próxima sincronização ela é registrada, o formulário em PDF é gerado e os e-mails saem.' : 'O servidor registrou, gerou o formulário em PDF e enviou o e-mail aos responsáveis. Veja o PDF e o resultado em "Ver ocorrências registradas".'}</p>
  ${querTaxi ? (taxi ? `<h3>Táxi</h3><p>A solicitação seguiu por e-mail para ${esc(taxi[0])}.</p><a style="${btn}" target="_blank" rel="noopener noreferrer" href="${esc(linkWa(taxi[2], msgTaxi(c)))}">WhatsApp: solicitar táxi a ${esc(taxi[0])}</a>`
    : '<h3>Táxi</h3><p>Ninguém está cadastrado para receber a solicitação de táxi. <a href="#" id="oc_ctx">Cadastrar responsável</a></p>') : ''}
  ${alvos.length ? '<h3>Avisar agora pelo WhatsApp</h3>' + alvos.map(([n, t, p]) => `<a style="${btn}" target="_blank" rel="noopener noreferrer" href="${esc(linkWa(t, msg))}">WhatsApp: ${esc(n)}</a><a style="display:block;text-align:center;margin:2px 0 10px" href="tel:+${soDig(t)}">Ligar para ${esc(n)} (${esc(p)})</a>`).join('')
    : '<p>Nenhum responsável cadastrado para avisar. Cadastre o contato do setor ou use uma categoria com responsável.</p>'}
  <button class="main" id="oc_acn">Acionar a brigada (plano de chamada)</button>
  <button class="main" id="oc_novo">Nova ocorrência</button><button id="oc_ver">Ver ocorrências registradas</button><button id="x">Menu</button>`;
  $('oc_novo').onclick = () => telaOcorrencia(); $('oc_ver').onclick = telaOcorrenciasLista; $('x').onclick = menu;
  $('oc_acn').onclick = () => { if ((get('cad', {}).capacidades || {}).acionamento) telaAcionamento({ categoria: c.Categoria, gravidade: c.Gravidade, setor: c.Setor, descricao: c.Descricao }); else $('oc_acn').textContent = 'Plano de chamada indisponível: publique a nova versão do Apps Script'; };
  if ($('oc_ctx')) $('oc_ctx').onclick = e => { e.preventDefault(); formCategoriaOc('Solicitação de táxi'); };
}

// ---------- Plano de chamada (acionar a brigada pelo WhatsApp) ----------
/** Mensagem do acionamento. Nunca leva nome da pessoa atendida nem sintomas (dado de saúde não vai para o WhatsApp). */
function msgAcionamento(o) {
  const nomes = Object.fromEntries(get('cad', {}).bombeiros || []);
  const L = ['*ACIONAMENTO DA BRIGADA* | Faber-Castell São Carlos'];
  if (o.categoria || o.gravidade) L.push([o.categoria, o.gravidade && 'gravidade ' + String(o.gravidade).toLowerCase()].filter(Boolean).join(' | '));
  if (o.setor) L.push('Local: ' + o.setor);
  if (o.descricao) L.push('Situação: ' + String(o.descricao).slice(0, 200));
  L.push('Acionado por: ' + (nomes[cfg.bombeiro] || cfg.bombeiro), 'Hora: ' + new Date().toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }),
    '', 'Responda *OK* ao receber e informe quanto tempo leva para chegar.');
  return L.join('\n');
}

async function telaAcionamento(pre) {
  pre = pre || {};
  v.innerHTML = '<h2>Plano de chamada</h2><p id="m" role="alert">Carregando a equipe...</p>';
  const r = await enviarOnline('acionamento', { op: 'plano' }, $('m'), {});
  if (!r) { v.insertAdjacentHTML('beforeend', '<button id="rt">Tentar de novo</button><button id="x">Menu</button>'); $('rt').onclick = () => telaAcionamento(pre); $('x').onclick = menu; return; }
  const ordem = p => (p.noPlantao ? 0 : 1) + String(p.turno || 'z') + p.nome;
  const pessoas = r.pessoas.slice().sort((a, b) => ordem(a).localeCompare(ordem(b), 'pt-BR'));
  const marc = new Set(pessoas.filter(p => p.noPlantao && p.fone && !p.eu).map(p => p.id)), abertos = new Set(), jaReg = new Set();
  const tAg = r.turnos.find(t => t[0] === r.turnoAgora);
  let editou = false, timer = null;
  v.innerHTML = `<h2>Plano de chamada</h2>
  <p>${tAg ? 'De plantão agora: <b>' + esc(tAg[1]) + '</b> (' + esc(tAg[2]) + ' às ' + esc(tAg[3]) + ')' : 'Não foi possível identificar o turno de agora. Confira a aba Turnos_Brigada.'}. Marque quem avisar e toque no botão de cada pessoa: o WhatsApp abre com a mensagem pronta.</p>
  <label>Local<input id="ac_set" maxlength="80" value="${esc(pre.setor || '')}"></label>
  <label>O que houve (sem nome nem dado de saúde)<textarea id="ac_desc" rows="2" maxlength="200">${esc(pre.descricao || '')}</textarea></label>
  <label>Mensagem<textarea id="ac_msg" rows="7"></textarea></label>
  <h3>Quem avisar</h3><div id="ac_lista"></div><div id="ac_envio"></div><p id="m2" role="status"></p>
  <button id="ac_meu">Meu contato (WhatsApp e turno)</button><button id="x">Menu</button>`;
  const montaMsg = () => { if (!editou) $('ac_msg').value = msgAcionamento({ categoria: pre.categoria, gravidade: pre.gravidade, setor: $('ac_set').value.trim(), descricao: $('ac_desc').value.trim() }); };
  const registrar = async () => {
    const novos = [...abertos].filter(i => !jaReg.has(i)); if (!novos.length) return;
    novos.forEach(i => jaReg.add(i));
    const x = await enviarOnline('acionamento', { op: 'registrar', protocolo: pre.protocolo || '', mensagem: $('ac_msg') ? $('ac_msg').value : '', destinos: novos }, $('m2') || {}, {});
    if (!x) novos.forEach(i => jaReg.delete(i)); else if ($('m2')) $('m2').textContent = 'Acionamento registrado: ' + novos.length + ' pessoa(s).';
  };
  const desenhar = () => {
    $('ac_lista').innerHTML = pessoas.map(p => {
      const t = r.turnos.find(x => x[0] === p.turno || x[1].toLowerCase() === String(p.turno).toLowerCase());
      return `<label style="display:flex;gap:10px;align-items:center;margin:6px 0"><input type="checkbox" data-id="${esc(p.id)}" ${marc.has(p.id) ? 'checked' : ''} ${p.fone ? '' : 'disabled'} style="width:auto;margin:0">
        <span>${esc(p.nome)}${p.eu ? ' (você)' : ''}<br><small>${t ? esc(t[1]) : 'sem turno'}${p.noPlantao ? ' · <b>de plantão</b>' : ''}${p.fone ? '' : ' · sem WhatsApp cadastrado'}</small></span></label>
        ${r.admin || p.eu ? `<button type="button" data-ed="${esc(p.id)}" style="padding:4px 10px">Editar contato</button>` : ''}`;
    }).join('') || '<p>Nenhum bombeiro cadastrado.</p>';
    $('ac_lista').querySelectorAll('[data-id]').forEach(c => c.onchange = () => { c.checked ? marc.add(c.dataset.id) : marc.delete(c.dataset.id); envio(); });
    $('ac_lista').querySelectorAll('[data-ed]').forEach(b => b.onclick = () => formContatoAcn(pessoas.find(p => p.id === b.dataset.ed), r, () => telaAcionamento(pre)));
    envio();
  };
  const envio = () => {
    const alvo = pessoas.filter(p => marc.has(p.id) && p.fone);
    $('ac_envio').innerHTML = alvo.length ? alvo.map(p => `<a data-w="${esc(p.id)}" style="display:block;text-align:center;margin:6px 0;padding:14px;border-radius:12px;background:${abertos.has(p.id) ? '#1b6b43' : '#1f9d55'};color:#fff;text-decoration:none" target="_blank" rel="noopener noreferrer" href="${esc(linkWa(p.fone, $('ac_msg').value))}">${abertos.has(p.id) ? '✓ ' : ''}WhatsApp: ${esc(p.nome)}</a>`).join('')
      : '<p>Marque pelo menos uma pessoa com WhatsApp cadastrado.</p>';
    $('ac_envio').querySelectorAll('[data-w]').forEach(a => a.addEventListener('click', () => {
      abertos.add(a.dataset.w); a.style.background = '#1b6b43'; if (!a.textContent.startsWith('✓')) a.textContent = '✓ ' + a.textContent;
      clearTimeout(timer); timer = setTimeout(registrar, 3000);
    }));
  };
  ['ac_set', 'ac_desc'].forEach(i => $(i).oninput = () => { montaMsg(); envio(); });
  $('ac_msg').oninput = () => { editou = true; envio(); };
  $('ac_msg').onchange = envio;
  $('ac_meu').onclick = () => formContatoAcn(pessoas.find(p => p.eu) || { id: cfg.bombeiro, nome: 'Você', fone: '', turno: '' }, r, () => telaAcionamento(pre));
  $('x').onclick = async () => { clearTimeout(timer); await registrar(); menu(); };
  montaMsg(); desenhar();
}

function formContatoAcn(p, r, depois) {
  v.innerHTML = `<h2>Contato de ${esc(p.nome)}</h2>
  <label>WhatsApp (DDD + número)<input id="ct_f" inputmode="tel" maxlength="20" value="${esc(p.fone ? p.fone.replace(/^55/, '') : '')}" placeholder="16999998888"></label>
  <label>Turno<select id="ct_t"><option value="">Sem turno</option>${r.turnos.map(t => `<option value="${esc(t[0])}" ${t[0] === p.turno || t[1].toLowerCase() === String(p.turno).toLowerCase() ? 'selected' : ''}>${esc(t[1])} (${esc(t[2])} às ${esc(t[3])})</option>`).join('')}</select></label>
  <p id="m" role="alert"></p><button class="main" id="s">Salvar</button><button id="x">Voltar</button>`;
  $('x').onclick = depois;
  $('s').onclick = async () => {
    const f = soDig($('ct_f').value);
    if (f && !/^(55)?\d{10,11}$/.test(f)) return $('m').textContent = 'WhatsApp inválido. Use DDD + número.';
    const x = await enviarOnline('acionamento', { op: 'contato', idAlvo: p.id, whatsapp: f, turno: $('ct_t').value }, $('m'), $('s'));
    if (x) depois();
  };
}

async function telaOcorrenciasLista() {
  v.innerHTML = '<h2>Ocorrências registradas</h2><p id="m" role="alert">Carregando...</p><div id="ol"></div><button class="main" id="oc_novo">Nova ocorrência</button><button id="x">Menu</button>';
  $('x').onclick = menu; $('oc_novo').onclick = () => telaOcorrencia();
  const r = await enviarOnline('ocorrencia_cad', { op: 'lista' }, $('m'), {});
  if (!r) return;
  $('m').textContent = r.lista.length ? '' : 'Nenhuma ocorrência registrada.';
  $('ol').innerHTML = r.lista.map(o => `<button data-id="${esc(o.id)}" style="text-align:left"><b>${esc(o.protocolo || '(sem protocolo)')}</b> · ${esc(o.categoria)}<br><small>${esc(o.data)} · ${esc(o.setor)} · ${esc(o.gravidade)}${o.editada ? ' · editada' : ''}${o.pendente ? ' · AVISO PENDENTE' : ''}</small></button>`).join('');
  v.querySelectorAll('#ol [data-id]').forEach(b => b.onclick = () => telaOcorrenciaDetalhe(b.dataset.id));
}

async function telaOcorrenciaDetalhe(id) {
  v.innerHTML = '<h2>Ocorrência</h2><p id="m" role="alert">Carregando...</p><div id="od"></div>';
  const r = await enviarOnline('ocorrencia_cad', { op: 'ver', id }, $('m'), {});
  if (!r) { v.insertAdjacentHTML('beforeend', '<button id="x">Voltar</button>'); $('x').onclick = telaOcorrenciasLista; return; }
  const o = r.ocorrencia;
  $('m').textContent = '';
  $('od').innerHTML = `<h3>${esc(o.protocolo)}${o.revisao ? ' (revisão ' + o.revisao + ')' : ''}</h3>` +
    o.secoes.map(([t, ls]) => `<h4>${esc(t)}</h4>` + ls.map(([a, b]) => `<p style="margin:4px 0"><b>${esc(a)}:</b> ${esc(b)}</p>`).join('')).join('') +
    `<p><small>Avisos: ${esc(o.avisos || 'nenhum registrado')}</small></p>` +
    (o.historico.length ? '<h4>Alterações</h4>' + o.historico.map(h => `<p style="margin:4px 0"><small>${esc(h.quando)} · ${esc(h.quem)} · ${esc(h.campo)}: "${esc(h.de)}" → "${esc(h.para)}". Motivo: ${esc(h.motivo)}</small></p>`).join('') : '') +
    (o.pdf ? `<a class="main" style="display:block;text-align:center;margin:8px 0;padding:14px;border-radius:12px;background:#1d4f91;color:#fff;text-decoration:none" target="_blank" rel="noopener noreferrer" href="${esc(o.pdf)}">Abrir formulário em PDF</a>` : '<p>O formulário em PDF ainda não foi gerado.</p>') +
    `<p id="m2" role="alert"></p>
    ${o.editavel ? '<button class="main" id="od_ed">Editar ocorrência</button>' : '<p><small>Registro antigo: não pode ser editado.</small></p>'}
    <button id="od_pdf">${o.pdf ? 'Gerar PDF novamente' : 'Gerar PDF'}</button><button id="od_rs">Reenviar avisos (e-mail, táxi, Teams)</button><button id="x">Voltar à lista</button>`;
  $('x').onclick = telaOcorrenciasLista;
  if ($('od_ed')) $('od_ed').onclick = () => telaOcorrencia({ id, protocolo: o.protocolo, modelo: o.modelo, campos: o.campos });
  $('od_pdf').onclick = async () => { const x = await enviarOnline('ocorrencia_cad', { op: 'pdf', id }, $('m2'), $('od_pdf')); if (x) telaOcorrenciaDetalhe(id); };
  $('od_rs').onclick = async () => { const x = await enviarOnline('ocorrencia_cad', { op: 'reenviar', id }, $('m2'), $('od_rs')); if (x) { $('m2').textContent = x.avisos; $('od_rs').disabled = false; } };
}

function formCategoriaOc(fixa) {
  fixa = typeof fixa === 'string' ? fixa : '';
  v.innerHTML = `<h2>${fixa ? 'Responsável pelas solicitações de táxi' : 'Nova categoria de ocorrência'}</h2>
  <p><small>Só é criada com responsável, e-mail e telefone. Eles recebem o aviso de toda ocorrência dessa categoria.</small></p>
  <label>Nome da categoria<input id="cn" maxlength="80" ${fixa ? `value="${esc(fixa)}" readonly` : ''}></label>
  <label>Formulário<select id="cm"><option value="">Escolha</option><option value="Geral"${fixa ? ' selected' : ''}>Geral (descrição e ação tomada)</option><option value="Clínico">Clínico ou acidente de trabalho (N.E, sintomas, socorro)</option><option value="Animal">Captura de animais e peçonhentos</option></select></label>
  <label>Responsável<input id="cr" maxlength="80"></label>
  <label>E-mail do responsável<input id="ce" type="email" maxlength="120" autocapitalize="none"></label>
  <label>Telefone / WhatsApp (com DDD)<input id="ct" inputmode="tel" maxlength="20"></label>
  <p id="m" role="alert"></p><button class="main" id="s">Criar categoria</button><button id="x">Voltar</button>`;
  if (fixa) $('cm').value = 'Geral';
  $('x').onclick = () => telaOcorrencia();
  $('s').onclick = async () => {
    const m = $('m');
    if (!$('cn').value.trim() || !$('cm').value) return m.textContent = 'Informe o nome e o formulário';
    const r = await enviarOnline('ocorrencia_cad', { op: 'categoria', categoria: $('cn').value.trim(), modelo: $('cm').value, responsavel: $('cr').value.trim(),
      email: $('ce').value.trim(), telefone: $('ct').value.trim() }, m, $('s'));
    if (!r) return;
    await sincronizar();
    telaOcorrencia();
  };
}

function formContatoSetor(setor) {
  v.innerHTML = `<h2>Responsável do setor</h2>
  <label>Setor<input id="cs" maxlength="80" value="${esc(setor || '')}"></label>
  <label>Responsável<input id="cr" maxlength="80"></label>
  <label>E-mail<input id="ce" type="email" maxlength="120" autocapitalize="none"></label>
  <label>Telefone / WhatsApp (com DDD)<input id="ct" inputmode="tel" maxlength="20"></label>
  <p id="m" role="alert"></p><button class="main" id="s">Salvar</button><button id="x">Voltar</button>`;
  $('x').onclick = () => telaOcorrencia();
  $('s').onclick = async () => {
    const m = $('m');
    const r = await enviarOnline('ocorrencia_cad', { op: 'setor', setor: $('cs').value.trim(), responsavel: $('cr').value.trim(),
      email: $('ce').value.trim(), telefone: $('ct').value.trim() }, m, $('s'));
    if (!r) return;
    await sincronizar();
    telaOcorrencia();
  };
}

// ---------- Relatório de turno ----------
const COMB_TURNO = ['Cheio', '3/4', '1/2', '1/4', 'Reserva'];
const ESCALAS_T = ['Normal', 'Hora extra', 'Troca', 'Hora extra por atestado médico'];
let TRN = null, TRNP = null;

function dataLocal(dt) { const p = n => String(n).padStart(2, '0'); return dt.getFullYear() + '-' + p(dt.getMonth() + 1) + '-' + p(dt.getDate()); }
function turnoAgora() {
  const n = new Date(), h = n.getHours(), base = new Date(n);
  if (h < 6) base.setDate(base.getDate() - 1);
  return { data: dataLocal(base), turno: h < 6 || h >= 18 ? 'Noturno' : 'Diurno' };
}
function guardarRascunhoTurno() { try { set('rascunho_turno', Object.assign({ bombeiro: cfg.bombeiro }, TRN)); } catch (e) {} }

async function telaTurno() {
  const ag = turnoAgora(), r = get('rascunho_turno', null);
  TRN = r && r.bombeiro === cfg.bombeiro && r.data && Date.now() - (r.salvoEm || 0) < 36 * 3600e3 ? r
    : { data: ag.data, turno: ag.turno, escala: 'Normal', escalaDetalhe: '', painel: '', painelFalhas: '', viaturas: {}, desmarcadas: [], manuais: [], adicionais: '' };
  TRN.salvoEm = Date.now();
  carregarTurno();
}

async function carregarTurno() {
  v.innerHTML = '<h2>Relatório de turno</h2><p id="m" role="alert">Carregando dados do app...</p>';
  const r = await enviarOnline('turno', { op: 'previa', data: TRN.data, turno: TRN.turno }, $('m'), {});
  if (!r) { v.insertAdjacentHTML('beforeend', '<button id="x">Menu</button><button id="rt">Tentar de novo</button>'); $('x').onclick = menu; $('rt').onclick = carregarTurno; return; }
  TRNP = r;
  r.viaturas.forEach(x => { const t = TRN.viaturas[x.id] = TRN.viaturas[x.id] || {}; if (t.kmInicio === undefined) t.kmInicio = x.kmSugerido === '' ? '' : String(x.kmSugerido); });
  desenharTurno();
}

function desenharTurno() {
  const P = TRNP, T = TRN;
  const op = (nome, val, txt, on) => `<label style="display:flex;gap:10px;align-items:center;margin:6px 0"><input type="radio" name="${nome}" value="${esc(val)}" ${on ? 'checked' : ''} style="width:auto;margin:0">${esc(txt)}</label>`;
  const precisaDet = T.escala === 'Troca' || T.escala === 'Hora extra por atestado médico';
  v.innerHTML = `<h2>Relatório de turno</h2>
  ${P.existente ? '<p role="alert" style="border:2px solid var(--warn,#ffc83d);border-radius:10px;padding:10px">Você já enviou o relatório deste turno. Ao finalizar de novo, a nova versão substitui a anterior.</p>' : ''}
  <label>Data<input type="date" id="td" value="${esc(T.data)}"></label>
  <label>Turno<select id="tt"><option value="Diurno" ${T.turno === 'Diurno' ? 'selected' : ''}>Diurno (06 x 18)</option><option value="Noturno" ${T.turno === 'Noturno' ? 'selected' : ''}>Noturno (18 x 06)</option></select></label>
  <p><small>Período: ${esc(P.janela)}</small></p>
  <p>Bombeiro: <b>${esc(P.bombeiro.nome)}</b><br>N.E: <b>${esc(P.bombeiro.ne || 'não cadastrado')}</b></p>
  <h3>Escala</h3>${ESCALAS_T.map(e => op('esc', e, e, T.escala === e)).join('')}
  <label id="edl" style="display:${precisaDet ? 'block' : 'none'}"><span id="edt">${T.escala === 'Troca' ? 'Troca com quem' : 'Quem foi substituído'}</span><input id="ed" value="${esc(T.escalaDetalhe)}" maxlength="120"></label>
  <h3>Painel de incêndio</h3>${op('pn', 'OK', 'OK', T.painel === 'OK')}${op('pn', 'NOK', 'NOK (com falhas)', T.painel === 'NOK')}
  <label id="pfl" style="display:${T.painel === 'NOK' ? 'block' : 'none'}">Descreva as falhas<textarea id="pf" rows="3" maxlength="1000">${esc(T.painelFalhas)}</textarea></label>
  <h3>Viaturas</h3>
  ${P.viaturas.length ? P.viaturas.map(x => { const t = T.viaturas[x.id] || {}; return `<div style="border:1px solid var(--line,#3b4864);border-radius:10px;padding:10px;margin:8px 0"><b>${esc(x.nome)}</b>
    <label>Km no início do turno<input inputmode="decimal" data-v="${esc(x.id)}" data-k="kmInicio" value="${esc(t.kmInicio || '')}"></label>
    <label>Km no fim do turno<input inputmode="decimal" data-v="${esc(x.id)}" data-k="kmFinal" value="${esc(t.kmFinal || '')}"></label>
    <label>Nível de combustível<select data-v="${esc(x.id)}" data-k="combustivel"><option value="">Escolha</option>${COMB_TURNO.map(c => `<option ${t.combustivel === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label>
    <p style="margin:6px 0"><small>Checklist(s) no turno: ${x.checklists}${x.saidas ? ' · saídas registradas: ' + x.saidas + (x.kmUso ? ' (' + x.kmUso + ' km)' : '') : ''}</small></p>
    ${x.irregularidades.length ? '<p style="margin:6px 0"><b>Irregularidades do checklist:</b></p>' + x.irregularidades.map(i => `<p style="margin:3px 0"><small>Item ${i.n}${i.pare ? ' (PARE)' : ''}: ${esc(i.item)}${i.obs ? ' — ' + esc(i.obs) : ''}</small></p>`).join('') : '<p style="margin:6px 0"><small>Sem irregularidades no checklist deste turno.</small></p>'}
    <label>Observações<textarea rows="2" maxlength="500" data-v="${esc(x.id)}" data-k="obs">${esc(t.obs || '')}</textarea></label>
    <p style="margin:4px 0"><small>Deixe km e combustível em branco se a viatura não for conferida.</small></p></div>`; }).join('') : '<p>Nenhuma viatura cadastrada com checklist.</p>'}
  <h3>Diário do plantão</h3>
  <p><small>Atividades que o app já registrou em seu nome neste turno. Desmarque o que não quiser no relatório.</small></p>
  ${P.atividades.length ? P.atividades.map(a => `<label style="display:flex;gap:10px;align-items:flex-start;margin:8px 0"><input type="checkbox" data-a="${esc(a.id)}" ${T.desmarcadas.includes(a.id) ? '' : 'checked'} style="width:auto;margin:4px 0 0"><span>${a.hora ? '<b>' + esc(a.hora) + '</b> ' : ''}${esc(a.texto)}</span></label>`).join('') : '<p><small>Nenhuma atividade registrada no app neste período.</small></p>'}
  <div id="man">${T.manuais.map((a, i) => `<p style="margin:8px 0;border-left:3px solid var(--line,#3b4864);padding-left:8px">${a.hora ? '<b>' + esc(a.hora) + '</b> ' : ''}${esc(a.texto)} <button data-rm="${i}" style="width:auto;padding:4px 10px;margin:0 0 0 6px">Remover</button></p>`).join('')}</div>
  <label>Outra atividade (hora opcional)<input type="time" id="mh"></label>
  <label>Descrição<textarea id="mt" rows="2" maxlength="400" placeholder="Ex.: teste semanal da casa de bombas"></textarea></label>
  <button id="ma">Adicionar atividade</button>
  <label>Dados adicionais<textarea id="ta" rows="4" maxlength="2000">${esc(T.adicionais)}</textarea></label>
  <p id="m" role="alert"></p>
  <button class="main" id="ts">Finalizar plantão, gerar PDF e enviar por e-mail</button>
  <button id="tl">Relatórios anteriores</button><button id="x">Menu</button>`;
  const salvar = () => { guardarRascunhoTurno(); };
  $('td').onchange = () => { T.data = $('td').value; salvar(); carregarTurno(); };
  $('tt').onchange = () => { T.turno = $('tt').value; salvar(); carregarTurno(); };
  v.querySelectorAll('[name=esc]').forEach(r => r.onchange = () => {
    T.escala = r.value; if (!(T.escala === 'Troca' || T.escala === 'Hora extra por atestado médico')) T.escalaDetalhe = '';
    $('edl').style.display = (T.escala === 'Troca' || T.escala === 'Hora extra por atestado médico') ? 'block' : 'none';
    $('edt').textContent = T.escala === 'Troca' ? 'Troca com quem' : 'Quem foi substituído'; salvar();
  });
  $('ed').oninput = () => { T.escalaDetalhe = $('ed').value; salvar(); };
  v.querySelectorAll('[name=pn]').forEach(r => r.onchange = () => { T.painel = r.value; $('pfl').style.display = r.value === 'NOK' ? 'block' : 'none'; salvar(); });
  $('pf').oninput = () => { T.painelFalhas = $('pf').value; salvar(); };
  v.querySelectorAll('[data-v]').forEach(el => el[el.tagName === 'SELECT' ? 'onchange' : 'oninput'] = () => { (T.viaturas[el.dataset.v] = T.viaturas[el.dataset.v] || {})[el.dataset.k] = el.value; salvar(); });
  v.querySelectorAll('[data-a]').forEach(el => el.onchange = () => { T.desmarcadas = T.desmarcadas.filter(x => x !== el.dataset.a); if (!el.checked) T.desmarcadas.push(el.dataset.a); salvar(); });
  v.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { T.manuais.splice(Number(b.dataset.rm), 1); salvar(); desenharTurno(); });
  $('ma').onclick = () => {
    const t = $('mt').value.trim();
    if (t.length < 2) return $('m').textContent = 'Escreva a atividade.';
    T.manuais.push({ hora: $('mh').value || '', texto: t }); salvar(); desenharTurno();
  };
  $('ta').oninput = () => { T.adicionais = $('ta').value; salvar(); };
  $('x').onclick = menu; $('tl').onclick = telaTurnosLista;
  $('ts').onclick = async () => {
    const m = $('m');
    const dados = { op: 'salvar', data: T.data, turno: T.turno, escala: T.escala, escalaDetalhe: T.escalaDetalhe, painel: T.painel, painelFalhas: T.painelFalhas,
      viaturas: P.viaturas.map(x => Object.assign({ id: x.id }, T.viaturas[x.id] || {})),
      atividades: P.atividades.filter(a => !T.desmarcadas.includes(a.id)).map(a => ({ hora: a.hora, texto: a.texto, manual: false }))
        .concat(T.manuais.map(a => ({ hora: a.hora, texto: a.texto, manual: true }))),
      adicionais: T.adicionais, substituir: !!P.existente };
    if (!T.painel) return m.textContent = 'Informe se o painel de incêndio está OK ou NOK.';
    const r = await enviarOnline('turno', dados, m, $('ts'));
    if (!r) return;
    try { localStorage.removeItem('rascunho_turno'); } catch (e) {}
    resultadoTurno(r);
  };
}

function resultadoTurno(r) {
  const ok = r.email === 'OK';
  v.innerHTML = `<h2>Plantão finalizado</h2>
  <p>${r.url ? 'O relatório em PDF foi gerado.' : esc(r.aviso || 'O PDF ainda não foi gerado.')}</p>
  <p role="alert">${ok ? 'E-mail enviado com o PDF.' : r.email === 'SEM DESTINATARIO' ? 'Nenhum e-mail cadastrado para receber o relatório. Peça ao administrador para configurar os e-mails do relatório de turno.' : 'O e-mail não saiu agora. O sistema tenta de novo sozinho a cada 15 minutos.'}</p>
  ${r.url ? `<a class="main" style="display:block;text-align:center;margin:8px 0;padding:14px;border-radius:12px;background:#1d4f91;color:#fff;text-decoration:none" target="_blank" rel="noopener noreferrer" href="${esc(r.url)}">Abrir o PDF</a>` : ''}
  <button id="x">Menu</button>`;
  $('x').onclick = menu;
}

async function telaTurnosLista() {
  v.innerHTML = '<h2>Relatórios de turno</h2><p id="m" role="alert">Carregando...</p><div id="tl2"></div><button id="x">Voltar</button>';
  $('x').onclick = () => { TRNP ? desenharTurno() : menu(); };
  const r = await enviarOnline('turno', { op: 'lista' }, $('m'), {});
  if (!r) return;
  $('m').textContent = r.lista.length ? '' : 'Nenhum relatório enviado ainda.';
  $('tl2').innerHTML = r.lista.map(t => `<div style="border:1px solid var(--line,#3b4864);border-radius:10px;padding:10px;margin:8px 0"><b>${esc(t.data)}</b> · ${esc(t.turno)} · ${esc(t.escala)}${t.revisao ? ' (revisão ' + t.revisao + ')' : ''}<br>
    <small>${t.status === 'Substituído' ? 'Substituído por versão mais nova' : 'E-mail: ' + esc(t.email || '-')}</small><br>
    ${t.url ? `<a href="${esc(t.url)}" target="_blank" rel="noopener noreferrer">Abrir PDF</a>` : '<small>PDF não gerado</small>'}
    ${t.status !== 'Substituído' ? `<button data-id="${esc(t.id)}" style="margin-top:6px">Reenviar e-mail</button>` : ''}</div>`).join('');
  v.querySelectorAll('#tl2 [data-id]').forEach(b => b.onclick = async () => {
    const x = await enviarOnline('turno', { op: 'reenviar', id: b.dataset.id }, $('m'), b);
    if (x) { $('m').textContent = x.email === 'OK' ? 'E-mail enviado.' : x.email === 'SEM DESTINATARIO' ? 'Sem e-mail cadastrado para receber.' : 'Não saiu agora; o sistema tenta de novo.'; b.disabled = false; }
  });
}
