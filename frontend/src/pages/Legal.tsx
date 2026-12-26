import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Marca } from '../components/Marca'
import { useTitulo } from '../useTitulo'

/*
 * Privacidade e termos. Escritos a partir do que o código faz (campos do cadastro, migrações do
 * banco, serviços chamados pelo back-end). O que ninguém respondeu ainda aparece na página como
 * lacuna, em vez de ser inventado: razão social, contato, prazos de guarda, taxa.
 * Não é parecer jurídico: um advogado precisa revisar antes de publicar.
 */

/** Cada página tem a sua data: os termos prometem que ela muda quando o texto deles muda, não o da outra. */
const PRIVACIDADE_ATUALIZADA_EM = '24 de dezembro de 2026'
const TERMOS_ATUALIZADOS_EM = '24 de dezembro de 2026'

/** Fato que falta. Fica visível de propósito: a página não está pronta sem ele. */
function Lacuna({ children }: { children: ReactNode }) {
  return (
    <p className="legal__lacuna">
      <strong>Falta preencher:</strong> {children} Esta página não está completa sem isso.
    </p>
  )
}

function Pagina({ titulo, atualizadaEm, children }: { titulo: string; atualizadaEm: string; children: ReactNode }) {
  useTitulo(titulo)
  return (
    <div className="legal">
      <header className="legal__topo">
        <Link to="/" className="legal__marca" aria-label="Fretaí, entrar no app"><Marca /></Link>
      </header>
      <main className="legal__texto" id="conteudo">
        <h1>{titulo}</h1>
        <p className="legal__data">Atualizada em {atualizadaEm}.</p>
        <p className="legal__rascunho">
          Rascunho escrito a partir do que o sistema faz hoje. Ainda precisa da revisão de um advogado.
        </p>
        {children}
      </main>
      <footer className="legal__rodape">
        <Link to="/privacidade">Privacidade</Link>
        <Link to="/termos">Termos de uso</Link>
        <Link to="/">Abrir o app</Link>
      </footer>
    </div>
  )
}

export function Privacidade() {
  return (
    <Pagina titulo="Privacidade" atualizadaEm={PRIVACIDADE_ATUALIZADA_EM}>
      <section>
        <h2>Quem cuida dos seus dados</h2>
        <Lacuna>o nome da empresa que opera o Fretaí (razão social), o CNPJ e o endereço.</Lacuna>
        <Lacuna>o e-mail para pedidos sobre seus dados e o nome do encarregado (DPO).</Lacuna>
      </section>

      <section>
        <h2>O que a gente guarda e por quê</h2>
        <dl className="legal__lista">
          <div>
            <dt>Nome, CPF, e-mail e telefone</dt>
            <dd>Para criar sua conta, saber que é você e avisar sobre seus fretes. O CPF fica cifrado no nosso banco. Base: execução do contrato (LGPD, art. 7, V).</dd>
          </div>
          <div>
            <dt>Senha</dt>
            <dd>Guardada só como código embaralhado (hash). Ninguém da equipe consegue ler.</dd>
          </div>
          <div>
            <dt>Conta Google, se você entrar com ela</dt>
            <dd>O Google manda para a gente seu e-mail, seu nome e um número que identifica sua conta. A gente não recebe sua senha do Google.</dd>
          </div>
          <div>
            <dt>Motorista: placa, tipo de caminhão, CNH, CRLV, RNTRC e categoria na ANTT, apólices de seguro, como recebe (autônomo, MEI ou empresa) e chave Pix</dt>
            <dd>Para conferir se ele pode levar frete de empresa, para quem contrata saber quem vai levar a carga, e para o dinheiro do frete cair na sua chave Pix, que fica cifrada no nosso banco. Base: execução do contrato.</dd>
          </div>
          <div>
            <dt>Empresa: CNPJ, razão social, nome fantasia e telefone</dt>
            <dd>Para o motorista saber com quem está negociando. Os dados do CNPJ são conferidos na base pública da Receita, pela BrasilAPI.</dd>
          </div>
          <div>
            <dt>Fotos da carga, se você mandar no pedido</dt>
            <dd>Até cinco fotos do que vai no veículo. Os motoristas que veem o pedido veem as fotos antes de aceitar, para decidir se o veículo leva. Base: execução do contrato.</dd>
          </div>
          <div>
            <dt>Seu e-mail, quando você cria a conta ou pede uma senha nova</dt>
            <dd>Mandamos para ele um link: o do cadastro confirma que o e-mail é seu e vale 2 dias; o da senha vale por pouco tempo e serve uma vez só. Base: execução do contrato e segurança.</dd>
          </div>
          <div>
            <dt>Seu telefone para o outro lado do frete</dt>
            <dd>O motorista e quem contratou só recebem o telefone um do outro depois que o frete fecha, para combinar a coleta e a entrega pelo WhatsApp. Antes disso, ninguém vê. Endereço completo e quem recebe também só aparecem depois de fechar.</dd>
          </div>
          <div>
            <dt>Nome e celular de quem recebe a carga, em frete de pessoa física</dt>
            <dd>Quem pede o frete informa. Servem para o motorista achar a pessoa na entrega e para ela receber, por WhatsApp, o código para contestar. O motorista só vê depois que o frete fecha.</dd>
          </div>
          <div>
            <dt>Sua localização, quando você toca em "Usar minha localização"</dt>
            <dd>Só para mostrar fretes perto de você. O navegador pede sua permissão antes.</dd>
          </div>
          <div>
            <dt>Motorista: sua localização, quando você marca que chegou</dt>
            <dd>Para conferir que você está perto da coleta ou da entrega e contar a estadia. Fica guardada só a hora, não o ponto no mapa. Base: execução do contrato.</dd>
          </div>
          <div>
            <dt>Numa ocorrência: o relato e, se você deixar, sua localização</dt>
            <dd>Para o suporte saber o que aconteceu e onde. Ficam guardados com o frete, e o outro lado também vê. Base: execução do contrato e exercício de direitos.</dd>
          </div>
          <div>
            <dt>Motorista: o CEP e a distância que você escolhe para os avisos</dt>
            <dd>Para avisar quando sai um frete perto de você e abrir a busca a partir dali.</dd>
          </div>
          <div>
            <dt>No canhoto: foto, assinatura, nome de quem recebeu e o GPS</dt>
            <dd>Para provar que a carga chegou ao destino (a até 500 m do endereço; se o mapa não tem o número dele, a margem é maior) e liberar o saldo do motorista. Base: execução do contrato e exercício de direitos.</dd>
          </div>
          <div>
            <dt>Quem abriu cada documento, quando e de qual endereço de internet (IP)</dt>
            <dd>Para saber quem viu CNH, CRLV, comprovantes e as fotos do cadastro facial, e investigar acesso indevido. Base: legítimo interesse e segurança.</dd>
          </div>
          <div>
            <dt>Motorista: biometria do rosto (a selfie comparada com a foto da CNH)</dt>
            <dd>
              Para as empresas saberem que quem dirige é o dono da conta: no cadastro e, nos fretes que pedirem, na saída da carga.
              No cadastro, um administrador do Fretaí vê a CNH e a selfie para conferir se as duas são suas, e a selfie é
              apagada assim que ele decide. Ficam o resultado, a nota da comparação, a data e um desenho do seu rosto,
              cifrado, usado só para conferir de novo na saída. A selfie da saída não fica guardada. Quando você fecha a conta, o desenho do rosto e a selfie são apagados. A comparação
              roda no próprio Fretaí: a foto não vai para outra empresa. Base: prevenção à fraude na identificação
              (LGPD, art. 11, II, "g").
            </dd>
          </div>
          <div>
            <dt>Fretes, propostas, pagamentos e avaliações</dt>
            <dd>É o próprio serviço: o histórico de cada frete e a reputação dos dois lados.</dd>
          </div>
          <div>
            <dt>Comprovante de renda, se o motorista emitir</dt>
            <dd>Quem tem o código do comprovante, como um banco, abre sem conta uma página com seu nome, o CPF com parte escondida, o período, o total recebido e quantos fretes foram. O CPF inteiro e a lista de fretes não aparecem ali.</dd>
          </div>
        </dl>
      </section>

      <QuemMaisRecebe />

      <section>
        <h2>Por quanto tempo</h2>
        <p>Você fica conectado por até 30 dias sem precisar entrar de novo. Ao sair, essa conexão é cancelada.</p>
        <Lacuna>por quanto tempo a conta, os fretes, os pagamentos, os documentos e as fotos do canhoto ficam guardados depois que o frete acaba ou a conta é fechada.</Lacuna>
      </section>

      <section>
        <h2>No seu navegador</h2>
        <p>
          O Fretaí guarda no seu navegador só o que precisa para funcionar: sua sessão, num cookie que só o servidor do
          Fretaí lê, qual é a sua conta, o tema (claro ou escuro) e, para o motorista, o consumo e o diesel da calculadora.
        </p>
        <p>
          Enquanto o motorista não envia o canhoto, a foto, o nome e a assinatura de quem recebeu também ficam no aparelho
          dele, para não se perderem se o app fechar. São apagados quando ele envia, quando sai da conta ou quando abre o
          app depois de 3 dias.
        </p>
        <p>
          Não tem propaganda nem rastreamento de terceiros, e as fontes vêm do próprio Fretaí. As exceções ficam nas
          telas de entrar e de criar conta: o botão "Entrar com Google", carregado do Google, que pode ler os cookies
          dele no seu navegador, e a verificação contra robôs da Cloudflare, quando estiver ligada.
        </p>
      </section>

      <section>
        <h2>Seus direitos</h2>
        <p>Pela LGPD (art. 18), você pode pedir:</p>
        <ul className="legal__itens">
          <li>se a gente tem dados seus, e uma cópia deles;</li>
          <li>correção do que estiver errado;</li>
          <li>que dados desnecessários sejam apagados ou anonimizados;</li>
          <li>levar seus dados para outro serviço;</li>
          <li>saber com quem seus dados foram compartilhados;</li>
          <li>apagar seus dados e retirar o consentimento, quando o uso depender dele.</li>
        </ul>
        <p>
          Parte disso você mesmo corrige no app: o cliente muda o nome e o celular em Meus dados, o motorista muda o
          celular no Perfil e a empresa muda o nome fantasia e o telefone em Empresa.
        </p>
        <p>Você também pode reclamar na Autoridade Nacional de Proteção de Dados (ANPD).</p>
        <Lacuna>o canal para fazer esses pedidos e em quantos dias a resposta chega.</Lacuna>
      </section>
    </Pagina>
  )
}

function QuemMaisRecebe() {
  return (
    <section>
      <h2>Quem mais recebe</h2>
      <ul className="legal__itens">
        <li><strong>Asaas</strong> (pagamentos): nome e CPF ou CNPJ de quem paga, e a chave Pix de quem recebe.</li>
        <li><strong>Google</strong>: só se você escolher entrar com o Google.</li>
        <li><strong>Cloudflare</strong>: dados do seu navegador e o endereço de internet (IP), ao criar conta ou pedir senha nova, para saber que não é um robô, quando essa verificação estiver ligada.</li>
        <li><strong>WhatsApp (Meta)</strong>: seu telefone e o de quem recebe a carga, para os avisos de frete, quando os avisos estiverem ligados.</li>
        <li><strong>Armazenamento de arquivos</strong> (S3 ou compatível): fotos de documentos e do canhoto.</li>
        <li><strong>BrasilAPI</strong>: o CNPJ da empresa, para buscar os dados públicos dela, e o CEP, quando o ViaCEP não responde.</li>
        <li><strong>ViaCEP</strong>: o CEP que você digita, para completar o endereço.</li>
        <li><strong>OpenStreetMap</strong>: a rua, o número e a cidade da coleta e da entrega, para achar os pontos no mapa. Sem nome nem telefone.</li>
        <li><strong>GraphHopper</strong>: os pontos da coleta e da entrega, para calcular a distância de estrada, quando essa consulta estiver ligada.</li>
        <li><strong>Have I Been Pwned</strong>: um pedaço de 5 letras do código embaralhado da sua senha nova, para saber se ela já vazou. A senha não sai daqui.</li>
        <li><strong>Serviço de e-mail</strong>: seu e-mail, para mandar o link que confirma o cadastro e o de senha nova, quando o envio estiver ligado.</li>
      </ul>
      <Lacuna>onde o sistema fica hospedado, qual empresa guarda os arquivos e qual manda os e-mails.</Lacuna>
      <p>A gente não vende seus dados e não usa seus dados para treinar inteligência artificial.</p>
    </section>
  )
}

export function Termos() {
  return (
    <Pagina titulo="Termos de uso" atualizadaEm={TERMOS_ATUALIZADOS_EM}>
      <section>
        <h2>Quem oferece o serviço</h2>
        <Lacuna>o nome da empresa que opera o Fretaí (razão social), o CNPJ e o endereço.</Lacuna>
      </section>

      <section>
        <h2>O que o Fretaí faz</h2>
        <p>
          Liga empresas que têm carga a motoristas que levam. A empresa publica o frete, o motorista aceita ou faz uma
          proposta, e a empresa escolhe. O Fretaí não transporta nada: quem transporta é o motorista.
        </p>
      </section>

      <section>
        <h2>Como o dinheiro anda</h2>
        <ol className="legal__itens">
          <li>No aceite, a empresa paga o frete por Pix. O dinheiro fica guardado, e o motorista vê que está garantido antes de carregar.</li>
          <li>O adiantamento combinado é liberado quando o motorista sai com a carga.</li>
          <li>O saldo é liberado com o canhoto: foto, assinatura de quem recebeu e GPS a até 500 m do destino. Se o mapa não tem o número do endereço, a margem é maior.</li>
          <li>Quem recebeu e quem contratou têm um prazo para contestar a entrega. Contestação ou ocorrência aberta segura o saldo até a análise.</li>
          <li>Passou de 5 h parado na coleta ou na entrega, conta a estadia da Lei 11.442/2007. É um Pix separado, que quem contratou gera e paga depois da entrega, e o valor inteiro vai para o motorista. Se quem contratou cancela com o motorista já parado na coleta, a espera até ali também é paga. Quem deve estadia não publica outro frete até pagar.</li>
        </ol>
        <p>Frete de empresa mostra o piso mínimo da ANTT para a rota. Abaixo do piso, ele não é publicado, não recebe proposta e não fecha.</p>
        <Lacuna>se o Fretaí cobra alguma taxa, de quem e quanto.</Lacuna>
      </section>

      <section>
        <h2>O que cada um precisa fazer</h2>
        <ul className="legal__itens">
          <li>Dar dados verdadeiros e manter a conta só sua. Não passe sua senha para ninguém.</li>
          <li>Motorista: ter CNH e documento do veículo válidos e levar a carga como combinado.</li>
          <li>Empresa: descrever a carga como ela é e pagar no aceite.</li>
          <li>Os dois: avaliar com honestidade. A reputação é o que dá confiança para o outro lado.</li>
        </ul>
        <p>Antes do primeiro frete, a gente confere duas coisas: o e-mail, pelo link que mandamos no cadastro, e, na conta de empresa, se o CNPJ é mesmo dela. Até lá, a conta entra e olha, mas não pede, não publica e não fecha frete.</p>
        <p>Conta com dados falsos, golpe ou calote pode ser suspensa.</p>
      </section>

      <section>
        <h2>Fechar a conta</h2>
        <p>Você fecha a sua conta no app, na tela com os seus dados, confirmando com a senha ou com a conta Google.</p>
        <p>Com frete em aberto, estadia por pagar ou Pix a caminho, a conta ainda não fecha: o app diz o que falta. Terminou, pode fechar.</p>
        <p>Conta fechada sai de todos os aparelhos e não reabre pelo app. O histórico de fretes e pagamentos fica guardado, porque o outro lado também precisa dele. O cadastro do rosto do motorista é apagado.</p>
      </section>

      <section>
        <h2>Limites</h2>
        <Lacuna>até onde vai a responsabilidade do Fretaí por carga, atraso e dano. Esta parte precisa ser escrita por um advogado.</Lacuna>
      </section>

      <section>
        <h2>Mudanças e lei</h2>
        <p>Quando estes termos mudarem, a data no topo muda.</p>
        <Lacuna>como quem já tem conta fica sabendo de uma mudança.</Lacuna>
        <Lacuna>a cidade do foro.</Lacuna>
        <p>Vale a lei brasileira.</p>
      </section>
    </Pagina>
  )
}
