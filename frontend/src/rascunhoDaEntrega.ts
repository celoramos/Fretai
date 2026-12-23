import { type Rascunho, serveParaContinuar, vencido } from './rascunho'

/*
 * O canhoto pela metade, no IndexedDB (o localStorage não guarda foto). Platform fact: abrir a câmera pode fazer o
 * celular fechar o navegador por falta de memória, e quem recebeu a carga já foi embora: sem isto, a assinatura se
 * perde. Some no envio, na saída da conta ou em 3 dias. A localização não entra: ela é conferida na hora do envio.
 */

const DEPOSITO = 'entregas'

function abrir(): Promise<IDBDatabase> {
  return new Promise((resolver, rejeitar) => {
    const pedido = indexedDB.open('fretai', 1)
    pedido.onupgradeneeded = () => pedido.result.createObjectStore(DEPOSITO, { keyPath: 'freteId' })
    pedido.onsuccess = () => resolver(pedido.result)
    pedido.onerror = () => rejeitar(pedido.error)
  })
}

/** Uma operação numa transação. Resolve só quando a transação termina: antes disso nada está gravado. */
async function noDeposito<T>(modo: IDBTransactionMode, operar: (d: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const banco = await abrir()
  try {
    return await new Promise<T>((resolver, rejeitar) => {
      const transacao = banco.transaction(DEPOSITO, modo)
      const pedido = operar(transacao.objectStore(DEPOSITO))
      transacao.oncomplete = () => resolver(pedido.result)
      transacao.onerror = transacao.onabort = () => rejeitar(transacao.error)
    })
  } finally {
    banco.close()
  }
}

/*
 * Sem espaço ou em aba anônima o navegador pode recusar o IndexedDB. O canhoto funciona do mesmo jeito, só sem o
 * rascunho: por isso ler e apagar nunca falham, e guardar responde se guardou, para a tela não prometer à toa.
 */

export const lerRascunho = (freteId: string, usuarioId: string): Promise<Rascunho | null> =>
  noDeposito<Rascunho | undefined>('readonly', (d) => d.get(freteId))
    .then((r) => (r && serveParaContinuar(r, usuarioId, Date.now()) ? r : null))
    .catch(() => null)

export const guardarRascunho = (r: Omit<Rascunho, 'salvoEm'>): Promise<boolean> =>
  noDeposito('readwrite', (d) => d.put({ ...r, salvoEm: Date.now() })).then(() => true, () => false)

export const apagarRascunho = (freteId: string): Promise<void> => noDeposito('readwrite', (d) => d.delete(freteId)).catch(() => undefined)

export const apagarRascunhos = (): Promise<void> => noDeposito('readwrite', (d) => d.clear()).catch(() => undefined)

/** Roda quando o app abre. */
export async function apagarVencidos(): Promise<void> {
  const todos = await noDeposito<Rascunho[]>('readonly', (d) => d.getAll()).catch(() => [])
  await Promise.all(todos.filter((r) => vencido(r, Date.now())).map((r) => apagarRascunho(r.freteId)))
}
