import {
  createAutomationConfig,
  isCI,
  type DefinedClients,
} from '@dorivaldongoma/automation-engine/playwright.config';

/**
 * Clientes, projectos, canais e ambientes deste repositório: cada combinação é um projecto do
 * Playwright chamado CLIENTE_PROJECTO_CANAL_AMBIENTE (ex.: ACME_PORTAL_WEB_QLD).
 */
export const definedClients: DefinedClients = [
  {
    name: 'ACME',
    projects: [
      {
        name: 'PORTAL',
        channels: [{ name: 'WEB', auth: 'NONE' }],
        environments: ['QLD'],
      },
      {
        name: 'LOJA',
        channels: [
          { name: 'WEB', auth: 'STORAGE_STATE' },
          { name: 'API', auth: 'TOKEN_INJECTION' },
        ],
        environments: ['QLD'],
      },
      {
        // API pública: auth NONE, sem estratégia de autenticação.
        name: 'CATALOGO',
        channels: [{ name: 'API', auth: 'NONE' }],
        environments: ['QLD'],
      },
    ],
  },
  {
    // OrangeHRM: sessão em cookie opaco, sem JWT, reutilizada pelo motor e confirmada no servidor.
    name: 'ORANGEHRM',
    projects: [
      {
        name: 'HRM',
        channels: [
          { name: 'WEB', auth: 'STORAGE_STATE' },
          { name: 'API', auth: 'TOKEN_INJECTION' },
        ],
        environments: ['QLD'],
      },
    ],
  },
  {
    // Swag Labs (https://www.saucedemo.com): os testes exercitam o próprio login, por isso o canal não tem
    // sessão gerida pelo motor (auth NONE) e a compra entra pelo login no beforeEach.
    name: 'SAUCELABS',
    projects: [
      {
        name: 'SWAGLABS',
        channels: [{ name: 'WEB', auth: 'NONE' }],
        environments: ['QLD'],
      },
    ],
  },
];

export default createAutomationConfig(definedClients, {
  retries: isCI ? 1 : 0,
  workers: isCI ? 2 : 1,
  // Os sites de demonstração são de terceiros e lentos em certas horas (5 a 20 s por página no
  // OrangeHRM). O login e a verificação da sessão contam para o tempo do primeiro teste.
  timeout: 60_000,
  use: {
    trace: isCI ? 'on-first-retry' : 'on',
    screenshot: isCI ? 'only-on-failure' : 'on',
    video: 'off',
    headless: true,
  },
  defaults: { environment: 'QLD' },
});
