// O contrato comercial aceita até dez dígitos inteiros e duas casas decimais.
// Manter em texto para não arredondar nem reinterpretar separadores inválidos.
export function valorEmReais(texto) {
  const valor = texto.trim().replace(/^R\$\s*/i, '')
  const agrupado = /^[1-9]\d{0,2}(?:\.\d{3})+(?:,\d{1,2})?$/.test(valor)
  const simples = /^\d{1,10}(?:[.,]\d{1,2})?$/.test(valor)
  if (!agrupado && !simples) return null
  const decimal = (agrupado ? valor.replaceAll('.', '') : valor).replace(',', '.')
  const [inteiro, fracao = ''] = decimal.split('.')
  if (inteiro.length > 10 || !/[1-9]/.test(decimal)) return null
  return inteiro.replace(/^0+(?=\d)/, '') + '.' + fracao.padEnd(2, '0')
}
