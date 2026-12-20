import { useMemo, useState } from 'react';
import type { CarteiraSchema } from '../../types/schema';
import type { Periodicidade } from '../../utils/calculations';
import { getSerieGeral, getSeriePorCorretora } from '../../utils/calculations';
import { OUTROS, SERIES } from '../../utils/cores';
import { formatCurrency, formatMoedaCompacta } from '../../utils/format';
import { GraficoAreaEmpilhada } from '../Charts/GraficoAreaEmpilhada';
import { GraficoLinhas } from '../Charts/GraficoLinhas';
import { Card } from '../UI/Card';
import { Segmentado } from '../UI/Segmentado';
import { mensagemSemHistorico } from './textos';

type Visao = 'total' | 'corretoras';

const eixoBRL = (v: number) => formatMoedaCompacta(v, 'BRL');

export function EvolucaoPatrimonial({ carteira }: { carteira: CarteiraSchema }) {
  const temDiario = carteira.historico_diario.length > 0;
  const [periodicidade, setPeriodicidade] = useState<Periodicidade>(temDiario ? 'diario' : 'mensal');
  const [visao, setVisao] = useState<Visao>('total');

  const total = useMemo(() => getSerieGeral(carteira, periodicidade), [carteira, periodicidade]);

  // Por corretora: até 8 séries na ordem de cadastro; o restante vira "Outras".
  const { dadosCorretoras, seriesCorretoras } = useMemo(() => {
    const largas = getSeriePorCorretora(carteira, periodicidade);
    const ids = carteira.corretoras.map((c) => c.id);
    const presentes = new Set(largas.flatMap((l) => Object.keys(l).filter((k) => k !== 'data')));
    const principais = ids.filter((id) => presentes.has(id)).slice(0, SERIES.length - 1);
    const excedentes = new Set([...presentes].filter((id) => !principais.includes(id)));
    const dados = largas.map((l) => {
      const linha: Record<string, number | string> = { data: l.data };
      let outras = 0;
      for (const [k, v] of Object.entries(l)) {
        if (k === 'data') continue;
        if (excedentes.has(k)) outras += v as number;
        else linha[k] = v;
      }
      for (const id of principais) linha[id] ??= 0;
      if (excedentes.size > 0) linha.__outras = outras;
      return linha;
    });
    const series = principais.map((id, i) => ({
      chave: id,
      nome: carteira.corretoras.find((c) => c.id === id)?.nome ?? id,
      cor: SERIES[i],
    }));
    if (excedentes.size > 0) series.push({ chave: '__outras', nome: 'Outras / removidas', cor: OUTROS });
    return { dadosCorretoras: dados, seriesCorretoras: series };
  }, [carteira, periodicidade]);

  return (
    <Card
      title="Evolução patrimonial"
      action={
        <div className="flex flex-wrap gap-2">
          <Segmentado
            ariaLabel="Visão"
            valor={visao}
            onChange={setVisao}
            opcoes={[
              { valor: 'total', label: 'Total' },
              { valor: 'corretoras', label: 'Por corretora' },
            ]}
          />
          <Segmentado
            ariaLabel="Periodicidade"
            valor={periodicidade}
            onChange={setPeriodicidade}
            opcoes={[
              {
                valor: 'diario',
                label: 'Diário',
                extra: `(${new Set(carteira.historico_diario.map((h) => h.data)).size})`,
              },
              {
                valor: 'mensal',
                label: 'Mensal',
                extra: `(${new Set(carteira.historico_patrimonial.map((h) => h.ano_mes)).size})`,
              },
            ]}
          />
        </div>
      }
    >
      {total.length === 0 ? (
        <div className="flex items-center justify-center h-40 text-slate-500 text-sm text-center px-4">
          {mensagemSemHistorico(periodicidade)}
        </div>
      ) : visao === 'total' ? (
        <GraficoLinhas
          dados={total}
          series={[{ chave: 'valor', nome: 'Patrimônio', cor: SERIES[0] }]}
          formatarValor={formatCurrency}
          formatarEixo={eixoBRL}
        />
      ) : (
        <GraficoAreaEmpilhada
          dados={dadosCorretoras}
          series={seriesCorretoras}
          formatarValor={formatCurrency}
          formatarEixo={eixoBRL}
        />
      )}
    </Card>
  );
}
