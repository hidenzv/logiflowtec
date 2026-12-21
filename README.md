# BCB

```txt id="p3tv1r"

Crie um sistema desktop moderno e intuitivo para controle geral de entregas e coletas, funcionando totalmente offline/localmente, com visual profissional estilo Lovable.

O sistema deve ser genérico, podendo ser utilizado por qualquer empresa de logística, transportadora, expedição ou operação de entregas.

O foco principal deve ser:

- simplicidade

- facilidade de uso

- rapidez operacional

- visual moderno

- organização clara

- acesso fácil às informações

O sistema deve abrir como um aplicativo instalado no Windows, com:

- ícone na área de trabalho

- abertura rápida

- funcionamento offline

- salvamento automático dos dados

TECNOLOGIAS:

- Electron

- React

- TailwindCSS

- SQLite

VISUAL:

- moderno e minimalista

- estilo Lovable

- tema escuro elegante

- interface limpa

- botões grandes

- tabelas modernas

- animações suaves

- dashboard profissional

- fácil entendimento para qualquer usuário

ESTRUTURA PRINCIPAL:

SIDEBAR LATERAL:

- Dashboard

- Entregas

- Coletas

- Veículos

- Romaneios

- Relatórios

- Configurações

DASHBOARD:

Exibir:

- total de entregas do dia

- total de coletas

- entregas finalizadas

- entregas pendentes

- veículos em rota

- resumo financeiro

- últimas movimentações

- gráficos simples e modernos

BANCO DE DADOS:

SQLite local.

CAMPOS PRINCIPAIS:

- Data

- Cliente

- Pedido

- Cidade

- Veículo

- Motorista

- Responsável

- Valor entrega

- Valor cidade

- Status

- Observações

ABA “ENTREGAS”:

Tela principal com:

- tabela moderna

- pesquisa rápida

- filtros inteligentes

- paginação

- status coloridos

- botões de ação

BOTÕES:

- Adicionar entrega

- Editar

- Excluir

- Finalizar

- Duplicar entrega

MODAL “ADICIONAR ENTREGA”:

Campos:

- Data

- Cliente

- Pedido

- Cidade

- Veículo

- Motorista

- Valor entrega

- Valor cidade

- Observações

- Status

STATUS:

- Pendente

- Em rota

- Entregue

- Cancelado

ABA “COLETAS”:

Mesmo padrão visual das entregas.

Campos:

- Fornecedor

- Cidade

- Veículo

- Responsável

- Horário

- Observações

- Status

ABA “VEÍCULOS”:

Cadastro de:

- caminhões

- vans

- utilitários

- motos

- carros

Campos:

- placa

- modelo

- motorista

- status

- observações

ABA “ROMANEIOS”:

Funções:

- gerar romaneios automáticos

- separar por cidade

- separar por motorista

- impressão rápida

- exportar PDF

- exportar Excel

ABA “RELATÓRIOS”:

Gerar:

- entregas por período

- custos por veículo

- custos por cidade

- entregas por motorista

- histórico completo

FUNCIONALIDADES IMPORTANTES:

- CRUD completo

- adicionar entregas

- remover entregas

- editar entregas

- salvar automaticamente

- backup local

- pesquisa instantânea

- filtros rápidos

- confirmação antes de excluir

- notificações modernas

- performance rápida

ESTILO DAS TABELAS:

- semelhante a sistemas SaaS modernos

- hover elegante

- linhas suaves

- responsivo

- filtros no topo

- busca instantânea

EXPERIÊNCIA DO USUÁRIO:

O sistema deve ser extremamente simples de entender, mesmo para usuários sem conhecimento técnico.

Tudo deve ser:

- claro

- intuitivo

- rápido

- visualmente organizado

O objetivo é substituir planilhas por um sistema moderno e profissional de controle operacional.

CRIAR:

- estrutura completa

- dashboard

- sidebar

- banco SQLite

- CRUD funcional

- telas modernas

- componentes reutilizáveis

- aplicação desktop instalável para Windows

- ícone do aplicativo

- funcionamento offline/local

```

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/f54f4db9-a597-4e83-bbf3-272c7ad58e27).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
