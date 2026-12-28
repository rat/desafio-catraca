// Rastreabilidade: PRD, contratos e estado precisam bater entre si.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = (path: string) => readFileSync(path, 'utf8');
const prd = read('docs/PRD.md');
const criteria = [...prd.matchAll(/^(?:- \*\*(CA-F\d\d-\d+)\*\*|\| (XF-\d\d) \|)(.*)$/gm)].map((m) => ({
  id: (m[1] ?? m[2])!,
  text: m[3]!,
}));
const folders = readdirSync('docs/features').sort();

/** Linhas "| critério | I1, I2 |" da seção Mapeamento. */
function mapping(folder: string) {
  const contract = read(`docs/features/${folder}/contrato.md`);
  const [body, map] = contract.split('## Mapeamento');
  const items = new Set([...body!.matchAll(/^\| (I\d+) \|/gm)].map((m) => m[1]!));
  const rows = [...map!.matchAll(/^\| ((?:CA|XF)-[\w-]+) \| (.+) \|$/gm)];
  return { items, map: new Map(rows.map((r) => [r[1]!, r[2]!.split(', ')])) };
}

test('cada regra R01 a R13 é citada em um critério', () => {
  for (let i = 1; i <= 13; i++) {
    const rule = `R${String(i).padStart(2, '0')}`;
    assert.ok(criteria.some((c) => c.text.includes(rule)), rule);
  }
});

test('cada aresta do grafo tem critério cross-feature', () => {
  const edges = [...prd.matchAll(/^\s+(F\d\d) --> (F\d\d)$/gm)];
  assert.ok(edges.length > 0);
  for (const [, from, to] of edges) {
    assert.ok(criteria.some((c) => c.id.startsWith('XF') && c.text.includes(`${from}→${to}`)), `${from}→${to}`);
  }
});

test('contratos cobrem todos os critérios com itens existentes', () => {
  const covered = new Set<string>();
  for (const folder of folders) {
    for (const doc of ['spec', 'plano']) assert.ok(existsSync(`docs/features/${folder}/${doc}.md`));
    const { items, map } = mapping(folder);
    const own = criteria.filter((c) => c.id.startsWith(`CA-${folder.slice(0, 3)}-`));
    assert.ok(own.length > 0, folder);
    for (const c of own) assert.ok(map.has(c.id), `${c.id} sem item em ${folder}`);
    for (const [id, refs] of map) {
      covered.add(id);
      for (const ref of refs) assert.ok(items.has(ref), `${folder}: ${id} cita ${ref}`);
    }
  }
  for (const c of criteria) assert.ok(covered.has(c.id), `${c.id} sem contrato`);
});

test('o estado lista todas as features e os relatórios existem', () => {
  const { features } = JSON.parse(read('docs/estado.json')) as {
    features: Record<string, { pasta: string; status: string; relatorio: string | null }>;
  };
  assert.deepEqual(Object.values(features).map((f) => f.pasta).sort(), folders.map((f) => `docs/features/${f}`));
  for (const [id, f] of Object.entries(features)) {
    if (f.status === 'concluida') assert.ok(f.relatorio, `${id} concluída sem relatório`);
    if (!f.relatorio) continue;
    assert.ok(existsSync(f.relatorio), f.relatorio);
    const latest = readdirSync(`${f.pasta}/avaliacoes`).sort().at(-1);
    assert.equal(f.relatorio, `${f.pasta}/avaliacoes/${latest}`, `${id}: não é o relatório mais recente`);
  }
});
