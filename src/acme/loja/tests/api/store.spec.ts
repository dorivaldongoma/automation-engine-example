import { test } from '../../core/fixtures';

test.describe('API com o perfil CUSTOMER', () => {
  test.use({ profile: 'CUSTOMER' });

  test('reconhece o utilizador pelo token injectado', { tag: ['@ci'] }, async ({ storeApi }) => {
    await test.step('Então a API devolve o utilizador do perfil', async () => {
      await storeApi.expectCurrentUser({ email: 'customer2@practicesoftwaretesting.com' });
    });
  });

  test('lista a primeira página de produtos', async ({ storeApi }) => {
    await test.step('Então a API devolve a página pedida', async () => {
      await storeApi.expectProductsPage({ page: 1 });
    });
  });
});

test.describe('API com o perfil ADMIN', () => {
  test.use({ profile: 'ADMIN' });

  test('reconhece o administrador pelo token injectado', async ({ storeApi }) => {
    await test.step('Então a API devolve o utilizador do perfil', async () => {
      await storeApi.expectCurrentUser({ email: 'admin@practicesoftwaretesting.com' });
    });
  });
});
