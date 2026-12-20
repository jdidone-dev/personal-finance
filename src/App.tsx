import { Suspense, lazy } from 'react';
import { FileHandler } from './components/FileHandler/FileHandler';
import { AvisoAtualizacao } from './components/UI/AvisoAtualizacao';
import { ToastProvider } from './components/UI/Toast';
import { CarteiraProvider, useCarteira } from './context/CarteiraContext';
import { ConfigProvider } from './context/ConfigContext';

// O painel (com os gráficos) é carregado só depois que uma carteira é aberta.
const Dashboard = lazy(() => import('./components/Dashboard/Dashboard'));

function Carregando() {
  return (
    <div className="min-h-screen flex items-center justify-center text-sm text-slate-500" role="status">
      Carregando painel…
    </div>
  );
}

function AppRouter() {
  const { carteira } = useCarteira();
  if (!carteira) return <FileHandler />;
  return (
    <Suspense fallback={<Carregando />}>
      <Dashboard />
    </Suspense>
  );
}

export default function App() {
  return (
    <ConfigProvider>
      <ToastProvider>
        <CarteiraProvider>
          <AppRouter />
        </CarteiraProvider>
        <AvisoAtualizacao />
      </ToastProvider>
    </ConfigProvider>
  );
}
