# Escalar

Crescer é acrescentar uma entrada. Toda a estrutura sai de `definedClients`, em [`playwright.config.ts`](../playwright.config.ts).

```text
cliente → projecto → canal → ambiente → perfil → autenticação
```

| Quero acrescentar             | Onde                                | Efeito                                   |
| ----------------------------- | ----------------------------------- | ---------------------------------------- |
| [Cliente](#cliente)           | `definedClients` e `.environments/` | Novos projectos do Playwright            |
| [Projecto](#projecto)         | `projects` do cliente e `src/`      | Novos projectos do Playwright            |
| [Canal](#canal)               | `channels` do projecto              | Novo projecto do Playwright por ambiente |
| [Ambiente](#ambiente)         | `environments` do projecto e `.env` | Os mesmos testes noutro ambiente         |
| [Perfil](#perfil)             | `.env` e `test.use`                 | Outro utilizador, com sessão própria     |
| [Autenticação](#autenticação) | `auth` do canal e fixtures          | Outra forma de entrar                    |

Depois de cada alteração, confirme com `npm run test -- --project=<nome> --list` (com `--viewport` nos projectos Web).

## Cliente

```ts
export const definedClients: DefinedClients = [
  { name: 'ACME', projects: [/* ... */] },
  {
    name: 'GLOBEX',
    projects: [
      { name: 'BACKOFFICE', channels: [{ name: 'WEB', auth: 'NONE' }], environments: ['QLD'] },
    ],
  },
];
```

Crie `.environments/.env.globex.qld` e `src/globex/backoffice/tests/web/`. O `npm run automation env` cria o ficheiro com as chaves em falta.

## Projecto

Acrescente uma entrada a `projects` e a pasta `src/<cliente>/<projecto>/`. Os nomes são em maiúsculas na configuração e em minúsculas nas pastas, com `-` no lugar de `_`.

## Canal

```ts
channels: [
  { name: 'WEB', auth: 'STORAGE_STATE' },
  { name: 'API', auth: 'TOKEN_INJECTION' },
  { name: 'MOBILE', auth: 'NONE' },
],
```

| Canal    | Pasta           | Endereço no `.env`                                 |
| -------- | --------------- | -------------------------------------------------- |
| `WEB`    | `tests/web/`    | `<PROJECTO>_URL`                                   |
| `API`    | `tests/api/`    | `<PROJECTO>_API_HOST`                              |
| `MOBILE` | `tests/mobile/` | Chaves `<PROJECTO>_ANDROID_*` e `<PROJECTO>_IOS_*` |

O canal Mobile tem requisitos próprios: ver [Migrar um projecto existente](02-migrar-projecto-existente.md#mobile).

## Ambiente

```ts
environments: ['QLD', 'PRD'],
```

Crie `.environments/.env.acme.prd` com os endereços e credenciais desse ambiente. Os testes não mudam.

Em produção, a nightly só corre o que tiver a etiqueta `@prd`. Isto impede que um teste que escreve dados chegue lá por engano.

## Perfil

Um perfil é uma opção do teste, sem configuração no motor:

```ini
LOJA_AUDITOR_USER=...
LOJA_AUDITOR_PASSWORD=...
```

```ts
test.describe('Perfil AUDITOR', () => {
  test.use({ profile: 'AUDITOR' });
  // ...
});
```

A sessão fica em `.auth/<CLIENTE>_<PROJECTO>_<PERFIL>_<CANAL>_<AMBIENTE>.json`, e os testes do mesmo perfil reutilizam-na. O motor renova-a quando expira.

Por omissão, as sessões guardadas limpam-se em cada execução local e mantêm-se no CI. A opção `clearAuth` muda este comportamento.

## Autenticação

A estratégia escolhe-se por canal:

| `auth`            | Para quê                                   | Fixture a implementar                                                                             |
| ----------------- | ------------------------------------------ | ------------------------------------------------------------------------------------------------- |
| `NONE`            | Sem sessão gerida pelo motor (Web ou API)  | Nenhuma (o login, se houver, faz-se no teste, como no `SWAGLABS`; API pública como no `CATALOGO`) |
| `STORAGE_STATE`   | Login por interface, com a sessão guardada | `authenticateUiStrategy`                                                                          |
| `TOKEN_INJECTION` | Token enviado nos cabeçalhos dos pedidos   | `authenticateApiStrategy`                                                                         |

As duas estratégias estão em [`src/acme/loja/core/fixtures.ts`](../src/acme/loja/core/fixtures.ts). Um teste que precise de entrar sem sessão usa a etiqueta `@noAuth`.

Se o login mudar, muda neste ficheiro. Os testes não mudam.

Aplicações com sessão sem JWT têm uma limitação: ver [Sessões sem JWT](02-migrar-projecto-existente.md#sessões-sem-jwt).

Sessões sem JWT (cookie opaco, chave de API) também se reutilizam: ver [Sessões sem JWT](02-migrar-projecto-existente.md#sessões-sem-jwt) e o projecto `HRM`. Num canal API com `auth: 'NONE'` não há estratégia: o `apiContext` vem só com a `baseURL`. Um teste com `@noAuth` corre sem sessão, na Web e na API.

## Viewports

Os viewports `desktop`, `tablet` e `phone` definem-se em `webViewportProfiles`. Cada spec Web declara os seus com etiquetas, por exemplo `{ tag: ['@desktop', '@tablet'] }`, e a execução escolhe com `--viewport` (sem ele, `desktop`). Um spec sem etiqueta de viewport não corre em nenhum.

## Runners

Num runner próprio, declare `runner` no cliente, no projecto ou no canal. O mais específico ganha: canal, depois projecto, depois cliente.

```ts
{
  name: 'ACME',
  runner: { group: 'ACME Runners', labels: ['self-hosted', 'linux'] },
  projects: [/* ... */],
}
```

## Actualizar o motor

Um só passo actualiza todos os clientes e projectos deste repositório:

```bash
npm install --save-exact @dorivaldongoma/automation-engine@<versão>
npm run check
```

Corra depois uma execução alargada antes do merge.
