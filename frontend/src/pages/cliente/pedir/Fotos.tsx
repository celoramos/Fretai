import { Icone } from '../../../icones/Icone'
import { MAX_FOTOS } from './pedido'

/** Até cinco fotos da carga, com miniatura e remover. Ajudam o motorista a decidir. */
export function Fotos({ fotos, erro, escolher, tirar }: { fotos: { arquivo: File; url: string }[]; erro: string | null; escolher: (l: FileList | null) => void; tirar: (i: number) => void }) {
  return (
    <div className="campo">
      <span className="campo__rotulo" id="fotos-rotulo">Fotos <span className="pedido__opcional">(opcional, ajudam o motorista a decidir)</span></span>
      {fotos.length > 0 && (
        <ul className="pedido__fotos" aria-labelledby="fotos-rotulo">
          {fotos.map((f, i) => (
            <li key={f.url} className="pedido__foto">
              <img src={f.url} alt={`Foto ${i + 1} da carga`} />
              <button type="button" className="pedido__tirar" onClick={() => tirar(i)} aria-label={`Tirar a foto ${i + 1}`}>
                <Icone nome="fechar" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {fotos.length < MAX_FOTOS && (
        <label className="pedido__enviar">
          <Icone nome="camera" />
          <span>{fotos.length ? `${fotos.length} de ${MAX_FOTOS}. Adicionar mais` : 'Adicionar fotos'}</span>
          <input type="file" accept="image/jpeg,image/png" multiple className="visualmente-oculto" aria-describedby={erro ? 'fotos-erro' : undefined}
            onChange={(e) => { escolher(e.target.files); e.target.value = '' }} />
        </label>
      )}
      {erro && <p id="fotos-erro" className="campo__erro" role="alert">{erro}</p>}
    </div>
  )
}
