import { useEffect, useState } from 'react'
import { api } from '../../../api/cliente'
import type { ConsultaCep, VerificacaoData } from '../../../api/tipos'
import { soDigitos } from './pedido'

/** "Pituba, Salvador" depois que o CEP tem 8 números; null enquanto não tem ou se o CEP não existe. */
export function useLugar(cep: string) {
  const digitos = soDigitos(cep)
  const [lugar, setLugar] = useState<{ cep: string; texto: string | null } | null>(null)
  useEffect(() => {
    if (digitos.length !== 8) return
    let vivo = true
    api<ConsultaCep>('GET', `/api/enderecos/cep/${digitos.slice(0, 5)}-${digitos.slice(5)}`)
      .then((c) => vivo && setLugar({ cep: digitos, texto: c.bairro ? `${c.bairro}, ${c.cidade}` : `${c.cidade}/${c.uf}` }))
      .catch(() => vivo && setLugar({ cep: digitos, texto: null }))
    return () => {
      vivo = false
    }
  }, [digitos])
  return lugar?.cep === digitos ? lugar : null
}

/** O que o calendário da API diz da data da coleta (feriado, domingo); null enquanto não responde. */
export function useDiaDaColeta(dataColeta: string) {
  const [dia, setDia] = useState<VerificacaoData | null>(null)
  useEffect(() => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dataColeta)) return
    let vivo = true
    api<VerificacaoData>('GET', `/api/calendario/verificacao?data=${dataColeta}`)
      .then((v) => vivo && setDia(v))
      .catch(() => undefined) // sem a verificação o formulário segue; a API marca o feriado ao salvar
    return () => {
      vivo = false
    }
  }, [dataColeta])
  const diaAtual = dia?.data === dataColeta ? dia : null
  return diaAtual
}
