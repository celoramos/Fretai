import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import type { Papel } from './api/tipos'
import { LayoutAdmin, LayoutCliente, LayoutEmpresa, LayoutMotorista } from './components/Layouts'
import { INICIO } from './inicio'
import { DadosEmpresa } from './pages/empresa/DadosEmpresa'
import { DetalheFrete } from './pages/contratante/DetalheFrete'
import { FreteCliente } from './pages/cliente/FreteCliente'
import { FretesAoLado } from './pages/empresa/FretesAoLado'
import { FretesEmpresa } from './pages/empresa/FretesEmpresa'
import { PagamentosEmpresa } from './pages/empresa/PagamentosEmpresa'
import { EditarFrete, PublicarFrete } from './pages/empresa/PublicarFrete'
import { Cadastro } from './pages/Cadastro'
import { Entrar } from './pages/Entrar'
import { BuscaFretes } from './pages/motorista/BuscaFretes'
import { FreteMotorista } from './pages/motorista/FreteMotorista'
import { Extrato } from './pages/motorista/Extrato'
import { ComprovanteRenda } from './pages/motorista/ComprovanteRenda'
import { MeusFretes } from './pages/motorista/MeusFretes'
import { RegistrarEntrega } from './pages/motorista/RegistrarEntrega'
import { Calculadora } from './pages/motorista/Calculadora'
import { Perfil } from './pages/motorista/Perfil'
import { NaoEncontrada } from './pages/NaoEncontrada'
import { NovaSenha } from './pages/NovaSenha'
import { useSessao } from './sessao'

/* A página inicial pública é a do site (site/index.html). O app abre no login. */

const Privacidade = lazy(() => import('./pages/Legal').then((m) => ({ default: m.Privacidade })))
const Termos = lazy(() => import('./pages/Legal').then((m) => ({ default: m.Termos })))
const ConfirmarEmail = lazy(() => import('./pages/ConfirmarEmail').then((m) => ({ default: m.ConfirmarEmail })))
const Contestar = lazy(() => import('./pages/Contestar').then((m) => ({ default: m.Contestar })))
const VerificarRenda = lazy(() => import('./pages/VerificarRenda').then((m) => ({ default: m.VerificarRenda })))

/* O cliente pessoa física é a entrada secundária: as telas dele também vêm à parte. */
const FretesCliente = lazy(() => import('./pages/cliente/FretesCliente').then((m) => ({ default: m.FretesCliente })))
const PedirFrete = lazy(() => import('./pages/cliente/PedirFrete').then((m) => ({ default: m.PedirFrete })))
const DadosCliente = lazy(() => import('./pages/cliente/DadosCliente').then((m) => ({ default: m.DadosCliente })))

/* As filas do administrador também: só quem é admin baixa esse código. */
const DocumentosAdmin = lazy(() => import('./pages/admin/DocumentosAdmin').then((m) => ({ default: m.DocumentosAdmin })))
const IdentidadesAdmin = lazy(() => import('./pages/admin/IdentidadesAdmin').then((m) => ({ default: m.IdentidadesAdmin })))
const EmpresasAdmin = lazy(() => import('./pages/admin/EmpresasAdmin').then((m) => ({ default: m.EmpresasAdmin })))
const ContestacoesAdmin = lazy(() => import('./pages/admin/ContestacoesAdmin').then((m) => ({ default: m.ContestacoesAdmin })))
const PixParadosAdmin = lazy(() => import('./pages/admin/PixParadosAdmin').then((m) => ({ default: m.PixParadosAdmin })))
const PisoAntt = lazy(() => import('./pages/admin/PisoAntt').then((m) => ({ default: m.PisoAntt })))
const OcorrenciasAdmin = lazy(() => import('./pages/admin/OcorrenciasAdmin').then((m) => ({ default: m.OcorrenciasAdmin })))
const Liquidez = lazy(() => import('./pages/admin/Liquidez').then((m) => ({ default: m.Liquidez })))

function Protegida({ papel, children }: { papel: Papel; children: React.ReactNode }) {
  const { conta } = useSessao()
  if (!conta) return <Navigate to="/entrar" replace />
  if (conta.papel !== papel) return <Navigate to={INICIO[conta.papel]} replace />
  return children
}

export function App() {
  const { conta } = useSessao()
  return (
    <Routes>
      <Route path="/" element={<Navigate to={conta ? INICIO[conta.papel] : '/entrar'} replace />} />
      <Route path="/entrar" element={<Entrar />} />
      <Route path="/cadastro" element={<Cadastro />} />
      <Route path="/nova-senha" element={<NovaSenha />} />
      <Route path="/confirmar-email" element={<Suspense fallback={null}><ConfirmarEmail /></Suspense>} />
      <Route path="/privacidade" element={<Suspense fallback={null}><Privacidade /></Suspense>} />
      <Route path="/termos" element={<Suspense fallback={null}><Termos /></Suspense>} />
      <Route path="/contestar" element={<Suspense fallback={null}><Contestar /></Suspense>} />
      <Route path="/verificar-renda" element={<Suspense fallback={null}><VerificarRenda /></Suspense>} />
      <Route path="/motorista" element={<Protegida papel="MOTORISTA"><LayoutMotorista /></Protegida>}>
        <Route index element={<BuscaFretes />} />
        <Route path="meus-fretes" element={<MeusFretes />} />
        <Route path="extrato" element={<Extrato />} />
        <Route path="comprovante-renda" element={<ComprovanteRenda />} />
        <Route path="fretes/:id" element={<FreteMotorista />} />
        <Route path="fretes/:id/entrega" element={<RegistrarEntrega />} />
        <Route path="calculadora" element={<Calculadora />} />
        <Route path="perfil" element={<Perfil />} />
      </Route>
      <Route path="/empresa" element={<Protegida papel="EMPRESA"><LayoutEmpresa /></Protegida>}>
        <Route index element={<FretesEmpresa />} />
        <Route path="fretes/novo" element={<PublicarFrete />} />
        <Route element={<FretesAoLado />}>
          <Route path="fretes/:id" element={<DetalheFrete />} />
        </Route>
        <Route path="fretes/:id/editar" element={<EditarFrete />} />
        <Route path="pagamentos" element={<PagamentosEmpresa />} />
        <Route path="dados" element={<DadosEmpresa />} />
      </Route>
      <Route path="/cliente" element={<Protegida papel="CLIENTE"><LayoutCliente /></Protegida>}>
        <Route index element={<Suspense fallback={null}><FretesCliente /></Suspense>} />
        <Route path="fretes/novo" element={<Suspense fallback={null}><PedirFrete /></Suspense>} />
        <Route path="fretes/:id" element={<FreteCliente />} />
        <Route path="dados" element={<Suspense fallback={null}><DadosCliente /></Suspense>} />
      </Route>
      <Route path="/admin" element={<Protegida papel="ADMIN"><LayoutAdmin /></Protegida>}>
        <Route index element={<Suspense fallback={null}><DocumentosAdmin /></Suspense>} />
        <Route path="rostos" element={<Suspense fallback={null}><IdentidadesAdmin /></Suspense>} />
        <Route path="empresas" element={<Suspense fallback={null}><EmpresasAdmin /></Suspense>} />
        <Route path="contestacoes" element={<Suspense fallback={null}><ContestacoesAdmin /></Suspense>} />
        <Route path="pix-parados" element={<Suspense fallback={null}><PixParadosAdmin /></Suspense>} />
        <Route path="piso-antt" element={<Suspense fallback={null}><PisoAntt /></Suspense>} />
        <Route path="liquidez" element={<Suspense fallback={null}><Liquidez /></Suspense>} />
        <Route path="ocorrencias" element={<Suspense fallback={null}><OcorrenciasAdmin /></Suspense>} />
      </Route>
      <Route path="*" element={<NaoEncontrada />} />
    </Routes>
  )
}
