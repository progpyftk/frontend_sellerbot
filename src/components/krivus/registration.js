export const registrationFields = [
  'nome', 'razao_social', 'cnpj', 'inscricao_estadual', 'inscricao_municipal', 'endereco',
  'representante_nome', 'representante_cargo', 'representante_cpf',
  'contato_nome', 'contato_email', 'contato_telefone',
  'financeiro_nome', 'financeiro_email', 'financeiro_telefone',
]

const company = [['razao_social', 'razão social'], ['cnpj', 'CNPJ'], ['endereco', 'endereço']]
const requirements = {
  contrato: [...company, ['representante_nome', 'representante legal']],
  faturamento: [...company, ['financeiro_email', 'e-mail financeiro']],
}

/** O que falta no cadastro para cada finalidade. Serve de aviso, nunca bloqueia. */
export function missingFor(purpose, client) {
  return requirements[purpose].filter(([field]) => !client[field]?.trim()).map(([, label]) => label)
}
