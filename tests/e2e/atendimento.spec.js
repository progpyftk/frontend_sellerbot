const { expect, test } = require('@playwright/test')

// A fila é compartilhada pelos contextos do navegador, sem conta, serviço ou token externo.
const names = ['Bia Fernandes', 'Leo Santos', 'Marina Alves', 'Diego Costa', 'Nina Martins', 'Rafa Melo']
const questions = [
  'A fonte é compatível com o meu notebook?',
  'Vocês entregam hoje em São Paulo?',
  'Obrigada pelo atendimento!',
  'Como funciona a garantia?',
  'Posso pagar com Pix?',
  'Preciso confirmar o modelo da fonte.',
]
const operators = { 1: 'Ana Lima', 2: 'Caio Reis' }
const timestamp = i => new Date(Date.UTC(2027, 0, 2, 13, 45 - i * 7)).toISOString()
const rows = () => names.map((remetente, i) => ({
  id: i + 1, remetente, conta: 'Loja Alfa', canal: i % 2 + 1, rede: i % 2 ? 'instagram' : 'whatsapp',
  atualizada: timestamp(i), superficie: 'privada', previa: questions[i], tipo: 'inbound',
  versao: 1, estado: i === 2 ? 'resolvida' : 'nova', owner: null,
}))

async function setup(page, records, actor = 1, admin = false) {
  const user = {
    id: actor, username: operators[actor], areas: { atendimento: 'edicao' }, nivel: 'equipe',
    gerencia_acessos: false, atendimento_habilitado: true, clientes: [{ id: 8, nome: 'Loja Alfa' }, { id: 9, nome: 'Loja Beta' }],
  }
  const offers = []
  const profiles = {}
  if (admin) {
    user.nivel = 'master'
    user.clientes = [{ id: 8, nome: 'Orand' }, { id: 9, nome: 'Dose Verde' }]
  }
  await page.addInitScript(u => {
    localStorage.setItem('accessToken', 'simulado')
    localStorage.setItem('currentUser', JSON.stringify(u))
    if (!sessionStorage.getItem('clienteAberto')) sessionStorage.setItem('clienteAberto', '8')
  }, user)
  await page.route('**/*', async route => {
    const req = route.request()
    const url = new URL(req.url())
    if (url.pathname.endsWith('/users/me/')) return route.fulfill({ json: user })
    if (url.pathname.endsWith('/users/atendimento/empresas/')) {
      const results = user.clientes.map((e, i) => ({
        ...e, pendentes: i ? 3 : records.filter(r => ['nova', 'atendimento'].includes(r.estado)).length,
        ...(admin ? { pedidos: i ? 3 : 4, pagos: 2, receita: i ? '120.00' : '210.00',
          conversas: i ? 10 : 8, conversao: i ? 20 : 25 } : {}),
      }))
      const totais = { pendentes: results[0].pendentes + 3, pedidos: 7, pagos: 4, receita: '330.00', conversas: 18, conversao: 22.22 }
      return route.fulfill({ json: { results, totais, geral: admin } })
    }
    if (!url.pathname.includes('/api/atendimento/')) {
      if (url.origin === new URL(test.info().project.use.baseURL).origin) return route.continue()
      return route.abort()
    }
    const empresa = Number(req.headers()['x-cliente'])
    const company = empresa === 9 ? [] : records
    if (url.pathname.endsWith('/canais/')) return route.fulfill({ json: { empresa, gerencia: admin, results: [
      { id: 1, rede: 'whatsapp', conta: 'Loja teste', superficie: 'privada', permissao_resposta: true },
    ] } })
    if (url.pathname.endsWith('/agente/')) {
      if (req.method() === 'PUT') profiles[empresa] = { ...req.postDataJSON(), versao: 1 }
      return route.fulfill({ json: { empresa, perfil: profiles[empresa] ||
        { nome: 'Assistente', tom: 'direto', regras: '', conhecimento: '', versao: 0, ativo: false } } })
    }
    if (url.pathname.endsWith('/comercial/') && req.method() === 'GET') {
      const conversa = Number(url.searchParams.get('conversa'))
      const aba = url.searchParams.get('aba')
      const results = aba === 'clientes' ? company.map(r => ({ ...r, conversa: r.id, contato: r.remetente })) :
        offers.filter(o => o.empresa === empresa && (!conversa || conversa === o.conversa) && (aba !== 'pedidos' || o.pedido))
      const versao = company.find(r => r.id === conversa)?.versao
      return route.fulfill({ json: { empresa, conversa, versao, results, totais: { receita: '0.00', pedidos: 1, pagos: 0, conversas: 5, pendentes: 5, conversao: 0 } } })
    }
    const view = row => ({
      ...row, empresa, minha: row.owner === actor,
      responsavel: row.owner ? { id: row.owner, nome: operators[row.owner] } : null,
    })
    const match = url.pathname.match(/conversas\/(\d+)/)
    if (!match) {
      const params = url.searchParams
      const results = company.filter(row => (!params.get('rede') || row.rede === params.get('rede')) &&
        (!params.get('estado') || row.estado === params.get('estado')) &&
        row.remetente.toLowerCase().includes((params.get('busca') || '').toLowerCase())).map(view)
      return route.fulfill({ json: { results, count: results.length, cursor: null, empresa, canais: [1, 2] } })
    }
    const row = company.find(r => r.id === Number(match[1]))
    if (!row) return route.fulfill({ status: 404, json: {} })
    const detail = () => ({
      ...view(row), cursor: null,
      acoes: row.estado === 'resolvida' ? ['reabrir'] : !row.owner ? ['assumir']
        : row.owner === actor ? ['transferir', 'aguardar', 'resolver'] : [],
      bloqueio: row.owner === actor ? null : 'Apenas o responsável pode escrever.',
      destinos: [{ id: 3 - actor, nome: operators[3 - actor] }],
      mensagens: row.empty ? [] : [
        { id: 1, tipo: 'inbound', texto: 'Olá! Estou procurando uma fonte de 65 W.', instante: timestamp(3) },
        { id: 2, tipo: 'own', texto: 'Olá! Posso ajudar. Qual é a sua dúvida?', instante: timestamp(2), entrega: 'read' },
        { id: 3, tipo: 'inbound', texto: row.previa, instante: timestamp(0) },
      ],
    })
    if (req.method() === 'POST') {
      const body = req.postDataJSON()
      if (body.versao !== row.versao) return route.fulfill({ status: 409, json: { atual: detail() } })
      if (body.acao === 'oportunidade') offers.push({ id: offers.length + 1, empresa, conversa: row.id,
        produto: body.produto, valor: body.valor, estado: 'aberta', contato: row.remetente, rede: row.rede, conta: row.conta, criada: timestamp(0) })
      if (body.acao === 'pedido') Object.assign(offers.find(o => o.id === body.oportunidade),
        { pedido: 'SIM-000001', estado: 'pendente', gerado: timestamp(0) })
      row.versao++
      row.owner = body.acao === 'resolver' ? null : body.destino || actor
      row.estado = row.owner ? 'atendimento' : 'resolvida'
    }
    return route.fulfill({ json: detail() })
  })
  await page.goto('/app/atendimento')
  await expect(page.getByRole('heading', { name: 'Mensagens privadas' })).toBeVisible()
}

const thread = (page, nome) => page.getByRole('button', { name: new RegExp(nome) })
const action = (page, name) => page.getByRole('button', { name, exact: true })
const editor = page => page.getByRole('textbox', { name: 'Rascunho' })

test('link direto descarta liberação antiga e oculta a central de outro login', async ({ page }) => {
  const user = { id: 55, username: 'outro', nivel: 'equipe', areas: { atendimento: 'edicao' },
    gerencia_acessos: false, clientes: [], atendimento_habilitado: false }
  await page.addInitScript(u => {
    localStorage.setItem('accessToken', 'simulado')
    localStorage.setItem('currentUser', JSON.stringify({ ...u, atendimento_habilitado: true }))
  }, user)
  const consultas = []
  await page.route('**/*', route => {
    const url = new URL(route.request().url())
    if (url.pathname.endsWith('/users/me/')) return route.fulfill({ json: user })
    if (/\/(users|api)\/atendimento\//.test(url.pathname)) consultas.push(url.pathname)
    if (url.origin === new URL(test.info().project.use.baseURL).origin) return route.continue()
    return route.abort()
  })
  await page.goto('/app/atendimento?aba=agente')
  await expect(page).toHaveURL(/\/app\/settings$/)
  await expect(page.locator('.nav-section-label').filter({ hasText: 'Atendimento' })).toHaveCount(0)
  await expect(page.locator('.central')).toHaveCount(0)
  expect(consultas).toEqual([])
})

test('disputa, transferência, conclusão e reabertura por dois logins', async ({ page, context, browser }, info) => {
  const records = rows()
  const second = await browser.newPage({ viewport: page.viewportSize() })
  await setup(page, records)
  await setup(second, records, 2)
  await thread(page, names[0]).click()
  await thread(second, names[0]).click()
  await action(page, 'Assumir').click()
  await expect(editor(page)).toBeEnabled()
  await editor(page).fill('Pode me informar o modelo completo do notebook?')
  if (process.env.ATD_PROOF) await page.screenshot({ path: process.env.ATD_PROOF + '/' + info.project.name + '.png', scale: 'css' })
  await action(second, 'Assumir').click()
  await expect(editor(second)).toBeDisabled()
  await expect(second.getByText(/A conversa mudou/)).toBeVisible()
  await action(page, 'Transferir').click()
  await page.getByRole('combobox', { name: 'Novo responsável' }).click()
  await page.getByRole('option', { name: 'Caio Reis' }).click()
  await action(page, 'Confirmar transferência').click()
  await expect(editor(page)).toBeDisabled()
  await second.evaluate(() => window.dispatchEvent(new Event('focus')))
  await expect(editor(second)).toBeEnabled()
  await action(second, 'Resolver').click()
  await action(second, 'Reabrir').click()
  await expect(editor(second)).toBeEnabled()
  await second.close()
})

test('teclado, filtro de canal, rascunho isolado e ausência de histórico', async ({ page }, info) => {
  const records = rows()
  records[0].owner = records[1].owner = 1
  records[0].estado = records[1].estado = 'atendimento'
  records[1].empty = true
  await setup(page, records)
  await thread(page, names[0]).focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { name: names[0] })).toBeFocused()
  await editor(page).fill('Texto privado só no WhatsApp')
  await page.keyboard.press('Escape')
  await expect(thread(page, names[0])).toBeFocused()
  await action(page, 'Instagram').click()
  await thread(page, names[1]).click()
  await expect(editor(page)).toHaveValue('')
  await expect(page.getByText('Ainda não há mensagens.')).toBeVisible()
  if (info.project.name === 'mobile') await action(page, 'Voltar à lista').click()
  await action(page, 'Todos').click()
  await thread(page, names[0]).click()
  await expect(editor(page)).toHaveValue('Texto privado só no WhatsApp')
  expect(await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]))).not.toContain('Texto privado')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('falha de rede pausa o editor e a volta reconcilia a atribuição', async ({ page, context }) => {
  const records = rows()
  records[0].owner = 1
  await setup(page, records)
  await thread(page, names[0]).click()
  await editor(page).fill('Rascunho da aba')
  await context.setOffline(true)
  await expect(editor(page)).toBeDisabled()
  await expect(editor(page)).toHaveValue('Rascunho da aba')
  records[0].owner = 2
  records[0].versao++
  await context.setOffline(false)
  await expect(page.locator('.operator')).toContainText('Caio Reis')
  await expect(editor(page)).toBeDisabled()
})

test('troca de empresa durante a consulta não expõe a seleção anterior', async ({ page }) => {
  await setup(page, rows())
  await page.route('**/api/atendimento/conversas/1/**', async route => {
    await new Promise(resolve => setTimeout(resolve, 450))
    await route.fulfill({ json: { id: 1, empresa: 8, remetente: 'Nome tardio' } }).catch(() => {})
  })
  await thread(page, names[0]).click()
  await page.locator('.cliente-select').click()
  await page.getByRole('option', { name: 'Loja Beta' }).click()
  await expect(page.getByText('Nenhuma conversa encontrada')).toBeVisible()
  await expect(page.getByText('Nome tardio')).toHaveCount(0)
})

const aba = (page, label) => page.getByRole('link', { name: label, exact: true })
async function irPara(page, label) {
  const mais = action(page, 'Mais seções')
  if (await mais.isVisible() && !['Conversas', 'Pedidos'].includes(label)) await mais.click()
  await aba(page, label).click()
  await expect(page.getByRole('navigation', { name: 'Outras seções' })).toBeHidden()
}
async function menu(page, info) {
  if (info.project.name === 'mobile') await page.locator('.menu-toggle').click()
}
async function prova(page, info, nome) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  if (process.env.ATD_PROOF) await page.screenshot({ path: process.env.ATD_PROOF + '/' + nome + '-' + info.project.name + '.png', scale: 'css', animations: 'disabled' })
}

test('oportunidade, confirmação, pedido e retorno ao contato da loja', async ({ page }, info) => {
  if (info.project.name === 'desktop') await page.setViewportSize({ width: 1520, height: 920 })
  const records = rows()
  records[0].owner = 1
  records[0].estado = 'atendimento'
  records.forEach(r => { r.conta = 'Orand' })
  await setup(page, records, 1, true)
  await thread(page, names[0]).click()
  await editor(page).fill('Qual é o modelo do seu notebook?')
  const panel = action(page, 'Painel de venda')
  if (await panel.getAttribute('aria-expanded') !== 'true') await panel.click()
  await page.getByLabel('Produto de interesse').fill('Fonte compatível 65 W')
  await page.getByLabel('Valor total').fill('119,90')
  await action(page, 'Registrar oportunidade').click()
  await action(page, 'Gerar pedido').click()
  await page.getByRole('button', { name: /Confirmar R/ }).click()
  await expect(page.getByText('Pendente', { exact: true })).toBeVisible()
  await prova(page, info, 'venda')
  await action(page, 'Fechar venda').click()
  await irPara(page, 'Pedidos')
  await expect(page.getByText('SIM-000001')).toBeVisible()
  await prova(page, info, 'pedidos')
  await page.getByText('SIM-000001').click()
  await expect(editor(page)).toHaveValue('Qual é o modelo do seu notebook?')
  await irPara(page, 'Oportunidades')
  await expect(page.getByText('Fonte compatível 65 W')).toBeVisible()
  await irPara(page, 'Clientes')
  await expect(page.locator('.record')).toHaveCount(6)
  await irPara(page, 'Indicadores')
  await expect(page.getByText('Receita', { exact: true })).toBeVisible()
  await irPara(page, 'Configurações')
  await expect(page.getByText('Leitura e resposta')).toBeVisible()
})

test('visão gerencial, troca no menu e perfil independente por empresa', async ({ page }, info) => {
  await setup(page, rows(), 1, true)
  await irPara(page, 'Agente IA')
  await page.getByLabel('Nome do agente').fill('Equipe Orand')
  await action(page, 'Salvar perfil').click()
  await expect(page.getByText('Perfil salvo na simulação.')).toBeVisible()
  await menu(page, info)
  await action(page, 'Visão geral').click()
  await expect(page.getByText('22,22%')).toBeVisible()
  await expect(page.getByText(names[0])).toHaveCount(0)
  await prova(page, info, 'geral')
  await menu(page, info)
  await page.locator('.empresas button').filter({ hasText: 'Dose Verde' }).press('Enter')
  await expect(page.locator('.cliente-select')).toContainText('Dose Verde')
  await expect(page.getByText('Nenhuma conversa encontrada')).toBeVisible()
  await irPara(page, 'Agente IA')
  await expect(page.getByLabel('Nome do agente')).toHaveValue('Assistente')
})

test('equipe sem gestão perde acesso à empresa durante a consulta', async ({ page }) => {
  await setup(page, rows())
  await expect(aba(page, 'Agente IA')).toHaveCount(0)
  await expect(action(page, 'Visão geral')).toHaveCount(0)
  await thread(page, names[0]).click()
  await expect(editor(page)).toBeVisible()
  await page.route('**/users/atendimento/empresas/', route => route.fulfill({ json: { geral: false, results: [], totais: { pendentes: 0 } } }))
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await expect(page.getByText('Atendimento indisponível nesta empresa')).toBeVisible()
  await expect(editor(page)).toHaveCount(0)
})

test('revogação de canal entre páginas descarta os contatos antigos', async ({ page }) => {
  await setup(page, rows())
  let restrito = false
  await page.route('**/api/atendimento/comercial/**', route => {
    const depois = new URL(route.request().url()).searchParams.has('cursor')
    if (depois) restrito = true
    const contato = restrito ? 'Contato permitido' : 'Contato anterior'
    return route.fulfill({ json: { empresa: 8, canais: restrito ? [1] : [1, 2], cursor: restrito ? null : 'segue',
      results: [{ conversa: restrito ? 1 : 2, contato, conta: 'Loja teste', rede: 'whatsapp', estado: 'nova', atualizada: timestamp(0) }] } })
  })
  await irPara(page, 'Clientes')
  await expect(page.getByText('Contato anterior')).toBeVisible()
  await action(page, 'Carregar mais').click()
  await expect(page.getByText('Contato permitido')).toBeVisible()
  await expect(page.getByText('Contato anterior')).toHaveCount(0)
})

test('perfil em edição aguarda reconfirmação depois de uma falha de rede', async ({ page }) => {
  await setup(page, rows(), 1, true)
  await irPara(page, 'Agente IA')
  await page.getByLabel('Nome do agente').fill('Em edição')
  await page.route('**/api/atendimento/canais/', route => route.abort(), { times: 1 })
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await expect(action(page, 'Salvar perfil')).toBeDisabled()
  await action(page, 'Tentar novamente').click()
  await expect(action(page, 'Salvar perfil')).toBeEnabled()
  await expect(page.getByLabel('Nome do agente')).toHaveValue('Em edição')
})

// Controlar a resposta sem depender de temporizadores ou da velocidade da máquina.
function reterProxima(page, caminho, metodo) {
  let soltar
  const espera = new Promise(resolve => { soltar = resolve })
  const preparar = page.route(caminho, async route => {
    if (route.request().method() === metodo) await espera
    await route.fallback()
  })
  return { preparar, soltar }
}

test('ação pendente não abre o contato errado e a seleção seguinte limpa o anterior', async ({ page }) => {
  await setup(page, rows())
  await thread(page, names[0]).click()
  const acao = reterProxima(page, '**/conversas/1/acoes/', 'POST')
  await acao.preparar
  await action(page, 'Assumir').click()
  await irPara(page, 'Clientes')
  const outra = page.locator('.record').filter({ hasText: names[1] })
  await expect(outra).toBeDisabled()
  await expect(page.getByText(/Aguarde a conclusão/)).toBeVisible()
  acao.soltar()
  await expect(outra).toBeEnabled()
  const detalhe = reterProxima(page, '**/conversas/2/', 'GET')
  await detalhe.preparar
  await outra.click()
  await expect(page.getByText('Abrindo conversa…')).toBeVisible()
  await expect(page.locator('.identity')).toHaveCount(0)
  await expect(editor(page)).toHaveCount(0)
  detalhe.soltar()
  await expect(page.locator('.identity h2')).toHaveText(names[1])
})

test('sem conexão a seleção por registro permanece na lista e permite nova tentativa', async ({ page, context }) => {
  await setup(page, rows())
  await thread(page, names[0]).click()
  await irPara(page, 'Clientes')
  const outra = page.locator('.record').filter({ hasText: names[1] })
  await expect(outra).toBeEnabled()
  await context.setOffline(true)
  await outra.click()
  await expect(page.getByText(/Não foi possível abrir a conversa/)).toBeVisible()
  await expect(page.locator('.identity')).not.toBeVisible()
  await context.setOffline(false)
  await outra.click()
  await expect(page.locator('.identity h2')).toHaveText(names[1])
})

test('erro de gravação preserva o agente entre seções e bloqueia edição apenas durante o envio', async ({ page }, info) => {
  await setup(page, rows(), 1, true)
  await irPara(page, 'Agente IA')
  const regras = page.getByLabel('Regras comerciais')
  await regras.fill('Orientação local sem dados pessoais')
  await page.route('**/agente/', route => route.fulfill({ status: 503, json: {} }), { times: 1 })
  await action(page, 'Salvar perfil').click()
  await expect(page.getByText(/Não foi possível confirmar o salvamento/)).toBeVisible()
  await expect(regras).toHaveValue('Orientação local sem dados pessoais')
  await irPara(page, 'Pedidos')
  await irPara(page, 'Agente IA')
  await expect(regras).toHaveValue('Orientação local sem dados pessoais')
  await prova(page, info, 'rascunho')
  const envio = reterProxima(page, '**/agente/', 'PUT')
  await envio.preparar
  await action(page, 'Salvar perfil').click()
  await expect(regras).toBeDisabled()
  envio.soltar()
  await expect(page.getByText('Perfil salvo na simulação.')).toBeVisible()
  await expect(regras).toBeEnabled()
  await expect(regras).toHaveValue('Orientação local sem dados pessoais')
})

test('conflito exige comparar a versão da empresa e confirmar o rascunho', async ({ page }, info) => {
  await setup(page, rows(), 1, true)
  await irPara(page, 'Agente IA')
  const nome = page.getByLabel('Nome do agente')
  await nome.fill('Meu assistente')
  let versoes = []
  await page.route('**/agente/', route => {
    const body = route.request().postDataJSON()
    if (body) versoes.push(body.versao)
    if (body && body.versao === 0) return route.fulfill({ status: 409, json: {} })
    const perfil = body ? { ...body, versao: 3 } : {
      nome: 'Assistente atualizado', tom: 'tecnico', ativo: true, regras: 'Outra regra', conhecimento: '', versao: 2,
    }
    return route.fulfill({ json: { empresa: 8, perfil } })
  })
  await action(page, 'Salvar perfil').click()
  await action(page, 'Comparar versões').click()
  await expect(page.getByText('Assistente atualizado')).toBeVisible()
  await expect(nome).toHaveValue('Meu assistente')
  await expect(action(page, 'Salvar perfil')).toBeDisabled()
  await prova(page, info, 'conflito')
  await action(page, 'Manter meu rascunho para revisar').click()
  expect(versoes).toEqual([0])
  await action(page, 'Salvar perfil').click()
  await expect(page.getByText('Perfil salvo na simulação.')).toBeVisible()
  expect(versoes).toEqual([0, 2])
})

test('perda de gestão descarta o rascunho do agente mesmo em outra seção', async ({ page }) => {
  await setup(page, rows(), 1, true)
  await irPara(page, 'Agente IA')
  await page.getByLabel('Nome do agente').fill('Não deve reaparecer')
  await irPara(page, 'Pedidos')
  await page.route('**/canais/', route => route.fulfill({ json: { empresa: 8, gerencia: false, results: [] } }), { times: 1 })
  await action(page, 'Atualizar caixa').click()
  await expect(page.locator('.agent')).toHaveCount(0)
  await action(page, 'Atualizar caixa').click()
  await expect(page.locator('.agent')).toHaveCount(1)
  await irPara(page, 'Agente IA')
  await expect(page.getByLabel('Nome do agente')).toHaveValue('Assistente')
})

test('valor agrupado em reais, validação e venda sem cobrir a conversa', async ({ page }, info) => {
  const mobile = info.project.name === 'mobile'
  await page.setViewportSize(mobile ? { width: 320, height: 640 } : { width: 1366, height: 768 })
  const records = rows()
  records[0].owner = 1
  records[0].estado = 'atendimento'
  records.forEach(r => { r.conta = 'Orand · DEMO' })
  await setup(page, records, 1, true)
  await thread(page, names[0]).click()
  const botao = action(page, 'Painel de venda')
  await botao.click()
  await expect(action(page, 'Fechar venda')).toBeFocused()
  await page.getByLabel('Produto de interesse').fill('Fonte compatível 65 W')
  const valor = page.getByLabel('Valor total')
  await valor.fill('12.34,90')
  await expect(page.getByText(/Use o formato/)).toBeVisible()
  await expect(action(page, 'Registrar oportunidade')).toBeDisabled()
  await valor.fill('1.299,90')
  await expect(page.getByText(/Total de R/)).toContainText('1.299,90')
  await prova(page, info, 'valor')
  if (!mobile) {
    for (const width of [1366, 1280, 1024, 800]) {
      await page.setViewportSize({ width, height: 768 })
      if (width === 800) {
        // Com o menu aberto só cabe o formulário. Ao recolher, o chat volta ao lado.
        await expect(editor(page)).not.toBeVisible()
        await expect(valor).toBeVisible()
        await expect(action(page, 'Mais seções')).toBeVisible()
        await prova(page, info, 'venda-compacta')
        await action(page, 'Menu lateral').click()
        await expect(valor).toHaveValue('1.299,90')
      }
      await expect.poll(async () => (await page.locator('.detail').boundingBox())?.width ?? 0).toBeGreaterThan(360)
      await expect(editor(page)).toBeVisible()
      const conversa = await page.locator('.detail').boundingBox()
      const painel = await page.locator('.sale').boundingBox()
      expect(conversa.x + conversa.width).toBeLessThanOrEqual(painel.x + 1)
      await prova(page, info, 'painel-' + width)
    }
  } else {
    await expect(editor(page)).not.toBeVisible()
    const nav = page.getByRole('navigation', { name: 'Seções da empresa' })
    expect(await nav.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
  }
  const post = page.waitForRequest(req => req.method() === 'POST' && req.url().endsWith('/comercial/'))
  await action(page, 'Registrar oportunidade').click()
  expect((await post).postDataJSON().valor).toBe('1299.90')
  await expect(page.locator('.price')).toContainText('1.299,90')
  await action(page, 'Fechar venda').focus()
  await page.keyboard.press('Escape')
  await expect(botao).toBeFocused()
  await expect(editor(page)).toBeVisible()
  if (mobile) {
    await action(page, 'Mais seções').click()
    await expect(aba(page, 'Configurações')).toBeVisible()
    await expect(page.locator('.q-menu')).toHaveCSS('opacity', '1')
    await prova(page, info, 'menu')
    await aba(page, 'Agente IA').click()
    await expect(page.getByLabel('Nome do agente')).toBeVisible()
  }
})

async function abrirDemo(page, livre = false) {
  const records = rows()
  Object.assign(records[0], { conta: 'Orand · DEMO', exemplo: 'fonte' })
  if (!livre) Object.assign(records[0], { owner: 1, estado: 'atendimento' })
  await setup(page, records, 1, true)
  await thread(page, names[0]).click()
  await expect(editor(page)).toBeVisible()
}
const anexar = (page, arquivo) => page.locator('.compositor input[type=file]').setInputFiles(arquivo)
const simular = page => action(page, 'Simular envio')
const gravar = page => action(page, 'Gravar áudio')

test('exemplo reproduzível, texto, foto ampliada e bloqueio antes de assumir', async ({ page }, info) => {
  if (info.project.name === 'desktop') await page.setViewportSize({ width: 1366, height: 768 })
  await abrirDemo(page, true)
  await expect(gravar(page)).toBeDisabled()
  await expect(simular(page)).toBeDisabled()
  await expect(action(page, 'Anexar foto, áudio ou documento')).toBeDisabled()
  await action(page, 'Assumir').click()
  await expect(gravar(page)).toBeEnabled()
  const audio = page.locator('.amostra audio')
  await expect.poll(() => audio.evaluate(a => a.readyState)).toBeGreaterThan(0)
  await audio.evaluate(a => a.play())
  await expect.poll(() => audio.evaluate(a => a.currentTime)).toBeGreaterThan(0)
  await audio.evaluate(a => a.pause())
  await prova(page, info, 'recebidas')
  await page.getByText('Ver texto do áudio').click()
  await expect(page.getByText(/Eu mandei uma foto/)).toBeVisible()
  await action(page, 'Ampliar foto · Fonte de notebook').click()
  await expect(page.locator('.zoom img')).toBeVisible()
  await action(page, 'Fechar foto').click()
  await expect(page.locator('.zoom')).toHaveCount(0)
})

test('simula foto com legenda, áudio, PDF e texto sem transmitir os arquivos', async ({ page }, info) => {
  if (info.project.name === 'mobile') await page.setViewportSize({ width: 320, height: 660 })
  await abrirDemo(page)
  const envios = []
  page.on('request', req => { if (req.method() !== 'GET' && req.method() !== 'OPTIONS') envios.push(req.method()) })
  await anexar(page, 'src/assets/atendimento/fonte.webp')
  await editor(page).fill('Veja o conector')
  await expect(page.locator('.anexo img')).toBeVisible()
  await prova(page, info, 'anexar')
  await simular(page).click()
  await expect(page.locator('.ensaio img')).toBeVisible()
  await expect(page.locator('.ensaio')).toContainText('Veja o conector')
  await expect(editor(page)).toHaveValue('')
  await anexar(page, 'src/assets/atendimento/orquidea.mp3')
  await expect(page.locator('.anexo audio')).toBeVisible()
  await simular(page).click()
  await expect(page.locator('.ensaio audio')).toBeVisible()
  await anexar(page, { name: 'manual.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.7\n%%EOF') })
  await simular(page).click()
  const link = page.locator('.ensaio a')
  await expect(link).toHaveAttribute('download', 'manual.pdf')
  await expect(link).toHaveAttribute('href', /^blob:/)
  await editor(page).fill('Posso ajudar?')
  await simular(page).click()
  await expect(page.getByText('Envio simulado', { exact: true })).toHaveCount(4)
  await prova(page, info, 'enviadas')
  expect(envios).toEqual([])
  await action(page, 'Limpar envios').click()
  await expect(page.locator('.ensaio')).toHaveCount(0)
  await expect(page.locator('.amostra')).toHaveCount(2)
})

test('rejeita arquivo vazio, não suportado e acima do limite, permite remover', async ({ page }) => {
  await abrirDemo(page)
  await anexar(page, { name: 'vazio.pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(0) })
  await expect(page.getByText(/arquivo está vazio/)).toBeVisible()
  await anexar(page, { name: 'teste.html', mimeType: 'text/html', buffer: Buffer.from('teste') })
  await expect(page.getByText(/Use foto JPG/)).toBeVisible()
  await anexar(page, { name: 'grande.pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(10 * 1024 ** 2 + 1) })
  await expect(page.getByText(/Escolha um arquivo/)).toBeVisible()
  await expect(simular(page)).toBeDisabled()
  await anexar(page, 'src/assets/atendimento/fonte.webp')
  await action(page, 'Remover anexo').click()
  await expect(simular(page)).toBeDisabled()
})

test('captura áudio sintético no MediaRecorder, revisa, cancela e libera microfone', async ({ page }, info) => {
  await abrirDemo(page)
  await page.evaluate(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const ctx = new AudioContext()
      const dest = ctx.createMediaStreamDestination()
      const osc = ctx.createOscillator()
      osc.connect(dest)
      osc.start()
      await ctx.resume()
      window.trilha = dest.stream.getTracks()[0]
      return dest.stream
    }
  })
  await gravar(page).click()
  await expect(page.getByText('Gravando · 0:01')).toBeVisible()
  await prova(page, info, 'gravando')
  await action(page, 'Parar gravação').click()
  await expect(page.locator('.anexo audio')).toBeVisible()
  expect(await page.evaluate(() => window.trilha.readyState)).toBe('ended')
  await page.locator('.anexo audio').evaluate(a => a.play())
  await simular(page).click()
  await expect(page.locator('.ensaio audio')).toHaveCount(1)
  await gravar(page).click()
  await expect(action(page, 'Parar gravação')).toBeVisible()
  await action(page, 'Cancelar gravação').click()
  expect(await page.evaluate(() => window.trilha.readyState)).toBe('ended')
  await expect(page.locator('.anexo')).toHaveCount(0)
  await gravar(page).click()
  await expect(action(page, 'Parar gravação')).toBeVisible()
  await irPara(page, 'Pedidos')
  await expect.poll(() => page.evaluate(() => window.trilha.readyState)).toBe('ended')
})

test('microfone recusado ou autorização tardia não afeta o rascunho', async ({ page }) => {
  await abrirDemo(page)
  await editor(page).fill('Ainda aqui')
  await page.evaluate(() => { navigator.mediaDevices.getUserMedia = async () => { throw new Error('recusado') } })
  await gravar(page).click()
  await expect(page.getByText(/Confira a permissão/)).toBeVisible()
  await page.evaluate(() => {
    navigator.mediaDevices.getUserMedia = () => new Promise(resolve => {
      window.permitir = () => resolve({ getTracks: () => [{ stop: () => { window.parou = true } }] })
    })
  })
  await gravar(page).click()
  await action(page, 'Cancelar gravação').click()
  await page.evaluate(() => window.permitir())
  await expect.poll(() => page.evaluate(() => window.parou)).toBe(true)
  await expect(editor(page)).toHaveValue('Ainda aqui')
})

test('prévia do agente respeita canal, saudação, tratamento de anexos e encaminhamento', async ({ page }, info) => {
  await setup(page, rows(), 1, true)
  await irPara(page, 'Agente IA')
  const preview = page.getByRole('region', { name: 'Prévia do agente' })
  await expect(preview).toContainText('Agente desativado')
  await page.getByLabel('Ativo na simulação').check()
  await page.getByLabel('Saudação personalizada').fill('Olá, aqui é a equipe Orand!')
  await expect(preview).toContainText('equipe Orand')
  await page.getByLabel('Canais do agente').selectOption('instagram')
  await expect(preview).toContainText('Canal fora')
  await preview.getByRole('button', { name: 'Instagram' }).click()
  await expect(preview).toContainText('equipe Orand')
  await page.getByLabel('Exemplo de conversa').selectOption('midia')
  await expect(preview).toContainText('Aguardar uma pessoa')
  await page.getByLabel('Ao receber um anexo').selectOption('texto')
  await expect(preview).toContainText('descrever sua dúvida')
  await page.getByLabel('Mensagem de encaminhamento').fill('Vou falar com a equipe.')
  await page.getByLabel('Exemplo de conversa').selectOption('humano')
  await expect(preview).toContainText('Vou falar com a equipe.')
  await action(page, 'Salvar perfil').click()
  await expect(page.getByText('Perfil salvo na simulação.')).toBeVisible()
  await prova(page, info, 'agente')
  await irPara(page, 'Pedidos')
  await irPara(page, 'Agente IA')
  await expect(page.getByLabel('Ao receber um anexo')).toHaveValue('texto')
})

test('rejeita foto e PDF ilegíveis e mantém legenda para a próxima tentativa', async ({ page }) => {
  await abrirDemo(page)
  await editor(page).fill('Um documento')
  await anexar(page, { name: 'foto.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('inválido') })
  await expect(page.getByText(/Não foi possível abrir foto/)).toBeVisible()
  await expect(simular(page)).toBeDisabled()
  await action(page, 'Remover anexo').click()
  await anexar(page, { name: 'teste.pdf', mimeType: 'application/pdf', buffer: Buffer.from('inválido') })
  await expect(page.getByText(/conteúdo não corresponde/)).toBeVisible()
  await expect(page.locator('.anexo')).toHaveCount(0)
  await expect(editor(page)).toHaveValue('Um documento')
})

test('o ensaio fica na conversa de origem e some ao recarregar a aba', async ({ page }) => {
  await abrirDemo(page)
  await anexar(page, 'src/assets/atendimento/fonte.webp')
  await simular(page).click()
  await expect(page.locator('.ensaio img')).toBeVisible()
  const voltar = action(page, 'Voltar à lista')
  if (await voltar.isVisible()) await voltar.click()
  await thread(page, names[1]).click()
  await expect(page.locator('.identity h2')).toHaveText(names[1])
  await expect(page.locator('.ensaio img')).toHaveCount(0)
  await expect(page.locator('.amostra')).toHaveCount(0)
  if (await voltar.isVisible()) await voltar.click()
  await thread(page, names[0]).click()
  await expect(page.locator('.ensaio img')).toBeVisible()
  await page.reload()
  await thread(page, names[0]).click()
  await expect(page.locator('.amostra img')).toBeVisible()
  await expect(page.locator('.ensaio img')).toHaveCount(0)
})

test('Dose Verde usa foto e voz próprias e permite ouvir o exemplo do Instagram', async ({ page }) => {
  const records = rows()
  Object.assign(records[1], { exemplo: 'orquidea', conta: 'Dose Verde · DEMO' })
  await setup(page, records)
  await thread(page, names[1]).click()
  await expect(page.getByAltText('Vaso e substrato para orquídeas')).toBeVisible()
  const voz = page.locator('.amostra audio')
  await voz.evaluate(a => a.play())
  await expect.poll(() => voz.evaluate(a => a.currentTime)).toBeGreaterThan(0)
  await page.getByText('Ver texto do áudio').click()
  await expect(page.getByText(/substrato já vem/)).toBeVisible()
  await irPara(page, 'Pedidos')
  await expect.poll(() => voz.evaluate(a => a.paused)).toBe(true)
})

async function piloto(page, rede = 'whatsapp') {
  const records = rows()
  const row = records[0]
  Object.assign(row, { rede, owner: 1, estado: 'atendimento', conta: 'Orand · DEMO', ultima: 3,
    saida: { controle: true, recibos: rede === 'whatsapp', revisao: 0, prazo: timestamp(0), bloqueio: '' } })
  const comandos = []
  const mensagens = [{ id: 3, tipo: 'inbound', texto: row.previa, instante: timestamp(0) }]
  await setup(page, records, 1, true)
  await page.route('**/conversas/1/**', async route => {
    const req = route.request()
    if (req.method() === 'POST') {
      const op = req.postDataJSON()
      comandos.push(op)
      row.versao++
      if (op.acao === 'conciliar') {
        const alvo = mensagens.find(m => m.id === op.alvo)
        alvo.entrega = 'delivered'
        Object.assign(row.saida, { pendente: null, bloqueio: '' })
      } else {
        const entrega = op.acao === 'cliente' ? '' : op.resultado === 'incerta' ? 'unknown' :
          rede === 'instagram' ? 'accepted' : 'delivered'
        const msg = { id: ++row.ultima, operacao: op.operacao, tipo: op.acao === 'cliente' ? 'inbound' : 'own',
          texto: op.texto, instante: timestamp(-row.ultima), entrega, simulada: true,
          citada: op.citada ? { id: op.citada, texto: mensagens[0].texto } : null }
        if (entrega === 'unknown') Object.assign(row.saida, { bloqueio: 'Conferir a saída.', pendente: {
          id: msg.id, instante: msg.instante, estado: entrega } })
        mensagens.push(msg)
        Object.assign(row, { tipo: msg.tipo, previa: msg.texto })
      }
    }
    return route.fulfill({ json: { ...row, empresa: 8, minha: true, acoes: [], mensagens, cursor: null } })
  })
  await thread(page, names[0]).click()
  await expect(action(page, 'Simulador')).toBeVisible()
  return { comandos, row, mensagens }
}

test('resultado incerto bloqueia outra saída até conferência, preserva citação após recarregar', async ({ page }) => {
  const { comandos } = await piloto(page)
  await action(page, 'Citar').click()
  await action(page, 'Simulador').click()
  await page.getByLabel('Resultado da próxima resposta').selectOption('incerta')
  await action(page, 'Voltar à conversa').click()
  await editor(page).fill('Envio único')
  await action(page, 'Simular envio pelo WhatsApp').click()
  await expect(editor(page)).toBeDisabled()
  await expect(page.locator('.bubble blockquote')).toHaveText(questions[0])
  await action(page, 'Ver pendência').click()
  await page.getByLabel('Recibo da simulação').selectOption('entregue')
  await action(page, 'Registrar recibo').click()
  await expect(editor(page)).toBeEnabled()
  await page.reload()
  await thread(page, names[0]).click()
  await expect(page.locator('.bubble blockquote')).toHaveText(questions[0])
  await expect(page.locator('.bubble').getByText('Entregue')).toBeVisible()
  expect(comandos).toHaveLength(2)
  expect(comandos[0]).toMatchObject({ acao: 'responder', citada: 3, canal: 1, revisao: 0, versao: 1 })
  expect(comandos[1]).toMatchObject({ acao: 'conciliar', alvo: 4, versao: 2 })
})

test('escolha da aba mantém o ensaio local separado da entrada simulada', async ({ page }) => {
  const { comandos } = await piloto(page)
  await action(page, 'Simulador').click()
  await page.getByLabel('Salvar respostas e anexos').selectOption({ label: 'Só nesta aba, até sair da tela' })
  await page.getByLabel('Mensagem do cliente').fill('Preciso de ajuda')
  await action(page, 'Receber mensagem').click()
  await expect(page.locator('.bubble').getByText('Preciso de ajuda')).toBeVisible()
  await editor(page).fill('Resposta local')
  await simular(page).click()
  await expect(page.locator('.ensaio')).toContainText('Só nesta aba')
  expect(comandos.map(op => op.acao)).toEqual(['cliente'])
})

test('nova entrada invalida a versão do rascunho e o Direct só informa aceite', async ({ page }) => {
  const { row, comandos, mensagens } = await piloto(page, 'instagram')
  const enviar = action(page, 'Simular envio pelo Instagram')
  await editor(page).fill('Resposta do Direct')
  row.versao++
  mensagens.push({ id: ++row.ultima, tipo: 'inbound', instante: timestamp(-1), texto: 'Correção' })
  await action(page, 'Atualizar caixa').click()
  await expect(enviar).toBeDisabled()
  await action(page, 'Revisei o rascunho e quero mantê-lo').click()
  await enviar.click()
  await expect(page.getByText('Aceita · entrega não informada')).toBeVisible()
  expect(comandos).toHaveLength(1)
  expect(comandos[0].versao).toBe(2)
})

test('formulário comercial mantém produto e valor quando o cliente escreve', async ({ page }) => {
  await piloto(page)
  const venda = action(page, 'Painel de venda')
  if (await venda.getAttribute('aria-expanded') === 'false') await venda.click()
  const produto = page.getByLabel('Produto de interesse')
  const valor = page.getByLabel('Valor total (R$)')
  await produto.fill('Fonte de notebook')
  await valor.fill('1.299,90')
  if (!(await action(page, 'Simulador').isVisible())) await action(page, 'Fechar venda').click()
  await action(page, 'Simulador').click()
  await page.getByLabel('Mensagem do cliente').fill('Estou conferindo')
  await action(page, 'Receber mensagem').click()
  await expect(page.locator('.bubble').getByText('Estou conferindo')).toBeVisible()
  if (await venda.getAttribute('aria-expanded') === 'false') await venda.click()
  await expect(produto).toHaveValue('Fonte de notebook')
  await expect(valor).toHaveValue('1.299,90')
})
