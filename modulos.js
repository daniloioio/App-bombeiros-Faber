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
    '<button id="a">Atualizar e enviar</button><button id="g">Configurações</button>';
  v.querySelectorAll('[data-m]').forEach(b =>
    b.onclick = () => b.dataset.m === 'ext' ? lista() : formulario(b.dataset.m));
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
