import { useState } from 'react'
import type { Guia } from '../frota/cenario'
import { FecharFolha, Folha } from './Folha'
import { GuiaDeFoto } from './Frota'

/** Os documentos que o motorista fotografa na hora, e o erro mais comum de cada um. Os outros costumam ser PDF e vão direto. */
const GUIAS: Partial<Record<string, { guia: Guia; texto: string }>> = {
  CNH: { guia: 'CNH', texto: 'Aberta e fora do plástico, com a sua foto e a validade aparecendo.' },
  CRLV: { guia: 'CRLV', texto: 'A folha inteira, com a placa e o QR Code. O PDF do CRLV digital também serve.' },
}

/**
 * O botão de enviar um documento. CNH e CRLV mostram antes o que tem de caber na foto: foto cortada ou com reflexo é
 * recusada, e o motorista só descobre depois. ocupado: outro envio está em curso, e este espera.
 */
export function EnviarDocumento({ tipo, rotulo, nome, ocupado, aoEscolher }: {
  tipo: string; rotulo: string; nome: string; ocupado: boolean; aoEscolher: (arquivo: File) => void
}) {
  const [aberta, setAberta] = useState(false)
  const guia = GUIAS[tipo]
  const escolher = (arquivo: File) => { setAberta(false); aoEscolher(arquivo) }
  if (!guia) return <Escolher rotulo={rotulo} classe="botao--secundario" ocupado={ocupado} aoEscolher={escolher} />
  return (
    <>
      <button type="button" className="botao botao--secundario" aria-haspopup="dialog" disabled={ocupado} onClick={() => setAberta(true)}>{rotulo}</button>
      <Folha aberta={aberta} rotulo={`Foto: ${nome}`} aoFechar={() => setAberta(false)}>
        <header className="folha__topo">
          <h2 className="folha__titulo">{nome}</h2>
          <FecharFolha aoFechar={() => setAberta(false)} />
        </header>
        <div className="guia-foto"><GuiaDeFoto guia={guia.guia} /><p>{guia.texto}</p></div>
        <div className="folha__acoes">
          <Escolher camera rotulo={`Fotografar ${nome}`} classe="botao--primario botao--largo" ocupado={ocupado} aoEscolher={escolher} />
          <Escolher rotulo="Escolher arquivo" classe="botao--secundario botao--largo" ocupado={ocupado} aoEscolher={escolher} />
        </div>
      </Folha>
    </>
  )
}

/** camera: o celular abre direto a câmera de trás; sem ela, a pessoa escolhe uma foto ou um PDF. */
function Escolher({ rotulo, classe, camera = false, ocupado, aoEscolher }: { rotulo: string; classe: string; camera?: boolean; ocupado: boolean; aoEscolher: (arquivo: File) => void }) {
  return (
    <label className={`botao ${classe} documentos__botao`}>
      <input type="file" className="entrega__arquivo" disabled={ocupado}
        {...(camera ? { accept: 'image/*', capture: 'environment' as const } : { accept: 'application/pdf,image/jpeg,image/png,image/*' })}
        onChange={(e) => {
          const arquivo = e.target.files?.[0]
          if (arquivo) aoEscolher(arquivo)
          // Limpo, o campo aceita o mesmo arquivo de novo depois de um erro.
          e.target.value = ''
        }} />
      {rotulo}
    </label>
  )
}
