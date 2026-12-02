# Todo list — guia de estudo

Este documento explica, passo a passo, como foi construída a todo list deste projeto. A ideia não é só mostrar o código final, mas registrar **por que** cada peça existe e como as partes conversam entre si.

A aplicação usa a versão `0.1.4` do Laravel for Rust. A API é diferente do Laravel em PHP, então os exemplos abaixo seguem a documentação do framework para Rust.

---

## 1. O que a funcionalidade faz

A página fica disponível em [`/todos`](http://localhost:8000/todos) e permite:

- listar as tarefas;
- adicionar uma tarefa;
- marcar/desmarcar uma tarefa como concluída;
- excluir uma tarefa;
- mostrar quantas tarefas ainda faltam;
- exibir o erro de validação quando o título está vazio.

É uma lista **pública e global**: não há vínculo com usuário nem autenticação. Essa foi uma decisão de escopo para manter o exemplo simples. A seção de extensões no final indica como evoluir para uma lista por usuário.

---

## 2. Visão geral da arquitetura

O fluxo de uma requisição é:

```text
Navegador
   │
   │  GET /todos
   ▼
src/routes/web.rs          → registra a rota
   │
   ▼
src/http/handlers/todos.rs → consulta o banco via model
   │
   ▼
src/models/todo.rs         → representa a tabela todos
   │
   ▼
Inertia                    → renderiza resources/js/pages/Todos/Index.tsx
   │
   ▼
React + Tailwind           → exibe a interface
```

Já as ações de escrita (criar, concluir, excluir) seguem o mesmo caminho, mas o handler recebe os dados validados, altera o banco e devolve um `Redirect`. O Inertia intercepta esse redirect e atualiza a página sem recarregar o navegador.

### Arquivos criados ou alterados

| Arquivo | Responsabilidade |
| --- | --- |
| `database/migrations/0001_01_01_000003_create_todos_table.rs` | Cria a tabela `todos`. |
| `src/models/todo.rs` | Define o model `Todo` e sua factory. |
| `src/models/mod.rs` | Exporta `Todo` para o restante da aplicação. |
| `src/http/handlers/todos.rs` | Contém `index`, `store`, `update` e `destroy`. |
| `src/http/handlers/mod.rs` | Registra o módulo `todos`. |
| `src/routes/web.rs` | Liga as URLs aos handlers. |
| `resources/js/pages/Todos/Index.tsx` | Página React/Inertia. |
| `resources/js/pages/Welcome.tsx` | Ganhou um link para `/todos`. |
| `tests/todos.rs` | Testes de comportamento da funcionalidade. |

---

## 3. Migração: criando a tabela

Arquivo: `database/migrations/0001_01_01_000003_create_todos_table.rs`

```rust
use laravel::db::AnyTransaction;

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("todos", |table| {
            table.id();
            table.string("title");
            table.boolean("completed").default(false);
            table.timestamps();
        })
        .await
}
```

O que cada linha faz:

- `tx.schema().create("todos", ...)` monta e executa o `CREATE TABLE`.
- `table.id()` cria a chave primária auto-incremental (`i64`).
- `table.string("title")` cria a coluna de texto do título.
- `table.boolean("completed").default(false)` cria o campo de conclusão com valor padrão `false`.
- `table.timestamps()` cria `created_at` e `updated_at` como colunas anuláveis.

O nome do arquivo segue a ordenação das migrações existentes. O framework executa as migrações em ordem de nome, então `000003` roda depois das tabelas de usuários, cache e jobs.

### Por que `default(false)` importa

O valor padrão no banco permite criar uma tarefa sem informar `completed`. No model, isso é refletido com o atributo `#[default]`, explicado a seguir.

---

## 4. Model: a ponte entre Rust e a tabela

Arquivo: `src/models/todo.rs`

```rust
use laravel::model::{Faker, IntoCreate, create, factory, model};
use laravel::time::Timestamp;

#[model]
pub struct Todo {
    pub id: i64,
    pub title: String,
    #[default]
    pub completed: bool,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

#[factory(Todo)]
pub struct TodoFactory;

impl TodoFactory {
    fn definition(fake: &mut Faker) -> impl IntoCreate<Todo> {
        create!(Todo { title: fake.sentence() })
    }
}
```

Pontos importantes:

- `#[model]` transforma a struct em um model do framework. Ele gera métodos como `Todo::query()`, `Todo::all()`, `find`, `create` e `delete`, além de derivar `Clone`, `Debug` e `Serialize`.
- Por convenção, `Todo` aponta para a tabela `todos` (nome em snake case e plural).
- `id: i64` é a chave primária gerada pelo banco.
- `completed: bool` tem `#[default]`, porque a coluna possui valor padrão. Isso permite escrever `create!(Todo { title })` sem informar `completed`.
- `created_at` e `updated_at` como `Timestamp` fazem o framework preencher as datas automaticamente em `create!` e atualizar `updated_at` em `update!`.

### Factory

A factory existe para criar dados de teste de forma expressiva:

```rust
Todo::factory().count(2).create().await?;
```

Ela usa o Faker para gerar um título. O campo `completed` é omitido e recebe o valor padrão do banco.

O model é exportado em `src/models/mod.rs`:

```rust
mod todo;
mod user;

pub use todo::{Todo, TodoFactory};
pub use user::{User, UserFactory};
```

---

## 5. Handlers: recebendo, validando e salvando

Arquivo: `src/http/handlers/todos.rs`

```rust
use laravel::inertia::{self, Page, props};
use laravel::model::{create, update};
use laravel::prelude::*;

use crate::models::Todo;

#[laravel::input(fills = Todo)]
#[validate(anyone)]
pub struct NewTodo {
    #[validate(required, max_length(255))]
    pub title: String,
}

#[laravel::input(fills = Todo)]
#[validate(anyone)]
pub struct UpdateTodo {
    pub completed: bool,
}
```

### O que é `#[laravel::input(fills = Todo)]`

Esse atributo cria um **fill struct**: uma struct que lista explicitamente quais colunas uma requisição pode escrever. Ele também deriva `Deserialize`, `Validate` e `Fill`.

Isso é uma proteção importante. Se o handler recebesse um JSON livre e repassasse tudo para o model, alguém poderia enviar campos que o formulário nem mostra. O fill struct limita a escrita aos campos declarados.

- `NewTodo` só permite escrever `title`.
- `UpdateTodo` só permite escrever `completed`.

### Por que `#[validate(anyone)]`

Todo tipo validado a partir de uma requisição precisa declarar quem pode enviá-lo. Como esta todo list é pública, usamos `anyone`. Em uma aplicação com login, seria `authenticated`.

### Regras de validação

```rust
#[validate(required, max_length(255))]
pub title: String,
```

- `required` rejeita título ausente ou vazio.
- `max_length(255)` limita o tamanho ao da coluna `string`.

Quando a validação falha, o framework **não executa o handler**. Ele redireciona de volta para o formulário e coloca os erros na sessão, que o Inertia expõe como a prop `errors`.

### Handler `index`

```rust
pub async fn index() -> laravel::Result<Page> {
    let todos = Todo::query().order_by(Todo::created_at.desc()).get().await?;

    Ok(inertia::render("Todos/Index", props! { todos }))
}
```

- `Todo::query()` inicia uma consulta tipada.
- `.order_by(Todo::created_at.desc())` ordena do mais recente para o mais antigo.
- `.get()` carrega os registros.
- `inertia::render("Todos/Index", props! { todos })` envia os dados para o componente React e renderiza a página.

O `?` propaga erros de banco. O handler retorna `laravel::Result<Page>`, então qualquer falha vira uma resposta de erro tratada pelo framework.

### Handler `store`

```rust
pub async fn store(Valid(input): Valid<NewTodo>) -> laravel::Result<Redirect> {
    create!(Todo { ..input }).await?;

    Ok(Redirect::to("/todos"))
}
```

- `Valid<NewTodo>` recebe o corpo da requisição **depois** da validação.
- `create!` monta e executa o `INSERT`. O spread `..input` preenche apenas os campos permitidos pelo fill struct.
- `completed` não é enviado: o banco aplica o default `false`.
- Depois do insert, o handler redireciona para `/todos`.

`Valid<T>` precisa ser o **último argumento** do handler, porque ele lê o corpo da requisição.

### Handler `update`

```rust
pub async fn update(mut todo: Todo, Valid(input): Valid<UpdateTodo>) -> laravel::Result<Redirect> {
    update!(todo { ..input }).await?;

    Ok(Redirect::to("/todos"))
}
```

- `todo: Todo` é resolvido automaticamente pela **route model binding**: o `{todo}` da URL vira uma instância de `Todo`. Se o ID não existir, o framework responde 404 e o handler nem roda.
- `mut` é necessário porque `update!` altera a instância em memória.
- `update!(todo { ..input })` grava somente os campos que mudaram e atualiza `updated_at`.

### Handler `destroy`

```rust
pub async fn destroy(todo: Todo) -> laravel::Result<Redirect> {
    todo.delete().await?;

    Ok(Redirect::to("/todos"))
}
```

`delete` consome o model por valor. Essa escolha da API ajuda a evitar o uso acidental de um registro já removido.

O módulo é registrado em `src/http/handlers/mod.rs`:

```rust
pub mod todos;
pub mod welcome;
```

---

## 6. Rotas

Arquivo: `src/routes/web.rs`

```rust
use laravel::http::middleware::PreventRequestForgery;
use laravel::prelude::*;

use crate::http::handlers::{todos, welcome};

pub fn routes(route: &mut Router) {
    route.get("/", welcome::show);

    route.get("/todos", todos::index);
    route.post("/todos", todos::store);
    route.patch("/todos/{todo}", todos::update);
    route.delete("/todos/{todo}", todos::destroy);

    route
        .fallback(async || laravel::abort(404))
        .without_middleware::<PreventRequestForgery>();
}
```

| Método | URL | Handler | Efeito |
| --- | --- | --- | --- |
| `GET` | `/todos` | `todos::index` | Lista as tarefas. |
| `POST` | `/todos` | `todos::store` | Cria uma tarefa. |
| `PATCH` | `/todos/{todo}` | `todos::update` | Atualiza `completed`. |
| `DELETE` | `/todos/{todo}` | `todos::destroy` | Exclui a tarefa. |

O `{todo}` é o parâmetro de rota. O nome precisa bater com o argumento do handler para o binding acontecer.

---

## 7. Frontend: Inertia + React + TypeScript

Arquivo: `resources/js/pages/Todos/Index.tsx`

A página recebe os dados via props:

```tsx
interface Todo {
    id: number;
    title: string;
    completed: boolean;
}

interface Props {
    todos: Todo[];
}
```

O componente é resolvido automaticamente pelo Inertia a partir do nome `"Todos/Index"` usado no handler.

### Criando uma tarefa com `useForm`

```tsx
const { data, setData, post, processing, errors, reset } = useForm({
    title: '',
});

function addTodo(event: FormEvent) {
    event.preventDefault();

    post('/todos', {
        preserveScroll: true,
        onSuccess: () => reset(),
    });
}
```

- `useForm` mantém o estado do formulário e os erros de validação.
- `post('/todos')` envia a requisição sem recarregar a página.
- `preserveScroll` mantém a posição da rolagem.
- `reset()` limpa o campo depois que o servidor confirma o sucesso.
- `errors.title` exibe a mensagem vinda da validação do Rust.

### Concluindo e reabrindo com `router.patch`

```tsx
function toggleTodo(todo: Todo) {
    router.patch(
        `/todos/${todo.id}`,
        { completed: !todo.completed },
        { preserveScroll: true },
    );
}
```

O valor booleano é enviado diretamente como JSON. No servidor, `UpdateTodo` decodifica esse campo e `update!` grava a mudança.

### Excluindo com `router.delete`

```tsx
function deleteTodo(todo: Todo) {
    router.delete(`/todos/${todo.id}`, { preserveScroll: true });
}
```

### Interface

A tela usa Tailwind para:

- centralizar o conteúdo em um card;
- riscar e esmaecer tarefas concluídas;
- mostrar um estado vazio quando não há tarefas;
- exibir o contador de tarefas restantes;
- revelar o botão de excluir no hover, mantendo-o acessível por teclado com `focus:opacity-100`;
- usar `aria-label` nos controles de checkbox e exclusão.

Também foi adicionado um link “Todo list” no rodapé da página inicial para facilitar o acesso.

---

## 8. Testes

Arquivo: `tests/todos.rs`

Os testes usam `#[laravel::test]` e a aplicação de teste configurada em `src/testing.rs`. Essa configuração ativa `refresh_database()`, então cada teste roda em um banco migrado e isolado por transação.

### Listagem

```rust
#[laravel::test]
async fn the_todo_page_lists_todos(app: Application) -> laravel::Result<()> {
    Todo::factory().count(2).create().await?;

    app.get("/todos")
        .await
        .assert_inertia()
        .component("Todos/Index")
        .has_count("todos", 2);

    Ok(())
}
```

Esse teste verifica três coisas de uma vez:

1. a rota responde;
2. o componente Inertia correto foi renderizado;
3. a prop `todos` contém dois itens.

### Criação

```rust
app.post("/todos")
    .form([("title", "Buy milk")])
    .await
    .assert_redirect();

app.assert_database_has("todos", json!({ "title": "Buy milk", "completed": false }))
    .await;
```

O teste confirma o redirect e o estado real do banco, incluindo o valor padrão de `completed`.

### Validação

```rust
app.post("/todos")
    .form([("title", "")])
    .await
    .assert_invalid(&["title"]);

app.assert_database_empty("todos").await;
```

Aqui verificamos que o handler não gravou nada e que o campo `title` recebeu erro.

### Conclusão e reabertura

```rust
let todo = create!(Todo { title: "Ship the feature" }).await?;

app.patch(format!("/todos/{}", todo.id))
    .json(json!({ "completed": true }))
    .await
    .assert_redirect();

app.assert_database_has("todos", json!({ "id": todo.id, "completed": true }))
    .await;
```

Depois o teste repete a operação com `false`, cobrindo os dois sentidos do toggle.

### Exclusão

```rust
app.delete(format!("/todos/{}", todo.id)).await.assert_redirect();

app.assert_model_missing(&todo).await;
```

`assert_model_missing` consulta a tabela pela chave do model e confirma que a linha não existe mais.

---

## 9. Como executar

Com Docker:

```shell
docker compose up --build
```

A migração roda automaticamente antes da aplicação subir. Depois acesse <http://localhost:8000/todos>.

Os testes precisam do toolchain Rust; a imagem de produção não inclui o Cargo. Eles também usam PostgreSQL com `refresh_database`, então configure `DATABASE_URL` (ou um `.env.testing`) antes de rodar. Com o ambiente Rust instalado localmente:

```shell
cargo test
cargo test todos
cargo clippy --all-targets
```

No frontend:

```shell
npm run types:check
npm run check
npm run build
```

---

## 10. Conceitos para revisar

- **Migração**: descreve a tabela em Rust e é executada em ordem.
- **Model**: struct anotada com `#[model]`; cada campo é uma coluna.
- **`#[default]`**: permite omitir uma coluna que tem default no banco.
- **Factory**: cria registros de teste com dados falsos.
- **Fill struct**: lista os únicos campos que uma requisição pode escrever.
- **`Valid<T>`**: entrega o input já validado e redireciona de volta em caso de erro.
- **Route model binding**: converte `{todo}` em uma instância de `Todo` ou responde 404.
- **`create!` / `update!`**: escrevem no banco com checagem de tipos em tempo de compilação.
- **Inertia**: mantém a navegação no cliente e envia props do Rust para o React.
- **`useForm`**: estado, envio, erros e reset do formulário.
- **`router.patch` / `router.delete`**: ações pontuais sem formulário tradicional.
- **Feature test**: exercita rota, middleware, validação, handler e banco juntos.

---

## 11. Próximos passos sugeridos

Para evoluir o exemplo:

1. **Vincular tarefas ao usuário**: adicionar `user_id`, usar `Authenticated<User>` nos handlers e filtrar por usuário.
2. **Editar o título**: criar um `EditTodo` com `title` e uma rota `PATCH /todos/{todo}/title` ou um formulário inline.
3. **Filtrar por status**: aceitar `?filter=completed|pending` no `index` e usar query tipada.
4. **Adicionar prazo**: criar uma coluna `due_at` e validar com uma regra de data.
5. **Atualização otimista**: usar as opções do Inertia para atualizar a interface antes da resposta do servidor.
6. **Paginação**: trocar `.get()` por paginação quando a lista crescer.
7. **Testes de componente**: cobrir o comportamento da página React com testes de frontend, se o projeto adotar essa camada.

---

## 12. Verificação realizada

Durante a implementação, foram executados:

- `cargo test` — todos os testes passaram;
- `cargo clippy --all-targets` — sem warnings;
- `cargo fmt --check` — formatação correta;
- `npm run types:check` — sem erros de TypeScript;
- `npm run check` — formatação e lint do frontend corretos;
- `npm run build` — build de produção concluído.

Isso cobre o caminho completo: banco, validação, handlers, rotas, página Inertia e testes.
