/**
 * Mensagens de WhatsApp da tela /noivos/whatsapp (src/data/whatsapp.ts). Roda com
 * `npm run test:front` (Node lê o .ts direto, sem build).
 *
 * O que mais quebra em link de WhatsApp é emoji: aqui se confere que o texto volta intacto
 * do link, que só os nove emojis aprovados aparecem e que nenhum depende de U+FE0F/U+200D.
 * Também se confere que data, hora e local escritos nas mensagens batem com event.ts, e que
 * cada mensagem continua sendo a versão do e-mail da mesma data (Code.gs).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import {
    EMOJIS,
    MENSAGENS,
    diasAteEvento,
    linkWhatsapp,
    mensagemDoDia,
    montarMensagem,
    telefoneLegivel,
} from '../../src/data/whatsapp.ts';
import { EVENTO, FUSO } from '../../src/data/event.ts';
import { criarAmbiente } from '../backend/gas.mjs';

const NOMES = ['Beatriz', 'Joaquim e Letícia', 'Sônia', 'Iann'];
const TELEFONES = ['5591992274844', '559132221234'];
/** Dia de envio de cada mensagem, às 9h de Belém (o primeiro, às 10h de 13/12). */
const ENVIO = {
    primeiro: '2026-12-13T10:00:00-03:00',
    anonovo: '2027-01-01T09:00:00-03:00',
    semana: '2027-01-09T09:00:00-03:00',
    vespera: '2027-01-15T09:00:00-03:00',
    pos: '2027-01-19T09:00:00-03:00',
};
/** O e-mail de que cada mensagem é a versão. */
const EMAIL = { primeiro: 'd30', anonovo: 'anonovo', semana: 'd7', vespera: 'd1', pos: 'pos' };

const dias = (chave) => diasAteEvento(EVENTO.quando, new Date(ENVIO[chave]));
const parametro = (link, nome) => link.match(new RegExp(`[?&]${nome}=([^&]*)`))?.[1];

test('são cinco mensagens, nas abas e na ordem combinadas', () => {
    assert.deepEqual(MENSAGENS.map((m) => m.chave), ['primeiro', 'anonovo', 'semana', 'vespera', 'pos']);
    assert.deepEqual(MENSAGENS.map((m) => m.rotulo), [
        'Primeiro aviso',
        'Ano Novo',
        'Semana do casamento',
        'Véspera',
        'Depois da festa',
    ]);
});

test('o texto aprovado não mudou sem querer (mudou o e-mail? atualize os dois e este hash)', () => {
    const hashes = Object.fromEntries(
        MENSAGENS.map((m) => [m.chave, crypto.createHash('sha256').update(m.texto, 'utf8').digest('hex').slice(0, 16)]),
    );
    assert.deepEqual(hashes, {
        primeiro: '9fe20e1eb81be6b1',
        anonovo: '06341bc6e1aa627c',
        semana: 'f5f767b173ed5410',
        vespera: '96ae25342c5fae16',
        pos: 'e5d6d804c748e2cc',
    });
});

test('dias na hora do envio: 34 em 13/12, 15 em 1º/01, 7 em 09/01', () => {
    assert.equal(dias('primeiro'), 34);
    assert.equal(dias('anonovo'), 15);
    assert.equal(dias('semana'), 7);
    const p = MENSAGENS.find((m) => m.chave === 'primeiro');
    assert.match(montarMensagem(p.texto, 'Beatriz', 34), /^Olá, Beatriz! 💛\n\nFaltam 34 dias para o dia/);
    assert.match(montarMensagem(p.texto, 'Beatriz', 1), /Falta 1 dia para o dia/);
    const a = MENSAGENS.find((m) => m.chave === 'anonovo');
    assert.match(montarMensagem(a.texto, 'Beatriz', 15), /: faltam 15 dias para a gente/);
});

for (const m of MENSAGENS) {
    for (const nome of NOMES) {
        test(`${m.chave} · ${nome}: link devolve a mensagem exata, só com os emojis aprovados`, () => {
            const msg = montarMensagem(m.texto, nome, dias(m.chave));
            assert.doesNotMatch(msg, /\{nome\}|\{dias\}/);
            assert.ok(msg.includes(nome));

            for (const tel of TELEFONES) {
                const link = linkWhatsapp(tel, msg);
                // (1) o parâmetro text, decodificado, é exatamente a mensagem
                assert.equal(decodeURIComponent(parametro(link, 'text')), msg);
                // (4) api.whatsapp.com/send, telefone 55 + 10 ou 11 dígitos
                assert.ok(link.startsWith('https://api.whatsapp.com/send?phone='), link.slice(0, 60));
                assert.doesNotMatch(link, /wa\.me/);
                assert.match(parametro(link, 'phone'), /^55\d{10,11}$/);
            }

            // (2) nada de caractere de substituição, seletor de variação, ZWJ ou travessão
            for (const proibido of ['\uFFFD', '\uFE0F', '\u200D', '\u2014', '\u2013', '\r']) {
                assert.ok(!msg.includes(proibido), `${m.chave} tem U+${proibido.codePointAt(0).toString(16)}`);
            }
            // (3) acima de U+2000, só os nove emojis (e · ou º, se um dia aparecerem)
            for (const c of msg) {
                if (c.codePointAt(0) <= 0x2000) continue;
                assert.ok(EMOJIS.includes(c) || c === '·' || c === 'º', `${m.chave}: ${c} U+${c.codePointAt(0).toString(16)}`);
            }
        });
    }
}

test('os nove emojis: um code point cada, sem seletor de variação', () => {
    assert.equal(EMOJIS.length, 9);
    assert.deepEqual(
        EMOJIS.map((e) => [...e].length),
        Array(9).fill(1),
    );
    assert.deepEqual(
        EMOJIS.map((e) => e.codePointAt(0).toString(16)),
        ['1f49b', '1f4c5', '1f4cd', '1f457', '1f942', '1f381', '1f697', '23f0', '1f490'],
    );
});

test('arquivo em UTF-8 sem BOM, com os emojis escritos literais', () => {
    const bytes = fs.readFileSync(new URL('../../src/data/whatsapp.ts', import.meta.url));
    assert.notDeepEqual([...bytes.subarray(0, 3)], [0xef, 0xbb, 0xbf]);
    const texto = bytes.toString('utf8');
    assert.doesNotMatch(texto, /\\u\{?1f/i);
    for (const e of EMOJIS) assert.ok(texto.includes(e), e);
});

test('data, hora e local escritos nas mensagens batem com src/data/event.ts', () => {
    const quando = new Date(EVENTO.quando);
    const fmt = (o) => new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, ...o }).format(quando);
    const semana = fmt({ weekday: 'long' }).replace(/-feira$/, '');
    const data = `${semana[0].toUpperCase()}${semana.slice(1)}, ${fmt({ day: 'numeric', month: 'long' })}`;
    const hora = `${fmt({ hour: 'numeric', hour12: false }).replace(/\D/g, '')}h`;
    const ano = fmt({ year: 'numeric' });
    const local = EVENTO.local;
    const onde = `${local.nome}, ${local.logradouro}, ${local.bairro}`;
    const maps = `https://www.google.com/maps/dir/?api=1&destination=${local.lat},${local.lng}`;
    const waze = `https://waze.com/ul?ll=${local.lat},${local.lng}&navigate=yes`;
    const texto = (c) => MENSAGENS.find((m) => m.chave === c).texto;

    assert.equal(`${data}, às ${hora}`, 'Sábado, 16 de janeiro, às 20h', 'event.ts mudou: revise as mensagens');
    assert.ok(texto('primeiro').includes(`📅 *${data}, às ${hora}*`));
    assert.ok(texto('primeiro').includes(`📍 ${onde}\n`));
    assert.ok(texto('anonovo').includes(`Que ${ano} chegue`));
    assert.ok(texto('semana').includes(`📅 *${data}, às ${hora}*`));
    assert.ok(texto('semana').includes(`📍 *${local.nome}*, ${local.logradouro}, ${local.bairro}\n`));
    assert.ok(texto('semana').includes(`Google Maps: ${maps}\n`));
    assert.ok(texto('semana').includes(`Waze: ${waze}\n`));
    assert.equal(EVENTO.coberto, true);
    assert.ok(texto('semana').includes('local coberto'));
    assert.ok(texto('vespera').includes(`*Começamos às ${hora} em ponto, sem atrasos.*`));
    assert.ok(texto('vespera').includes(`📍 ${onde}\n`));
    assert.ok(texto('vespera').includes(`Ver no mapa: ${maps}\n`));

    // Nenhuma outra data, hora ou ano solto no texto.
    for (const m of MENSAGENS) {
        const resto = m.texto
            .replaceAll(`${data}, às ${hora}`, '')
            .replaceAll(`${hora} em ponto`, '')
            .replaceAll(`Que ${ano}`, '')
            .replace(/https:\/\/\S+/g, '')
            .replace(/20 minutos|Closet das 2/g, '')
            .replace(/124/g, '');
        assert.doesNotMatch(resto, /\d/, `${m.chave} tem número fora do event.ts: ${resto.match(/.{0,20}\d.{0,20}/)?.[0]}`);
    }
});

test('links do site nas mensagens apontam para o domínio do astro.config', () => {
    const config = fs.readFileSync(new URL('../../astro.config.mjs', import.meta.url), 'utf8');
    const site = config.match(/site: '([^']+)'/)[1];
    for (const m of MENSAGENS) {
        for (const url of m.texto.match(/https:\/\/\S+/g)) {
            if (url.includes('google.com') || url.includes('waze.com')) continue;
            assert.ok(url.startsWith(site + '/'), url);
        }
    }
});

test('cada mensagem é a versão do e-mail da mesma data no Code.gs', () => {
    const a = criarAmbiente();
    const plano = (s) =>
        s
            .replaceAll('*', '')
            .replace(new RegExp(`[${EMOJIS.join('')}]`, 'gu'), '')
            .replace(/\s+/g, ' ')
            .trim();
    for (const m of MENSAGENS) {
        a.avancar(Date.parse(ENVIO[m.chave]) - a.ctx.Date.now());
        const cfg = a.x.config_();
        const email = a.x.corpoTexto_(EMAIL[m.chave], { nome: 'Beatriz Ruffeil' }, cfg);
        const zap = plano(montarMensagem(m.texto, 'Beatriz', dias(m.chave)));
        for (const paragrafo of email.split('\n\n')) {
            // Linhas de data/endereço completo: no WhatsApp vão com emoji e endereço curto
            // (conferido contra o event.ts no teste acima). O Uber do D-1 fica só no e-mail.
            if (paragrafo.includes(cfg.evento_endereco) || paragrafo.startsWith('Chamar um Uber')) continue;
            const antesDoLink = plano(paragrafo.split('http')[0]);
            assert.ok(zap.includes(antesDoLink), `${m.chave}: falta "${antesDoLink}"`);
        }
        // Todo link da mensagem está no e-mail.
        for (const url of m.texto.match(/https:\/\/\S+/g) ?? []) {
            assert.ok(email.includes(url), `${m.chave}: link fora do e-mail ${url}`);
        }
    }
});

test('aba do período pela data de Belém', () => {
    const q = EVENTO.quando;
    const casos = {
        '2026-12-12': 'primeiro',
        '2026-12-13': 'primeiro',
        '2026-12-31': 'primeiro',
        '2027-01-01': 'anonovo',
        '2027-01-08': 'anonovo',
        '2027-01-09': 'semana',
        '2027-01-14': 'semana',
        '2027-01-15': 'vespera',
        '2027-01-18': 'vespera',
        '2027-01-19': 'pos',
        '2027-02-10': 'pos',
    };
    for (const [dia, chave] of Object.entries(casos)) assert.equal(mensagemDoDia(dia, q), chave, dia);
});

test('nome com $ ou chaves entra como foi digitado', () => {
    const p = MENSAGENS.find((m) => m.chave === 'primeiro');
    assert.match(montarMensagem(p.texto, "$& {dias} $'", 34), /^Olá, \$& \{dias\} \$'! 💛/);
});

test('telefone legível', () => {
    assert.equal(telefoneLegivel('5591992274844'), '(91) 99227-4844');
    assert.equal(telefoneLegivel('559132221234'), '(91) 3222-1234');
    assert.equal(telefoneLegivel('9199906'), '9199906');
});
