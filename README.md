# automation-engine-example

Repositório de exemplo que consome o motor `@dorivaldongoma/automation-engine`. Serve de referência para começar um projecto do zero e para migrar um projecto que já existe.

Corre contra sites públicos de demonstração, por isso não precisa de nenhuma credencial real além do token do motor.

| Projecto | Canal | Autenticação      | Perfis              | Site                                                             |
| -------- | ----- | ----------------- | ------------------- | ---------------------------------------------------------------- |
| `PORTAL` | Web   | `NONE`            | não tem             | [TodoMVC](https://demo.playwright.dev/todomvc)                   |
| `LOJA`   | Web   | `STORAGE_STATE`   | `CUSTOMER`, `ADMIN` | [Practice Software Testing](https://practicesoftwaretesting.com) |
| `LOJA`   | API   | `TOKEN_INJECTION` | `CUSTOMER`, `ADMIN` | [API do mesmo site](https://api.practicesoftwaretesting.com)     |

## Início rápido

Requisitos: Node 24.11 ou superior e um token do GitHub com `read:packages` e acesso ao pacote.

```bash
# 1. Token nas variáveis de ambiente (depois, fechar e reabrir o terminal)
export AUTOMATION_ENGINE_TOKEN=<token>

# 2. Dependências, browsers e ficheiros de ambiente
npm run automation install

# 3. Valores públicos dos sites de demonstração
cp .environments.example/.env.acme.qld .environments/.env.acme.qld

# 4. Execução
npm run test -- --project=ACME_PORTAL_WEB_QLD --viewport=desktop
npm run test -- --project=ACME_LOJA_WEB_QLD --viewport=desktop
npm run test -- --project=ACME_LOJA_API_QLD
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
playwright.config.ts        clientes, projectos, canais e ambientes
.environments/              valores de cada cliente e ambiente, fora do Git
.environments.example/      modelo com os valores públicos
tools/setup/                instalação (npm run automation)
```

A regra que decide onde cada coisa vive:

> Se muda quando muda o negócio, fica neste repositório. Se muda a forma de executar ou reportar, fica no motor.

As dependências têm um só sentido: `tests` → `core` → motor. Os specs só têm passos, sem lógica.

## O que cada combinação gera

Cada cliente × projecto × canal × ambiente dá um projecto do Playwright chamado `CLIENTE_PROJECTO_CANAL_AMBIENTE`. Este repositório gera `ACME_PORTAL_WEB_QLD`, `ACME_LOJA_WEB_QLD` e `ACME_LOJA_API_QLD`, com a configuração em [`playwright.config.ts`](playwright.config.ts).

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

O manual completo do motor está no README do pacote, em `node_modules/@dorivaldongoma/automation-engine/README.md`.

## Limites

- O motor assenta em Playwright e, no mobile, em Appium. Não executa Cypress nem Selenium.
- `STORAGE_STATE` exige uma sessão com JWT. Ver [Migrar um projecto existente](docs/02-migrar-projecto-existente.md#sessões-sem-jwt).
- Os sites de demonstração são de terceiros: uma falha pode vir deles, não do motor.
- O canal Mobile não está exercitado neste exemplo, porque exige Appium, dispositivo e aplicação.
