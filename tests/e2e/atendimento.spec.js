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
async function menu(page, info) {
  if (info.project.name === 'mobile') await page.locator('.menu-toggle').click()
}
async function prova(page, info, nome) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  if (process.env.ATD_PROOF) await page.screenshot({ path: process.env.ATD_PROOF + '/' + nome + '-' + info.project.name + '.png', scale: 'css' })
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
  await aba(page, 'Pedidos').click()
  await expect(page.getByText('SIM-000001')).toBeVisible()
  await prova(page, info, 'pedidos')
  await page.getByText('SIM-000001').click()
  await expect(editor(page)).toHaveValue('Qual é o modelo do seu notebook?')
  await aba(page, 'Oportunidades').click()
  await expect(page.getByText('Fonte compatível 65 W')).toBeVisible()
  await aba(page, 'Clientes').click()
  await expect(page.locator('.record')).toHaveCount(6)
  await aba(page, 'Indicadores').click()
  await expect(page.getByText('Receita', { exact: true })).toBeVisible()
  await aba(page, 'Configurações').click()
  await expect(page.getByText('Leitura e resposta')).toBeVisible()
})

test('visão gerencial, troca no menu e perfil independente por empresa', async ({ page }, info) => {
  await setup(page, rows(), 1, true)
  await aba(page, 'Agente IA').click()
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
  await aba(page, 'Agente IA').click()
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
  await aba(page, 'Clientes').click()
  await expect(page.getByText('Contato anterior')).toBeVisible()
  await action(page, 'Carregar mais').click()
  await expect(page.getByText('Contato permitido')).toBeVisible()
  await expect(page.getByText('Contato anterior')).toHaveCount(0)
})

test('perfil em edição aguarda reconfirmação depois de uma falha de rede', async ({ page }) => {
  await setup(page, rows(), 1, true)
  await aba(page, 'Agente IA').click()
  await page.getByLabel('Nome do agente').fill('Em edição')
  await page.route('**/api/atendimento/canais/', route => route.abort(), { times: 1 })
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await expect(action(page, 'Salvar perfil')).toBeDisabled()
  await action(page, 'Tentar novamente').click()
  await expect(action(page, 'Salvar perfil')).toBeEnabled()
  await expect(page.getByLabel('Nome do agente')).toHaveValue('Em edição')
})
