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
                <svg className="icone-traco" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
              </button>
            </li>
          ))}
        </ul>
      )}
      {fotos.length < MAX_FOTOS && (
        <label className="pedido__enviar">
          <svg className="icone-traco" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3l2-2.5h6L17 8h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></svg>
          <span>{fotos.length ? `${fotos.length} de ${MAX_FOTOS}. Adicionar mais` : 'Adicionar fotos'}</span>
          <input type="file" accept="image/jpeg,image/png" multiple className="visualmente-oculto" aria-describedby={erro ? 'fotos-erro' : undefined}
            onChange={(e) => { escolher(e.target.files); e.target.value = '' }} />
        </label>
      )}
      {erro && <p id="fotos-erro" className="campo__erro" role="alert">{erro}</p>}
    </div>
  )
}
