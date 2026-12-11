import { test } from '../../core/fixtures';

test.describe('API de empregados', () => {
  test('lista os empregados com a sessão do perfil', { tag: ['@ci'] }, async ({ hrmApi }) => {
    const limit = 5;
    const response = await test.step('Quando peço os primeiros empregados', async () => {
      return await hrmApi.listEmployees({ limit });
    });
    await test.step('Então recebo a lista, no máximo com o limite pedido', async () => {
      await hrmApi.expectEmployees({ response, limit });
    });
  });

  test('recusa o pedido sem sessão', { tag: ['@noAuth'] }, async ({ hrmApi }) => {
    const response = await test.step('Quando peço os empregados sem sessão', async () => {
      return await hrmApi.listEmployees({ limit: 1 });
    });
    await test.step('Então a API responde 401', async () => {
      await hrmApi.expectSessionRefused({ response });
    });
  });
});
