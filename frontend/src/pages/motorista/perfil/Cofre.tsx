import { useRef, useState } from 'react'
import { api, comoProblema } from '../../../api/cliente'
import type { Documento, Problema } from '../../../api/tipos'
import { useRecurso } from '../../../api/useRecurso'
import { Aviso, Esqueleto } from '../../../components/ui'
import { TIPOS_COFRE } from '../../../documento'
import { prepararFoto } from '../../../foto'
import { Bloco } from './Bloco'

/** Quantos dias antes de vencer o documento aparece como "vence em": o mesmo prazo do aviso no WhatsApp. */
const DIAS_AVISO = 30

const dataBr = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('pt-BR')

/** A situação do documento mais recente de um tipo, em palavras de quem está na estrada. */
function situacao(doc: Documento | undefined): { texto: string; classe: string } {
  if (!doc) return { texto: 'Não enviado', classe: 'perfil-m__pendente' }
  if (doc.recusadoEm) return { texto: `Recusado: ${doc.motivoRecusa ?? ''} Envie outro.`, classe: 'doc--recusado' }
  if (!doc.verificado) return { texto: 'Em análise', classe: 'detalhe' }
  if (doc.vencido) return { texto: `Vencido em ${dataBr(doc.validoAte ?? '')}`, classe: 'doc--recusado' }
  if (!doc.validoAte) return { texto: 'Conferido', classe: 'perfil-m__ok' }
  const dias = (new Date(`${doc.validoAte}T12:00:00`).getTime() - Date.now()) / 86_400_000
  return dias <= DIAS_AVISO
    ? { texto: `Vence em ${dataBr(doc.validoAte)}`, classe: 'perfil-m__pendente' }
    : { texto: `Em dia até ${dataBr(doc.validoAte)}`, classe: 'perfil-m__ok' }
}

/*
 * O cofre do motorista: cada documento vai uma vez e vale para todos os fretes. Quem contratou vê depois do
 * aceite; documento vencido impede de fechar frete até chegar um novo, por isso o vencimento fica à vista.
 */
export function Cofre({ motoristaId }: { motoristaId: string }) {
  const [estado, recarregar] = useRecurso(() => api<Documento[]>('GET', `/api/motoristas/${motoristaId}/documentos`), [motoristaId])
  const [enviando, setEnviando] = useState<string | null>(null)
  const [problema, setProblema] = useState<Problema | null>(null)
  const campos = useRef<Record<string, HTMLInputElement | null>>({})

  async function enviar(tipo: string, arquivo: File | undefined) {
    if (!arquivo) return
    setEnviando(tipo)
    setProblema(null)
    try {
      // Foto passa pela mesma redução do canhoto; PDF (apólice, RNTRC) vai como está.
      const pdf = arquivo.type === 'application/pdf'
      const dados = new FormData()
      dados.append('tipo', tipo)
      dados.append('arquivo', pdf ? arquivo : await prepararFoto(arquivo), pdf ? arquivo.name : `${tipo.toLowerCase()}.jpg`)
      await api('POST', `/api/motoristas/${motoristaId}/documentos`, dados)
      recarregar()
    } catch (falha) {
      setProblema(comoProblema(falha, 'Não deu para enviar'))
    } finally {
      setEnviando(null)
      const campo = campos.current[tipo]
      if (campo) campo.value = ''
    }
  }

  // A API devolve do mais novo para o mais antigo: o primeiro de cada tipo é o que vale.
  const docs = estado.fase === 'pronto' ? estado.dados : []
  const ultimo = (tipo: string) => docs.find((d) => d.tipo === tipo)
  return (
    <Bloco id="t-docs" titulo="Documentos">
      <p className="frete-c__texto--menor">Envie uma vez: vale para todos os fretes. Um administrador confere a validade, e você é avisado no WhatsApp 30 dias antes de vencer. CNH e CRLV já conferidos num frete também contam na habilitação.</p>
      {estado.fase === 'carregando' && estado.mostrarEsqueleto && <Esqueleto linhas={4} />}
      <ul className="perfil-m__lista" aria-live="polite">
        {TIPOS_COFRE.map((t) => {
          const doc = ultimo(t.valor)
          const s = situacao(doc)
          return (
            <li key={t.valor} className="perfil-m__linha">
              <span>{t.rotulo}<br /><span className={s.classe}>{s.texto}</span></span>
              <label className="botao botao--secundario documentos__botao">
                <input ref={(el) => { campos.current[t.valor] = el }} type="file" accept="application/pdf,image/jpeg,image/png,image/*"
                  className="entrega__arquivo" disabled={enviando != null} onChange={(e) => enviar(t.valor, e.target.files?.[0])} />
                {enviando === t.valor ? 'Enviando…' : doc ? 'Enviar novo' : 'Enviar'}
              </label>
            </li>
          )
        })}
      </ul>
      {problema && <Aviso tom="perigo" titulo={problema.title}>{problema.detail}</Aviso>}
    </Bloco>
  )
}
