import type { TipoCarga } from '../../../api/tipos'
import { CamposPonta } from '../../../components/CamposPonta'
import { Campo } from '../../../components/ui'
import { dataCurta, FAIXAS_PESO, hoje, TIPOS_CARGA } from '../../../formato'
import type { useDiaDaColeta, useLugar } from './consultas'
import { Fotos } from './Fotos'
import { MAIS } from './pedido'
import { Secao } from './Secao'
import type { FotosDoPedido, Formulario } from './usePedido'

type Lugar = ReturnType<typeof useLugar>
const lugar = (l: Lugar) => (l ? l.texto ?? 'CEP não encontrado' : null)

/** O passo 1: de onde, para onde, quando, o que vai, o peso e as fotos. */
export function PassoUm({ form, lugarColeta, lugarEntrega, diaAtual, fotos }: {
  form: Formulario; lugarColeta: Lugar; lugarEntrega: Lugar; diaAtual: ReturnType<typeof useDiaDaColeta>; fotos: FotosDoPedido
}) {
  return (
    <>
      <SecaoRota form={form} lugarColeta={lugarColeta} lugarEntrega={lugarEntrega} diaAtual={diaAtual} />

      <SecaoCarga form={form} fotos={fotos} />
    </>
  )
}

function SecaoRota({ form: { r, muda, erro, invalido, descrito }, lugarColeta, lugarEntrega, diaAtual }: {
  form: Formulario; lugarColeta: Lugar; lugarEntrega: Lugar; diaAtual: ReturnType<typeof useDiaDaColeta>
}) {
  return (
    <Secao titulo="De onde e para onde" id="t-rota">
      <div className="pedido__pontas">
        <div className="pedido__ponta">
          <CamposPonta id="coleta" titulo="Coleta" exemploCep="41810-000" exemploComplemento="Apto 302" ponta={r.coleta}
            mudar={muda('coleta')} erroCep={erro('coleta.cep', 'coleta')} />
          {lugar(lugarColeta) && <p className="pedido__lugar">{lugar(lugarColeta)}</p>}
        </div>
        <div className="pedido__ponta">
          <CamposPonta id="entrega" titulo="Entrega" exemploCep="42700-000" exemploComplemento="Casa 2" ponta={r.entrega}
            mudar={muda('entrega')} erroCep={erro('entrega.cep', 'entrega')} />
          {lugar(lugarEntrega) && <p className="pedido__lugar">{lugar(lugarEntrega)}</p>}
        </div>
      </div>
      <Campo id="dataColeta" rotulo="Dia da coleta" erro={erro('dataColeta')}>
        <input id="dataColeta" aria-required="true" type="date" className="campo__entrada pedido__data" min={hoje()} value={r.dataColeta}
          onChange={(e) => muda('dataColeta')(e.target.value)} aria-invalid={invalido('dataColeta')}
          aria-describedby={descrito('dataColeta', 'data-coleta-dia')} />
      </Campo>
      <p id="data-coleta-dia" className="campo__ajuda" aria-live="polite">
        {diaAtual?.feriado && `${dataCurta(diaAtual.data)} é feriado${diaAtual.nomeFeriado ? ` (${diaAtual.nomeFeriado})` : ''}. Frete em feriado tem um adicional sobre o valor, e nem todo motorista pega.`}
        {diaAtual && !diaAtual.feriado && diaAtual.domingo && `${dataCurta(diaAtual.data)} é domingo.`}
      </p>
    </Secao>
  )
}

function SecaoCarga({ form: { r, muda, erro, invalido, descrito }, fotos }: { form: Formulario; fotos: FotosDoPedido }) {
  return (
    <Secao titulo="O que vai levar" id="t-carga">
      <fieldset className="pedido__tipos" aria-describedby={erro('tipoCarga') ? 'tipoCarga-erro' : undefined}>
        <legend className="visualmente-oculto">Tipo de frete</legend>
        <div className="escolhas">
          {(Object.keys(TIPOS_CARGA) as TipoCarga[]).map((t) => (
            <label key={t} className="escolha">
              <input type="radio" name="tipo" className="escolha__caixa" checked={r.tipo === t} onChange={() => muda('tipo')(t)}
                aria-invalid={invalido('tipoCarga')} />
              {TIPOS_CARGA[t]}
            </label>
          ))}
        </div>
        {erro('tipoCarga') && <p id="tipoCarga-erro" className="campo__erro">{erro('tipoCarga')}</p>}
      </fieldset>
      <Campo id="descricaoCarga" rotulo="Conte o que vai no veículo" erro={erro('descricaoCarga')}>
        <textarea id="descricaoCarga" aria-required="true" className="campo__entrada pedido__descricao" maxLength={500} value={r.descricao}
          placeholder="Geladeira, fogão, cama de casal e umas 15 caixas." onChange={(e) => muda('descricao')(e.target.value)}
          aria-invalid={invalido('descricaoCarga')} aria-describedby={descrito('descricaoCarga')} />
      </Campo>
      <div className="pedido__par">
        <div className="pedido__peso">
          <Campo id="pesoKg" rotulo="Peso aproximado" erro={r.faixa === MAIS ? undefined : erro('pesoKg')}>
            <select id="pesoKg" aria-required="true" className="campo__entrada" value={r.faixa} onChange={(e) => muda('faixa')(e.target.value)}
              aria-invalid={r.faixa === MAIS ? undefined : invalido('pesoKg')} aria-describedby={r.faixa === MAIS ? undefined : descrito('pesoKg')}>
              <option value="" disabled>Escolha</option>
              {FAIXAS_PESO.map((f) => <option key={f.rotulo} value={f.kg ?? MAIS}>{f.rotulo}</option>)}
            </select>
          </Campo>
          {r.faixa === MAIS && (
            <Campo id="pesoKgNumero" rotulo="Peso em kg" erro={erro('pesoKg')}>
              <input id="pesoKgNumero" aria-required="true" inputMode="decimal" className="campo__entrada campo__entrada--numero" value={r.pesoKg} placeholder="2500"
                onChange={(e) => muda('pesoKg')(e.target.value)} aria-invalid={invalido('pesoKg')}
                aria-describedby={erro('pesoKg') ? 'pesoKgNumero-erro' : undefined} />
            </Campo>
          )}
        </div>
        <Fotos fotos={fotos.fotos} erro={fotos.erroFotos} escolher={fotos.escolherFotos} tirar={fotos.tirarFoto} />
      </div>
    </Secao>
  )
}
