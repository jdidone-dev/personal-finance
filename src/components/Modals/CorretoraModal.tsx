import { useState } from 'react';
import type { Corretora } from '../../types/schema';
import { useCarteira } from '../../context/CarteiraContext';
import { normalizarTexto } from '../../utils/validation';
import { Button } from '../UI/Button';
import { Campo, RodapeModal } from '../UI/Campo';
import { Modal } from '../UI/Modal';
import { inputClass } from '../UI/styles';

interface Props {
  open: boolean;
  onClose: () => void;
  corretora?: Corretora;
  onCriada?: (id: string) => void;
}

export function CorretoraModal({ open, onClose, corretora, onCriada }: Props) {
  const { carteira, addCorretora, updateCorretora } = useCarteira();
  const [nome, setNome] = useState(corretora?.nome ?? '');
  const [erro, setErro] = useState<string | null>(null);

  function salvar(e: React.FormEvent) {
    e.preventDefault();
    const n = nome.trim();
    if (!n) return setErro('Informe o nome da corretora.');
    const duplicada = carteira?.corretoras.some(
      (c) => c.id !== corretora?.id && normalizarTexto(c.nome) === normalizarTexto(n)
    );
    if (duplicada) return setErro('Já existe uma corretora com esse nome.');
    if (corretora) {
      updateCorretora(corretora.id, n);
      onClose();
    } else {
      const id = addCorretora(n);
      onClose();
      onCriada?.(id); // depois de fechar: o chamador pode abrir o próximo passo
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={corretora ? 'Renomear corretora' : 'Nova corretora'}>
      <form onSubmit={salvar} className="space-y-4" noValidate>
        <Campo label="Nome" erro={erro}>
          <input
            className={inputClass}
            value={nome}
            onChange={(e) => {
              setNome(e.target.value);
              setErro(null);
            }}
            placeholder="Ex.: XP, BTG, Avenue"
            autoFocus
          />
        </Campo>
        <RodapeModal>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" type="submit">
            {corretora ? 'Salvar' : 'Adicionar'}
          </Button>
        </RodapeModal>
      </form>
    </Modal>
  );
}
