# Guia da Cloudflare

Como pôr o painel na internet na aula 7.11, de graça e sem instalar nada. Você faz os cliques no seu navegador. O Claude Code, no terminal, ajuda a preparar a pasta e a entender o que aparecer.

O caminho é o Workers, com o envio de arquivos pela página (conferido em 28/12/2026). A tela pode mudar. Se mudar, confira em https://developers.cloudflare.com/workers/static-assets/.

## Antes de tudo
1. Crie a conta em https://dash.cloudflare.com/sign-up e confirme o e-mail. Se pedir cartão, pare: o plano grátis não precisa.
2. Digite o e-mail e a senha só na página da Cloudflare. Nunca na conversa com o Claude.

**Cuidados**
- Mexa só no projeto `painel`. Não aceite plano pago.
- Só sobe a pasta `publicar/painel`, montada pelo `publicar.bat`. Nunca a pasta do projeto inteiro.

## Publicar a primeira vez
1. Dê dois cliques no `publicar.bat`. Ele monta a pasta, mostra cada arquivo e para se achar chave secreta, e-mail ou arquivo estranho.
2. **Antes de publicar, olhe o nome do endereço grátis** em Workers & Pages (`....workers.dev`). A Cloudflare costuma criar esse nome a partir do seu e-mail ou do nome da conta. Se tiver o seu nome ou o de uma empresa, troque ali por um nome neutro. Trocar depois muda o endereço do painel.
3. Em Workers & Pages > Create application > **Upload your static files**, solte a pasta `publicar/painel`. Têm que aparecer os mesmos arquivos da lista do `publicar.bat`.
4. Troque o nome sugerido por `painel` e clique em Deploy.
5. Em Domains, confira que **Preview** está desligado. Assim as versões antigas não ficam em endereços próprios.
6. No Supabase, avise o endereço novo: está em `GUIA-SUPABASE.md`, na parte da aula 7.11.
7. Abra o endereço novo e entre com o e-mail e a senha do painel.

## O que conferir no endereço real
- `/exemplo/dados.js`, `/conferir/` e `/ligacao.txt` respondem "não encontrado".
- Sem entrar, nada do banco nem dos arquivos abre.
- Entrar, enviar um som, ver o computador transcrever, assistir e baixar um reel, anotar uma ideia, recuperar a senha e sair.

## Publicar uma mudança
1. Abra o `publicar.bat` de novo.
2. No projeto `painel`, clique em **New deployment**, solte a pasta e clique em Deploy.
3. Espere uns 3 minutos e recarregue a página. Logo depois da troca, o site pode misturar arquivos novos e antigos.

## Voltar para a versão anterior
Em `painel` > **Deployments**, clique nos três pontos da versão que funcionava e em **Rollback**. Para trazer a nova de volta, clique nos três pontos dela e em **Promote version**. Também leva uns 3 minutos. Isso muda só o site: reels, transcrições e ideias ficam como estão.

## Proteções que vão junto
Ficam em `ferramentas/protecoes.py` e sobem no arquivo `_headers`.
- **Só https:** quem digita `http://` é levado para o endereço seguro.
- **Não abre dentro de outro site**, para ninguém disfarçar o painel.
- **Pede para não aparecer no Google.** Isso não esconde o endereço: quem protege os dados é o login.
- **Só carrega código do próprio site** e só conversa com o seu Supabase.
