import { type FormEvent, useEffect, useRef, useState } from 'react'
import { api, comoProblema, MODO_DEMO } from '../../../api/cliente'
import type { Canhoto, Frete, Problema } from '../../../api/tipos'
import { prepararFoto } from '../../../foto'
import { distanciaKm, longeDaEntrega, posicaoAtual } from '../../../geo'
import { apagarRascunho, guardarRascunho } from '../../../rascunhoDaEntrega'

/* O estado do canhoto fora do desenho: a foto, o GPS, o rascunho no aparelho, o que falta e o envio. */

export type Local =
  | { fase: 'buscando' }
  | { fase: 'erro'; texto: string }
  | { fase: 'pronto'; lat: number; lng: number; distanciaKm: number | null; margemKm: number; simulado: boolean }

type Destino = { lat: number; lng: number; margemKm: number }

export const destinoDe = (frete: Frete): Destino | null => (frete.entrega.latitude != null && frete.entrega.longitude != null
  ? { lat: frete.entrega.latitude, lng: frete.entrega.longitude, margemKm: frete.entrega.margemKm ?? 0 } : null)

/** A foto da carga entregue, já preparada para o envio. */
export function useFotoDaEntrega(inicial: Blob | null, setProblema: (p: Problema | null) => void) {
  const [foto, setFoto] = useState(inicial)
  const [preparandoFoto, setPreparandoFoto] = useState(false)

  async function escolherFoto(arquivo: File | undefined) {
    if (!arquivo) return
    setPreparandoFoto(true)
    setProblema(null)
    try {
      setFoto(await prepararFoto(arquivo))
    } catch (e) {
      setProblema({ title: 'Foto', detail: (e as Error).message, status: 0 })
    } finally {
      setPreparandoFoto(false)
    }
  }

  return { foto, preparandoFoto, escolherFoto }
}

const ESPERA_RASCUNHO_MS = 300

/**
 * Guarda no aparelho o que já foi feito, a cada mudança, e apaga quando o canhoto vai.
 * Devolve se guardou, para a tela só prometer o que aconteceu.
 */
export function useRascunho({ freteId, usuarioId, nome, foto, assinatura, terminou }: {
  freteId: string; usuarioId: string | undefined; nome: string; foto: Blob | null; assinatura: Blob | null; terminou: boolean
}) {
  const [guardado, setGuardado] = useState(false)
  const vazio = !foto && !assinatura
  useEffect(() => {
    // Sessão que venceu no meio: não apaga, porque ele entra de novo e continua. Quem apaga é o botão Sair.
    if (!usuarioId) return
    if (terminou || vazio) {
      void apagarRascunho(freteId)
      return
    }
    const t = setTimeout(() => void guardarRascunho({ freteId, usuarioId, nome, foto, assinatura }).then(setGuardado), ESPERA_RASCUNHO_MS)
    return () => clearTimeout(t)
  }, [freteId, usuarioId, nome, foto, assinatura, terminou, vazio])
  return guardado && !vazio
}

/** O GPS na hora da entrega e a distância até o endereço de entrega. */
export function useLocalDaEntrega(destino: Destino | null) {
  const [local, setLocal] = useState<Local | null>(null)

  function registrarLocal() {
    setLocal({ fase: 'buscando' })
    posicaoAtual()
      .then((p) => {
        // Na demonstração ninguém está no destino de verdade: com o GPS liberado, a posição vira uns 80 m da entrega.
        const aqui = MODO_DEMO && destino ? { lat: destino.lat + 0.00072, lng: destino.lng } : p
        setLocal({ fase: 'pronto', lat: aqui.lat, lng: aqui.lng, distanciaKm: destino ? distanciaKm(aqui, destino) : null, margemKm: destino?.margemKm ?? 0, simulado: MODO_DEMO })
      })
      .catch((e: Error) => setLocal({ fase: 'erro', texto: e.message }))
  }

  return { local, registrarLocal }
}

/** O que ainda falta para enviar, na ordem da tela. Longe: o GPS ficou fora do limite da API. */
export function oQueFalta({ foto, nome, assinatura, local }: { foto: Blob | null; nome: string; assinatura: Blob | null; local: Local | null }) {
  const longe = local?.fase === 'pronto' && longeDaEntrega(local.distanciaKm, local.margemKm)
  const falta = [
    !foto && 'a foto',
    !nome.trim() && 'o nome de quem recebe',
    !assinatura && 'a assinatura',
    local?.fase !== 'pronto' && 'a localização',
    longe && (local.margemKm > 0 ? 'chegar mais perto da entrega' : 'chegar a 500 m da entrega'),
  ].filter((x): x is string => Boolean(x))
  return { longe, falta }
}

/** Monta o canhoto (nome, GPS, foto e assinatura) e envia uma vez só. */
export function useEnvioDoCanhoto({ freteId, nome, foto, assinatura, local, falta, setProblema }: {
  freteId: string; nome: string; foto: Blob | null; assinatura: Blob | null; local: Local | null; falta: string[]
  setProblema: (p: Problema | null) => void
}) {
  const [enviando, setEnviando] = useState(false)
  const travado = useRef(false)
  const [canhoto, setCanhoto] = useState<Canhoto | null>(null)

  async function enviar(e: FormEvent) {
    e.preventDefault()
    if (falta.length || local?.fase !== 'pronto' || !foto || !assinatura || travado.current) return
    travado.current = true
    setEnviando(true)
    setProblema(null)
    try {
      const dados = new FormData()
      dados.append('nomeRecebedor', nome.trim())
      dados.append('latitude', String(local.lat))
      dados.append('longitude', String(local.lng))
      dados.append('foto', foto, 'entrega.jpg')
      dados.append('assinatura', assinatura, 'assinatura.png')
      setCanhoto(await api<Canhoto>('POST', `/api/fretes/${freteId}/canhoto`, dados))
    } catch (falha) {
      setProblema(comoProblema(falha))
      travado.current = false
    } finally {
      setEnviando(false)
    }
  }

  return { enviando, canhoto, enviar }
}
