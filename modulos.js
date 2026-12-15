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
    '<button class="main" data-m="cad">Cadastros</button><button class="main" data-m="qr">Etiquetas QR</button>' +
    '<button id="a">Atualizar e enviar</button><button id="g">Configurações</button>';
  v.querySelectorAll('[data-m]').forEach(b =>
    b.onclick = () => {
      const k = b.dataset.m;
      if (k === 'ext') lista();
      else if (k === 'cad') telaCadastros();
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
  extintor: ['Extintor', true, [['Numero_cilindro', 'Nº do cilindro', 't?'], ['Setor', 'Setor', 't'],
    ['Local_exato', 'Local exato', 't'], ['Tipo', 'Tipo', OPC_TIPO], ['Capacidade', 'Capacidade (ex.: 6 kg)', 't'],
    ['Validade_recarga', 'Validade da recarga', 'd'],
    ['Ano_proximo_teste_hidrostatico', 'Ano do próximo teste hidrostático', 'n'],
    ['Peso_vazio_kg', 'Peso vazio timbrado (kg, só CO2)', 'n?'],
    ['Peso_cheio_kg', 'Peso cheio timbrado (kg, só CO2)', 'n?']]],
  mangueira: ['Mangueira', true, [['Setor', 'Setor', 't'], ['Abrigo', 'Abrigo', 't'],
    ['Tipo', 'Tipo', ['1', '2', '3', '4', '5']], ['Diametro_pol', 'Diâmetro (pol)', ['1 1/2', '2 1/2']],
    ['Comprimento_m', 'Comprimento (m)', 'n'], ['Proximo_teste', 'Próximo teste hidrostático', 'd']]],
  viatura: ['Viatura', true, [['Placa', 'Placa', 't'], ['Modelo', 'Modelo', 't'],
    ['Km_atual', 'Km atual', 'n'], ['Proxima_revisao', 'Próxima revisão', 'd?']]],
  item: ['Item de estoque', false, [['Item', 'Item', 't'], ['Unidade', 'Unidade (un, cx...)', 't'],
    ['Estoque_minimo', 'Estoque mínimo', 'n']]],
  bombeiro: ['Bombeiro', false, [['Nome', 'Nome', 't'], ['Email', 'E-mail', 't?'], ['Turno', 'Turno', 't?']]]
};

function telaCadastros() {
  v.innerHTML = '<h2>Cadastros</h2>' + Object.entries(CAD).map(([k, c]) =>
    `<button class="main" data-c="${k}">Novo: ${c[0]}</button>`).join('') + '<button id="x">Menu</button>';
  v.querySelectorAll('[data-c]').forEach(b => b.onclick = () => formCadastro(b.dataset.c));
  $('x').onclick = menu;
}

function formCadastro(ent) {
  const [titulo, etiqueta, campos] = CAD[ent];
  v.innerHTML = `<h2>Novo: ${titulo}</h2>` + campos.map(([nome, rotulo, tipo]) => {
    const t = typeof tipo === 'string' ? tipo.replace('?', '') : tipo;
    const opc = typeof tipo === 'string' && tipo.endsWith('?') ? ' (opcional)' : '';
    const ctl = Array.isArray(t)
      ? `<select id="${nome}"><option value="">Escolha</option>${t.map(o => `<option>${esc(o)}</option>`).join('')}</select>`
      : `<input id="${nome}" ${t === 'd' ? 'type="date"' : t === 'n' ? 'inputmode="decimal"' : ''}>`;
    return `<label>${rotulo}${opc}${ctl}</label>`;
  }).join('') + '<p id="m" role="alert"></p><button class="main" id="s">Cadastrar</button><button id="x">Voltar</button>';
  $('x').onclick = telaCadastros;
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
      v.innerHTML = `<h2>${titulo} cadastrado</h2><p style="font-size:1.4rem;font-weight:700">${esc(r.id)}</p>` +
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
