/**
 * Tela /noivos/whatsapp (dez/2026), contra o Code.gs real: quem recebe WhatsApp, o telefone
 * normalizado para o link e as marcações de quem já mandou, feitas por Gisele e Victor ao
 * mesmo tempo, cada um do próprio celular.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { criarAmbiente } from './gas.mjs';

const SENHA = 'senha-de-teste-do-ci';

const ambiente = (opts) => {
    const a = criarAmbiente(opts);
    a.x.definirSenhaNoivos(SENHA);
    return a;
};
const listar = (a, senha = SENHA) => a.post({ acao: 'listarWhatsapp', senha });
const marcar = (a, protocolo, extra = {}) =>
    a.post({ acao: 'marcarWhatsapp', senha: SENHA, protocolo, mensagem: 'primeiro', quem: 'victor', enviado: true, ...extra });

/** Linha crua na aba Convidados, pelo cabeçalho. Protocolo pela posição, como o rsvp_ faz. */
function linha(a, nome, contato, comparece = 'sim', extra = {}) {
    const cab = a.sheets.Convidados.dados[0];
    const protocolo = 'GV-' + String(a.sheets.Convidados.dados.length).padStart(4, '0');
    const o = { protocolo, nome, contato, comparece, total_pessoas: comparece === 'sim' ? 1 : 0, ...extra };
    a.sheets.Convidados.dados.push(cab.map((c) => (c in o ? o[c] : '')));
    return protocolo;
}

/**
 * Celular número `i` da base de exemplo, cada um num dos formatos reais da planilha de
 * 11/12/2026 ("91992274844", 91992274844, "91992274844.0", "91 99217-1027",
 * "(91) 98884-7910", "celular (91-99926-3162", "71 999677176", "11974526264").
 */
function celular(i) {
    const r = String(10000000 + i * 1237).slice(-8);
    switch (i % 7) {
        case 0: return Number('919' + r);
        case 1: return '919' + r + '.0';
        case 2: return `91 9${r.slice(0, 4)}-${r.slice(4)}`;
        case 3: return `(91) 9${r.slice(0, 4)}-${r.slice(4)}`;
        case 4: return `celular (91-9${r.slice(0, 4)}-${r.slice(4)}`;
        case 5: return `71 9${r}`;
        default: return `119${r}`;
    }
}

/**
 * Base de exemplo com o desenho da real em 11/12/2026: 84 linhas, 83 "sim", 56 com e-mail
 * (os 5 de fora e 2 e-mails repetidos entre eles) e 27 só com celular (GV-0044 a GV-0070).
 */
function baseDeExemplo() {
    const a = ambiente();
    for (let n = 1; n <= 84; n++) {
        if (n === 84) linha(a, 'Quem Não Vai', '91912345678', 'nao');
        else if (n >= 44 && n <= 70) linha(a, `Celular${n} da Silva`, celular(n - 44));
        else linha(a, `Convidado ${n}`, n === 51 || n === 79 ? 'pessoa10@t.com' : `pessoa${n}@t.com`);
    }
    const ls = a.linhas('Convidados');
    assert.equal(ls.length, 84);
    assert.equal(ls.filter((l) => l.comparece === 'sim').length, 83);
    assert.equal(ls.filter((l) => String(l.contato).includes('@')).length, 56);
    return a;
}

// ------------------------------------------------------------------ normalização

test('telefone: os formatos reais da planilha viram 55 + DDD + número', () => {
    const a = criarAmbiente();
    const t = (v) => ({ ...a.x.telefoneWhatsapp_(v) });
    assert.deepEqual(t('91992274844'), { telefone: '5591992274844', valido: true });
    assert.deepEqual(t(91992274844), { telefone: '5591992274844', valido: true });
    assert.deepEqual(t('91992274844.0'), { telefone: '5591992274844', valido: true });
    assert.deepEqual(t('91 99217-1027'), { telefone: '5591992171027', valido: true });
    assert.deepEqual(t('(91) 98884-7910'), { telefone: '5591988847910', valido: true });
    assert.deepEqual(t('celular (91-99926-3162'), { telefone: '5591999263162', valido: true });
    assert.deepEqual(t('71 999677176'), { telefone: '5571999677176', valido: true });
    assert.deepEqual(t('11974526264'), { telefone: '5511974526264', valido: true });
    // fixo com DDD (10 dígitos) e número já com +55
    assert.deepEqual(t('(91) 3222-1234'), { telefone: '559132221234', valido: true });
    assert.deepEqual(t('+55 91 99999-0000'), { telefone: '5591999990000', valido: true });
});

test('telefone: número incompleto ou estranho é inválido, sem quebrar', () => {
    const a = criarAmbiente();
    for (const v of ['9199999', '992274844', '', null, undefined, 'não tenho', '091992274844', '1234567890123456']) {
        assert.equal(a.x.telefoneWhatsapp_(v).valido, false, String(v));
    }
});

// ------------------------------------------------------------------ listar

test('base de exemplo: 27 pessoas, só celular, sem os de fora e sem e-mail', () => {
    const a = baseDeExemplo();
    const r = listar(a);
    assert.equal(r.ok, true);
    assert.equal(r.pessoas.length, 27);
    for (const p of r.pessoas) {
        assert.match(p.telefone, /^55\d{10,11}$/, p.nome);
        assert.equal(p.invalido, undefined, p.nome);
        assert.ok(!p.nome.startsWith('Convidado'), p.nome);
        assert.deepEqual(p.envios, {});
        assert.match(p.primeiroNome, /^Celular\d+$/);
    }
    assert.equal(new Set(r.pessoas.map((p) => p.telefone)).size, 27);
});

test('mesmo telefone em duas linhas aparece uma vez, com a linha mais antiga', () => {
    const a = ambiente();
    const antiga = linha(a, 'Sônia Maria Lopes', '91992274844');
    linha(a, 'Sônia Maria da Silva Lopes', '(91) 99227-4844'); // mesma pessoa, de novo
    const r = listar(a);
    assert.equal(r.pessoas.length, 1);
    assert.equal(r.pessoas[0].protocolo, antiga);
    assert.equal(r.pessoas[0].primeiroNome, 'Sônia');
});

test('quem tem e-mail, quem não vai e quem está na lista de fora não entra', () => {
    const a = ambiente({ config: [['campanha_fora', 'GV-0002']] });
    linha(a, 'Iann Costa', '91988887777'); // GV-0001
    linha(a, 'Noivo Teste', '91977776666'); // GV-0002: de fora
    linha(a, 'Ana Email', 'ana@t.com');
    linha(a, 'Bruno Recusou', '91966665555', 'nao');
    const r = listar(a);
    assert.deepEqual(r.pessoas.map((p) => p.nome), ['Iann Costa']);
});

test('lista de fora padrão (sem a chave na Config) é a PROTOCOLOS_FORA', () => {
    const a = ambiente();
    // Remove a chave campanha_fora da Config de teste.
    a.sheets.Config.dados = a.sheets.Config.dados.filter((l) => l[0] !== 'campanha_fora');
    linha(a, 'Teste Noivos', '91988887777'); // GV-0001
    linha(a, 'Beatriz Ruffeil', '91982221111'); // GV-0002
    linha(a, 'Joaquim Pingarilho e Letícia Carvalho', '91981112222'); // GV-0003
    linha(a, 'Wilma Santana', '91981003333'); // GV-0004
    assert.deepEqual(listar(a).pessoas.map((p) => p.primeiroNome), ['Wilma']);
});

test('confirmou e depois avisou que não vai, pelo mesmo celular: sai da lista', () => {
    const a = ambiente();
    linha(a, 'Ramon Cardoso', '91955554444');
    linha(a, 'Ramon Cardoso', '91 95555-4444', 'nao');
    assert.equal(listar(a).pessoas.length, 0);
});

test('telefone incompleto vem marcado, com o contato como foi digitado', () => {
    const a = ambiente();
    linha(a, 'Hanne Lima', '9199906');
    const [p] = listar(a).pessoas;
    assert.equal(p.invalido, true);
    assert.equal(p.contato, '9199906');
});

test('listarWhatsapp exige a senha e não devolve ninguém sem ela', () => {
    const a = baseDeExemplo();
    for (const senha of [undefined, '', 'errada']) {
        const r = a.post({ acao: 'listarWhatsapp', senha });
        assert.equal(r.ok, false);
        assert.equal(r.motivo, 'senha');
        assert.equal(r.pessoas, undefined);
    }
});

// ------------------------------------------------------------------ marcar

test('marcar grava quem e quando, a lista mostra, e desfazer apaga', () => {
    const a = ambiente();
    const gv = linha(a, 'Leonardo Kubota', '91991070015');

    const r = marcar(a, gv);
    assert.equal(r.ok, true);
    assert.equal(r.ja, false);
    assert.equal(r.envios.primeiro.quem, 'victor');
    assert.match(r.envios.primeiro.em, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}-03:00$/);

    const cel = a.linhas('Convidados').find((l) => l.protocolo === gv).whatsapp_enviados;
    assert.deepEqual(JSON.parse(cel), { primeiro: r.envios.primeiro });
    assert.deepEqual(listar(a).pessoas[0].envios, { primeiro: r.envios.primeiro });

    // outra mensagem, por outra pessoa, convive com a primeira
    const r2 = marcar(a, gv, { mensagem: 'anonovo', quem: 'gisele' });
    assert.deepEqual(Object.keys(r2.envios).sort(), ['anonovo', 'primeiro']);

    const r3 = marcar(a, gv, { enviado: false });
    assert.equal(r3.ok, true);
    assert.deepEqual(Object.keys(r3.envios), ['anonovo']);

    marcar(a, gv, { mensagem: 'anonovo', enviado: false });
    assert.equal(a.linhas('Convidados').find((l) => l.protocolo === gv).whatsapp_enviados, '');
});

test('os dois marcam o mesmo convidado: vale quem marcou primeiro, e o segundo é avisado', () => {
    const a = ambiente();
    const gv = linha(a, 'Iago Simões', '91981234567');
    const v = marcar(a, gv, { quem: 'victor' });
    const g = marcar(a, gv, { quem: 'gisele' });
    assert.equal(g.ok, true);
    assert.equal(g.ja, true);
    assert.deepEqual(g.envios.primeiro, v.envios.primeiro);
    // repetir o próprio toque não é "já enviado por outro"
    assert.equal(marcar(a, gv, { quem: 'victor' }).ja, false);
});

test('marcar recusa senha errada, mensagem, quem e pedido estranhos, sem gravar nada', () => {
    const a = ambiente();
    const gv = linha(a, 'Wanessa Sousa', '91989012345');
    const casos = [
        [{ senha: 'errada' }, /Senha/],
        [{ mensagem: 'd30' }, /Mensagem/],
        [{ quem: 'jhony' }, /Gisele ou Victor/],
        [{ enviado: 'sim' }, /incompleto/],
        [{ protocolo: 'GV-9999' }, /não encontrado/],
        [{ protocolo: '' }, /não informado/],
    ];
    for (const [extra, msg] of casos) {
        const r = marcar(a, gv, extra);
        assert.equal(r.ok, false, JSON.stringify(extra));
        assert.match(r.msg, msg);
    }
    assert.equal(a.linhas('Convidados').find((l) => l.protocolo === gv).whatsapp_enviados, '');
});

test('o Log registra a marcação sem o telefone', () => {
    const a = ambiente();
    const gv = linha(a, 'Flávia Regis', '91 99876-5432');
    marcar(a, gv);
    marcar(a, gv, { enviado: false });
    const log = JSON.stringify(a.sheets.Log.dados);
    assert.match(log, /whatsapp:marcar/);
    assert.match(log, /whatsapp:desfazer/);
    assert.doesNotMatch(log, /98765|99876|5432/);
});

test('o lock fica livre depois de marcar: o RSVP continua funcionando', () => {
    const a = ambiente();
    const gv = linha(a, 'Lucas Cruz', '91998039612');
    marcar(a, gv);
    marcar(a, gv, { protocolo: 'GV-9999' });
    assert.equal(a.ctx.LockService._preso(), false);
    assert.equal(a.post({ acao: 'rsvp', nome: 'Ana Primeira', contato: 'ana@t.com', comparece: 'sim' }).ok, true);
});

// ------------------------------------------------------------------ esquema

test('planilha antiga, sem a coluna: garantirEsquema acrescenta no fim e não mexe nos dados', () => {
    const a = ambiente();
    const cab = a.sheets.Convidados.dados[0];
    const velho = cab.slice(0, cab.indexOf('whatsapp_enviados'));
    linha(a, 'Larissa Brito', '91992151234', 'sim', { emails_enviados: 'd30' });
    // simula a planilha de produção: cabeçalho e linhas sem a última coluna
    a.sheets.Convidados.dados = a.sheets.Convidados.dados.map((l) => l.slice(0, velho.length));
    const antes = a.sheets.Convidados.dados.map((l) => l.slice());

    // marcar sem a coluna: o próprio marcar garante o esquema antes de gravar
    a.ctx.CacheService.getScriptCache().remove('esquema_25');
    const r = marcar(a, 'GV-0001');
    assert.equal(r.ok, true);
    const d = a.sheets.Convidados.dados;
    assert.deepEqual([...d[0]], [...velho, 'whatsapp_enviados']);
    assert.deepEqual([...d[1].slice(0, velho.length)], [...antes[1]]);
    assert.equal(JSON.parse(d[1][velho.length]).primeiro.quem, 'victor');

    // a versão do editor roda de novo sem duplicar nada
    const saida = a.x.garantirEsquema();
    assert.match(saida, /Convidados: .*whatsapp_enviados$/m);
    assert.equal(a.sheets.Convidados.dados[0].filter((c) => c === 'whatsapp_enviados').length, 1);
});

test('reenvio do RSVP nas primeiras 24 h mantém as marcações de WhatsApp', () => {
    const a = ambiente();
    const r = a.post({ acao: 'rsvp', nome: 'Marina Figueiredo', contato: '91984561234', comparece: 'sim' });
    marcar(a, r.protocolo);
    a.post({ acao: 'rsvp', nome: 'Marina Figueiredo', contato: '91984561234', comparece: 'sim', recado: 'oi' });
    const l = a.linhas('Convidados').find((x) => x.protocolo === r.protocolo);
    assert.equal(l.recado, 'oi');
    assert.equal(JSON.parse(l.whatsapp_enviados).primeiro.quem, 'victor');
});

test('protocolo repetido na planilha: com o telefone, a marcação cai na pessoa certa', () => {
    const a = ambiente();
    linha(a, 'Ana Souza', '91992274844', 'sim', { protocolo: 'GV-0011' });
    linha(a, 'Duplicado Protocolo', '91 99217-1027', 'sim', { protocolo: 'GV-0011' });
    const lista = listar(a).pessoas;
    assert.equal(lista.length, 2);
    const r = marcar(a, 'GV-0011', { telefone: '5591992171027' });
    assert.equal(r.ok, true);
    const ls = a.linhas('Convidados');
    assert.equal(ls.find((l) => l.nome === 'Ana Souza').whatsapp_enviados, '');
    assert.equal(JSON.parse(ls.find((l) => l.nome === 'Duplicado Protocolo').whatsapp_enviados).primeiro.quem, 'victor');
    // telefone que não é de nenhuma linha com esse protocolo: recusa, não chuta
    assert.equal(marcar(a, 'GV-0011', { telefone: '5591900000000' }).ok, false);
});
