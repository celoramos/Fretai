import type { Dispatch, SetStateAction } from 'react'
import { Link } from 'react-router-dom'
import type { Problema, VerificacaoData } from '../../../api/tipos'
import { Adiantamento } from '../../../components/Adiantamento'
import { CamposPonta } from '../../../components/CamposPonta'
import { Aviso, Campo } from '../../../components/ui'
import { CARGAS_ANTT, CARROCERIAS, dataCurta, hoje, TIPOS_CAMINHAO } from '../../../formato'
import type { Erro, Muda, Rascunho } from './rascunho'

/* Os cartões do formulário de frete da empresa, na ordem da tela. Cada um lê o rascunho e devolve as mudanças. */

type PropsDoGrupo = { r: Rascunho; muda: Muda; erro: Erro }

export function GrupoPontas({ r, muda, erro }: PropsDoGrupo) {
  return (
    <fieldset className="publicar__grupo cartao">
      <legend className="publicar__legenda">De onde para onde</legend>
      <div className="publicar__pontas">
        <CamposPonta id="coleta" titulo="Coleta" exemploCep="13069-380" exemploComplemento="Doca 3" ponta={r.coleta} mudar={muda('coleta')} erroCep={erro('coleta.cep', 'coleta')} />
        <CamposPonta id="entrega" titulo="Entrega" exemploCep="20931-000" exemploComplemento="Doca 3" ponta={r.entrega} mudar={muda('entrega')} erroCep={erro('entrega.cep', 'entrega')} />
      </div>
      <p className="campo__ajuda">A cidade e a distância saem do CEP. Motoristas perto da coleta recebem o aviso.</p>
    </fieldset>
  )
}

export function GrupoQuando({ r, muda, erro, diaAtual }: PropsDoGrupo & { diaAtual: VerificacaoData | null }) {
  return (
    <fieldset className="publicar__grupo cartao">
      <legend className="publicar__legenda">Quando</legend>
      <Campo id="data-coleta" rotulo="Data da coleta" erro={erro('dataColeta')}>
        <input id="data-coleta" type="date" className="campo__entrada publicar__data" min={hoje()} value={r.dataColeta}
          onChange={(e) => muda('dataColeta')(e.target.value)} aria-invalid={erro('dataColeta') ? true : undefined}
          aria-describedby={erro('dataColeta') ? 'data-coleta-erro' : 'data-coleta-dia'} />
      </Campo>
      <p id="data-coleta-dia" className="publicar__dia" aria-live="polite">
        {diaAtual?.feriado && `${dataCurta(diaAtual.data)} é feriado${diaAtual.nomeFeriado ? ` (${diaAtual.nomeFeriado})` : ''}. Motorista que não pega frete em feriado não consegue fechar este.`}
        {diaAtual && !diaAtual.feriado && diaAtual.domingo && `${dataCurta(diaAtual.data)} é domingo.`}
      </p>
    </fieldset>
  )
}

export function GrupoCarga({ r, muda, erro }: PropsDoGrupo) {
  return (
    <fieldset className="publicar__grupo cartao">
      <legend className="publicar__legenda">Carga</legend>
      <Campo id="descricao" rotulo="O que vai" erro={erro('descricaoCarga')}>
        <input id="descricao" className="campo__entrada" maxLength={500} value={r.descricao} onChange={(e) => muda('descricao')(e.target.value)}
          placeholder="Pisos cerâmicos paletizados" aria-invalid={erro('descricaoCarga') ? true : undefined} aria-describedby={erro('descricaoCarga') ? 'descricao-erro' : undefined} />
      </Campo>
      <div className="publicar__linha">
        <Campo id="especie" rotulo="Como vai embalada" erro={erro('especieCarga')}>
          <input id="especie" className="campo__entrada" maxLength={100} value={r.especie} onChange={(e) => muda('especie')(e.target.value)}
            placeholder="Paletes" aria-invalid={erro('especieCarga') ? true : undefined} aria-describedby={erro('especieCarga') ? 'especie-erro' : undefined} />
        </Campo>
        <Campo id="peso" rotulo="Peso (kg)" erro={erro('pesoKg')}>
          <input id="peso" inputMode="decimal" className="campo__entrada campo__entrada--numero" value={r.peso} onChange={(e) => muda('peso')(e.target.value)}
            placeholder="27.000" aria-invalid={erro('pesoKg') ? true : undefined} aria-describedby={erro('pesoKg') ? 'peso-erro' : undefined} />
        </Campo>
      </div>
      <Campo id="tipo-carga" rotulo="Tipo de carga na tabela ANTT" erro={erro('tipoCargaAntt')} ajuda="Define o piso mínimo do frete.">
        <select id="tipo-carga" className="campo__entrada" value={r.tipoCarga} onChange={(e) => muda('tipoCarga')(e.target.value)}
          aria-invalid={erro('tipoCargaAntt') ? true : undefined} aria-describedby={erro('tipoCargaAntt') ? 'tipo-carga-erro' : 'tipo-carga-ajuda'}>
          {CARGAS_ANTT.map((c) => <option key={c.valor} value={c.valor}>{c.rotulo}</option>)}
        </select>
      </Campo>
    </fieldset>
  )
}

const alternarNaLista = (lista: string[], valor: string) => (lista.includes(valor) ? lista.filter((x) => x !== valor) : [...lista, valor])

export function GrupoCaminhao({ r, muda, setR }: { r: Rascunho; muda: Muda; setR: Dispatch<SetStateAction<Rascunho>> }) {
  return (
    <fieldset className="publicar__grupo cartao">
      <legend className="publicar__legenda">Caminhão</legend>
      <Escolhas titulo="Tipos aceitos" ajuda="Nenhum marcado: qualquer caminhão." opcoes={TIPOS_CAMINHAO} marcados={r.veiculos}
        alternar={(v) => setR((x) => ({ ...x, veiculos: alternarNaLista(x.veiculos, v) }))} />
      <Escolhas titulo="Carrocerias aceitas" ajuda="Nenhuma marcada: qualquer carroceria." opcoes={CARROCERIAS} marcados={r.carrocerias}
        alternar={(v) => setR((x) => ({ ...x, carrocerias: alternarNaLista(x.carrocerias, v) }))} />
      <div className="publicar__opcoes">
        <label className="opcao">
          <input type="checkbox" checked={r.rastreador} onChange={(e) => muda('rastreador')(e.target.checked)} />
          <span>Exige rastreador</span>
        </label>
        <label className="opcao">
          <input type="checkbox" checked={r.complemento} onChange={(e) => muda('complemento')(e.target.checked)} />
          <span>A carga não enche o caminhão: o motorista pode completar com outra</span>
        </label>
      </div>
    </fieldset>
  )
}

export function GrupoValor({ r, muda, erro }: PropsDoGrupo) {
  return (
    <fieldset className="publicar__grupo cartao">
      <legend className="publicar__legenda">Valor</legend>
      <div className="escolhas" role="radiogroup" aria-label="Como fica o valor">
        <label className="escolha">
          <input type="radio" name="modo-valor" className="escolha__caixa" checked={!r.aCombinar} onChange={() => muda('aCombinar')(false)} />
          <span>Valor fechado</span>
        </label>
        <label className="escolha">
          <input type="radio" name="modo-valor" className="escolha__caixa" checked={r.aCombinar} onChange={() => muda('aCombinar')(true)} />
          <span>A combinar</span>
        </label>
      </div>
      {r.aCombinar ? (
        <p className="campo__ajuda">O frete aparece sem valor e só fecha por proposta. Você compara as propostas lado a lado.</p>
      ) : (
        <>
          <Campo id="valor" rotulo="Valor do frete (R$)" erro={erro('valor', 'valorCoerente')} ajuda="O motorista pode aceitar direto por esse valor ou mandar proposta.">
            <input id="valor" inputMode="decimal" className="campo__entrada campo__entrada--numero publicar__valor" value={r.valor}
              onChange={(e) => muda('valor')(e.target.value)} placeholder="4.850"
              aria-invalid={erro('valor', 'valorCoerente') ? true : undefined}
              aria-describedby={erro('valor', 'valorCoerente') ? 'valor-erro' : 'valor-ajuda'} />
          </Campo>
          <Adiantamento rotulo="Quanto o motorista recebe na saída" percentual={r.adiantamento} mudar={muda('adiantamento')}
            ajuda="Vale para quem aceita direto, e o motorista vê antes de aceitar. Na proposta ele pode pedir outra divisão." />
        </>
      )}
    </fieldset>
  )
}

/** O aviso de erro que não cabe num campo, e os botões. */
export function FimDoFormulario({ problema, soltos, enviando, rotuloEnviar, rotuloEnviando, cancelarPara }: {
  problema: Problema | null; soltos: string[]; enviando: boolean; rotuloEnviar: string; rotuloEnviando: string; cancelarPara: string
}) {
  return (
    <div className="publicar__fim" aria-live="polite">
      <div id="erro-publicar" tabIndex={-1}>
        {problema && (!problema.erros || soltos.length > 0) && <Aviso tom="perigo" titulo={problema.title}>{soltos.join(' ') || problema.detail}</Aviso>}
      </div>
      <div className="publicar__botoes">
        <button type="submit" className="botao botao--primario" disabled={enviando}>{enviando ? rotuloEnviando : rotuloEnviar}</button>
        <Link to={cancelarPara} className="botao botao--fantasma">Cancelar</Link>
      </div>
    </div>
  )
}

function Escolhas({ titulo, ajuda, opcoes, marcados, alternar }: {
  titulo: string
  ajuda: string
  opcoes: readonly { valor: string; rotulo: string }[]
  marcados: string[]
  alternar: (valor: string) => void
}) {
  return (
    <fieldset className="publicar__escolhas">
      <legend className="campo__rotulo">{titulo}</legend>
      <div className="escolhas">
        {opcoes.map((o) => (
          <label key={o.valor} className="escolha">
            <input type="checkbox" className="escolha__caixa" checked={marcados.includes(o.valor)} onChange={() => alternar(o.valor)} />
            <span>{o.rotulo}</span>
          </label>
        ))}
      </div>
      <p className="campo__ajuda">{marcados.length ? `Só ${opcoes.filter((o) => marcados.includes(o.valor)).map((o) => o.rotulo).join(', ')}.` : ajuda}</p>
    </fieldset>
  )
}
