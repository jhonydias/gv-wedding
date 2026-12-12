/**
 * Menu do site.
 *
 * `pronto` reflete se a página já existe. O site é construído por etapas (tasks 03–08) e
 * um link para uma rota inexistente é pior do que um item marcado como em construção:
 * o convidado clica, cai num 404 e não volta.
 *
 * Ao concluir cada task, virar a flag correspondente para `true`.
 */
export interface ItemNav {
    rotulo: string;
    href: string;
    pronto: boolean;
    /** Renderiza como botão sólido em vez de link de texto. */
    destaque?: boolean;
}

export const MENU: readonly ItemNav[] = [
    { rotulo: 'Início', href: '/', pronto: true },
    // Dez/2026: as fotos da festa, de um Drive em que os próprios convidados vão subir as
    // fotos. A página ainda não existe; quando existir, virar `pronto` para true. No menu,
    // "Fotos da festa": "Fotos do casamento" (o título do card da home) estoura a nav em 1024 px.
    { rotulo: 'Fotos da festa', href: '/fotos', pronto: false },
    { rotulo: 'Pré-wedding', href: '/pre-wedding', pronto: true }, // task 05, renomeada na 11
    { rotulo: 'Presentes', href: '/presentes', pronto: true }, // task 07
    { rotulo: 'Informações', href: '/informacoes', pronto: true }, // task 08
    { rotulo: 'Confirmar presença', href: '/confirmar', pronto: true, destaque: true }, // task 06
] as const;
