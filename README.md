# Painel Ampliv

Painel de relatórios de campanhas dos clientes da Ampliv, com calendário para
puxar qualquer período ao vivo pela Marketing API da Meta.

Clientes nesta versão: Naty Doces, Pedrinho Pizzaria e Mundo dos Heróis.

## Como colocar no ar (Vercel, plano gratuito)

1. Crie uma conta em https://vercel.com (pode entrar com o GitHub).
2. Clique em **Add New → Project** e importe o repositório `painel-ampliv`.
3. Antes de clicar em Deploy, abra **Environment Variables** e adicione:
   - Nome: `META_ACCESS_TOKEN`
   - Valor: o token do usuário do sistema "Ampliv Dados", gerado no
     Business Manager (Configurações → Usuários → Usuários do sistema).
4. Clique em **Deploy**. A Vercel entrega um endereço tipo
   `painel-ampliv.vercel.app`, que passa a ser o link fixo do painel.

O token fica só no servidor da Vercel, como variável de ambiente. Ele nunca
vai para o navegador nem fica neste repositório.

## Como funciona

- `index.html` — a tela do painel (seletor de cliente, calendário com
  presets de 7/14/30 dias e datas livres, gerar relatório, imprimir/PDF).
- `api/insights.js` — função de servidor. Recebe cliente e período, valida
  contra a lista permitida de clientes, lê o token de `META_ACCESS_TOKEN`
  e busca os insights na Graph API v21.0, somente leitura.
- `lib/transform.js` — organiza os números no modelo de relatório da Ampliv
  (retorno de investimento e bloco de vendas quando há vendas; funil sem
  percentuais quando não há).
- `painel-v1-estatico.html` — a versão anterior, estática, guardada como
  reserva. Ela continua abrindo pelo GitHub Pages.

## Avisos

- **Novos seguidores** não são entregues pela Marketing API. O painel tem um
  campo opcional para informar o número do período; ele só entra no
  relatório quando é 150 ou mais.
- O token da Meta expira em cerca de 60 dias (o atual, por volta de
  21/02/2027). Quando expirar, gere um novo no Business Manager e atualize
  a variável `META_ACCESS_TOKEN` na Vercel, depois faça um novo deploy.
- Se um cliente aparecer sem permissão de leitura, atribua a conta de
  anúncio dele ao usuário do sistema "Ampliv Dados" no Business Manager,
  com acesso "Ver desempenho".
