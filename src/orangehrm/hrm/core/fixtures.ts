import { expect, test as base } from '@dorivaldongoma/automation-engine/base-fixtures';
import { readEnvFile, validateEnvVariable } from '@dorivaldongoma/automation-engine/environment';
import type { APIRequestContext, Page, TestInfo } from '@playwright/test';
import { HrmApi } from './api/hrm.api';
import { LoginPage } from './pages/login.page';
import { PimPage } from './pages/pim.page';

/** Lê uma chave do .env do cliente e do ambiente do projecto em execução. */
function readKey(param: { testInfo: TestInfo; key: string }) {
  const context = param.testInfo.project.use.channelContext;
  if (!context) {
    throw new Error('channelContext em falta na configuração.');
  }
  const vars = readEnvFile({ client: context.client, environment: context.environment });
  return validateEnvVariable({ vars, key: param.key });
}

/** Credenciais do perfil: HRM_<PERFIL>_USER e HRM_<PERFIL>_PASSWORD. */
function credentials(param: { testInfo: TestInfo; profile: string }) {
  return {
    user: readKey({ testInfo: param.testInfo, key: `HRM_${param.profile}_USER` }),
    password: readKey({ testInfo: param.testInfo, key: `HRM_${param.profile}_PASSWORD` }),
  };
}

/**
 * O OrangeHRM guarda a sessão num cookie opaco (orangehrm), sem JWT e sem data de fim. O motor
 * reutiliza-a durante o sessionMaxAge (15 minutos por omissão) e, antes de cada reutilização,
 * confirma com as verificações abaixo que o servidor ainda a aceita; se não aceitar, refaz o login.
 */
export const test = base.extend<{ loginPage: LoginPage; pimPage: PimPage; hrmApi: HrmApi }>({
  // Um só perfil neste projecto: fica por omissão, sem test.use em cada spec.
  profile: 'ADMIN',

  authenticateUiStrategy: async ({ profile }, use, testInfo) => {
    await use(async (page: Page) => {
      const loginPage = new LoginPage({ page });
      await loginPage.login(credentials({ testInfo, profile }));
      await loginPage.expectDashboard();
    });
  },

  uiSessionCheck: async ({}, use) => {
    await use(async (page: Page) => await new LoginPage({ page }).isSignedIn());
  },

  // Login pelo formulário (com o token CSRF da página) e o cookie da sessão nos cabeçalhos da API.
  authenticateApiStrategy: async ({ profile }, use, testInfo) => {
    await use(async (authContext: APIRequestContext) => {
      const url = readKey({ testInfo, key: 'HRM_URL' });
      const loginPage = await (await authContext.get(`${url}/web/index.php/auth/login`)).text();
      const token = loginPage.match(/:token="&quot;([^&]+)&quot;"/)?.[1];
      if (!token) {
        throw new Error('Token CSRF não encontrado na página de login do OrangeHRM.');
      }
      const { user, password } = credentials({ testInfo, profile });
      await authContext.post(`${url}/web/index.php/auth/validate`, {
        form: { _token: token, username: user, password },
      });
      const { cookies } = await authContext.storageState();
      const session = cookies.find((cookie) => cookie.name === 'orangehrm');
      if (!session) {
        throw new Error('O login por API não devolveu o cookie de sessão.');
      }
      return { authorizationHeaders: { Cookie: `orangehrm=${session.value}` } };
    });
  },

  apiSessionCheck: async ({}, use) => {
    await use(async (api: APIRequestContext) => (await api.get('pim/employees?limit=1')).ok());
  },

  loginPage: async ({ page }, use) => await use(new LoginPage({ page })),
  pimPage: async ({ page }, use) => await use(new PimPage({ page })),
  hrmApi: async ({ apiContext }, use) => await use(new HrmApi({ api: apiContext })),
});

export { expect };
