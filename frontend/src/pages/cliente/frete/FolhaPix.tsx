import type { Frete, Pagamento } from '../../../api/tipos'
import { FecharFolha } from '../../../components/Folha'
import { diaDaSemana, reais } from '../../../formato'

const primeiro = (nome: string) => nome.split(' ')[0]
const brl = (v: number) => `R$ ${reais(v)}`

/** Dentro da folha do Pix: o QR Code e o código enquanto o banco não confirma; confirmado, com quem fechou. */
export function ConteudoDoPix({ pagamento, pago, frete, copiado, copiar, fechar, acompanhar }: {
  pagamento: Pagamento | null
  pago: boolean
  frete: Frete
  copiado: boolean
  copiar: () => void
  fechar: () => void
  acompanhar: () => void
}) {
  if (pago) return <PixPago pagamento={pagamento} frete={frete} acompanhar={acompanhar} />
  if (pagamento) return <PixPendente pagamento={pagamento} quem={frete.motorista} copiado={copiado} copiar={copiar} fechar={fechar} />
  return null
}

function PixPendente({ pagamento, quem, copiado, copiar, fechar }: { pagamento: Pagamento; quem: Frete['motorista']; copiado: boolean; copiar: () => void; fechar: () => void }) {
  return (
    <>
      <header className="folha__topo">
        <h2 className="folha__titulo">{quem ? `Pague com Pix para fechar com ${primeiro(quem.nome)}` : 'Pague com Pix'}</h2>
        <FecharFolha aoFechar={fechar} />
      </header>
      {pagamento.pixQrCodeBase64
        ? <img className="pix-c__qr" src={`data:image/png;base64,${pagamento.pixQrCodeBase64}`} width={200} height={200} alt="QR Code do Pix" />
        : <div className="pix-c__qr pix-c__qr--vazio" role="img" aria-label="QR Code do Pix indisponível">Use o código abaixo</div>}
      <div className="pix-c__valor">
        <span>Valor</span>
        <strong>{brl(pagamento.valorCobrado)}</strong>
        {pagamento.taxa > 0 && <span className="frete-c__texto--menor">{brl(pagamento.valorTotal)} do frete e {brl(pagamento.taxa)} de taxa do Fretaí.</span>}
        <span className="frete-c__texto--menor">Fica guardado até a entrega. Se o frete for cancelado antes da saída, volta para você.</span>
      </div>
      {pagamento.pixCopiaECola && <code className="pix__codigo">{pagamento.pixCopiaECola}</code>}
      <button type="button" className="botao botao--primario botao--largo" onClick={copiar}>{copiado ? 'Código copiado' : 'Copiar código Pix'}</button>
      {copiado && <p className="pix-c__espera" role="status">Esperando o banco confirmar…</p>}
    </>
  )
}

function PixPago({ pagamento, frete, acompanhar }: { pagamento: Pagamento | null; frete: Frete; acompanhar: () => void }) {
  const quem = frete.motorista
  return (
    <div className="pix-c__pago" role="status">
      <span className="frete-c__estado frete-c__estado--garantido">Pix confirmado: {brl(pagamento?.valorCobrado ?? 0)} guardado</span>
      <h2 className="folha__titulo">{quem ? `Fechado com ${primeiro(quem.nome)}` : 'Fechado'}</h2>
      <p className="folha__texto">{quem ? `${primeiro(quem.nome)} já vê o pagamento garantido. No dia ${diaDaSemana(frete.dataColeta)}, vai até a coleta.` : 'O motorista já vê o pagamento garantido.'}</p>
      <button type="button" className="botao botao--primario botao--largo" onClick={acompanhar}>Acompanhar frete</button>
    </div>
  )
}
