# Migrar um projecto existente

Este guia é para quem já tem testes. A migração faz-se num branch, projecto a projecto, com a suite antiga a correr até a nova provar que cobre o mesmo.

## Antes de começar: o motor serve?

| Situação                            | Caminho                                                                                                             |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Playwright em TypeScript            | Migração directa, a partir do passo 1                                                                               |
| Playwright em JavaScript            | Converter para TypeScript primeiro: o `npm run check` corre o `tsc`                                                 |
| Mobile com Appium e WebdriverIO     | Migração possível: ver [Mobile](#mobile)                                                                            |
| Cypress, Selenium ou outro executor | O motor não os executa: é uma reescrita. Comece pelos fluxos mais críticos e mantenha a suite antiga até à paridade |
| Sessão sem JWT                      | Ler [Sessões sem JWT](#sessões-sem-jwt) antes de decidir                                                            |

## Passo 1. Fazer o inventário

Registe antes de mexer:

- Número de testes e a duração da suite, para comparar no fim.
- Ambientes, utilizadores e formas de autenticação.
- O que está no `playwright.config`: `globalSetup`, `reporter`, `projects`, `use`.
- O que os pipelines fazem hoje.

## Passo 2. Instalar o motor

Num branch novo, crie o `.npmrc`:

```ini
@dorivaldongoma:registry=https://npm.pkg.github.com
//npm.pkg.github.com/:_authToken=${AUTOMATION_ENGINE_TOKEN}
```

Instale com versão exacta:

```bash
npm install --save-exact @dorivaldongoma/automation-engine@<versão>
npm install --save-dev @playwright/test playwright dotenv jwt-decode typescript
```

As versões aceites são as dos `peerDependencies` do motor. O `package.json` deste repositório tem um conjunto que funciona.

No `package.json`, passe o script de testes para o orquestrador:

```json
"scripts": { "test": "automation-run-tests" }
```

## Passo 3. Substituir a configuração

Troque o `playwright.config.ts` pelo do motor. Declare o que existe em `definedClients` e deixe em `createAutomationConfig` só o que varia:

```ts
import {
  createAutomationConfig,
  isCI,
  type DefinedClients,
} from '@dorivaldongoma/automation-engine/playwright.config';

export const definedClients: DefinedClients = [
  {
    name: 'ACME',
    projects: [
      {
        name: 'PORTAL',
        channels: [{ name: 'WEB', auth: 'STORAGE_STATE' }],
        environments: ['QLD'],
      },
    ],
  },
];

export default createAutomationConfig(definedClients, {
  testDir: './src/',
  retries: isCI ? 1 : 0,
  workers: isCI ? 2 : 1,
  defaults: { environment: 'QLD' },
});
```

| Tinha                               | Passa a ser                                         |
| ----------------------------------- | --------------------------------------------------- |
| `projects` manuais                  | Gerados por `definedClients`                        |
| `baseURL` na configuração           | `<PROJECTO>_URL` ou `<PROJECTO>_API_HOST` no `.env` |
| `reporter` próprio                  | Reporters do motor                                  |
| `globalSetup` de limpeza de sessões | Opção `clearAuth`                                   |
| `globalSetup` de outro tipo         | Mantém-se: corre depois do global setup do motor    |

## Passo 4. Passar os valores para o ambiente

Crie `.environments/.env.<cliente>.<ambiente>`, por exemplo `.environments/.env.acme.qld`:

```ini
PORTAL_URL=https://qld.acme.example
PORTAL_CUSTOMER_USER=...
PORTAL_CUSTOMER_PASSWORD=...
```

No `.gitignore`: `.environments/`, `.auth/` e `reports/`. Credenciais que estejam no código ou no histórico devem ser rodadas.

## Passo 5. Mover os testes

```text
tests/login.spec.ts      →  src/acme/portal/tests/web/login.spec.ts
pages/login.page.ts      →  src/acme/portal/core/pages/login.page.ts
api/orders.client.ts     →  src/acme/portal/core/api/orders.client.ts
```

Em cada spec, importe das fixtures do projecto em vez do Playwright:

```ts
// Antes
import { test, expect } from '@playwright/test';

// Depois
import { test, expect } from '../../core/fixtures';
```

Acrescente a etiqueta do viewport aos testes Web, por exemplo `{ tag: ['@desktop'] }`. **Sem ela o teste deixa de correr**: o orquestrador só executa os testes com a etiqueta do viewport pedido. Acrescente `@ci` aos poucos testes que devem correr num PR quando a análise de impacto não encontra testes afectados (desde a 11.9.0, a suite `@ci` não corre se houver testes afectados).

## Passo 6. Passar o login para as fixtures

Retire o login de `beforeEach` e de `globalSetup`, e declare a estratégia em `core/fixtures.ts`, como em [`src/acme/loja/core/fixtures.ts`](../src/acme/loja/core/fixtures.ts):

```ts
authenticateUiStrategy: async ({ profile }, use, testInfo) => {
  await use(async (page) => {
    await new LoginPage({ page }).login(credentials({ testInfo, profile }));
  });
},
```

Três cuidados:

- O motor abre a `baseURL` antes de chamar a estratégia, e esse contexto não tem `baseURL`. Não use `page.goto('/')` no login.
- Cada teste abre a `baseURL` antes de começar. Se o teste começava com `page.goto('/')`, esse passo pode sair.
- Indique o perfil com `test.use({ profile: 'CUSTOMER' })`.

### Sessões sem JWT

Com JWT, a sessão guardada vale enquanto os tokens estiverem dentro do `exp`. O motor procura-os no cabeçalho `Authorization`, em `accessToken`, no `localStorage` e nos cookies; a fixture `sessionTokens` muda onde os procurar (e, com ela, a sessão tem de ter JWT).

Sem JWT (cookie opaco, chave de API, token opaco), só o servidor sabe se a sessão continua activa, por isso o motor só a reutiliza se o projecto declarar como confirmá-lo: `uiSessionCheck` na Web e `apiSessionCheck` na API, como em [`src/orangehrm/hrm/core/fixtures.ts`](../src/orangehrm/hrm/core/fixtures.ts). Na API, em alternativa, a estratégia pode devolver o `expiresAt` dos cabeçalhos (`Number.MAX_SAFE_INTEGER` para uma chave sem validade). A verificação corre antes de reaproveitar a sessão e depois de cada teste falhado: se a sessão tiver terminado a meio, o teste fica anotado com «Sessão terminada» e o login seguinte é novo. Sem verificação, uma sessão sem JWT dá o erro `Sessão UI inválida gerada pelo processo de autenticação`, a explicar o que declarar.

Até à versão 11.9.0 do motor, uma sessão só por cookie opaco falhava com `Sessão UI inválida gerada pelo processo de autenticação`. Se ainda está nessa versão, suba para a 11.10.0, ou use `auth: 'NONE'` e faça o login no teste, como o projecto [`SWAGLABS`](../src/saucelabs/swaglabs).

### Mobile

Acrescente o canal `MOBILE` ao projecto e, conforme o manual do motor:

- Instale `webdriverio` e `appium`.
- Defina as chaves `<PROJECTO>_ANDROID_*` e `<PROJECTO>_IOS_*` no `.env`.
- Coloque as aplicações em `utils/mobile/apps/`.
- Defina `defaults.platform` e passe `--platform` quando precisar.

O orquestrador arranca o Appium e gere os dispositivos e a instalação da aplicação. Retire estes passos dos scripts antigos.

## Passo 7. Validar

```bash
npm run check
npm run test -- --project=ACME_PORTAL_WEB_QLD --viewport=desktop
```

Compare com o inventário do passo 1:

- O número de testes bate certo? Conte com o orquestrador, `npm run test -- --project=<nome> --viewport=desktop --list`, e repita para cada viewport. O `npx playwright test --list` conta também os testes que o orquestrador exclui (sem etiqueta de viewport, ou sem `@prd` em produção).
- Os que falham são falhas novas ou já falhavam na suite antiga?
- A duração é comparável?

Mantenha as duas suites em paralelo até a nova ter corrido algumas vezes sem surpresas. Só depois retire a antiga.

## Passo 8. Migrar o CI

Siga o guia de [CI](04-ci.md). Mantenha o pipeline antigo até o novo passar num PR real.

## Desfazer

- **Antes do merge:** descarte o branch.
- **Depois do merge:** reverta o commit da migração.
- **Uma versão nova do motor causou o problema:** volte à versão anterior no `package.json`, corra `npm install` e faça commit do `package-lock.json`.
