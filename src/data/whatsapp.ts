/**
 * Mensagens de WhatsApp que Gisele e Victor mandam pela tela /noivos/whatsapp (dez/2026).
 *
 * TEXTO FINAL, APROVADO PELOS NOIVOS EM 12/12/2026, CARACTERE POR CARACTERE. Cada mensagem é
 * a versão para WhatsApp do e-mail da mesma data (`corpoTexto_` em scripts/Code.gs): mesmas
 * frases, emoji no começo das linhas de informação, negrito do WhatsApp (`*assim*`) e links
 * por extenso no lugar dos botões. Mudou um e-mail, muda a mensagem correspondente.
 *
 * `{nome}` é o primeiro nome (vem pronto do servidor, `primeiroNome_`) e `{dias}` é contado
 * na hora do envio, como o `faltam_` do Code.gs. Data, hora e local escritos aqui têm de
 * bater com src/data/event.ts: tests/front/whatsapp.test.mjs confere e quebra se a data mudar.
 *
 * Emojis: só os nove de EMOJIS, todos de um code point e com apresentação de emoji por padrão
 * (sem U+FE0F nem U+200D). Escritos literais, para o diff mostrar o que vai sair. Arquivo em
 * UTF-8 sem BOM. Não trocar por ❤ nem por emoji composto.
 *
 * Sem import de propósito: roda no navegador e no `node --test`.
 */

export type ChaveMensagem = 'primeiro' | 'anonovo' | 'semana' | 'vespera' | 'pos';

export interface Mensagem {
    chave: ChaveMensagem;
    /** Nome da aba na tela. */
    rotulo: string;
    texto: string;
}

export const MENSAGENS: readonly Mensagem[] = [
    {
        chave: 'primeiro',
        rotulo: 'Primeiro aviso',
        // Versão do e-mail `d30`. Aba padrão até 31/12.
        texto: `Olá, {nome}! 💛

Faltam {dias} dias para o dia em que a gente vai dizer "sim", e cada vez que pensamos nele, pensamos também em quem vai estar lá. Que alegria saber que você vai!

📅 *Sábado, 16 de janeiro, às 20h*
📍 Espaço FRA, R. Cônego Jerônimo Pimentel, 124, Umarizal

👗 O traje é *passeio completo*. Se estiver procurando vestido, a Closet das 2 preparou um desconto para as nossas convidadas. Os detalhes estão no site: https://giseleevictor.com.br/informacoes

Sua presença já é o melhor presente. Se quiser deixar uma lembrança, preparamos uma lista com carinho: https://giseleevictor.com.br/presentes

Com carinho,
Gisele & Victor`,
    },
    {
        chave: 'anonovo',
        rotulo: 'Ano Novo',
        // Versão do e-mail `anonovo`. Aba padrão de 1º/01 até a semana do casamento.
        texto: `Olá, {nome}! *Feliz Ano Novo!* 🥂

Que 2027 chegue cheio de saúde, amor e alegria para você e para quem você ama. O nosso ano já começa com o dia mais especial das nossas vidas: faltam {dias} dias para a gente se encontrar e celebrar.

👗 Para quem ainda está se organizando: o traje é *passeio completo* e o local é coberto. Tudo sobre o dia: https://giseleevictor.com.br/informacoes

🎁 Se quiser nos presentear, escolhemos itens que vão fazer parte da nossa vida juntos. Também dá para contribuir com um PIX, de forma simples: https://giseleevictor.com.br/presentes

Com carinho,
Gisele & Victor`,
    },
    {
        chave: 'semana',
        rotulo: 'Semana do casamento',
        // Versão do e-mail `d7`. Aba padrão de 7 dias antes até a antevéspera.
        texto: `Olá, {nome}!

Faltam {dias} dias, e queremos que você chegue tranquilo e aproveite cada minuto.

📅 *Sábado, 16 de janeiro, às 20h*
📍 *Espaço FRA*, R. Cônego Jerônimo Pimentel, 124, Umarizal
👗 Passeio completo, local coberto

Chegue uns 20 minutos antes para pegar o início com calma.

🚗 Google Maps: https://www.google.com/maps/dir/?api=1&destination=-1.443622,-48.488787
🚗 Waze: https://waze.com/ul?ll=-1.443622,-48.488787&navigate=yes

Ainda dá tempo de ver a lista de presentes, se quiser: https://giseleevictor.com.br/presentes

Com carinho,
Gisele & Victor`,
    },
    {
        chave: 'vespera',
        rotulo: 'Véspera',
        // Versão do e-mail `d1`. Aba padrão da véspera até 2 dias depois.
        texto: `*É amanhã, {nome}!* 💐

Estamos a poucas horas de um dos dias mais importantes das nossas vidas, e muito felizes por viver isso com você.

⏰ *Começamos às 20h em ponto, sem atrasos.*
Chegue uns 20 minutos antes para se acomodar com calma e não perder nenhum momento.

📍 Espaço FRA, R. Cônego Jerônimo Pimentel, 124, Umarizal
🚗 Ver no mapa: https://www.google.com/maps/dir/?api=1&destination=-1.443622,-48.488787

Se ainda não deu tempo de ver a lista de presentes ou o PIX, eles continuam no site: https://giseleevictor.com.br/presentes

Até amanhã!
Gisele & Victor`,
    },
    {
        chave: 'pos',
        rotulo: 'Depois da festa',
        // Versão do e-mail `pos`. Aba padrão a partir de 3 dias depois.
        texto: `Olá, {nome}! 💛

Ainda estamos vivendo cada momento do nosso casamento, e você faz parte dessas lembranças. Obrigado por ter celebrado com a gente.

As fotos oficiais estão a caminho. Enquanto isso, que tal rever o nosso pré-wedding? https://giseleevictor.com.br/pre-wedding

Com todo o nosso carinho,
Gisele & Victor`,
    },
];

/** Os únicos emojis permitidos nas mensagens. */
export const EMOJIS = ['💛', '📅', '📍', '👗', '🥂', '🎁', '🚗', '⏰', '💐'] as const;

/** Quem manda. A mesma lista do `WHATSAPP.QUEM` do Code.gs. */
export const REMETENTES = [
    { id: 'gisele', nome: 'Gisele' },
    { id: 'victor', nome: 'Victor' },
] as const;
export type Remetente = (typeof REMETENTES)[number]['id'];

/** Dias até o evento, arredondados, como o `diasAteEvento_` do Code.gs. */
export function diasAteEvento(quando: string, agora: Date = new Date()): number {
    return Math.round((Date.parse(quando) - agora.getTime()) / 86_400_000);
}

/**
 * A mensagem pronta para um convidado. Com 1 dia, "Faltam 1 dias" vira "Falta 1 dia", como
 * no `faltam_`. O nome entra por último e por função, para um "$" ou "{dias}" no nome
 * sair como foi digitado.
 */
export function montarMensagem(texto: string, nome: string, dias: number): string {
    return texto
        .replace(/([Ff])altam \{dias\} dias/g, (_, f: string) => (dias === 1 ? `${f}alta 1 dia` : `${f}altam ${dias} dias`))
        .replaceAll('{dias}', () => String(dias))
        .replaceAll('{nome}', () => nome);
}

/**
 * Link que abre a conversa com a mensagem escrita. `api.whatsapp.com/send`, NUNCA `wa.me`:
 * o redirecionamento do wa.me já trocou emoji por U+FFFD em alguns aparelhos. A mensagem vai
 * só por `encodeURIComponent`, já com nome e dias trocados (nada de encodeURI ou escape).
 */
export function linkWhatsapp(telefone: string, mensagem: string): string {
    return `https://api.whatsapp.com/send?phone=${telefone.replace(/\D/g, '')}&text=${encodeURIComponent(mensagem)}`;
}

/** "2027-01-16" mais `n` dias. */
function somarDias(dia: string, n: number): string {
    const d = new Date(`${dia}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
}

/**
 * A aba que abre selecionada, pelo dia de hoje em Belém ("2027-01-09"). Com o casamento em
 * 16/01: Primeiro aviso até 31/12, Ano Novo de 1º/01 a 08/01, Semana de 09/01 a 14/01,
 * Véspera de 15/01 a 18/01 e Depois da festa de 19/01 em diante. Tudo sai de `quando`, que
 * carrega o offset de Belém: os dez primeiros caracteres já são o dia do casamento lá.
 */
export function mensagemDoDia(hoje: string, quando: string): ChaveMensagem {
    const dia = quando.slice(0, 10);
    if (hoje >= somarDias(dia, 3)) return 'pos';
    if (hoje >= somarDias(dia, -1)) return 'vespera';
    if (hoje >= somarDias(dia, -7)) return 'semana';
    if (hoje >= `${dia.slice(0, 4)}-01-01`) return 'anonovo';
    return 'primeiro';
}

/** "5591992274844" vira "(91) 99227-4844"; com 12 dígitos, "(91) 3222-1234". */
export function telefoneLegivel(telefone: string): string {
    const d = telefone.replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '');
    if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
    if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
    return telefone;
}
