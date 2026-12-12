# Backend — deploy e operação

Um serviço único em **Google Apps Script + Planilha** atende as três frentes do site:

| Frente | Como |
|---|---|
| **Catálogo de presentes** | `GET ?acao=catalogo` — lido no build |
| **Disponibilidade** | `GET ?acao=status` — lido no cliente, com degradação |
| **Confirmação de presença** | `POST { acao: 'rsvp' }` |
| **Reserva de presente** | `POST { acao: 'reservar' }` |
| **Campanha de e-mail** | gatilho diário |

Fonte: **`scripts/Code.gs`**. Sem servidor, sem custo, sem plano para renovar — o site precisa
funcionar até fevereiro de 2027 sem ninguém mexer.

---

## ⚠️ Antes de tudo: limpar e restringir a planilha

A planilha base é uma **cópia da planilha de produção do `wedding-web`** e contém **nome e e-mail
de convidados reais** do casamento anterior, além de nomes de quem pagou. São dados de terceiros.

1. **Apague todas as abas e dados herdados.**
2. **Restrinja o compartilhamento**: só os noivos. Remova o "qualquer pessoa com o link".
3. **Nunca** gere link público de leitura depois.

O front nunca acessa a planilha — só o Apps Script, que expõe apenas o catálogo.

---

## 1. Preparar a planilha

1. Abra a planilha → **Extensões → Apps Script**.
2. Apague o `Code.gs` padrão e cole o conteúdo de **`scripts/Code.gs`**.
3. Salve (`Ctrl+S`) e nomeie o projeto: **"GV Wedding Backend"**.
4. No dropdown de funções escolha **`configurarPlanilha`** → **▶ Executar**.
   Autorize quando pedir. Isso cria as 5 abas com cabeçalho e preenche a `Config`.

### As 5 abas

| Aba | Papel |
|---|---|
| `Presentes` | catálogo. `ativo` controla o que aparece; `cotas` quantas pessoas podem dar |
| `Pagamentos` | um registro por reserva. **Só `confirmado` consome cota** |
| `Convidados` | RSVPs, mesa, e-mails já enviados. As colunas `acompanhantes`, `restricao` e `descadastrado` ficam na planilha, mas não são mais usadas: o site não pede acompanhantes nem restrição, e não há descadastro |
| `Config` | chaves que mudam sem republicar o script |
| `Log` | rastro de tudo. Sem isso, depurar Apps Script é adivinhação |

### Não existe coluna "comprado"

Disponibilidade é **derivada** dos pagamentos `confirmado`. É correção direta de um problema real
da planilha herdada: dois presentes foram tirados do ar tendo apenas pagamento **recusado** —
o convidado escolhia, o pagamento falhava, e o presente sumia para todo mundo.

---

## 2. Preencher a `Config`

| Chave | O que é |
|---|---|
| `evento_quando` | `2027-01-16T20:00:00-03:00`. Data e hora de **todos** os e-mails saem daqui |
| `evento_local` · `evento_endereco` | já preenchidos |
| `site_url` | URL pública do site |
| `email_noivos` | `giseleevictorcasamento@gmail.com`, a conta dona do script: envia os e-mails e recebe a notificação de cada RSVP |
| `rsvp_ate` | `2027-01-15T23:59:59-03:00`. Só informativo (painel dos noivos e e-mails); o servidor **não recusa** RSVP depois dele. Vazio = sem prazo |
| `pix_chave` | `312c7e14-437d-44fe-a588-9f4b26d32792` (VICTOR H S DE SANTANA, BELEM). Referência; o BR Code é gerado no build com `PUBLIC_PIX_CHAVE`, que tem de ser a mesma |
| **`modo_simulacao`** | **`TRUE` = nada é enviado de verdade** |
| `lote_email_max` | teto de e-mails por execução (padrão 80) |

**Datas são texto, com offset.** Formate as células de `evento_quando` e `rsvp_ate` como
*Formatar → Número → Texto simples* antes de colar o valor. Se o Sheets converter para data,
o offset de Belém se perde.

**Mudou a data ou a hora do casamento?** É só a célula `evento_quando` (e o `event.ts` do
site, que é outra fonte, ver task 16). Nenhum e-mail tem data digitada; não precisa de nova
versão da implantação. A `Config` fica em cache por até 2 minutos.

**O prazo do RSVP existe em dois lugares:** `rsvp_ate` aqui e `EVENTO.rsvpAte` no
`event.ts`. O site usa o dele para mostrar o prazo e esconder o formulário; este aqui só
aparece no painel dos noivos e nos e-mails. Desde 18/11/2026 o servidor **não recusa** RSVP
pelo prazo. Mudou um, mude o outro.

---

## 3. Testar antes de publicar

No editor, rode nesta ordem:

| Função | O que confere |
|---|---|
| `testeLeitura()` | catálogo e status saem certos |
| `testeManual()` | grava um RSVP de teste na aba `Convidados` |
| `testeCampanha()` | simula a campanha `d30` **sem enviar** |
| `testeDatas()` | data, hora e prazo por extenso, e os textos do D-7 e D-1, no `Log`. Não envia nem grava |

Veja o resultado em **Execuções** (ícone de relógio) e na aba `Log`.
**Apague as linhas de teste** antes de publicar.

---

## 4. Publicar

1. **Implantar → Nova implantação**.
2. Tipo (⚙️): **App da Web**.
3. **Executar como:** `Eu` · **Quem tem acesso:** **`Qualquer pessoa`** ⚠️
4. **Implantar** e copie a URL `…/exec`.

> ⚠️ Sem "Qualquer pessoa" o front recebe **403**. É o erro nº 1 aqui.

Confira com `SUA_URL/exec?acao=ping`: deve devolver `{"ok":true,"versao":"22.0",…}`.

### Publicar pelo clasp (o caminho normal depois da primeira vez)

O `.clasp.json` na raiz do repositório aponta para o script **"Casamento GV"**, da conta
**giseleevictorcasamento@gmail.com**, vinculado à planilha `gv_wedding_database`. O `rootDir`
é `scripts/`: sobem só `Code.gs` e `appsscript.json`.

O login dessa conta fica salvo com o nome **`noivos`**, por isso todo comando leva `-u noivos`
(o login padrão da máquina é de outra conta e recebe "The caller does not have permission"):

```bash
npx -y @google/clasp@3.4.1 login --user noivos       # uma vez por máquina, com a conta dos noivos
npx -y @google/clasp@3.4.1 -u noivos status           # o que vai subir
npx -y @google/clasp@3.4.1 -u noivos push --force     # sobe o código (não publica)
npx -y @google/clasp@3.4.1 -u noivos version "o que mudou"             # cria a versão N
npx -y @google/clasp@3.4.1 -u noivos redeploy <deploymentId> -V <N> -d "o que mudou"
```

- A conta precisa da **API do Apps Script ativada** em script.google.com/home/usersettings.
- **Nunca `clasp deploy`** depois da primeira implantação: cria outra, com URL nova, e o site
  continua falando com a antiga. Atualizar a existente é `redeploy <deploymentId>`, e o
  `deploymentId` é o trecho `/macros/s/<id>/exec` da `PUBLIC_BACKEND_URL`.
- **Nunca `clasp pull` dentro do repositório**: sobrescreve o `scripts/Code.gs` local com o que
  está no Apps Script. Para comparar, clone numa pasta temporária.
- O `push` troca o arquivo remoto inteiro. No editor ele aparece como `Code` (antes era
  `Código`, de quando o código era colado à mão).

---

## 5. Conectar o front

**Local** — crie `.env` na raiz:

```
PUBLIC_BACKEND_URL=https://script.google.com/macros/s/AKfyc.../exec
```

**Produção** — *Settings → Secrets and variables → Actions*, secret `PUBLIC_BACKEND_URL`.
O workflow já injeta.

> Salve o `.env` como **UTF-8 sem BOM**. O Bloco de Notas e o `Out-File` do PowerShell gravam
> com BOM, e o Astro ignora a variável em silêncio.

Sem a variável: `/confirmar` mostra um aviso no lugar do formulário, e `/presentes` renderiza
tudo como disponível — o site não quebra.

### Latência do Apps Script

Medido contra o endpoint real, do browser:

| | Tempo |
|---|---|
| Em regime (5 chamadas seguidas) | 1046–1576 ms, mediana **1256 ms** |
| **Cold start** (primeira do dia / após ociosidade) | **7560 ms** |

Por isso o timeout do `?acao=status` é de **8 s**, não 3. O fetch não bloqueia a renderização —
a página já está completa quando ele sai —, então esperar mais não custa nada, e com 3 s o
primeiro visitante do dia sempre cairia na degradação.

---

## 6. Ligar a campanha de e-mail

Rode **`instalarGatilhos()`** uma vez. Cria um gatilho diário às 9h que dispara a campanha do dia.

| Chave | Quando | Conteúdo |
|---|---|---|
| `confirmacao` | na hora do RSVP | "Sua confirmação: GV-0001" e link das informações |
| `d30` | de 30 a 16 dias antes (o de 2026 foi agendado para 13/12, 10h, com `agendarDomingo()`) | data, local, traje e lista de presentes |
| `anonovo` | de 15 a 8 dias antes: cai em 1º de janeiro | "Feliz Ano Novo", traje e lista de presentes |
| `d7` | de 7 a 2 dias antes | horário, endereço e rotas |
| `d1` | véspera | "é amanhã", horário em ponto (no assunto também) e link do Uber |
| `pos` | de 3 a 10 dias depois | agradecimento e link do pré-wedding |

Os textos aprovados pelos noivos em 12/12/2026 estão em `corpoTexto_` e `corpoHtml_`. As
mensagens de WhatsApp de `src/data/whatsapp.ts` são a versão de cada um: mudou um e-mail,
muda a mensagem correspondente.

### Regras que o código garante

- **Só para quem marcou `sim`.** Quem avisou que não vai não recebe lembrete.
- **Nunca envia duas vezes.** A chave entra em `Convidados.emails_enviados` **depois** do envio,
  e todo disparo confere a lista antes. Reexecutar o gatilho não reenvia.
- **Sem descadastro.** É um casamento, não uma empresa: quem confirmou recebe todos os avisos, e
  quem não quer receber não confirma. Os e-mails não têm link "não quero mais receber".
- **Cota do Gmail: 100 destinatários/dia** em conta gratuita. Com ~150 convidados **uma leva não
  cabe**: o código verifica `getRemainingDailyQuota()` antes de cada envio, para com folga de 5 e
  **retoma no dia seguinte** de onde parou.
- Contato que é só celular é **pulado** (não dá para mandar e-mail).

### ⚠️ Antes do primeiro envio real

`modo_simulacao` nasce **`TRUE`**: tudo roda, tudo é logado, **nada sai**.

Só vire para `FALSE` **com autorização explícita dos noivos**. E-mail para lista de convidados é
irreversível — não existe "despublicar". Rode `testeCampanha()` em simulação, confira a aba `Log`
e só então mude.

---

## 7. Operação no dia a dia

### Congelar o catálogo — `npm run catalogo`

O catálogo **não** é buscado durante o `astro build`. Ele é congelado em
`src/data/catalogo.json`, que é **versionado**:

```
npm run catalogo     # lê ?acao=catalogo, regrava o JSON e baixa as imagens
git add src/data/catalogo.json src/data/imagens.json src/assets/fotos/presentes
git commit
```

O comando roda duas etapas: `tools/catalogo.mjs` (dados) e `tools/imagens.mjs` (imagens).
Para baixar só as imagens, `npm run imagens`.

### As imagens são baixadas, não linkadas

A coluna `imagem` da planilha é a **origem**, não o destino. As URLs apontam para lojas
(Amazon, Camicado, Tok&Stok…), e isso quebra sozinho: os links expiram, e a task 02 proíbe
domínio externo no caminho crítico. Foi exatamente o que aconteceu na planilha herdada.

`tools/imagens.mjs` baixa cada URL **uma vez** — nomeando o arquivo pelo hash da URL, então
20 presentes apontando para a mesma foto geram **um** arquivo —, grava em
`src/assets/fotos/presentes/` e o `<Image>` otimiza no build. Arquivo que nenhum presente
referencia mais é removido.

**Download que falha não vira `<img>` quebrada:** o presente cai para um placeholder da marca
(o "&" em laranja) e o comando avisa quais falharam e por quê. É aviso, não erro — um link
quebrado na planilha não pode travar o deploy.

Trocar a URL na planilha gera um arquivo novo, porque o nome vem do hash — não há risco de
servir a imagem antiga.

Por quê: o build não pode depender de rede. Se a planilha estiver fora do ar, ou o CI não tiver
saída para a internet, o deploy tem que continuar funcionando com o último catálogo bom.

O script valida item a item (id, nome, valor, faixa conhecida) e **descarta linha torta** com
aviso — uma célula errada na planilha não vira card quebrado. Id duplicado aborta.

**Rode este comando toda vez que mexer na aba `Presentes`.** Sem isso, o site continua mostrando
o catálogo anterior.

### Popular com dados de teste

No editor do Apps Script há **`semearPresentes()`**: insere 20 presentes fake cobrindo as quatro
faixas. É idempotente — rodar duas vezes não duplica. Para remover, **`limparPresentesFake()`**,
que apaga só o que ela inseriu.

Depois de semear, rode `npm run catalogo` para o site enxergar.

### Área dos noivos: `/noivos/presentes` (task 17)

Os noivos criam, editam, tiram do site e apagam presentes pela tela
`https://giseleevictor.com.br/noivos/presentes/`, com a senha dos noivos.
O servidor deriva `id`, `faixa` e `ordem`; os noivos preenchem nome, valor, link da foto e
quantas pessoas podem dar.

**Depois de colar um `Code.gs` novo que tenha a task 17**, rode **`autorizarNoivos()`** uma
vez no editor: ela usa `UrlFetchApp` (conferir o link da foto e disparar deploy), e o Google
só pede essa autorização no editor. Sem isso, salvar presente falha.

**Como o presente chega ao site:** o workflow `Catálogo` (`.github/workflows/catalogo.yml`)
confere a cada 10 min se a planilha mudou em relação ao publicado e, se mudou, dispara o
`Deploy`, que congela o catálogo antes do build. Na prática, **até ~30 min** (o GitHub atrasa
cron). Para ~3 min, grave um token fino do GitHub (só este repositório, só *Actions: Read and
write*) com `definirTokenGithub('…')`, rodando a partir de uma função temporária no editor.

**Senha:** só o hash está no código. Para trocar: crie no editor
`function trocar() { definirSenhaNoivos('nova-senha'); }`, rode, e **apague a função**.
Cinco senhas erradas em 15 min bloqueiam a tela por 15 min (para todo mundo).

**Regras que o servidor garante:**
- o `id` nunca muda, nem se o nome mudar (é o `txid` do Pix e a chave dos pagamentos);
- presente com **qualquer** pagamento, até cancelado, não pode ser apagado; só tirado do site;
- cotas não ficam abaixo de quantos já pagaram;
- duas pessoas editando o mesmo presente: a segunda recebe aviso de conflito;
- todo presente apagado tem a linha inteira gravada na aba `Log` (é o "desfazer" manual).

**Evite apagar linhas direto na planilha:** isso pula a proteção de pagamentos.

> ⚠️ O GitHub **desliga workflow agendado** em repositório sem commit há 60 dias. Se os
> presentes pararem de aparecer sozinhos: *Actions → Catálogo → Enable workflow*.

### Área dos noivos: `/noivos/whatsapp` (dez/2026)

Gisele e Victor mandam as mensagens de WhatsApp para quem confirmou só com celular, **os
dois ao mesmo tempo, cada um do próprio celular**, com a mesma senha das outras telas.

- A tela pergunta uma vez "Quem está enviando?" e guarda no aparelho.
- Uma aba por mensagem (Primeiro aviso, Ano Novo, Semana do casamento, Véspera, Depois da
  festa), com a do período já selecionada. Os textos estão em `src/data/whatsapp.ts` e são a
  versão de cada e-mail: mudou um, muda o outro (o `npm run test:front` confere).
- "Abrir no WhatsApp" abre a conversa com a mensagem pronta e marca o envio na coluna
  `whatsapp_enviados` de `Convidados` (JSON: quem mandou e quando). A lista se atualiza a cada
  30 s: um vê o que o outro já mandou. Se os dois marcam a mesma pessoa, vale o primeiro, e o
  segundo vê o aviso.
- Telefone que não fecha DDD + número aparece como "Número incompleto: confira na planilha".

Ações do Apps Script (com a senha): `listarWhatsapp` e `marcarWhatsapp`. Depois de publicar a
versão 25, rode **`garantirEsquema()`** no editor para criar a coluna `whatsapp_enviados` (só
acrescenta à direita; nada é reordenado). Sem isso ela é criada no primeiro envio marcado.

Para ver a tela sem tocar na planilha real: `node tests/backend/servidor-local.mjs` e
`PUBLIC_BACKEND_URL=http://localhost:8787/ npm run build && npm run preview`.

### Cadastrar presentes de verdade

Adicione linhas em `Presentes`. `id` é um slug estável (`jogo-de-jantar`) — ele vira o `txid` do
Pix e **aparece no extrato**, então **não use UUID**. `cotas = 1` para item único; vazio para
ilimitado (vaquinhas). Depois, `npm run catalogo`.

**Confirmar um pagamento de Pix direto:** o Pix estático não avisa que o dinheiro caiu. Ao ver
no extrato, mude o `status` da linha em `Pagamentos` de `pendente` para `confirmado`. O presente
sai do ar em até 60 s (cache). Pagamento pelo Mercado Pago confirma sozinho (abaixo).

### Mercado Pago (task 22)

Cartão em até 12x, Pix e saldo, pelo **Checkout Pro**, com **confirmação automática**. Tudo
desligado até `pagamento_modo` mudar na `Config`. Spec completa, inclusive a configuração da
conta: `tasks/22/task_text.md`.

**Como a confirmação chega.** Só a função `conciliar_()` muda o status de um pagamento, e só
depois de consultar a API do Mercado Pago. Três caminhos pedem essa consulta: o webhook, a
página `/presentes/obrigado/` (a cada 4 s enquanto o convidado olha) e o gatilho
`varrerPagamentos` (a cada 10 min). Nenhum resultado depende do webhook chegar.

**Ligar, na ordem** (testado de ponta a ponta em 28/09/2026 com o token de teste):

1. Publicar o `Code.gs` (seção 4). `?acao=ping` deve dizer `versao: "22.1"`. Nada muda para
   os convidados: `pagamento_modo` nasce `pix`.
2. No editor, gravar o Access Token **de teste** com uma função temporária, rodar e **apagar a
   função**:
   ```js
   function tmp() { definirTokenMercadoPago('APP_USR-…', 'teste'); }
   ```
3. Rodar **`testeMercadoPago()`**: deve imprimir "ok: N meios de pagamento; ambiente teste".
4. Rodar **`ligarTesteMercadoPago()`**: cria as chaves da `Config`, põe `pagamento_modo = teste`,
   instala **só** a varredura (a `instalarGatilhos()` reinstalaria também a campanha de e-mail)
   e imprime a URL do webhook e o link `/presentes/?teste=…`.
5. Pagar pelo link de teste, numa janela anônima, com o **comprador de teste** e os cartões de
   teste (task 22 §9.2). O Mastercard de teste `5031…` não é reconhecido nessa conta; o Visa
   `4235 6477 2802 5682` é. Titular `APRO` aprova, `OTHE` recusa. Com token de teste, os
   e-mails do Mercado Pago saem com `[TESTE]` no assunto.
6. **Antes do token de produção**, rodar **`limparTesteMercadoPago()`**: apaga de `Pagamentos` as
   linhas do Mercado Pago (todas de teste). Com token de produção gravado, ela recusa.
7. Produção: `tasks/22/VIRADA-PRODUCAO.md`, passo a passo.

**Desligar sem deploy:** `desligarMercadoPago()`, ou `pagamento_modo` = `pix` na `Config`. Na próxima requisição o site volta ao Pix
estático.

| `pagamento_modo` | Botão "Presentear" |
|---|---|
| `pix` (padrão) | abre o Pix estático, como sempre |
| `teste` | checkout só para quem veio pelo link `?teste=…`; o resto, Pix |
| `mercadopago` | checkout para todos; Pix vira "Prefere Pix direto?" |

**Estados em `Pagamentos`:** `pendente` (reserva de 30 min), `confirmado`, `recusado`,
`expirado`, `estornado`, `cancelado`. A coluna `alerta` marca o que pede ação dos noivos:
`divergente` (valor pago diferente: **não confirmado**), `excedente` (dado além do limite),
`duplicado` (pagou duas vezes), `disputa`. Cada alerta também sai por e-mail com `[ATENÇÃO]`, e
aparece em "Presentes recebidos" na área dos noivos.

**Estorno:** pelo painel do Mercado Pago. A varredura percebe e devolve a cota ao site.

**Testes:** `npm run test:backend` roda o `Code.gs` real contra planilha e Mercado Pago
simulados (também no CI, antes do build). `tests/backend/ao-vivo.mjs` roda o mesmo `Code.gs`
contra a **API real**, com o token de teste em `MP_TOKEN_TESTE` (nunca no CI).

**Webhook:** o Mercado Pago entrega, mas reenvia algumas vezes (o Apps Script responde 302).
Cada chegada deixa `mp_webhook · pagamento <id>` no `Log`. Reenvio não tem efeito: a
conciliação é idempotente.

**Mesas:** a coluna `mesa` continua em `Convidados`, mas nenhum e-mail fala de mesa (decisão
dos noivos em 12/12/2026).

---

## 8. Problemas comuns

| Sintoma | Causa |
|---|---|
| **403 / Forbidden** | Publicado como "Apenas eu". Refaça o passo 4 |
| **Erro de CORS** | O `Content-Type` foi trocado para `application/json`. O Apps Script não responde ao preflight `OPTIONS` — tem que ser `text/plain` |
| **Formulário não aparece** | `PUBLIC_BACKEND_URL` ausente, ou `.env` com BOM |
| **Presentes todos disponíveis** | O `GET ?acao=status` falhou. É a degradação proposital — veja a aba `Log` |
| **Mudei a planilha e o site não viu** | Cache: catálogo 5 min, status 60 s |
| **E-mail não chega** | `modo_simulacao=TRUE`, cota estourada, ou spam. Veja o `Log` |
| **Linha não aparece** | Apps Script → **Execuções** → última → detalhes |

**Editou o `Code.gs`?** Salvar não basta:
*Implantar → Gerenciar implantações → ✏️ → Versão: **Nova versão** → Implantar.*
A URL continua a mesma.

---

## 9. Pendências

- [x] ~~Apagar dados herdados~~ — feito, a planilha está limpa com as 5 abas
- [ ] **Restringir o compartilhamento** da planilha
- [x] ~~Preencher `email_noivos` na `Config`~~ feito em 27/09/2026. Não há WhatsApp: o site não mostra contato
- [ ] Rodar `semearPresentes()` e depois `npm run catalogo`
- [x] ~~Substituir a chave Pix de teste pela real~~ `.env` e secret com a chave aleatória real
- [ ] Cadastrar os presentes reais (curadoria dos noivos)
- [ ] Criar o secret `PUBLIC_BACKEND_URL` no GitHub
- [x] ~~Definir `rsvp_ate`~~: 15/01/2027, véspera do casamento (antes 16/11/2026, task 16)
- [ ] Atualizar na planilha em uso `evento_quando` e `rsvp_ate` (o `configurarPlanilha()` não
      sobrescreve uma `Config` já preenchida)
- [ ] Rodar a campanha em simulação e conferir o `Log`
- [ ] Autorização dos noivos antes de `modo_simulacao = FALSE`
