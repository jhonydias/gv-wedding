/**
 * Confere o site já construído (`npm run build` antes). Roda com `npm run test:build`.
 *
 * A área dos noivos existe, mas não pode aparecer para buscador: fora do sitemap e com
 * `noindex`. E não vai no robots.txt (um Disallow publicaria o endereço).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const dist = (p) => new URL(`../../dist/${p}`, import.meta.url);
const ler = (p) => fs.readFileSync(dist(p), 'utf8');
const sitemap = () =>
    fs.readdirSync(dist(''))
        .filter((f) => /^sitemap-\d+\.xml$/.test(f))
        .map((f) => ler(f))
        .join('\n');

test('o build existe', () => {
    assert.ok(fs.existsSync(dist('index.html')), 'rode npm run build antes');
});

test('/noivos/whatsapp existe, com noindex, a aba e o script da tela', () => {
    const html = ler('noivos/whatsapp/index.html');
    assert.match(html, /<meta name="robots" content="noindex/);
    assert.match(html, /Quem está enviando\?/);
    for (const r of ['Primeiro aviso', 'Ano Novo', 'Semana do casamento', 'Véspera', 'Depois da festa']) {
        assert.ok(html.includes(r), r);
    }
    assert.match(html, /href="\/noivos\/whatsapp\/"[^>]*aria-current="page"/);
});

test('a aba WhatsApp aparece nas outras telas dos noivos', () => {
    for (const t of ['convidados', 'recebidos', 'presentes']) {
        assert.match(ler(`noivos/${t}/index.html`), /href="\/noivos\/whatsapp\/"/, t);
    }
});

test('a área dos noivos não entra no sitemap nem no robots.txt', () => {
    const s = sitemap();
    assert.match(s, /<loc>https:\/\/giseleevictor\.com\.br\/<\/loc>/);
    assert.doesNotMatch(s, /noivos/);
    assert.doesNotMatch(ler('robots.txt'), /noivos/);
});

test('a página antiga sobre o casal virou redirect para a home, fora do sitemap', () => {
    const html = ler('historia/index.html');
    assert.match(html, /http-equiv="refresh" content="0;url=\/"/);
    assert.doesNotMatch(sitemap(), /historia/);
});

test('home: "Fotos do casamento" no lugar da história, em breve e sem link', () => {
    const html = ler('index.html');
    assert.doesNotMatch(html, /hist[óo]ria/i);
    assert.match(html, /Fotos do casamento/);
    assert.doesNotMatch(html, /href="\/fotos"/);
    const card = html.slice(html.search(/>Fotos do casamento<\/span><\/h3>/));
    assert.match(card.slice(0, 300), /Em breve/);
    assert.ok(!fs.existsSync(dist('fotos/index.html')));
});
