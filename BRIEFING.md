# Painel online: o briefing

Um site só seu, que abre no navegador de qualquer computador. **O painel comanda e o PC de casa executa.**

## Para quem é
Para o dono, e só para ele. Quem fez os projetos 1 (Transcritor) e 2 (Mini fábrica de reels) e quer usar os dois longe de casa.

## O que ele faz
| Tela | Para que serve |
|---|---|
| **Entrar** | Um único dono, com e-mail e senha. Ninguém mais consegue se cadastrar |
| **Início** | Mostra se o PC está ligado, os pedidos em andamento e os últimos resultados |
| **Transcrições** | Enviar áudio ou vídeo, escolher Rápida ou Melhor, acompanhar, ler, copiar e baixar |
| **Reels** | Ver os prontos, assistir e baixar |
| **Ideias** | Anotar, editar, ordenar e apagar ideias de reel |

## O desenho

```
 Navegador, em qualquer lugar            PC de casa
 +------------------+                +----------------------+
 | Site do painel   |                | Programa do painel   |
 | (Cloudflare)     |                |   - Transcritor      |
 +--------+---------+                |   - Mini fábrica     |
          | pede e lê                +----------+-----------+
          v                                     | busca e devolve
 +----------------------------------------------v-----------+
 | Supabase: login, banco e arquivos privados               |
 +----------------------------------------------------------+
```

O site e o PC nunca se falam direto. É sempre o PC que começa a conversa, então nada muda no roteador.

## As palavras do projeto
- **Front:** o que aparece na tela. Aqui, o site.
- **Back:** o que trabalha por trás. Aqui, o programa do PC e as regras do Supabase.
- **Banco:** onde ficam os pedidos, os textos e as ideias.
- **Login:** a prova de que é você.
- **API:** o jeito combinado de um programa pedir algo a outro.
- **Hospedagem:** o computador que mantém o site no ar. Aqui, a Cloudflare.
- **Domínio:** o endereço do site.

## O caminho de um pedido
`Enviando` → `Esperando o PC` → `Fazendo` → `Pronto`

- Deu errado: a tela mostra o motivo e o botão "Tentar de novo".
- PC desligado: o pedido espera.
- Queda no meio: o PC retoma, sem fazer duas vezes.

## O que não pode acontecer
1. Outra pessoa ver ou mudar qualquer coisa.
2. Subir do PC algo que o dono não pediu.
3. O áudio enviado continuar na internet depois da transcrição pronta.
4. Um reel ser apagado sem o dono mandar.
5. Uma chave ou senha aparecer na conversa, na tela, num erro ou no git.

## Fora desta versão
Celular, clientes, link público, vários usuários, pagamento, inteligência artificial no site e transcrição por link.

O site nunca cria um reel sozinho: isso exigiria um serviço pago. Em casa, o aluno diz ao Claude Code "faz o próximo reel da lista" e aprova cada passo, como no projeto 2.

## Quanto custa
Só a assinatura do Claude. Supabase e Cloudflare são usados nos planos gratuitos. Domínio próprio é opcional e pago.

Limites do Supabase gratuito, conferidos em dezembro de 2026: 1 GB de arquivos, 50 MB por arquivo, 5 GB de saída por mês e pausa depois de uma semana quase sem uso.

## As aulas
| Aula | Entrega |
|---|---|
| 7.01 | Este briefing |
| 7.02 | Telas com dados de exemplo |
| 7.03 | Banco online |
| 7.04 | Login |
| 7.05 | Quem pode ver o quê |
| 7.06 | Fila de pedidos |
| 7.07 | O PC atende a fila |
| 7.08 | Da ideia no painel ao reel pronto |
| 7.09 | Andamento, erro e tentar de novo |
| 7.10 | Biblioteca |
| 7.11 | Colocando no ar |
| 7.12 | Domínio próprio |
