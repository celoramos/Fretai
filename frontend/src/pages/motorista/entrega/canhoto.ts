import { type FormEvent, type RefObject, useEffect, useRef, useState } from 'react'
import { api, comoProblema, MODO_DEMO } from '../../../api/cliente'
import type { Canhoto, Frete, Problema } from '../../../api/tipos'
import { prepararFoto } from '../../../foto'
import { distanciaKm, posicaoAtual } from '../../../geo'

/* O estado do canhoto fora do desenho: a foto, o GPS, o que falta e o envio. */

/** O mesmo limite da API (fretai.entrega.raio-maximo-km): o canhoto vale a até 500 m da entrega. */
const RAIO_MAXIMO_KM = 0.5

export type Local =
  | { fase: 'buscando' }
  | { fase: 'erro'; texto: string }
  | { fase: 'pronto'; lat: number; lng: number; distanciaKm: number | null; simulado: boolean }

export type Foto = { blob: Blob; url: string }
type Ponto = { lat: number; lng: number }

export const destinoDe = (frete: Frete): Ponto | null => (frete.entrega.latitude != null && frete.entrega.longitude != null
  ? { lat: frete.entrega.latitude, lng: frete.entrega.longitude } : null)

/** A foto da carga entregue, já preparada para o envio. */
export function useFotoDaEntrega(setProblema: (p: Problema | null) => void) {
  const [foto, setFoto] = useState<Foto | null>(null)
  const [preparandoFoto, setPreparandoFoto] = useState(false)

  // A prévia da foto é um endereço temporário do navegador: liberado quando a foto muda ou a tela fecha.
  useEffect(() => () => {
    if (foto) URL.revokeObjectURL(foto.url)
  }, [foto])

  async function escolherFoto(arquivo: File | undefined) {
    if (!arquivo) return
    setPreparandoFoto(true)
    setProblema(null)
    try {
      const blob = await prepararFoto(arquivo)
      setFoto({ blob, url: URL.createObjectURL(blob) })
    } catch (e) {
      setProblema({ title: 'Foto', detail: (e as Error).message, status: 0 })
    } finally {
      setPreparandoFoto(false)
    }
  }

  return { foto, preparandoFoto, escolherFoto }
}

/** O GPS na hora da entrega e a distância até o endereço de entrega. */
export function useLocalDaEntrega(destino: Ponto | null) {
  const [local, setLocal] = useState<Local | null>(null)

  function registrarLocal() {
    setLocal({ fase: 'buscando' })
    posicaoAtual()
      .then((p) => {
        // Na demonstração ninguém está no destino de verdade: com o GPS liberado, a posição vira uns 80 m da entrega.
        const aqui = MODO_DEMO && destino ? { lat: destino.lat + 0.00072, lng: destino.lng } : p
        setLocal({ fase: 'pronto', lat: aqui.lat, lng: aqui.lng, distanciaKm: destino ? distanciaKm(aqui, destino) : null, simulado: MODO_DEMO })
      })
      .catch((e: Error) => setLocal({ fase: 'erro', texto: e.message }))
  }

  return { local, registrarLocal }
}

/** O que ainda falta para enviar, na ordem da tela. Longe: o GPS ficou fora dos 500 m. */
export function oQueFalta({ foto, nome, assinou, local }: { foto: Foto | null; nome: string; assinou: boolean; local: Local | null }) {
  const longe = local?.fase === 'pronto' && local.distanciaKm != null && local.distanciaKm > RAIO_MAXIMO_KM
  const falta = [
    !foto && 'a foto',
    !nome.trim() && 'o nome de quem recebe',
    !assinou && 'a assinatura',
    local?.fase !== 'pronto' && 'a localização',
    longe && 'chegar a 500 m da entrega',
  ].filter((x): x is string => Boolean(x))
  return { longe, falta }
}

/** Monta o canhoto (nome, GPS, foto e assinatura) e envia uma vez só. */
export function useEnvioDoCanhoto({ freteId, nome, foto, local, falta, tela, setProblema }: {
  freteId: string; nome: string; foto: Foto | null; local: Local | null; falta: string[]
  tela: RefObject<HTMLCanvasElement | null>; setProblema: (p: Problema | null) => void
}) {
  const [enviando, setEnviando] = useState(false)
  const travado = useRef(false)
  const [canhoto, setCanhoto] = useState<Canhoto | null>(null)

  async function enviar(e: FormEvent) {
    e.preventDefault()
    if (falta.length || local?.fase !== 'pronto' || !foto || travado.current) return
    travado.current = true
    setEnviando(true)
    setProblema(null)
    try {
      const assinatura = await new Promise<Blob>((resolver, rejeitar) =>
        tela.current?.toBlob((b) => (b ? resolver(b) : rejeitar(new Error('sem assinatura'))), 'image/png'),
      )
      const dados = new FormData()
      dados.append('nomeRecebedor', nome.trim())
      dados.append('latitude', String(local.lat))
      dados.append('longitude', String(local.lng))
      dados.append('foto', foto.blob, 'entrega.jpg')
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
