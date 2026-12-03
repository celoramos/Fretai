import type { ReactNode } from 'react'
import { Aviso, Campo } from '../../../components/ui'
import { CaixaRostoNaSaida } from '../../../components/RostoNaSaida'
import { CAPACIDADE_KG, CATEGORIAS, levaCategoria, ORDEM_CATEGORIAS, suportaPeso } from '../../../formato'
import { kg, MAIS, pesoDe } from './pedido'
import { Secao } from './Secao'
import type { Formulario } from './usePedido'

/** O passo 2: o veículo, quem recebe e a saída; no celular, o valor e o resumo vêm depois (children). */
export function PassoDois({ form, children }: { form: Formulario; children?: ReactNode }) {
  return (
    <>
      <SecaoVeiculo form={form} />

      <SecaoQuemRecebe form={form} />

      <Secao titulo="Na saída" id="t-saida">
        <CaixaRostoNaSaida marcada={form.r.rosto} aoMudar={form.muda('rosto')} />
      </Secao>

      {children}
    </>
  )
}

function SecaoVeiculo({ form: { r, muda, erro } }: { form: Formulario }) {
  // O tamanho escolhido não leva o peso: aponta o menor que leva (CategoriaVeiculo.suporta da API).
  const peso = pesoDe(r)
  const pequeno = Number.isFinite(peso) && peso > 0 && !suportaPeso(r.categoria, peso)
  const maiorQueLeva = ORDEM_CATEGORIAS.find((c) => levaCategoria(c, r.categoria) && suportaPeso(c, peso))
  return (
    <fieldset className="pedido__secao pedido__veiculos">
      <legend>Qual veículo?</legend>
      <div className="opcoes">
        {ORDEM_CATEGORIAS.map((c) => (
          <label key={c} className="opcao">
            <input type="radio" name="categoria" checked={r.categoria === c} onChange={() => muda('categoria')(c)} />
            <span className="opcao__texto"><strong>{CATEGORIAS[c].nome}</strong><span>{CATEGORIAS[c].cabe}</span><span>{CATEGORIAS[c].exemplo}</span></span>
          </label>
        ))}
      </div>
      {erro('categoriaVeiculo') && <p className="campo__erro">{erro('categoriaVeiculo')}</p>}
      <div aria-live="polite">
        {pequeno && maiorQueLeva && (
          <Aviso tom="alerta" titulo={`${CATEGORIAS[r.categoria].nome} leva até ${kg(Number(CAPACIDADE_KG[r.categoria]))} kg.`}
            acao={<button type="button" className="botao botao--secundario" onClick={() => muda('categoria')(maiorQueLeva)}>
              Pedir {CATEGORIAS[maiorQueLeva].nome.toLowerCase()}
            </button>}>
            Sua carga {r.faixa === MAIS ? 'tem' : 'pode chegar a'} {kg(peso)} kg. Assim, só {maiorQueLeva === 'CAMINHAO' ? 'caminhão' : 'van ou caminhão'} vai poder aceitar o frete.
          </Aviso>
        )}
      </div>
      <p className="campo__ajuda">Carro de passeio e moto não fazem frete no Fretaí.</p>
    </fieldset>
  )
}

function SecaoQuemRecebe({ form: { r, muda, erro, invalido, descrito } }: { form: Formulario }) {
  return (
    <Secao titulo="Quem recebe" id="t-recebe">
      <div className="pedido__par">
        <Campo id="nomeDestinatario" rotulo="Nome" erro={erro('nomeDestinatario')}>
          <input id="nomeDestinatario" className="campo__entrada" maxLength={100} autoComplete="off" value={r.nomeDestinatario}
            onChange={(e) => muda('nomeDestinatario')(e.target.value)} aria-invalid={invalido('nomeDestinatario')} aria-describedby={descrito('nomeDestinatario')} />
        </Campo>
        <Campo id="telefoneDestinatario" rotulo="Celular" erro={erro('telefoneDestinatario')}>
          <input id="telefoneDestinatario" type="tel" inputMode="tel" className="campo__entrada" maxLength={20} autoComplete="off" placeholder="(71) 98877-1234"
            value={r.telefoneDestinatario} onChange={(e) => muda('telefoneDestinatario')(e.target.value)}
            aria-invalid={invalido('telefoneDestinatario')} aria-describedby={descrito('telefoneDestinatario', 'quem-recebe-ajuda')} />
        </Campo>
      </div>
      <p id="quem-recebe-ajuda" className="campo__ajuda">É quem assina na entrega. Essa pessoa recebe um código para avisar se algo chegar errado.</p>
    </Secao>
  )
}
