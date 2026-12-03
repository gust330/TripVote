# TripVote

Juntem as preferências do grupo antes de marcar a viagem. O TripVote mostra onde coincidem as respostas e, depois de escolherem o destino entre vocês, reúne o roteiro, as reservas, as tarefas e as despesas.

[Abrir TripVote](https://tripvote-two.vercel.app/) · [Experimentar a viagem à Madeira](https://tripvote-two.vercel.app/#room=demo)

A versão publicada permite explorar o exemplo e criar viagens guardadas neste navegador. Para convidar amigos e sincronizar o plano entre dispositivos, configura o Supabase. [Guia de publicação](DEPLOYMENT.md)

## Como funciona

1. **Criar ou entrar num grupo.** Cria um grupo ou abre o convite que recebeste. Cada viajante responde sobre o estilo de viagem, os meses disponíveis, a duração, o orçamento e as atividades.
2. **Combinar o destino.** Consulta o resumo das respostas e decide com o grupo por mensagem ou numa conversa. Depois de haver pelo menos uma resposta, o organizador pode registar o destino acordado para abrir o plano.
3. **Organizar a viagem.** Define as datas e o orçamento do grupo. Guarda ideias sem data, agenda atividades, exporta o roteiro para o calendário, acompanha reservas e atribui tarefas da checklist. Regista quem pagou cada despesa e com quem a quer dividir para calcular os acertos.

## Executar localmente

Usa Node.js 22 e npm para instalar e iniciar a aplicação.

```sh
git clone https://github.com/gust330/TripVote.git
cd TripVote
npm ci
npm run dev
```

Abre o endereço indicado pelo Vite. Junta `/#room=demo` ao endereço para abrir um plano de exemplo com atividades, reservas, tarefas e despesas.

```sh
npm test
npm run build
```

A build estática fica em `dist/`. O frontend usa React e Vite.

## Ativar a partilha

Aplica as duas migrações SQL por ordem e configura `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` antes de gerar a build. Com o Supabase configurado, o botão **Convidar** disponibiliza o link do grupo. Cada pessoa entra com um nome, sem precisar de criar conta. [Instruções de configuração e publicação](DEPLOYMENT.md)

O acesso de organizador está associado ao navegador onde o grupo foi criado. Usa esse navegador para registar ou alterar o destino, as datas e o orçamento.
