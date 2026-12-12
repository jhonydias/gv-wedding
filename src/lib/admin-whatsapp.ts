/**
 * /noivos/whatsapp: Gisele e Victor mandam as mensagens de WhatsApp, cada um do próprio
 * celular e ao mesmo tempo (dez/2026).
 *
 * - Quem está enviando é perguntado uma vez e fica no localStorage deste aparelho.
 * - Uma aba por mensagem, com a do período selecionada pela data de Belém. Cada aba tem o
 *   próprio contador e as próprias marcações.
 * - Tocar em "Abrir no WhatsApp" marca o envio na hora (otimista) e grava na planilha
 *   (`marcarWhatsapp`). Se a gravação falha, a marcação volta e o erro aparece.
 * - A lista se atualiza sozinha a cada 30 s, para um ver o progresso do outro.
 *
 * Nada que vem da planilha entra por innerHTML: tudo por textContent.
 */
import { EVENTO } from '../data/event';
import {
    MENSAGENS,
    REMETENTES,
    diasAteEvento,
    linkWhatsapp,
    mensagemDoDia,
    montarMensagem,
    telefoneLegivel,
    type ChaveMensagem,
    type Remetente,
} from '../data/whatsapp';
import { diaIso, el, hojeIso, iniciarArea, type RespostaBase } from './noivos';

interface Envio {
    quem: Remetente;
    em: string;
}

interface Pessoa {
    protocolo: string;
    nome: string;
    primeiroNome: string;
    /** Só dígitos, com o 55. */
    telefone: string;
    envios: Partial<Record<ChaveMensagem, Envio>>;
    /** Telefone que não fecha 55 + 10 ou 11 dígitos: sem botão, para corrigir na planilha. */
    invalido?: boolean;
    /** O contato como foi digitado; só vem quando `invalido`. */
    contato?: string;
}

interface RespostaLista extends RespostaBase {
    pessoas?: Pessoa[];
}

interface RespostaMarcar extends RespostaBase {
    protocolo?: string;
    envios?: Pessoa['envios'];
    /** O outro já tinha marcado: a marcação dele ficou. */
    ja?: boolean;
}

const CHAVE_QUEM = 'gv-noivos-quem';
const ATUALIZAR_MS = 30_000;
const FUSO = 'America/Belem';

const fmtHora = new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, hour: '2-digit', minute: '2-digit' });
const fmtDia = new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, day: '2-digit', month: '2-digit' });

const nomeDe = (id: string): string => REMETENTES.find((r) => r.id === id)?.nome ?? id;

function lerQuem(): Remetente | '' {
    try {
        const v = localStorage.getItem(CHAVE_QUEM) ?? '';
        return REMETENTES.some((r) => r.id === v) ? (v as Remetente) : '';
    } catch {
        return '';
    }
}

function gravarQuem(v: Remetente | ''): void {
    try {
        if (v) localStorage.setItem(CHAVE_QUEM, v);
        else localStorage.removeItem(CHAVE_QUEM);
    } catch {
        /* aba anônima: fica só em memória */
    }
}

/** "Enviado por Victor às 10:32"; de outro dia, "Enviado por Victor em 13/12 às 10:32". */
function rotuloEnvio(e: Envio): string {
    const d = new Date(e.em);
    if (Number.isNaN(d.getTime())) return `Enviado por ${nomeDe(e.quem)}`;
    const dia = diaIso(d) === hojeIso() ? '' : ` em ${fmtDia.format(d)}`;
    return `Enviado por ${nomeDe(e.quem)}${dia} às ${fmtHora.format(d)}`;
}

export function adminWhatsapp(): void {
    const raiz = document.querySelector<HTMLElement>('[data-noivos]');
    if (!raiz) return;
    const $ = <T extends HTMLElement>(sel: string): T => raiz.querySelector<T>(sel)!;

    const conteudo = $('[data-conteudo]');
    const escolha = $('[data-quem-escolha]');
    const painel = $('[data-painel]');
    const quemNome = $('[data-quem-nome]');
    const ordem = $('[data-ordem]');
    const abas = $('[data-abas]');
    const texto = $('[data-texto]');
    const contador = $('[data-contador]');
    const soFalta = $<HTMLInputElement>('[data-so-falta]');
    const botaoAtualizar = $<HTMLButtonElement>('[data-atualizar]');
    const mensagem = $('[data-mensagem]');
    const estado = $('[data-estado]');
    const lista = $('[data-lista]');

    let quem: Remetente | '' = lerQuem();
    let atual: ChaveMensagem = mensagemDoDia(hojeIso(), EVENTO.quando);
    let pessoas: Pessoa[] = [];
    let carregou = false;
    let carregando = false;
    let timer = 0;
    /** Pedidos de marcar ainda sem resposta: "GV-0010|primeiro" → estado desejado. */
    const pendentes = new Map<string, boolean>();
    /** Quando cada pessoa foi marcada aqui por último: a lista que saiu antes disso é velha para ela. */
    const marcadoEm = new Map<string, number>();
    /** Marcados nesta aba agora: continuam à vista com "Só quem falta", para dar para desfazer. */
    const recentes = new Set<string>();
    /**
     * Quem é quem na tela: protocolo e telefone. Só o protocolo não basta, porque ele pode se
     * repetir na planilha (linha apagada faz o número ser reusado).
     */
    const idDe = (p: Pessoa): string => `${p.protocolo}|${p.telefone}`;

    const area = iniciarArea({ raiz, conteudo, aoEntrar: () => entrar() });

    function avisar(t: string): void {
        mensagem.textContent = t;
        mensagem.hidden = !t;
    }

    // ------------------------------------------------------------ quem envia

    function mostrarQuem(): void {
        escolha.hidden = Boolean(quem);
        painel.hidden = !quem;
        quemNome.textContent = quem ? nomeDe(quem) : '';
        ordem.textContent = !quem
            ? ''
            : quem === 'victor'
              ? 'Sua lista vai de Z a A, e a da Gisele de A a Z: assim vocês não começam pela mesma pessoa.'
              : 'Sua lista vai de A a Z, e a do Victor de Z a A: assim vocês não começam pela mesma pessoa.';
    }

    raiz.querySelectorAll<HTMLButtonElement>('[data-quem]').forEach((b) => {
        b.addEventListener('click', () => {
            quem = b.dataset.quem as Remetente;
            gravarQuem(quem);
            mostrarQuem();
            void entrar();
        });
    });

    $('[data-quem-trocar]').addEventListener('click', () => {
        quem = '';
        gravarQuem('');
        mostrarQuem();
    });

    // ------------------------------------------------------------ dados

    async function entrar(): Promise<void> {
        mostrarQuem();
        selecionarAba(atual, false);
        if (!quem) return;
        await carregar();
        if (!timer) {
            timer = window.setInterval(() => {
                if (document.visibilityState === 'visible' && !conteudo.hidden && quem) void carregar(true);
            }, ATUALIZAR_MS);
        }
    }

    async function carregar(silencioso = false): Promise<void> {
        if (carregando) return;
        carregando = true;
        const inicio = Date.now();
        if (!silencioso) {
            botaoAtualizar.disabled = true;
            botaoAtualizar.textContent = 'Atualizando…';
        }
        if (!carregou) estado.textContent = 'Carregando a lista…';
        const r = await area.chamar<RespostaLista>({ acao: 'listarWhatsapp' });
        carregando = false;
        botaoAtualizar.disabled = false;
        botaoAtualizar.textContent = 'Atualizar';
        if (!r.ok || !r.pessoas) {
            if (r.motivo === 'senha' || r.motivo === 'bloqueado') return;
            if (silencioso && carregou) {
                estado.textContent = 'Sem conexão agora; a lista pode estar desatualizada.';
                return;
            }
            mostrarFalha(r.msg ?? 'Não conseguimos carregar a lista.');
            return;
        }
        const antigas = new Map(pessoas.map((p) => [idDe(p), p]));
        pessoas = r.pessoas.map((p) => {
            // Marcado aqui depois que esta lista saiu do servidor: vale o que está na tela.
            const local = antigas.get(idDe(p));
            if (local && (marcadoEm.get(idDe(p)) ?? 0) > inicio) return { ...p, envios: local.envios };
            return p;
        });
        for (const [k, enviado] of pendentes) aplicar(k, enviado);
        carregou = true;
        estado.textContent = `Atualizado às ${fmtHora.format(new Date())}. Atualiza sozinho a cada 30 segundos.`;
        desenhar();
    }

    function mostrarFalha(t: string): void {
        estado.textContent = '';
        lista.textContent = '';
        const p = el('p', 'nv-erro', `${t} `);
        p.setAttribute('role', 'alert');
        const tentar = el('button', 'botao botao--fantasma', 'Tentar de novo');
        tentar.type = 'button';
        tentar.addEventListener('click', () => void carregar());
        p.append(tentar);
        lista.append(p);
    }

    const chave = (p: Pessoa, m: ChaveMensagem): string => `${idDe(p)}|${m}`;

    /** Aplica na lista local um estado de envio (otimista ou pendente). */
    function aplicar(k: string, enviado: boolean): void {
        const corte = k.lastIndexOf('|');
        const id = k.slice(0, corte);
        const m = k.slice(corte + 1) as ChaveMensagem;
        const p = pessoas.find((x) => idDe(x) === id);
        if (!p) return;
        if (enviado) {
            if (!p.envios[m]) p.envios = { ...p.envios, [m]: { quem: quem || 'victor', em: new Date().toISOString() } };
        } else if (p.envios[m]) {
            const resto = { ...p.envios };
            delete resto[m];
            p.envios = resto;
        }
    }

    async function marcar(p: Pessoa, m: ChaveMensagem, enviado: boolean): Promise<void> {
        if (!quem) return;
        const k = chave(p, m);
        const antes = p.envios;
        pendentes.set(k, enviado);
        if (enviado) recentes.add(k);
        aplicar(k, enviado);
        desenhar();

        const r = await area.chamar<RespostaMarcar>({
            acao: 'marcarWhatsapp',
            protocolo: p.protocolo,
            telefone: p.telefone,
            mensagem: m,
            quem,
            enviado,
        });
        // Só o pedido mais recente desta marcação decide (tocar e desfazer rápido).
        if (pendentes.get(k) === enviado) pendentes.delete(k);
        const alvo = pessoas.find((x) => idDe(x) === idDe(p));
        if (!r.ok || !r.envios) {
            if (alvo && !pendentes.has(k)) alvo.envios = antes;
            recentes.delete(k);
            desenhar();
            if (r.motivo !== 'senha' && r.motivo !== 'bloqueado') {
                avisar(`Não deu para registrar ${enviado ? 'o envio' : 'o desfazer'} de ${p.nome}: ${r.msg ?? 'tente de novo.'}`);
            }
            return;
        }
        marcadoEm.set(idDe(p), Date.now());
        if (alvo && !pendentes.has(k)) alvo.envios = r.envios;
        if (r.ja && r.envios[m]) {
            avisar(`${nomeDe(r.envios[m].quem)} já tinha mandado para ${p.nome}. ${rotuloEnvio(r.envios[m])}.`);
        }
        desenhar();
    }

    // ------------------------------------------------------------ abas

    function selecionarAba(m: ChaveMensagem, focar: boolean): void {
        if (m !== atual) recentes.clear();
        atual = m;
        abas.querySelectorAll<HTMLButtonElement>('[data-aba]').forEach((b) => {
            const sim = b.dataset.aba === m;
            b.setAttribute('aria-selected', String(sim));
            b.tabIndex = sim ? 0 : -1;
            if (sim && focar) b.focus();
        });
        $('[data-painel-mensagem]').setAttribute('aria-labelledby', `aba-${m}`);
        const msg = MENSAGENS.find((x) => x.chave === m)!;
        texto.textContent = montarMensagem(msg.texto, 'Fulano', diasAteEvento(EVENTO.quando));
        desenhar();
    }

    abas.addEventListener('click', (e) => {
        const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-aba]');
        if (b) selecionarAba(b.dataset.aba as ChaveMensagem, false);
    });
    abas.addEventListener('keydown', (e) => {
        const i = MENSAGENS.findIndex((x) => x.chave === atual);
        let j = -1;
        if (e.key === 'ArrowRight') j = (i + 1) % MENSAGENS.length;
        else if (e.key === 'ArrowLeft') j = (i - 1 + MENSAGENS.length) % MENSAGENS.length;
        else if (e.key === 'Home') j = 0;
        else if (e.key === 'End') j = MENSAGENS.length - 1;
        if (j < 0) return;
        e.preventDefault();
        selecionarAba(MENSAGENS[j]!.chave, true);
    });

    // ------------------------------------------------------------ desenho

    function desenhar(): void {
        for (const m of MENSAGENS) {
            const n = pessoas.filter((p) => p.envios[m.chave]).length;
            const conta = abas.querySelector<HTMLElement>(`[data-conta="${m.chave}"]`);
            if (conta) conta.textContent = carregou ? `${n}/${pessoas.length}` : '';
        }
        if (!carregou) return;

        const feitos = pessoas.filter((p) => p.envios[atual]).length;
        contador.textContent = `${feitos} de ${pessoas.length} enviados`;

        lista.textContent = '';
        if (!pessoas.length) {
            lista.append(el('p', 'nv-vazio', 'Ninguém confirmou só com celular.'));
            return;
        }
        // Gisele percorre de A a Z e Victor de Z a A: começando juntos às 10h, os dois não
        // abrem o WhatsApp para a mesma pessoa antes de a marcação do outro chegar.
        const sentido = quem === 'victor' ? -1 : 1;
        const vis = pessoas
            .filter((p) => !soFalta.checked || !p.envios[atual] || recentes.has(chave(p, atual)))
            .sort((a, b) => sentido * a.nome.localeCompare(b.nome, 'pt-BR', { sensitivity: 'base' }));
        if (!vis.length) {
            lista.append(el('p', 'nv-vazio', 'Todo mundo já recebeu esta mensagem. 🎉'));
            return;
        }
        const ul = el('ul', 'nv-lista');
        for (const p of vis) ul.append(item(p));
        lista.append(ul);
    }

    function item(p: Pessoa): HTMLLIElement {
        const envio = p.envios[atual];
        const li = el('li', `nv-item nv-wa-item${envio ? ' nv-wa-item--feito' : ''}${p.invalido ? ' nv-item--alerta' : ''}`);

        const topo = el('div', 'nv-item__topo');
        topo.append(el('h2', 'nv-item__nome', p.nome));
        if (envio) topo.append(el('span', 'nv-selo nv-selo--vai', 'Enviado'));
        li.append(topo);

        if (p.invalido) {
            li.append(el('p', 'nv-item__meta', p.contato ?? p.telefone));
            li.append(el('p', 'nv-nota nv-nota--alerta', 'Número incompleto: confira na planilha'));
            return li;
        }

        li.append(el('p', 'nv-item__meta', telefoneLegivel(p.telefone)));

        const acoes = el('div', 'nv-wa-acoes');
        if (envio) {
            acoes.append(el('p', 'nv-nota', rotuloEnvio(envio)));
            const desfazer = el('button', 'botao botao--fantasma', 'Desfazer');
            desfazer.type = 'button';
            desfazer.addEventListener('click', () => void marcar(p, atual, false));
            acoes.append(desfazer);
        } else {
            const msg = MENSAGENS.find((x) => x.chave === atual)!;
            const a = el('a', 'botao botao--primario nv-wa-abrir', 'Abrir no WhatsApp');
            const montar = (): string =>
                linkWhatsapp(p.telefone, montarMensagem(msg.texto, p.primeiroNome, diasAteEvento(EVENTO.quando)));
            a.href = montar();
            a.target = '_blank';
            a.rel = 'noopener';
            a.addEventListener('click', () => {
                // Dias contados no toque: a tela pode ter ficado aberta desde ontem.
                a.href = montar();
                // Depois do clique: redesenhar agora tiraria o link da página antes de ele abrir.
                const m = atual;
                window.setTimeout(() => void marcar(p, m, true), 0);
            });
            acoes.append(a);
        }
        li.append(acoes);
        return li;
    }

    // ------------------------------------------------------------ ações

    soFalta.addEventListener('change', () => {
        recentes.clear();
        desenhar();
    });

    botaoAtualizar.addEventListener('click', () => {
        avisar('');
        void carregar();
    });

    document.addEventListener('visibilitychange', () => {
        // Voltou do WhatsApp: atualiza na hora, sem esperar os 30 s.
        if (document.visibilityState === 'visible' && carregou && !conteudo.hidden && quem) void carregar(true);
    });

    mostrarQuem();
}
