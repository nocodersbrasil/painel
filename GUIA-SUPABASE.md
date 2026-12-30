# Guia do Supabase

Como ligar o painel do material ao Supabase, nas aulas 7.03 a 7.11. Você faz os cliques no seu navegador. O Claude Code, no terminal, prepara os arquivos e explica o que aparecer. Os nomes dos botões podem mudar.

## Antes de tudo
1. Crie a conta em https://supabase.com/dashboard/sign-up, com um e-mail que você consegue abrir. Se pedir cartão, pare: o plano grátis não precisa.
2. Digite as senhas só na página do Supabase ou na tela do painel. Nunca na conversa com o Claude.

**Cuidados**
- Mexa só no projeto `painel`. Confira o nome no alto da página antes de cada mudança.
- O plano grátis aceita 2 projetos ativos. Se não houver vaga, não apague outro projeto sem ter certeza.
- Nunca copie a chave secreta (`sb_secret_`). Guarde a senha do banco com você: o painel não usa.

## Aula 7.03: o banco
1. Em https://supabase.com/dashboard, crie um projeto chamado `painel`: plano Free, "Enable Data API" ligado e "Automatically expose new tables" desligado. Gere a senha do banco e guarde.
2. Abra o arquivo `banco/1-banco.sql` no Bloco de Notas, aperte Ctrl+A e Ctrl+C.
3. No projeto, abra o SQL Editor, cole e aperte Run. Têm que aparecer 8 linhas, todas `trancado`.
4. Na pasta do painel, copie o arquivo `ligacao.modelo.txt` e dê à cópia o nome `ligacao.txt`. Cole nele o endereço do projeto (Project URL), em `ENDERECO`, e a chave pública (Publishable key, em Settings > API Keys), em `CHAVE`. Salve.
5. Em Storage > envios, mande um arquivo pequeno chamado `arquivo-de-teste.txt`.
6. Abra o painel (`abrir.bat`) e, no mesmo endereço, a página `/conferir/`. Clique em "Testar só sem login": tudo tem que ser barrado, e o arquivo tem que continuar lá.

## Aula 7.04: o login
1. Em Authentication > Sign In / Providers, desligue **Allow new users to sign up** e salve.
2. Em Authentication > URL Configuration, coloque em Site URL `http://127.0.0.1:5191` e, em Redirect URLs, `http://127.0.0.1:*/**`. Assim o login só volta para o painel deste computador. O endereço da internet entra na aula 7.11.
3. Em Authentication > Users > Add user > Create new user, digite o mesmo e-mail da sua conta do Supabase e uma senha nova, de 12 caracteres ou mais. Deixe "Auto confirm user?" marcado e clique em Create user.
4. No SQL Editor, cole e rode o arquivo `banco/2-dono.sql`. Tem que aparecer `1` dono.
5. Entre no painel e teste a senha errada, "Manter conectado" e "Esqueci a senha".

**O e-mail de recuperação no plano grátis:** só chega a quem é da equipe do projeto no Supabase (por isso o mesmo e-mail), no máximo 2 por hora, em inglês. O link precisa abrir no mesmo navegador em que foi pedido. Se não chegar, olhe o spam e espere uma hora antes de pedir outro.

## Aula 7.05: os testes de acesso
1. Em Authentication > Users > Add user > Create new user, crie uma conta de teste com `teste-painel@example.com`, uma senha inventada só para isso e "Auto confirm user?" marcado.
2. Entre no painel com a sua conta, com "Manter conectado" marcado, e abra `/conferir/`.
3. Digite ali o e-mail e a senha da conta de teste e clique em **Testar tudo**. Leva cerca de um minuto e meio.
4. Tem que terminar com `0 errados`. A própria página cria e apaga os itens de teste. Se algo der errado, pare e leve o que apareceu para o Claude antes de seguir.
5. Para apagar a conta de teste: Authentication > Users, clique em `teste-painel@example.com`, leia o e-mail de novo e use Delete user. O banco recusa apagar a sua conta.

## Aula 7.07: ligar o computador
Dê dois cliques no `ligar-pc.bat`. Na janela "Painel: o PC de casa", digite o e-mail e a senha do painel e clique em Entrar. É só uma vez.

## Aula 7.08: da ideia ao reel
1. Rode o `banco/1-banco.sql` inteiro outra vez, como na aula 7.03. Ele só acrescenta o que falta e não mexe no que já está guardado.
2. Feche e abra de novo o `ligar-pc.bat`.
3. Anote uma ideia no painel. Depois abra o Claude Code na pasta da mini fábrica e escreva "faz o próximo reel da lista".

## Aula 7.11: o endereço da internet
Faça isto depois de publicar o painel, com o `GUIA-CLOUDFLARE.md`.
1. Em Authentication > URL Configuration, troque o Site URL pelo endereço do painel na internet, sem barra no fim.
2. Em Redirect URLs, acrescente o mesmo endereço, com `/` no fim. Mantenha `http://127.0.0.1:*/**`, que serve para o painel deste computador.
3. Recarregue a página e confira se os dois ficaram.
