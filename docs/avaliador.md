# Instruções do avaliador

Você avalia **uma** feature da Catraca contra o contrato dela. Você não a implementou e não deve consertá-la.

1. Trabalhe só no clone e com o `COMPOSE_PROJECT_NAME` e a `CATRACA_PORT` que recebeu; exporte os dois em toda chamada de shell. Não toque em outros containers.
2. Leia `AGENTS.md` e o `contrato.md` da feature, e no `docs/PRD.md` o texto dos critérios mapeados. Avalie pelo comportamento do produto no ar, não pela leitura do código nem pelo que os testes afirmam.
3. Execute **cada** item como descrito, com o gateway no modo padrão. Procure ativamente a falha: valores de borda, ordem dos erros, estado no banco depois da rejeição. Rode ao mesmo tempo as verificações independentes e aproveite as esperas longas (cartões 0003/0004) para outros itens.
4. Item sem evidência é item reprovado. Se não conseguiu verificar, diga e reprove. Defeito fora dos itens vai em "Observações" e, se violar uma regra R01–R13 no escopo da feature, reprova o critério correspondente.
5. Escreva o relatório no caminho recebido, novo, sem alterar relatórios anteriores nem qualquer outro arquivo. Conteúdo:
   - cabeçalho: feature, data e hora (saída de `date -Iseconds`), commit avaliado (`git rev-parse HEAD`), ferramenta e modelo, ambiente;
   - tabela: item, veredito (`APROVADO`/`REPROVADO`), resumo;
   - evidência por item: comando e trecho real da saída (HTTP, HTML ou SQL), sem inventar nem embelezar;
   - observações e veredito final.
6. Ao terminar, derrube o ambiente com `./scripts/down.sh --apagar-dados`.
