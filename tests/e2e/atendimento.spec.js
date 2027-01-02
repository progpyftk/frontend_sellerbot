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

async function setup(page, records, actor = 1) {
  const user = {
    id: actor, username: operators[actor], areas: { atendimento: 'edicao' }, nivel: 'equipe',
    gerencia_acessos: false, atendimento_habilitado: true, clientes: [{ id: 8, nome: 'Loja Alfa' }, { id: 9, nome: 'Loja Beta' }],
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
    if (!url.pathname.includes('/api/atendimento/')) {
      if (url.origin === new URL(test.info().project.use.baseURL).origin) return route.continue()
      return route.abort()
    }
    const empresa = Number(req.headers()['x-cliente'])
    const company = empresa === 9 ? [] : records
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
