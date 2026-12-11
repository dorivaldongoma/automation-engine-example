# automation-engine-example

Repositório de exemplo que consome o motor `@dorivaldongoma/automation-engine`. Serve de referência para começar um projecto do zero e para migrar um projecto que já existe.

Corre contra sites públicos de demonstração, por isso não precisa de nenhuma credencial real além do token do motor.

| Projecto                         | Canal | Autenticação                            | Perfis                   | Site                                                                                         |
| -------------------------------- | ----- | --------------------------------------- | ------------------------ | -------------------------------------------------------------------------------------------- |
| `PORTAL`                         | Web   | `NONE`                                  | não tem                  | [TodoMVC](https://demo.playwright.dev/todomvc)                                               |
| `LOJA`                           | Web   | `STORAGE_STATE`                         | `CUSTOMER`, `ADMIN`      | [Practice Software Testing](https://practicesoftwaretesting.com)                             |
| `LOJA`                           | API   | `TOKEN_INJECTION`                       | `CUSTOMER`, `ADMIN`      | [API do mesmo site](https://api.practicesoftwaretesting.com)                                 |
| `CATALOGO`                       | API   | `NONE`                                  | não tem                  | [API pública do Practice Software Testing](https://api.practicesoftwaretesting.com/products) |
| `HRM` (cliente `ORANGEHRM`)      | Web   | `STORAGE_STATE`, sessão em cookie opaco | `ADMIN`                  | [OrangeHRM](https://opensource-demo.orangehrmlive.com)                                       |
| `HRM` (cliente `ORANGEHRM`)      | API   | `TOKEN_INJECTION`, cookie no cabeçalho  | `ADMIN`                  | [API do mesmo site](https://opensource-demo.orangehrmlive.com/web/index.php/api/v2)          |
| `SWAGLABS` (cliente `SAUCELABS`) | Web   | `NONE`, login no teste                  | `STANDARD`, `LOCKED_OUT` | [Swag Labs](https://www.saucedemo.com)                                                       |

## Início rápido

Requisitos: Node 24.11 ou superior e um token do GitHub com `read:packages` e acesso ao pacote.

```bash
# 1. Token, dependências, browsers e ficheiros de ambiente (pede o token se faltar e grava-o)
npm run automation install

# 2. Valores públicos dos sites de demonstração (um ficheiro por cliente e ambiente)
cp .environments.example/.env.acme.qld .environments/.env.acme.qld
cp .environments.example/.env.saucelabs.qld .environments/.env.saucelabs.qld
cp .environments.example/.env.orangehrm.qld .environments/.env.orangehrm.qld

# 3. Execução
npm run test -- --project=ACME_PORTAL_WEB_QLD --viewport=desktop
npm run test -- --project=ACME_LOJA_WEB_QLD --viewport=desktop
npm run test -- --project=ACME_LOJA_API_QLD
npm run test -- --project=ACME_CATALOGO_API_QLD
npm run test -- --project=ORANGEHRM_HRM_WEB_QLD --viewport=desktop
npm run test -- --project=ORANGEHRM_HRM_API_QLD
npm run test -- --project=SAUCELABS_SWAGLABS_WEB_QLD --viewport=desktop
npm run test -- --project=SAUCELABS_SWAGLABS_WEB_QLD --viewport=phone
```

Sem o token, o `npm install` devolve 401. É o comportamento esperado: o pacote é privado.

## Estrutura

```text
src/
  acme/                     cliente
    portal/                 projecto
      tests/web/            specs
    loja/
      core/
        pages/              page objects
        api/                clientes de API
        fixtures.ts         autenticação, páginas e clientes do projecto
      tests/
        web/
        api/
    catalogo/
      tests/api/            API pública, sem fixtures próprias
  orangehrm/                outro cliente
    hrm/
      core/
        pages/
        api/
        fixtures.ts         login por UI e por API, verificações de sessão
      tests/
        web/
        api/
  saucelabs/                outro cliente
    swaglabs/
      core/
        pages/
        data-set.ts         dados dos testes, incluindo os datasets
        fixtures.ts         credenciais por perfil e páginas
      tests/web/
playwright.config.ts        clientes, projectos, canais e ambientes
.environments/              valores de cada cliente e ambiente, fora do Git
.environments.example/      modelo com os valores públicos
tools/setup/                instalação (npm run automation)
```

A regra que decide onde cada coisa vive:

> Se muda quando muda o negócio, fica neste repositório. Se muda a forma de executar ou reportar, fica no motor.

As dependências têm um só sentido: `tests` → `core` → motor. Os specs só têm passos, sem lógica.

## O que cada combinação gera

Cada cliente × projecto × canal × ambiente dá um projecto do Playwright chamado `CLIENTE_PROJECTO_CANAL_AMBIENTE`. Este repositório gera `ACME_PORTAL_WEB_QLD`, `ACME_LOJA_WEB_QLD`, `ACME_LOJA_API_QLD`, `ACME_CATALOGO_API_QLD`, `ORANGEHRM_HRM_WEB_QLD`, `ORANGEHRM_HRM_API_QLD` e `SAUCELABS_SWAGLABS_WEB_QLD`, com a configuração em [`playwright.config.ts`](playwright.config.ts).

## Que exemplo ver para cada coisa

| Quero ver                                                                                                | Onde                                                                                                                            |
| -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| O mínimo: um spec com as fixtures do motor, sem page objects                                             | [`src/acme/portal`](src/acme/portal)                                                                                            |
| Login por interface com a sessão guardada e reutilizada (JWT)                                            | [`src/acme/loja/core/fixtures.ts`](src/acme/loja/core/fixtures.ts) (`authenticateUiStrategy`)                                   |
| API com token nos cabeçalhos                                                                             | [`src/acme/loja/core/fixtures.ts`](src/acme/loja/core/fixtures.ts) (`authenticateApiStrategy`)                                  |
| Perfis (`test.use({ profile })`)                                                                         | [`src/acme/loja/tests/web/account.spec.ts`](src/acme/loja/tests/web/account.spec.ts)                                            |
| Sessão sem JWT (cookie opaco) reutilizada e confirmada no servidor (`uiSessionCheck`, `apiSessionCheck`) | [`src/orangehrm/hrm/core/fixtures.ts`](src/orangehrm/hrm/core/fixtures.ts)                                                      |
| API com login por formulário (token CSRF) e o cookie nos cabeçalhos                                      | [`src/orangehrm/hrm/core/fixtures.ts`](src/orangehrm/hrm/core/fixtures.ts) (`authenticateApiStrategy`)                          |
| API pública, sem login (`auth: 'NONE'`)                                                                  | [`src/acme/catalogo`](src/acme/catalogo)                                                                                        |
| Teste sem sessão num projecto com login (`@noAuth`), na Web e na API                                     | [`pim.spec.ts`](src/orangehrm/hrm/tests/web/pim.spec.ts) e [`employees.spec.ts`](src/orangehrm/hrm/tests/api/employees.spec.ts) |
| Perfil por omissão de um projecto com um só perfil                                                       | [`src/orangehrm/hrm/core/fixtures.ts`](src/orangehrm/hrm/core/fixtures.ts) (`profile: 'ADMIN'`)                                 |
| Login no próprio teste: `auth: 'NONE'`                                                                   | [`src/saucelabs/swaglabs`](src/saucelabs/swaglabs)                                                                              |
| Page objects com locators por papel, placeholder e `data-test`                                           | [`src/saucelabs/swaglabs/core/pages`](src/saucelabs/swaglabs/core/pages)                                                        |
| Dados fora dos specs e testes por dataset (anotação `testDataset`)                                       | [`data-set.ts`](src/saucelabs/swaglabs/core/data-set.ts) e [`login.spec.ts`](src/saucelabs/swaglabs/tests/web/login.spec.ts)    |
| Passos Dado/Quando/Então e pré-condição em `beforeEach`                                                  | [`checkout.spec.ts`](src/saucelabs/swaglabs/tests/web/checkout.spec.ts)                                                         |
| Um teste em mais de um viewport (`@desktop`, `@phone`)                                                   | [`login.spec.ts`](src/saucelabs/swaglabs/tests/web/login.spec.ts)                                                               |

## Regras de selecção

O orquestrador (`npm run test`) não é um atalho para `npx playwright test`: aplica regras que o Playwright sozinho não aplica.

- **Um projecto por execução.** `--project` é obrigatório.
- **O viewport filtra.** No canal Web, sem `--viewport` corre `desktop`, e só correm os testes com a etiqueta do viewport (`@desktop`, `@tablet`, `@phone`). Um teste Web sem etiqueta nunca corre.
- **Produção só com `@prd`.** Num ambiente chamado `PRD`, só correm os testes com `@prd`, também localmente.
- **O ambiente é validado antes de arrancar.** Falta de ficheiro `.env`, de `<PROJECTO>_URL` (Web) ou `<PROJECTO>_API_HOST` (API), ou ambiente inacessível param a execução com a lista do que falta.
- **Para contar os testes, use o orquestrador:** `npm run test -- --project=<nome> --viewport=desktop --list`. O `npx playwright test --list` conta também os que o orquestrador depois exclui.

O `npx playwright test` directo salta estas regras. Use-o só para depurar.

## Comandos

| Comando                                               | O que faz                                                         |
| ----------------------------------------------------- | ----------------------------------------------------------------- |
| `npm run automation install`                          | Prepara a máquina: Node, token, dependências, browsers e ambiente |
| `npm run test -- --project=<nome>`                    | Executa um projecto pelo orquestrador do motor                    |
| `npm run test -- --project=<nome> --viewport=desktop` | Executa num viewport                                              |
| `npm run test -- --project=<nome> --grep=@ci`         | Executa só os testes com a etiqueta                               |
| `npm run check`                                       | Prettier, ESLint e TypeScript                                     |
| `npm run format`                                      | Formata o código                                                  |

## Documentação

| Guia                                                                 | Quando usar                                                            |
| -------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| [Começar do zero](docs/01-comecar-do-zero.md)                        | Projecto novo, sem testes                                              |
| [Migrar um projecto existente](docs/02-migrar-projecto-existente.md) | Já há testes e querem passar a usar o motor                            |
| [Escalar](docs/03-escalar.md)                                        | Acrescentar cliente, projecto, canal, ambiente, perfil ou autenticação |
| [CI](docs/04-ci.md)                                                  | GitHub, GitLab, Azure e Jenkins                                        |

O manual completo do motor está no README do pacote, em `node_modules/@dorivaldongoma/automation-engine/README.md`. Na mesma pasta estão `docs/visao-geral.md` (o que o motor faz), `docs/adoptar.md` (começar ou migrar), `docs/referencia.md` (orquestrador, fixtures, sessões, etiquetas e erros) e o `CHANGELOG.md`.

## Limites

- O motor assenta em Playwright e, no mobile, em Appium. Não executa Cypress nem Selenium.
- Uma sessão sem JWT reutiliza-se no máximo durante o `sessionMaxAge` (15 minutos por omissão). Sem `uiSessionCheck` ou `apiSessionCheck`, o motor não sabe se o servidor a terminou antes disso. Ver [Sessões sem JWT](docs/02-migrar-projecto-existente.md#sessões-sem-jwt).
- Os sites de demonstração são de terceiros: uma falha pode vir deles, não do motor.
- O canal Mobile não está exercitado neste exemplo, porque exige Appium, dispositivo e aplicação.
