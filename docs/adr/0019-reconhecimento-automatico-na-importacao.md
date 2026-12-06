# ADR-0019 — Reconhecimento automático de movimentos internos na importação

**Status:** Aceita · **Data:** 06/12/2026 · **Contexto:** F13 / F07 / ADR-0014

## Contexto

A reconciliação da F04 exigia confirmação manual de toda sugestão, inclusive de pares exatos e
únicos. O titular precisava visitar uma tela dedicada e ler pontuação e critérios. A F07 já
mantinha vínculos de recorrência com origem SUGGESTED/MANUAL.

## Decisão

1. Separar elegibilidade, decisão e leitura. Só há decisão `AUTO` quando o par é exato e único nos
   dois sentidos, após a importação íntegra.
2. Persistir `origin` (`AUTO`/`USER`), alvo alternativo `invoice_id` e o estado `INVALIDATED`.
   Rejeição e desfazer guardam o veto por identidade; a origem anterior é preservada.
3. Revalidar decisões AUTO pelo critério exato. Invalidação técnica (`INVALIDATED`) é distinta de
   veto humano (`REJECTED`). Vínculos legados mantêm a política anterior.
4. Compartilhar a decisão transacional entre AUTO e USER, com bloqueio por titular e recursos em
   ordem estável, releitura das alternativas e liberação das sugestões obsoletas.
5. A flag `delta.matching.auto-confirm` (padrão `true`) governa apenas novas decisões. Desfazer,
   veto e revalidação continuam operantes quando desligada.
6. A recorrência consome o sinal de conclusão bancária e aplica AUTO somente a ocorrência FIXED,
   valor exato, mesma conta/moeda/sentido, ±3 dias e unicidade bilateral. A origem AUTO nunca é
   aceita como entrada pública.

## Consequências

- A importação passa a produzir efeito financeiro sem navegação; falha continua permitindo retry
  idempotente.
- Nenhum valor, crédito, item ou pagamento é criado pelo reconhecimento: apenas classificação e
  projeção compartilhada.
- A tela antiga de reconciliação fica como redirecionamento até a F18. A revisão de ocorrências
  sem lançamento permanece na agenda.
- A auditoria registra IDs internos, origem, estado, versão e motivo sanitizado, nunca descrições
  ou valores.
