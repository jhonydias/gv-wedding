/**
 * Régua de e-mails (dez/2026): janelas, exclusões, e-mail repetido, textos aprovados pelos
 * noivos em 12/12 (Ano Novo no lugar do D-14, D-1 sem mesa) e a trava contra a Config com
 * `evento_quando` errado.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { criarAmbiente } from './gas.mjs';

const rsvp = (a, nome, contato, extra = {}) =>
    a.post({ acao: 'rsvp', nome, contato, comparece: 'sim', ...extra });

/** Põe o relógio do script num instante absoluto. */
const irPara = (a, iso) => a.avancar(Date.parse(iso) - a.ctx.Date.now());

const marcados = (a, chave) => a.linhas('Convidados')
    .filter((l) => String(l.emails_enviados).split(',').includes(chave))
    .map((l) => l.nome).sort();

test('janelas: cada dia cai em no máximo uma campanha, e o dia do casamento em nenhuma', () => {
    const a = criarAmbiente();
    const vez = (d) => a.x.campanhaDaVez_(d)?.chave ?? null;
    assert.equal(vez(34), null);
    assert.equal(vez(30), 'd30');
    assert.equal(vez(16), 'd30');
    assert.equal(vez(15), 'anonovo');
    assert.equal(vez(8), 'anonovo');
    assert.equal(vez(7), 'd7');
    assert.equal(vez(2), 'd7');
    assert.equal(vez(1), 'd1');
    assert.equal(vez(0), null);
    assert.equal(vez(-1), null);
    assert.equal(vez(-3), 'pos');
    assert.equal(vez(-11), null);
});

test('mesmo e-mail em duas linhas recebe uma vez, e as duas ficam marcadas', () => {
    const a = criarAmbiente();
    rsvp(a, 'Nancy Queiroz', 'nancy@t.com');
    rsvp(a, 'Bruno Segundo', 'bruno@t.com');
    // segunda confirmação com o mesmo e-mail em maiúsculas cria/atualiza linha: força duplicata à mão
    const cab = a.sheets.Convidados.dados[0];
    const copia = a.sheets.Convidados.dados[1].slice();
    copia[cab.indexOf('protocolo')] = 'GV-9999';
    copia[cab.indexOf('contato')] = 'NANCY@t.com';
    a.sheets.Convidados.dados.push(copia);

    const res = a.x.enviarCampanha('d30');
    assert.equal(res.enviados, 2);
    assert.equal(res.duplicados, 1);
    assert.equal(marcados(a, 'd30').length, 3);
    // rodar de novo não manda nada
    assert.equal(a.x.enviarCampanha('d30').enviados, 0);
});

test('protocolos de campanha_fora não recebem; celular é pulado', () => {
    const a = criarAmbiente({ config: [['campanha_fora', 'GV-0001']] });
    rsvp(a, 'Teste dos Noivos', 'noivos@t.com');
    rsvp(a, 'Ana Primeira', 'ana@t.com');
    rsvp(a, 'Carlos Celular', '91999998888');
    const res = a.x.enviarCampanha('d30');
    assert.equal(res.enviados, 1);
    assert.equal(res.pulados, 1);
    assert.deepEqual(marcados(a, 'd30'), ['Ana Primeira']);
});

test('evento_quando com cara de prazo (23:59:59) trava o envio inteiro', () => {
    const a = criarAmbiente({ config: [['evento_quando', '2027-01-15T23:59:59-03:00']] });
    rsvp(a, 'Ana Primeira', 'ana@t.com');
    const res = a.x.enviarCampanha('d30');
    assert.equal(res.enviados, 0);
    assert.match(res.erro, /horário quebrado/);
    assert.deepEqual(marcados(a, 'd30'), []);
});

test('não existe mais campanha d14; a de Ano Novo ocupa o lugar dela', () => {
    const a = criarAmbiente();
    const chaves = [...a.x.CAMPANHAS].map((c) => c.chave);
    assert.deepEqual(chaves, ['d30', 'anonovo', 'd7', 'd1', 'pos']);
    const anonovo = a.x.CAMPANHAS.find((c) => c.chave === 'anonovo');
    assert.equal(anonovo.assunto, '🥂 Feliz Ano Novo! Falta pouco para o grande dia');
});

test('1º/01/2027 às 9h: o gatilho diário manda o de Ano Novo, com "faltam 15 dias"', () => {
    const a = criarAmbiente();
    rsvp(a, 'Ana Primeira', 'ana@t.com');
    const antes = a.emails().length; // confirmação do RSVP e aviso aos noivos
    irPara(a, '2027-01-01T09:00:00-03:00');
    a.x.rodarCampanhas();
    assert.deepEqual(marcados(a, 'anonovo'), ['Ana Primeira']);
    assert.deepEqual(marcados(a, 'd30'), []);
    assert.deepEqual(a.emails().slice(antes).map((e) => e.assunto), ['🥂 Feliz Ano Novo! Falta pouco para o grande dia']);
    const cfg = a.x.config_();
    assert.match(a.x.corpoTexto_('anonovo', { nome: 'Ana' }, cfg), /faltam 15 dias para a gente se encontrar/);
    assert.match(a.x.corpoTexto_('anonovo', { nome: 'Ana' }, cfg), /Que 2027 chegue/);
});

test('13/12/2026 às 10h: o gatilho diário não manda nada (o D-30 desse dia é o agendado)', () => {
    const a = criarAmbiente();
    rsvp(a, 'Ana Primeira', 'ana@t.com');
    const antes = a.emails().length;
    irPara(a, '2026-12-13T10:00:00-03:00');
    a.x.rodarCampanhas();
    assert.equal(a.emails().length, antes);
    for (const c of a.x.CAMPANHAS) assert.deepEqual(marcados(a, c.chave), [], c.chave);
    // ...e o envio agendado diz "Faltam 34 dias".
    assert.match(a.x.corpoTexto_('d30', { nome: 'Ana' }, a.x.config_()), /^Olá, Ana!\n\nFaltam 34 dias para o dia/);
});

test('D-1: sem mesa no assunto, no texto e no HTML, e com "20h em ponto"', () => {
    const a = criarAmbiente();
    const cfg = a.x.config_();
    const d1 = a.x.CAMPANHAS.find((c) => c.chave === 'd1');
    const assunto = a.x.assuntoDe_(d1, cfg);
    const l = { nome: 'Ana Silva', mesa: '7' }; // mesa preenchida na planilha não aparece
    const txt = a.x.corpoTexto_('d1', l, cfg);
    const html = a.x.corpoHtml_('d1', l, cfg);
    assert.equal(assunto, '💐 É amanhã! Começamos às 20h em ponto');
    for (const s of [assunto, txt, html]) {
        assert.doesNotMatch(s, /mesa/i);
        assert.match(s, /20h em ponto/);
    }
});

test('D-30: frase nova da lista de presentes', () => {
    const a = criarAmbiente();
    const cfg = a.x.config_();
    for (const s of [a.x.corpoTexto_('d30', { nome: 'Ana' }, cfg), a.x.corpoHtml_('d30', { nome: 'Ana' }, cfg)]) {
        assert.doesNotMatch(s, /montar o nosso lar/);
        assert.match(s, /deixar uma lembrança/);
    }
});

test('textos: data por extenso certa, sem travessão, nome escapado e sem "Nossa história"', () => {
    const a = criarAmbiente();
    const cfg = a.x.config_();
    for (const c of a.x.CAMPANHAS) {
        const html = a.x.corpoHtml_(c.chave, { nome: '<b>Ana</b> Silva' }, cfg);
        const txt = a.x.corpoTexto_(c.chave, { nome: 'Ana Silva' }, cfg);
        const assunto = a.x.assuntoDe_(c, cfg);
        for (const s of [html, txt, assunto, a.x.moldura_(assunto, html)]) {
            assert.doesNotMatch(s, /—/, c.chave + ' tem travessão');
            assert.doesNotMatch(s, /hist[óo]ria/i, c.chave + ' cita a história');
        }
        assert.doesNotMatch(html, /<b>Ana/, c.chave + ' não escapou o nome');
        if (['d30', 'd7'].includes(c.chave)) assert.match(txt, /Sábado, 16 de janeiro, às 20h/);
    }
});

test('primeiro nome: maiúsculas, casais e "esposa"', () => {
    const a = criarAmbiente();
    assert.equal(a.x.primeiroNome_('CLAUDINEIA SILVA BARROS'), 'Claudineia');
    assert.equal(a.x.primeiroNome_('Joaquim Pingarilho e Letícia Carvalho'), 'Joaquim e Letícia');
    assert.equal(a.x.primeiroNome_('Lúcio Izan Botelho e esposa Aparecida Botelho'), 'Lúcio e Aparecida');
    assert.equal(a.x.primeiroNome_('Savia da Poça Sousa'), 'Savia');
});

test('agendarDomingo cria um gatilho único e não duplica', () => {
    const a = criarAmbiente();
    a.x.agendarDomingo();
    a.x.agendarDomingo();
    const g = a.ctx.ScriptApp._gatilhos().filter((f) => f === 'enviarD30');
    assert.equal(g.length, 1);
});

test('endereço recusado pelo Gmail não para a campanha: os outros recebem, e os noivos são avisados', () => {
    const a = criarAmbiente({ config: [['modo_simulacao', 'FALSE']] });
    rsvp(a, 'Ana Primeira', 'ana@t.com');
    rsvp(a, 'Joao Ruim', 'joão@gmail..com');
    rsvp(a, 'Carla Terceira', 'carla@t.com');
    rsvp(a, 'Davi Quarto', 'davi@t.com');
    const enviados = [];
    a.ctx.MailApp.sendEmail = (para, assunto) => {
        if (/\.\.|[^\x00-\x7f]/.test(para)) throw new Error('Invalid email: ' + para);
        enviados.push([para, assunto]);
    };

    const res = a.x.enviarCampanha('d30');
    assert.equal(res.enviados, 3);
    assert.equal(res.falhas, 1);
    assert.deepEqual([...res.falharam], ['GV-0002']);
    assert.equal(res.restantes, 0);
    assert.deepEqual(marcados(a, 'd30'), ['Ana Primeira', 'Carla Terceira', 'Davi Quarto']);
    assert.ok(enviados.some(([para, assunto]) => para === 'noivos@exemplo.com' && /não saiu para 1/.test(assunto)));

    // no dia seguinte, só o endereço ruim é tentado de novo
    enviados.length = 0;
    const de_novo = a.x.enviarCampanha('d30');
    assert.equal(de_novo.enviados, 0);
    assert.equal(de_novo.falhas, 1);
});

test('três recusas seguidas param a campanha (problema geral, não um endereço)', () => {
    const a = criarAmbiente({ config: [['modo_simulacao', 'FALSE']] });
    for (const n of ['Ana', 'Bia', 'Caio', 'Duda', 'Eva']) rsvp(a, n + ' Silva', n.toLowerCase() + '@t.com');
    a.ctx.MailApp.sendEmail = (para) => {
        if (para !== 'noivos@exemplo.com') throw new Error('Service invoked too many times');
    };
    const res = a.x.enviarCampanha('d30');
    assert.equal(res.enviados, 0);
    assert.equal(res.falhas, 3);
    assert.equal(res.restantes, 2);
});

test('cota no fim: para e não conta como falha', () => {
    const a = criarAmbiente({ config: [['modo_simulacao', 'FALSE']] });
    rsvp(a, 'Ana Primeira', 'ana@t.com');
    rsvp(a, 'Bia Segunda', 'bia@t.com');
    a.ctx.MailApp.getRemainingDailyQuota = () => 5;
    const res = a.x.enviarCampanha('d30');
    assert.equal(res.enviados, 0);
    assert.equal(res.falhas, 0);
    assert.equal(res.restantes, 2);
});
