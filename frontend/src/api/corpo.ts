/** O JSON de uma resposta que deu certo, ou undefined quando ela vem vazia (204, e o 202 de quem só registra o pedido). */
export async function lerCorpo<T>(resposta: Response): Promise<T> {
  const texto = await resposta.text()
  return (texto ? JSON.parse(texto) : undefined) as T
}
